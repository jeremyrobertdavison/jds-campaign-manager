// SPDX-License-Identifier: AGPL-3.0-only
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { canonical, hash, listCampaigns } from './campaigns'
import { validateStatus, parseContentIdentity } from './content'
import { validateCharacter, characterInput, duplicateCharacterDraft, type CharacterInput, type CharacterRecord } from '../../shared/character'
import type { CampaignStatus } from '../../shared/campaign'

/** Character records live in their owning campaign scope, never the reusable catalog. */
export function characterBody(input: CharacterInput, lifecycle: CampaignStatus = 'active') {
  const { kind: _kind, name, notes, ...details } = input
  return { name, lifecycle, visibility: { mode: 'dm_only' }, source: { kind: 'homebrew', license: null },
    tags: [], aliases: [], data: { format: 'character-v1', rules_profile: 'dnd-2024', description: notes, details },
    links: [], assets: [] }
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
    const input = validateCharacter({ ...c.data.details, kind: row.kind, name: c.name, notes: c.data.description })
    const status = validateStatus(c.lifecycle)
    if (envelope.schema_version !== 1 || envelope.type !== row.kind || envelope.scope_id !== campaign.scopeId ||
        envelope.record_id !== row.id || envelope.revision_id !== row.revisionId ||
        canonical(c) !== canonical(characterBody(input, status))) throw new Error('Unsupported character record.')
    return { ...input, id: String(row.id), revisionId: String(row.revisionId), status,
      campaignId: campaign.id, scopeId: campaign.scopeId, createdAt: String(row.createdAt),
      updatedAt: String(row.updatedAt), hasRevisionConflict: Number(row.tips) > 1 }
  })
}
/** Internal service only until campaign export/restore supports scoped character records. */
export function saveCharacter(db: DatabaseSync, campaignId: unknown, raw: unknown, existing?: unknown): CharacterRecord {
  const input = validateCharacter(raw)
  const expected = existing === undefined ? undefined : parseContentIdentity(existing)
  db.exec('BEGIN IMMEDIATE')
  try {
    const campaign = requireCampaign(db, campaignId, true)
    const old = expected ? listCharacters(db, campaign.id).find(r => r.id === expected.id) : undefined
    if (expected && (!old || old.revisionId !== expected.revisionId || old.kind !== input.kind ||
        old.status !== 'active' || old.hasRevisionConflict)) throw new Error('Character changed or is unavailable. Reload before editing.')
    if (old && canonical(characterInput(old)) === canonical(input)) { db.exec('COMMIT'); return old }
    const id = old?.id ?? randomUUID(), revisionId = randomUUID(), now = new Date().toISOString()
    const origin = db.prepare('SELECT installation_id FROM installation WHERE singleton=1').get()?.installation_id
    if (typeof origin !== 'string') throw new Error('Installation metadata unavailable.')
    const sequence = old ? Number(db.prepare('SELECT sequence_hint FROM revisions WHERE revision_id=?').get(old.revisionId)?.sequence_hint) + 1 : 1
    const identity = { type: input.kind, scope_id: campaign.scopeId, schema_version: 1, content: characterBody(input) }
    const revision = { ...identity, record_id: id, revision_id: revisionId, parent_revision_ids: old ? [old.revisionId] : [],
      hash_version: 1, origin_installation_id: origin, created_at: now, sequence_hint: sequence, content_hash: hash(identity) }
    if (!old) db.prepare('INSERT INTO records VALUES (?,?,?,?)').run(id, input.kind, campaign.scopeId, now)
    db.prepare('INSERT INTO revisions(revision_id,record_id,record_schema_version,hash_version,content_hash,revision_hash,origin_installation_id,created_at,sequence_hint,envelope_json) VALUES (?,?,1,1,?,?,?,?,?,?)')
      .run(revisionId, id, revision.content_hash, hash(revision), origin, now, sequence, canonical({ ...revision, revision_hash: hash(revision) }))
    if (old) db.prepare('INSERT INTO revision_parents VALUES (?,?,?)').run(id, revisionId, old.revisionId)
    db.prepare('INSERT INTO record_heads VALUES (?,?) ON CONFLICT(record_id) DO UPDATE SET revision_id=excluded.revision_id').run(id, revisionId)
    db.prepare(`INSERT INTO record_index(record_id,revision_id,name,sort_name,lifecycle,visibility)
      VALUES (?,?,?,?,'active','dm_only') ON CONFLICT(record_id) DO UPDATE SET revision_id=excluded.revision_id,
      name=excluded.name,sort_name=excluded.sort_name`).run(id, revisionId, input.name, input.name.toLowerCase())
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
