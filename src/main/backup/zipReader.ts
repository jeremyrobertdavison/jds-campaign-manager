// SPDX-License-Identifier: AGPL-3.0-only
// Read only the STORE/ZIP32 subset produced by our exporter. Never extract arbitrary paths.
import { createHash } from 'node:crypto'
import { open, type FileHandle } from 'node:fs/promises'
import { crc32 } from 'node:zlib'
import type { EntryDigest } from './zipWriter'

interface ZipEntry { path: string; size: number; crc: number; offset: number; dataOffset: number }
const validPath = /^(?:manifest\.json|checksums\.sha256|preferences\.json|database\/jdcm\.sqlite|assets\/blobs\/[0-9a-f]{2}\/[0-9a-f]{64})$/
const validNpcPath = /^(?:actor\.json|README\.txt|jdcm-assets\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:png|jpg))$/
const maxMetadata = 32 * 1024 * 1024
export class ZipReader {
  private constructor(private file: FileHandle, readonly byteCount: number, private modified: number, private kind: 'backup' | 'foundry-npc') {}
  private index = new Map<string, ZipEntry>()
  get paths(): string[] { return [...this.index.keys()] }
  static async create(path: string): Promise<ZipReader> { return this.openArchive(path, 'backup') }
  /** Inspect our native NPC export only. Never used by backup or package restoration. */
  static async createFoundryNpc(path: string): Promise<ZipReader> { return this.openArchive(path, 'foundry-npc') }
  private static async openArchive(path: string, kind: 'backup' | 'foundry-npc'): Promise<ZipReader> {
    const file = await open(path, 'r')
    try {
      const info = await file.stat()
      if (!info.isFile() || info.size < 22 || info.size > 0xfffffffe) throw new Error('Unsupported backup file size.')
      const reader = new ZipReader(file, info.size, info.mtimeMs, kind)
      await reader.readIndex()
      return reader
    } catch (error) { await file.close(); throw error }
  }
  private async read(position: number, length: number): Promise<Buffer> {
    if (!Number.isSafeInteger(position) || position < 0 || length < 0 || position + length > this.byteCount) throw new Error('Invalid ZIP bounds.')
    const data = Buffer.alloc(length)
    let done = 0
    while (done < length) {
      const { bytesRead } = await this.file.read(data, done, length - done, position + done)
      if (!bytesRead) throw new Error('Truncated backup archive.')
      done += bytesRead
    }
    return data
  }
  private async readIndex(): Promise<void> {
    const endAt = this.byteCount - 22, end = await this.read(endAt, 22)
    const count = end.readUInt16LE(10), centralSize = end.readUInt32LE(12), start = end.readUInt32LE(16)
    if (end.readUInt32LE(0) !== 0x06054b50 || end.readUInt16LE(4) || end.readUInt16LE(6) || end.readUInt16LE(8) !== count || end.readUInt16LE(20) || (this.kind === 'backup' ? count < 4 || count > 65534 : count < 2 || count > 4) || start + centralSize !== endAt) throw new Error('Unsupported ZIP directory.')
    let p = start, expectedOffset = 0
    for (let i = 0; i < count; i++) {
      const h = await this.read(p, 46), n = h.readUInt16LE(28), size = h.readUInt32LE(24), offset = h.readUInt32LE(42), crc = h.readUInt32LE(16)
      if (h.readUInt32LE(0) !== 0x02014b50 || h.readUInt16LE(6) > 20 || h.readUInt16LE(8) || h.readUInt16LE(10) || h.readUInt32LE(20) !== size || h.readUInt16LE(30) || h.readUInt16LE(32) || h.readUInt16LE(34) || h.readUInt32LE(38) || !n || n > 100 || p + 46 + n > endAt || offset !== expectedOffset) throw new Error('Unsupported or invalid ZIP entry.')
      const name = await this.read(p + 46, n), path = name.toString('utf8')
      if (!(this.kind === 'backup' ? validPath : validNpcPath).test(path) || !Buffer.from(path, 'ascii').equals(name) || this.index.has(path)) throw new Error('Invalid or duplicate backup path.')
      const local = await this.read(offset, 30), dataOffset = offset + 30 + n
      if (local.readUInt32LE(0) !== 0x04034b50 || local.readUInt16LE(4) > 20 || local.readUInt16LE(6) || local.readUInt16LE(8) || local.readUInt32LE(14) !== crc || local.readUInt32LE(18) !== size || local.readUInt32LE(22) !== size || local.readUInt16LE(26) !== n || local.readUInt16LE(28) || dataOffset + size > start || !(await this.read(offset + 30, n)).equals(name)) throw new Error('Inconsistent ZIP local entry.')
      this.index.set(path, { path, size, crc, offset, dataOffset })
      p += 46 + n; expectedOffset = dataOffset + size
    }
    if (this.kind === 'foundry-npc' && (!this.index.has('actor.json') || !this.index.has('README.txt'))) throw new Error('Missing required Foundry NPC archive entry.')
    if (p !== endAt || expectedOffset !== start) throw new Error('Unexpected ZIP directory or payload data.')
  }
  private entry(path: string): ZipEntry { const entry = this.index.get(path); if (!entry) throw new Error(`Missing backup entry: ${path}`); return entry }
  async verify(path: string, consume?: (bytes: Buffer) => Promise<void>): Promise<EntryDigest> {
    const e = this.entry(path), hash = createHash('sha256'); let crc = 0
    for (let done = 0; done < e.size;) {
      const bytes = await this.read(e.dataOffset + done, Math.min(256 * 1024, e.size - done))
      done += bytes.length; hash.update(bytes); crc = crc32(bytes, crc); if (consume) await consume(bytes)
    }
    if (crc !== e.crc) throw new Error(`ZIP CRC verification failed: ${path}`)
    return { path, size: e.size, sha256: hash.digest('hex') }
  }
  async metadata(path: string): Promise<{ bytes: Buffer; digest: EntryDigest }> {
    const e = this.entry(path)
    if (e.size > maxMetadata) throw new Error('Backup metadata exceeds the 32 MiB inspection limit.')
    const chunks: Buffer[] = []
    const digest = await this.verify(path, async bytes => { chunks.push(bytes) })
    return { bytes: Buffer.concat(chunks), digest }
  }
  async unchanged(): Promise<void> { const s = await this.file.stat(); if (s.size !== this.byteCount || s.mtimeMs !== this.modified) throw new Error('Backup changed during inspection.') }
  async close(): Promise<void> { await this.file.close() }
}
