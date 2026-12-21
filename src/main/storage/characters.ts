// SPDX-License-Identifier: AGPL-3.0-only
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { canonical, hash, listCampaigns } from './campaigns'
import { validateStatus, parseContentIdentity } from './content'
import { validateCharacter, characterInput, duplicateCharacterDraft, isCharacterKind, nextCharacterStatus, type CharacterInput, type CharacterRecord } from '../../shared/character'
import type { CampaignStatus } from '../../shared/campaign'

/** Character records live in their owning campaign scope, never the reusable catalog. */
export function characterBody(input: CharacterInput, lifecycle: CampaignStatus = 'active') {
  const { kind: _kind, name, notes, ...details } = input
  return { name, lifecycle, visibility: { mode: 'dm_only' }, source: { kind: 'homebrew', license: null },
    tags: [], aliases: [], data: { format: input.features!==undefined?'character-v5':input.spellcasting!==undefined?'character-v4':input.inventory!==undefined?'character-v3':input.sheet===undefined?'character-v1':'character-v2', rules_profile: 'dnd-2024', description: notes, details },
    links: [], assets: [] }
}
/** Validate the complete body, including empty dependency/asset lists, for every imported revision. */
export function validateCharacterBody(kind: unknown, raw: unknown): CharacterInput & { status: CampaignStatus } {
  if (!isCharacterKind(kind) || !raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Unsupported character revision.')
  const c = raw as Record<string, unknown>
  if (!c.data || typeof c.data !== 'object' || Array.isArray(c.data)) throw new Error('Unsupported character revision.')
  const data = c.data as Record<string, unknown>
  if (!data.details || typeof data.details !== 'object' || Array.isArray(data.details)) throw new Error('Unsupported character revision.')
  const input = validateCharacter({ ...data.details, kind, name: c.name, notes: data.description })
  const status = validateStatus(c.lifecycle)
  if (canonical(c) !== canonical(characterBody(input, status))) throw new Error('Unsupported character revision.')
  return { ...input, status }
}

/** Archive inventory includes characters in all campaign lifecycle states. */
export function characterInventory(db: DatabaseSync): import('../../shared/backup').CharacterArchiveEntry[] {
  const campaigns = new Map(listCampaigns(db).map(c => [c.scopeId, c]))
  return db.prepare(`SELECT r.record_id AS id, r.scope_id AS scopeId, r.type_key AS kind, v.envelope_json AS envelope
    FROM records r JOIN record_heads h ON h.record_id=r.record_id
    JOIN revisions v ON v.record_id=r.record_id AND v.revision_id=h.revision_id
    WHERE r.type_key IN ('character','npc') ORDER BY r.record_id`).all().map(row => {
    const campaign = campaigns.get(String(row.scopeId))
    if (!campaign) throw new Error('Character has no owning campaign.')
    const input = validateCharacterBody(row.kind, JSON.parse(String(row.envelope)).content)
    return { id: String(row.id), name: input.name, kind: input.kind, status: input.status,
      campaignId: campaign.id, campaignName: campaign.name }
  })
}
function requireCampaign(db: DatabaseSync, campaignId: unknown, editable = false) {
  if (typeof campaignId !== 'string') throw new Error('Invalid campaign identity.')
  const campaign = listCampaigns(db).find(c => c.id === campaignId)
  if (!campaign || campaign.status === 'deleted' || (editable && campaign.status !== 'active')) {
    throw new Error('Campaign unavailable or not editable.')
  }
  return campaign
}
export function listCharacters(db: DatabaseSync, campaignId: unknown): CharacterRecord[] {
  const campaign = requireCampaign(db, campaignId)
  return db.prepare(`SELECT r.record_id AS id, r.type_key AS kind, r.created_at AS createdAt,
    v.revision_id AS revisionId, v.created_at AS updatedAt, v.envelope_json AS envelope,
    (SELECT count(*) FROM revisions tip WHERE tip.record_id=r.record_id
      AND NOT EXISTS (SELECT 1 FROM revision_parents p WHERE p.parent_revision_id=tip.revision_id)) AS tips
    FROM records r JOIN record_heads h ON h.record_id=r.record_id
    JOIN revisions v ON v.revision_id=h.revision_id AND v.record_id=r.record_id
    WHERE r.scope_id=? AND r.type_key IN ('character','npc') ORDER BY r.record_id`).all(campaign.scopeId).map(row => {
    const envelope = JSON.parse(String(row.envelope)), c = envelope.content
    const { status, ...input } = validateCharacterBody(row.kind, c)
    if (envelope.schema_version !== 1 || envelope.type !== row.kind || envelope.scope_id !== campaign.scopeId ||
        envelope.record_id !== row.id || envelope.revision_id !== row.revisionId ||
        canonical(c) !== canonical(characterBody(input, status))) throw new Error('Unsupported character record.')
    return { ...input, id: String(row.id), revisionId: String(row.revisionId), status,
      campaignId: campaign.id, scopeId: campaign.scopeId, createdAt: String(row.createdAt),
      updatedAt: String(row.updatedAt), hasRevisionConflict: Number(row.tips) > 1 }
  })
}
/** Normal edits cannot change record identity, campaign, category or lifecycle. */
export function saveCharacter(db: DatabaseSync, campaignId: unknown, raw: unknown, existing?: unknown): CharacterRecord {
  return writeCharacter(db, campaignId, validateCharacter(raw), existing === undefined ? undefined : parseContentIdentity(existing))
}

export function changeCharacterStatus(db: DatabaseSync, campaignId: unknown, existing: unknown, action: unknown): CharacterRecord {
  if (action !== 'archive' && action !== 'delete' && action !== 'restore') throw new Error('Invalid character status transition.')
  return writeCharacter(db, campaignId, undefined, parseContentIdentity(existing), action)
}

function writeCharacter(db: DatabaseSync, campaignId: unknown, draft: CharacterInput | undefined,
  expected?: import('../../shared/character').CharacterIdentity, action?: import('../../shared/character').CharacterAction): CharacterRecord {
  db.exec('BEGIN IMMEDIATE')
  try {
    const campaign = requireCampaign(db, campaignId, true)
    const old = expected ? listCharacters(db, campaign.id).find(r => r.id === expected.id) : undefined
    if (expected && (!old || old.revisionId !== expected.revisionId || old.hasRevisionConflict ||
        (!action && (old.kind !== draft?.kind || old.status !== 'active')))) throw new Error('Character changed or is unavailable. Reload before editing.')
    if (action && !old) throw new Error('Character is unavailable.')
    const input = action && old ? characterInput(old) : draft
    if (!input) throw new Error('Character details are unavailable.')
    if (old?.sheet !== undefined && input.sheet === undefined) throw new Error('Character sheet settings cannot be silently removed.')
    if (old?.inventory !== undefined && input.inventory === undefined) throw new Error('Character inventory cannot be silently removed.')
    if (old?.spellcasting !== undefined && input.spellcasting === undefined) throw new Error('Character spellcasting cannot be silently removed.')
    if (old?.features !== undefined && input.features === undefined) throw new Error('Character features cannot be silently removed.')
    const status = action && old ? nextCharacterStatus(old.status, action) : 'active'
    if (old && !action && canonical(characterInput(old)) === canonical(input)) { db.exec('COMMIT'); return old }
    const id = old?.id ?? randomUUID(), revisionId = randomUUID(), now = new Date().toISOString()
    const origin = db.prepare('SELECT installation_id FROM installation WHERE singleton=1').get()?.installation_id
    if (typeof origin !== 'string') throw new Error('Installation metadata unavailable.')
    const sequence = old ? Number(db.prepare('SELECT sequence_hint FROM revisions WHERE revision_id=?').get(old.revisionId)?.sequence_hint) + 1 : 1
    const identity = { type: input.kind, scope_id: campaign.scopeId, schema_version: 1, content: characterBody(input, status) }
    const revision = { ...identity, record_id: id, revision_id: revisionId, parent_revision_ids: old ? [old.revisionId] : [],
      hash_version: 1, origin_installation_id: origin, created_at: now, sequence_hint: sequence, content_hash: hash(identity) }
    if (!old) db.prepare('INSERT INTO records VALUES (?,?,?,?)').run(id, input.kind, campaign.scopeId, now)
    db.prepare('INSERT INTO revisions(revision_id,record_id,record_schema_version,hash_version,content_hash,revision_hash,origin_installation_id,created_at,sequence_hint,envelope_json) VALUES (?,?,1,1,?,?,?,?,?,?)')
      .run(revisionId, id, revision.content_hash, hash(revision), origin, now, sequence, canonical({ ...revision, revision_hash: hash(revision) }))
    if (old) db.prepare('INSERT INTO revision_parents VALUES (?,?,?)').run(id, revisionId, old.revisionId)
    db.prepare('INSERT INTO record_heads VALUES (?,?) ON CONFLICT(record_id) DO UPDATE SET revision_id=excluded.revision_id').run(id, revisionId)
    db.prepare(`INSERT INTO record_index(record_id,revision_id,name,sort_name,lifecycle,visibility)
      VALUES (?,?,?,?,?,'dm_only') ON CONFLICT(record_id) DO UPDATE SET revision_id=excluded.revision_id,
      name=excluded.name,sort_name=excluded.sort_name,lifecycle=excluded.lifecycle`).run(id, revisionId, input.name, input.name.toLowerCase(), status)
    const saved = listCharacters(db, campaign.id).find(r => r.id === id)
    if (!saved) throw new Error('Character save verification failed.')
    db.exec('COMMIT')
    return saved
  } catch (error) { db.exec('ROLLBACK'); throw error }
}
export function duplicateCharacter(db: DatabaseSync, campaignId: unknown, raw: unknown): CharacterRecord {
  const expected = parseContentIdentity(raw)
  const old = listCharacters(db, campaignId).find(r => r.id === expected.id)
  if (!old || old.revisionId !== expected.revisionId || old.status !== 'active' || old.hasRevisionConflict) {
    throw new Error('Character changed or is unavailable.')
  }
  return saveCharacter(db, campaignId, duplicateCharacterDraft(old))
}
