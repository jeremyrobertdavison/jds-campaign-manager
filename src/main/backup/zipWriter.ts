// SPDX-License-Identifier: AGPL-3.0-only
// ZIP32, STORE method, ASCII internal paths, no descriptors or ZIP64.
// Only writes our own entries. Untrusted ZIP reading is a separate milestone.
import { createHash } from 'node:crypto'
import { open, type FileHandle } from 'node:fs/promises'
import { crc32 } from 'node:zlib'

const limit = 0xfffffffe
export interface EntryDigest { path: string; size: number; sha256: string }
interface CentralEntry extends EntryDigest { crc: number; offset: number; name: Buffer }

export class ZipWriter {
  private position = 0
  private entries: CentralEntry[] = []
  private closed = false
  private constructor(private file: FileHandle) {}
  static async create(path: string): Promise<ZipWriter> { return new ZipWriter(await open(path, 'wx', 0o600)) }
  private async write(bytes: Buffer, position = this.position): Promise<void> {
    if (position + bytes.length > limit) throw new Error('Backup exceeds the ZIP32 size limit (less than 4 GiB).')
    let done = 0
    while (done < bytes.length) {
      const { bytesWritten } = await this.file.write(bytes, done, bytes.length - done, position + done)
      if (!bytesWritten) throw new Error('Backup write did not complete.')
      done += bytesWritten
    }
    this.position = Math.max(this.position, position + bytes.length)
  }
  private async entry(path: string, chunks: AsyncIterable<Buffer>, expectedSize?: number, expectedHash?: string): Promise<EntryDigest> {
    if (this.closed || !/^[a-zA-Z0-9_.\/-]+$/.test(path) || path.startsWith('/') || path.split('/').some(p => !p || p === '.' || p === '..') || this.entries.some(e => e.path === path)) throw new Error('Invalid or duplicate backup entry.')
    if (this.entries.length >= 65534) throw new Error('Backup exceeds the ZIP32 entry limit.')
    const name = Buffer.from(path, 'ascii'), offset = this.position
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4)
    header.writeUInt16LE(0x21, 12) // fixed DOS date: 1980-01-01
    header.writeUInt16LE(name.length, 26)
    await this.write(header); await this.write(name)
    let size = 0, crc = 0
    const hash = createHash('sha256')
    for await (const chunk of chunks) {
      size += chunk.length
      if (size > limit || (expectedSize !== undefined && size > expectedSize)) throw new Error(`Backup entry changed or is too large: ${path}`)
      crc = crc32(chunk, crc); hash.update(chunk); await this.write(chunk)
    }
    const sha256 = hash.digest('hex')
    if ((expectedSize !== undefined && size !== expectedSize) || (expectedHash !== undefined && sha256 !== expectedHash)) throw new Error(`Backup entry failed size or SHA-256 verification: ${path}`)
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(size, 18); header.writeUInt32LE(size, 22)
    await this.write(header, offset)
    this.entries.push({ path, size, sha256, crc, offset, name })
    return { path, size, sha256 }
  }
  async addBytes(path: string, bytes: Buffer): Promise<EntryDigest> {
    async function* chunks(): AsyncGenerator<Buffer> { yield bytes }
    return this.entry(path, chunks())
  }
  async addFile(path: string, source: string, expectedSize?: number, expectedHash?: string): Promise<EntryDigest> {
    const handle = await open(source, 'r')
    try {
      const stat = await handle.stat()
      if (!stat.isFile() || stat.size > limit || (expectedSize !== undefined && stat.size !== expectedSize)) throw new Error(`Invalid backup source: ${path}`)
      async function* chunks(): AsyncGenerator<Buffer> {
        const buffer = Buffer.alloc(256 * 1024)
        let remaining = stat.size
        while (remaining > 0) {
          const { bytesRead } = await handle.read(buffer, 0, Math.min(buffer.length, remaining), null)
          if (!bytesRead) throw new Error('Backup source changed while being read.')
          remaining -= bytesRead; yield buffer.subarray(0, bytesRead)
        }
        if ((await handle.read(buffer, 0, 1, null)).bytesRead) throw new Error('Backup source changed while being read.')
      }
      return await this.entry(path, chunks(), stat.size, expectedHash)
    } finally { await handle.close() }
  }
  async finish(): Promise<void> {
    const offset = this.position
    for (const e of this.entries) {
      const header = Buffer.alloc(46)
      header.writeUInt32LE(0x02014b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(20, 6)
      header.writeUInt16LE(0x21, 14); header.writeUInt32LE(e.crc, 16); header.writeUInt32LE(e.size, 20); header.writeUInt32LE(e.size, 24)
      header.writeUInt16LE(e.name.length, 28); header.writeUInt32LE(e.offset, 42)
      await this.write(header); await this.write(e.name)
    }
    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(this.entries.length, 8); end.writeUInt16LE(this.entries.length, 10)
    end.writeUInt32LE(this.position - offset, 12); end.writeUInt32LE(offset, 16)
    await this.write(end); await this.file.sync(); await this.close()
  }
  async close(): Promise<void> { if (!this.closed) { this.closed = true; await this.file.close() } }
}
