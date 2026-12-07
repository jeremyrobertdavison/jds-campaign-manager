// SPDX-License-Identifier: AGPL-3.0-only
import { createHash, randomUUID } from 'node:crypto'
import { closeSync, existsSync, fstatSync, fsyncSync, mkdirSync, openSync, readSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { BannerDraft } from '../../shared/campaign'

export const maxBannerBytes = 10 * 1024 * 1024
const maxBase64 = Math.ceil(maxBannerBytes / 3) * 4
export interface ManagedBanner {
  assetId: string
  sha256: string
  byteCount: number
  mediaType: BannerDraft['mediaType']
  originalName: string
  width: number
  height: number
}
function digest(bytes: Buffer): string { return createHash('sha256').update(bytes).digest('hex') }
export function detectBannerType(bytes: Buffer): BannerDraft['mediaType'] {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png'
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg'
  throw new Error('Choose a PNG or JPEG image.')
}
export function readBoundedImage(path: string): Buffer {
  const fd = openSync(path, 'r')
  try {
    const stat = fstatSync(fd)
    if (!stat.isFile() || stat.size <= 0 || stat.size > maxBannerBytes) throw new Error('Choose an image no larger than 10 MiB.')
    const bytes = Buffer.alloc(stat.size)
    let offset = 0
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null)
      if (!count) throw new Error('Image changed while being read.')
      offset += count
    }
    if (readSync(fd, Buffer.alloc(1), 0, 1, null)) throw new Error('Image changed while being read.')
    return bytes
  } finally { closeSync(fd) }
}
export function decodeBannerDraft(raw: unknown): { draft: BannerDraft; bytes: Buffer } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid banner.')
  const { originalName, mediaType, base64 } = raw as Record<string, unknown>
  if (typeof originalName !== 'string' || !originalName.trim() || originalName.length > 255 || /[\\/:\u0000-\u001f\u007f\ud800-\udfff]/u.test(originalName) || typeof base64 !== 'string' || !base64.length || base64.length > maxBase64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new Error('Invalid banner data.')
  const bytes = Buffer.from(base64, 'base64')
  if (!bytes.length || bytes.length > maxBannerBytes || bytes.toString('base64') !== base64 || detectBannerType(bytes) !== mediaType) throw new Error('Invalid banner data.')
  return { draft: { originalName, mediaType, base64 }, bytes } as { draft: BannerDraft; bytes: Buffer }
}
function blobPath(root: string, hash: string): string {
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error('Invalid image hash.')
  return join(root, 'assets', 'blobs', hash.slice(0, 2), hash)
}
// The main process supplies dimensions from a successful native image decode.
// Publish immutable bytes before committing references. A failed DB save may leave an
// unreferenced blob; never delete historical bytes during an edit or removal.
export function storeBanner(root: string, raw: unknown, width: number, height: number): ManagedBanner {
  const { draft, bytes } = decodeBannerDraft(raw)
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 || width > 8192 || height > 8192 || width * height > 32_000_000) throw new Error('Image dimensions exceed the supported limit.')
  const sha256 = digest(bytes), target = blobPath(root, sha256)
  mkdirSync(join(root, 'assets', 'blobs', sha256.slice(0, 2)), { recursive: true })
  if (existsSync(target)) {
    if (digest(readBoundedImage(target)) !== sha256) throw new Error('Existing image failed integrity verification.')
  } else {
    const temp = `${target}.${randomUUID()}.tmp`
    try {
      const fd = openSync(temp, 'wx')
      try { writeFileSync(fd, bytes); fsyncSync(fd) } finally { closeSync(fd) }
      renameSync(temp, target)
    } finally { rmSync(temp, { force: true }) }
  }
  return { assetId: randomUUID(), sha256, byteCount: bytes.length, mediaType: draft.mediaType, originalName: draft.originalName, width, height }
}
// Called only inside the campaign revision transaction.
export function registerBanner(db: DatabaseSync, banner: ManagedBanner, createdAt: string): void {
  db.prepare('INSERT INTO asset_blobs(sha256,byte_count,media_type,width,height) VALUES (?,?,?,?,?) ON CONFLICT(sha256) DO NOTHING').run(banner.sha256, banner.byteCount, banner.mediaType, banner.width, banner.height)
  db.prepare('INSERT INTO assets(asset_id,blob_sha256,original_name,provenance_json,created_at) VALUES (?,?,?,?,?)').run(banner.assetId, banner.sha256, banner.originalName, JSON.stringify({ kind: 'user_supplied', license: null }), createdAt)
  db.prepare("INSERT INTO blob_presence(sha256,status,verified_at) VALUES (?,'available',?) ON CONFLICT(sha256) DO UPDATE SET status='available',verified_at=excluded.verified_at").run(banner.sha256, createdAt)
}
export function loadCampaignBanner(db: DatabaseSync, root: string, campaignId: unknown, assetId: unknown, revisionId?:unknown): string | null {
  if (typeof campaignId !== 'string' || typeof assetId !== 'string' || !/^[0-9a-f-]{36}$/i.test(campaignId) || !/^[0-9a-f-]{36}$/i.test(assetId)) throw new Error('Invalid campaign banner identity.')
  if(revisionId!==undefined&&(typeof revisionId!=='string'||!/^[-0-9a-f]{36}$/i.test(revisionId)))throw new Error('Invalid revision identity.')
  const row = db.prepare(`SELECT b.sha256,b.media_type,b.byte_count FROM records r
    JOIN record_heads h ON h.record_id=r.record_id JOIN revisions v ON v.record_id=r.record_id AND v.revision_id=COALESCE(?,h.revision_id) JOIN revision_assets ra ON ra.revision_id=v.revision_id
    JOIN assets a ON a.asset_id=ra.asset_id JOIN asset_blobs b ON b.sha256=a.blob_sha256
    WHERE r.record_id=? AND r.type_key='campaign' AND ra.role='cover' AND a.asset_id=?`).get(revisionId as string|undefined ?? null,campaignId, assetId)
  if (!row) return null
  try {
    const bytes = readBoundedImage(blobPath(root, String(row.sha256)))
    if (bytes.length !== row.byte_count || digest(bytes) !== row.sha256 || detectBannerType(bytes) !== row.media_type) return null
    return `data:${row.media_type};base64,${bytes.toString('base64')}`
  } catch { return null }
}

// Called after a successful purge transaction. Never remove a blob still registered in SQLite.
export function removeUnreferencedBannerBlob(db: DatabaseSync, root: string, hash: string): void {
  if (db.prepare('SELECT 1 FROM asset_blobs WHERE sha256=?').get(hash)) return
  rmSync(blobPath(root, hash), { force: true })
}
