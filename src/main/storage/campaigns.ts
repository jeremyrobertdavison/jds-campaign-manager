// SPDX-License-Identifier: AGPL-3.0-only
import { createHash, randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { registerBanner, removeUnreferencedBannerBlob } from './bannerAssets'
import type { ManagedBanner } from './bannerAssets'
import type { CampaignInput, CampaignSummary, CampaignActivity, CampaignStatus, CampaignPurgeResult } from '../../shared/campaign'

// Reserved catalog identity, shared by all installations. Campaign scopes are separate.
const catalogId = '00000000-0000-4000-8000-000000000001'
const rulesProfile = 'dnd-2024' as const

// Canonical serialization for the restricted JSON values produced by this service.
// Restore uses the same serializer and recomputes hashes before importing revisions.
export function canonical(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number' && Number.isSafeInteger(value)) return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, unknown>
    return '{' + Object.keys(obj).sort().map(key => JSON.stringify(key) + ':' + canonical(obj[key])).join(',') + '}'
  }
  throw new Error('Invalid canonical campaign data.')
}
export function hash(value: unknown): string {
  return createHash('sha256').update(canonical(value), 'utf8').digest('hex')
}
export function validateInput(value: unknown): CampaignInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid campaign details.')
  const { name, description } = value as Record<string, unknown>
  if (Object.keys(value).some(key => key !== 'name' && key !== 'description') || typeof name !== 'string' || typeof description !== 'string') throw new Error('Invalid campaign details.')
  if (!name.trim() || name.length > 120 || /[\u0000-\u001f\u007f\ud800-\udfff]/u.test(name)) throw new Error('Enter a campaign name of 1–120 characters.')
  if (description.length > 10000 || /[\u0000\ud800-\udfff]/u.test(description)) throw new Error('Description must contain at most 10,000 valid characters.')
  return { name, description }
}

interface CoverReference { reference_id: string; asset_id: string; role: 'cover'; visibility: 'dm_only' }
function coverReference(banner: ManagedBanner): CoverReference {
  return { reference_id: randomUUID(), asset_id: banner.assetId, role: 'cover', visibility: 'dm_only' }
}
function projectCover(db: DatabaseSync, revisionId: string, cover: CoverReference | undefined): void {
  if (cover) db.prepare('INSERT INTO revision_assets(revision_id,reference_id,asset_id,role,visibility) VALUES (?,?,?,?,?)').run(revisionId, cover.reference_id, cover.asset_id, cover.role, cover.visibility)
}
export function createCampaign(db: DatabaseSync, raw: unknown, banner?: ManagedBanner): CampaignSummary {
  const { name, description } = validateInput(raw)
  const id = randomUUID(), scopeId = randomUUID(), revisionId = randomUUID()
  const createdAt = new Date().toISOString()
  const origin = db.prepare('SELECT installation_id FROM installation WHERE singleton=1').get()?.installation_id
  if (typeof origin !== 'string') throw new Error('Installation metadata unavailable.')
  const cover = banner ? coverReference(banner) : undefined
  const content = { name, lifecycle: 'active', visibility: { mode: 'dm_only' }, source: { kind: 'homebrew', license: null }, tags: [], aliases: [], data: { description, rules_profile: rulesProfile, status: 'active' }, links: [], assets: cover ? [cover] : [] }
  const contentIdentity = { type: 'campaign', scope_id: catalogId, schema_version: 1, content }
  const contentHash = hash(contentIdentity)
  const revisionIdentity = { ...contentIdentity, record_id: id, revision_id: revisionId, parent_revision_ids: [], hash_version: 1, origin_installation_id: origin, created_at: createdAt, sequence_hint: 1, content_hash: contentHash }
  const revisionHash = hash(revisionIdentity)
  const envelope = canonical({ ...revisionIdentity, revision_hash: revisionHash })
  db.exec('BEGIN IMMEDIATE')
  try {
    db.prepare('INSERT INTO records(record_id,type_key,scope_id,created_at) VALUES (?, ?, ?, ?)').run(id, 'campaign', catalogId, createdAt)
    db.prepare('INSERT INTO scopes(scope_id,kind,owner_record_id) VALUES (?, ?, ?)').run(scopeId, 'campaign', id)
    db.prepare('INSERT INTO revisions(revision_id,record_id,record_schema_version,hash_version,content_hash,revision_hash,origin_installation_id,created_at,sequence_hint,envelope_json) VALUES (?, ?, 1, 1, ?, ?, ?, ?, 1, ?)').run(revisionId, id, contentHash, revisionHash, origin, createdAt, envelope)
    if (banner) registerBanner(db, banner, createdAt)
    projectCover(db, revisionId, cover)
    db.prepare('INSERT INTO record_heads(record_id,revision_id) VALUES (?, ?)').run(id, revisionId)
    db.prepare('INSERT INTO record_index(record_id,revision_id,name,sort_name,lifecycle,visibility) VALUES (?, ?, ?, ?, ?, ?)').run(id, revisionId, name, name.toLowerCase(), 'active', 'dm_only')
    db.exec('COMMIT')
  } catch (error) { db.exec('ROLLBACK'); throw error }
  return { id, scopeId, name, description, rulesProfile, createdAt, updatedAt: createdAt, status: 'active', bannerAssetId: cover?.asset_id ?? null }
}

export function listCampaigns(db: DatabaseSync): CampaignSummary[] {
  const rows = db.prepare(`SELECT r.record_id AS id, s.scope_id AS scopeId, r.created_at AS createdAt, v.created_at AS updatedAt, v.envelope_json AS envelope,
    (SELECT count(*) FROM revisions tip WHERE tip.record_id=r.record_id AND NOT EXISTS (SELECT 1 FROM revision_parents rp WHERE rp.parent_revision_id=tip.revision_id)) AS tips
    FROM records r JOIN scopes s ON s.owner_record_id=r.record_id AND s.kind='campaign'
    JOIN record_heads h ON h.record_id=r.record_id
    JOIN revisions v ON v.record_id=r.record_id AND v.revision_id=h.revision_id
    WHERE r.type_key='campaign' AND r.scope_id=?
    ORDER BY r.created_at DESC, r.record_id`).all(catalogId)
  return rows.map(row => {
    const envelope = JSON.parse(String(row.envelope))
    const { name, description } = validateInput({ name: envelope.content.name, description: envelope.content.data.description })
    if (envelope.schema_version !== 1 || envelope.content.data.rules_profile !== rulesProfile) throw new Error('Unsupported campaign record.')
    const status: unknown = envelope.content.lifecycle
    if (status !== 'active' && status !== 'archived' && status !== 'deleted') throw new Error('Unsupported campaign lifecycle.')
    return { id: String(row.id), scopeId: String(row.scopeId), name, description, rulesProfile, createdAt: String(row.createdAt), updatedAt: String(row.updatedAt), status, bannerAssetId: envelope.content.assets.find((asset: CoverReference) => asset.role === 'cover')?.asset_id ?? null, ...(Number(row.tips)>1 ? { hasRevisionConflict: true } : {}) }
  })
}

// undefined keeps the cover; null removes it; an imported banner replaces it.
export function updateCampaign(db: DatabaseSync, id: unknown, raw: unknown, banner?: ManagedBanner | null): CampaignSummary {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Invalid campaign identity.')
  const { name, description } = validateInput(raw)
  db.exec('BEGIN IMMEDIATE')
  try {
    const row = db.prepare(`SELECT v.revision_id, v.sequence_hint, v.envelope_json, v.content_hash
      FROM records r JOIN record_heads h ON h.record_id=r.record_id
      JOIN revisions v ON v.revision_id=h.revision_id AND v.record_id=r.record_id
      WHERE r.record_id=? AND r.type_key='campaign' AND r.scope_id=? AND json_extract(v.envelope_json,'$.content.lifecycle')='active'`).get(id, catalogId)
    if (!row) throw new Error('Campaign is unavailable.')
    const previous = JSON.parse(String(row.envelope_json))
    if (previous.schema_version !== 1 || previous.content.data.rules_profile !== rulesProfile) throw new Error('Unsupported campaign record.')
    const priorCover: CoverReference | undefined = previous.content.assets.find((asset: CoverReference) => asset.role === 'cover')
    const cover = banner === undefined ? priorCover : banner === null ? undefined : coverReference(banner)
    const content = { ...previous.content, name, data: { ...previous.content.data, description }, assets: [...previous.content.assets.filter((asset: CoverReference) => asset.role !== 'cover'), ...(cover ? [cover] : [])] }
    const contentIdentity = { type: 'campaign', scope_id: catalogId, schema_version: 1, content }
    const contentHash = hash(contentIdentity)
    if (contentHash !== row.content_hash) {
      const revisionId = randomUUID(), now = new Date().toISOString(), sequence = Number(row.sequence_hint) + 1
      const origin = db.prepare('SELECT installation_id FROM installation WHERE singleton=1').get()?.installation_id
      if (typeof origin !== 'string') throw new Error('Installation metadata unavailable.')
      const revisionIdentity = { ...contentIdentity, record_id: id, revision_id: revisionId, parent_revision_ids: [String(row.revision_id)], hash_version: 1, origin_installation_id: origin, created_at: now, sequence_hint: sequence, content_hash: contentHash }
      const revisionHash = hash(revisionIdentity)
      if (banner) registerBanner(db, banner, now)
      db.prepare('INSERT INTO revisions(revision_id,record_id,record_schema_version,hash_version,content_hash,revision_hash,origin_installation_id,created_at,sequence_hint,envelope_json) VALUES (?,?,1,1,?,?,?,?,?,?)').run(revisionId,id,contentHash,revisionHash,origin,now,sequence,canonical({...revisionIdentity,revision_hash:revisionHash}))
      db.prepare('INSERT INTO revision_parents(record_id,child_revision_id,parent_revision_id) VALUES (?,?,?)').run(id,revisionId,String(row.revision_id))
      projectCover(db,revisionId,cover)
      db.prepare('UPDATE record_heads SET revision_id=? WHERE record_id=?').run(revisionId,id)
      db.prepare('UPDATE record_index SET revision_id=?,name=?,sort_name=? WHERE record_id=?').run(revisionId,name,name.toLowerCase(),id)
    }
    const result = listCampaigns(db).find(campaign => campaign.id === id)
    if (!result) throw new Error('Campaign is unavailable.')
    db.exec('COMMIT')
    return result
  } catch (error) { db.exec('ROLLBACK'); throw error }
}

// Lifecycle transitions are new revisions, not physical deletion. All asset and scope identities survive.
export function changeCampaignStatus(db: DatabaseSync, id: unknown, action: unknown, expected: unknown): CampaignSummary {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error('Invalid campaign identity.')
  if (expected !== 'active' && expected !== 'archived' && expected !== 'deleted') throw new Error('Invalid campaign status.')
  let status: CampaignStatus
  if (action === 'archive' && expected === 'active') status = 'archived'
  else if (action === 'delete' && (expected === 'active' || expected === 'archived')) status = 'deleted'
  else if (action === 'restore' && (expected === 'archived' || expected === 'deleted')) status = 'active'
  else throw new Error('Invalid campaign status transition.')
  db.exec('BEGIN IMMEDIATE')
  try {
    const row = db.prepare(`SELECT v.revision_id, v.sequence_hint, v.envelope_json FROM records r
      JOIN record_heads h ON h.record_id=r.record_id JOIN revisions v ON v.revision_id=h.revision_id AND v.record_id=r.record_id
      WHERE r.record_id=? AND r.type_key='campaign' AND r.scope_id=?`).get(id, catalogId)
    if (!row) throw new Error('Campaign is unavailable.')
    const previous = JSON.parse(String(row.envelope_json))
    if (previous.schema_version !== 1 || previous.content.data.rules_profile !== rulesProfile) throw new Error('Unsupported campaign record.')
    if (previous.content.lifecycle !== expected) throw new Error('Campaign status changed. Refresh and try again.')
    const content = { ...previous.content, lifecycle: status, data: { ...previous.content.data, status } }
    const contentIdentity = { type: 'campaign', scope_id: catalogId, schema_version: 1, content }
    const contentHash = hash(contentIdentity), revisionId = randomUUID(), now = new Date().toISOString(), sequence = Number(row.sequence_hint) + 1
    const origin = db.prepare('SELECT installation_id FROM installation WHERE singleton=1').get()?.installation_id
    if (typeof origin !== 'string') throw new Error('Installation metadata unavailable.')
    const revisionIdentity = { ...contentIdentity, record_id: id, revision_id: revisionId, parent_revision_ids: [String(row.revision_id)], hash_version: 1, origin_installation_id: origin, created_at: now, sequence_hint: sequence, content_hash: contentHash }
    const revisionHash = hash(revisionIdentity)
    db.prepare('INSERT INTO revisions(revision_id,record_id,record_schema_version,hash_version,content_hash,revision_hash,origin_installation_id,created_at,sequence_hint,envelope_json) VALUES (?,?,1,1,?,?,?,?,?,?)').run(revisionId,id,contentHash,revisionHash,origin,now,sequence,canonical({...revisionIdentity,revision_hash:revisionHash}))
    db.prepare('INSERT INTO revision_parents(record_id,child_revision_id,parent_revision_id) VALUES (?,?,?)').run(id,revisionId,String(row.revision_id))
    // Copy existing projections to the new revision; historical projections remain untouched.
    db.prepare('INSERT INTO revision_assets(revision_id,reference_id,asset_id,role,visibility) SELECT ?,reference_id,asset_id,role,visibility FROM revision_assets WHERE revision_id=?').run(revisionId,String(row.revision_id))
    db.prepare('UPDATE record_heads SET revision_id=? WHERE record_id=?').run(revisionId,id)
    db.prepare('UPDATE record_index SET revision_id=?,lifecycle=? WHERE record_id=?').run(revisionId,status,id)
    const result = listCampaigns(db).find(c => c.id === id)
    if (!result) throw new Error('Campaign is unavailable.')
    db.exec('COMMIT')
    return result
  } catch (error) { db.exec('ROLLBACK'); throw error }
}

// Explicit, local-only destruction. Ordinary archive/delete/restore still create immutable revisions.
// Schema 3 has no campaign-scoped content yet. Refuse nonempty scopes or newer schemas until
// their dependencies are deliberately supported by the purge implementation.
export function purgeCampaign(db: DatabaseSync, root: string, id: unknown, confirmation: unknown): CampaignPurgeResult {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error('Invalid campaign identity.')
  if (confirmation !== 'DELETE') throw new Error('Explicit deletion confirmation is required.')
  const orphanHashes = new Set<string>()
  db.exec('BEGIN IMMEDIATE')
  try {
    if (db.prepare('PRAGMA user_version').get()?.user_version !== 3) throw new Error('Unsupported purge schema.')
    const row = db.prepare(`SELECT s.scope_id FROM records r
      JOIN scopes s ON s.owner_record_id=r.record_id AND s.kind='campaign'
      JOIN record_heads h ON h.record_id=r.record_id JOIN revisions v ON v.record_id=r.record_id AND v.revision_id=h.revision_id
      WHERE r.record_id=? AND r.type_key='campaign' AND r.scope_id=? AND json_extract(v.envelope_json,'$.content.lifecycle')='deleted'`).get(id,catalogId)
    if (!row) throw new Error('Only campaigns in Trash may be permanently deleted.')
    const scopeId = String(row.scope_id)
    if (db.prepare('SELECT 1 FROM records WHERE scope_id=?').get(scopeId)) throw new Error('Campaign contains records this version cannot permanently delete.')
    const assets = db.prepare(`SELECT DISTINCT a.asset_id,a.blob_sha256 FROM revision_assets ra
      JOIN revisions v ON v.revision_id=ra.revision_id JOIN assets a ON a.asset_id=ra.asset_id WHERE v.record_id=?`).all(id)
    db.prepare('DELETE FROM revision_assets WHERE revision_id IN (SELECT revision_id FROM revisions WHERE record_id=?)').run(id)
    db.prepare('DELETE FROM record_index WHERE record_id=?').run(id)
    db.prepare('DELETE FROM record_heads WHERE record_id=?').run(id)
    db.prepare('DELETE FROM revision_parents WHERE record_id=?').run(id)
    // SQLite DDL is transactional. Restore the exact immutable-history guard before commit;
    // on any failure the rollback also restores it. No asynchronous work inside this transaction.
    db.exec('DROP TRIGGER revisions_no_delete')
    db.prepare('DELETE FROM revisions WHERE record_id=?').run(id)
    db.exec("CREATE TRIGGER revisions_no_delete BEFORE DELETE ON revisions BEGIN SELECT RAISE(ABORT,'immutable revision'); END;")
    db.prepare('DELETE FROM scopes WHERE scope_id=?').run(scopeId)
    db.prepare('DELETE FROM records WHERE record_id=?').run(id)
    for (const asset of assets) {
      const assetId = String(asset.asset_id)
      db.prepare(`DELETE FROM assets WHERE asset_id=? AND NOT EXISTS (SELECT 1 FROM revision_assets WHERE asset_id=?)
        AND NOT EXISTS (SELECT 1 FROM assets WHERE derived_from_asset_id=?)`).run(assetId,assetId,assetId)
      const hash = String(asset.blob_sha256)
      if (!db.prepare('SELECT 1 FROM assets WHERE blob_sha256=?').get(hash)) {
        db.prepare('DELETE FROM blob_presence WHERE sha256=?').run(hash)
        db.prepare('DELETE FROM asset_blobs WHERE sha256=?').run(hash)
        orphanHashes.add(hash)
      }
    }
    if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Purge would break database references.')
    db.exec('COMMIT')
  } catch (error) { db.exec('ROLLBACK'); throw error }
  // Filesystem deletion follows the DB commit: a failed unlink can leave an orphan, never a broken live reference.
  // Existing backups, exports and original image files are intentionally untouched.
  let artworkCleanupPending = false
  for (const hash of orphanHashes) {
    try { removeUnreferencedBannerBlob(db, root, hash) } catch { artworkCleanupPending = true }
  }
  return { id, artworkCleanupPending }
}

// Read actual immutable campaign revisions; never manufacture activity entries.
export function listCampaignActivity(db: DatabaseSync, id: unknown): CampaignActivity[] {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error('Invalid campaign identity.')
  const active = db.prepare(`SELECT r.record_id FROM records r
    JOIN record_heads h ON h.record_id=r.record_id
    JOIN revisions v ON v.record_id=r.record_id AND v.revision_id=h.revision_id
    WHERE r.record_id=? AND r.type_key='campaign' AND r.scope_id=? AND json_extract(v.envelope_json,'$.content.lifecycle')='active'`).get(id, catalogId)
  if (!active) throw new Error('Campaign is unavailable.')
  const rows = db.prepare(`WITH RECURSIVE active_history(id) AS (SELECT revision_id FROM record_heads WHERE record_id=? UNION SELECT rp.parent_revision_id FROM revision_parents rp JOIN active_history a ON rp.child_revision_id=a.id)
    SELECT v.revision_id, v.created_at, v.envelope_json,
    (SELECT p.envelope_json FROM revision_parents rp JOIN revisions p
       ON p.record_id=rp.record_id AND p.revision_id=rp.parent_revision_id
       WHERE rp.record_id=v.record_id AND rp.child_revision_id=v.revision_id
       ORDER BY p.sequence_hint DESC, p.revision_id LIMIT 1) AS prior
    FROM revisions v WHERE v.record_id=? AND v.revision_id IN (SELECT id FROM active_history)
    ORDER BY v.sequence_hint DESC, v.created_at DESC, v.revision_id LIMIT 10`).all(id,id)
  return rows.map(row => {
    const current = JSON.parse(String(row.envelope_json)).content
    const previous = row.prior === null ? null : JSON.parse(String(row.prior)).content
    const changes: CampaignActivity['changes'] = []
    if (previous) {
      if (current.lifecycle !== previous.lifecycle) changes.push(current.lifecycle === 'active' ? 'restored' : current.lifecycle === 'archived' ? 'archived' : 'deleted')
      if (current.name !== previous.name) changes.push('name')
      if (current.data.description !== previous.data.description) changes.push('description')
      const before = previous.assets.find((asset: CoverReference) => asset.role === 'cover')?.asset_id
      const after = current.assets.find((asset: CoverReference) => asset.role === 'cover')?.asset_id
      if (before !== after) changes.push(!before ? 'banner-added' : !after ? 'banner-removed' : 'banner-replaced')
    }
    return { revisionId: String(row.revision_id), occurredAt: String(row.created_at), kind: previous ? 'updated' : 'created', changes }
  })
}
