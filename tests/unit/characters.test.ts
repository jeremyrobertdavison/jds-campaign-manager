// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { it } from 'vitest'
import { openStorage } from '../../src/main/storage/database'
import { createCampaign, hash, listCampaigns } from '../../src/main/storage/campaigns'
import { listCharacters, saveCharacter, duplicateCharacter, changeCharacterStatus } from '../../src/main/storage/characters'
import { requireStandaloneCampaign } from '../../src/main/backup/campaignSnapshot'
import { newCharacterDraft, validateCharacter, characterInput, duplicateCharacterDraft, characterModifier, filterCharacters, nextCharacterStatus } from '../../src/shared/character'

const draft = () => ({ ...newCharacterDraft('character'), name: 'Alder', level: 5, maxHP: 30, currentHP: 21,
  abilityScores: { str: 8, dex: 16, con: 12, int: null, wis: 10, cha: 14 } })
const identity = (r: { id: string; revisionId: string }) => ({ id: r.id, revisionId: r.revisionId })
async function fixture(run: (db: DatabaseSync, root: string) => void | Promise<void>) {
  const root = mkdtempSync(join(tmpdir(), 'jdcm-character-'))
  const storage = await openStorage(root)
  try { await run(storage.db, root) }
  finally { storage.db.close(); rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }) }
}
it('leaves unknown statistics unset and calculates modifiers only for known scores', () => {
  const blank = newCharacterDraft('npc')
  assert.equal(blank.level, null); assert.equal(blank.armorClass, null)
  assert.equal(characterModifier(null), null); assert.equal(characterModifier(9), -1); assert.equal(characterModifier(16), 3)
  assert.equal(validateCharacter({ ...draft(), name: ' Alder ' }).name, 'Alder')
})
it('rejects invalid score, HP, level, category and injected identity fields', () => {
  for (const bad of [
    { ...draft(), name: ' ' }, { ...draft(), level: 21 }, { ...draft(), level: 2.5 },
    { ...draft(), currentHP: 31 }, { ...draft(), maxHP: -1 }, { ...draft(), armorClass: Infinity },
    { ...draft(), abilityScores: { ...draft().abilityScores, dex: 31 } },
    { ...draft(), abilityScores: { ...draft().abilityScores, extra: 10 } },
    { ...draft(), kind: 'creature' }, { ...draft(), id: 'injected' }, { ...draft(), notes: 'a'.repeat(10001) }
  ]) assert.throws(() => validateCharacter(bad))
})
it('copies nested ability scores independently without carrying stored identity', () => {
  const original = draft(), copy = duplicateCharacterDraft(original)
  copy.abilityScores.dex = 20
  assert.equal(original.abilityScores.dex, 16); assert.equal(copy.name, 'Alder (Copy)')
  assert.equal(Object.hasOwn(copy, 'id'), false)
})
it('persists distinct PC and NPC records in their owning campaign scopes', () => fixture(async (db, root) => {
  const a = createCampaign(db, { name: 'A', description: '' }), b = createCampaign(db, { name: 'B', description: '' })
  const pc = saveCharacter(db, a.id, draft()), npc = saveCharacter(db, b.id, newCharacterDraft('npc'))
  assert.equal(pc.scopeId, a.scopeId); assert.equal(npc.scopeId, b.scopeId)
  assert.deepEqual(listCharacters(db, a.id), [pc]); assert.deepEqual(listCharacters(db, b.id), [npc])
  assert.deepEqual(listCampaigns(db).map(c => c.id).sort(), [a.id, b.id].sort())
  const reopened = await openStorage(root)
  try { assert.deepEqual(listCharacters(reopened.db, a.id), [pc]) } finally { reopened.db.close() }
}))
it('appends immutable revision history and validates content and revision hashes', () => fixture(db => {
  const campaign = createCampaign(db, { name: 'A', description: '' })
  const original = saveCharacter(db, campaign.id, draft())
  const edited = saveCharacter(db, campaign.id, { ...draft(), currentHP: 10 }, identity(original))
  assert.equal(edited.id, original.id); assert.notEqual(edited.revisionId, original.revisionId)
  assert.deepEqual(saveCharacter(db, campaign.id, characterInput(edited), identity(edited)), edited)
  const rows = db.prepare('SELECT envelope_json FROM revisions WHERE record_id=? ORDER BY sequence_hint').all(original.id)
  assert.equal(rows.length, 2)
  const envelopes = rows.map(r => JSON.parse(String(r.envelope_json)))
  assert.equal(envelopes[0].content.data.details.currentHP, 21)
  assert.deepEqual(envelopes[1].parent_revision_ids, [original.revisionId])
  for (const e of envelopes) {
    const { revision_hash, ...rev } = e
    assert.equal(hash(rev), revision_hash)
    assert.equal(hash({ type: e.type, scope_id: e.scope_id, schema_version: e.schema_version, content: e.content }), e.content_hash)
  }
  assert.throws(() => saveCharacter(db, campaign.id, draft(), identity(original)), /changed/)
}))
it('rejects cross-campaign and category edits, and duplicates into a fresh lineage', () => fixture(db => {
  const a = createCampaign(db, { name: 'A', description: '' }), b = createCampaign(db, { name: 'B', description: '' })
  const original = saveCharacter(db, a.id, draft())
  assert.throws(() => saveCharacter(db, b.id, draft(), identity(original)), /changed/)
  assert.throws(() => saveCharacter(db, a.id, { ...draft(), kind: 'npc' }, identity(original)), /changed/)
  assert.throws(() => saveCharacter(db, 'missing', draft()), /unavailable/)
  const copy = duplicateCharacter(db, a.id, identity(original))
  assert.notEqual(copy.id, original.id); assert.notEqual(copy.revisionId, original.revisionId)
  saveCharacter(db, a.id, { ...characterInput(copy), currentHP: 0 }, identity(copy))
  assert.equal(listCharacters(db, a.id).find(r => r.id === original.id)?.currentHP, 21)
}))
it('rolls back a failed revision transaction', () => fixture(db => {
  const campaign = createCampaign(db, { name: 'A', description: '' })
  const original = saveCharacter(db, campaign.id, draft())
  db.exec("CREATE TRIGGER fail_character_update BEFORE UPDATE ON record_index BEGIN SELECT RAISE(ABORT,'forced failure'); END;")
  assert.throws(() => saveCharacter(db, campaign.id, { ...draft(), currentHP: 1 }, identity(original)), /forced failure/)
  assert.deepEqual(listCharacters(db, campaign.id), [original])
  assert.equal(db.prepare('SELECT count(*) AS n FROM revisions WHERE record_id=?').get(original.id)?.n, 1)
}))
it('permits supported character records but retains the campaign export safety guard for unknown children', () => fixture(db => {
  const campaign = createCampaign(db, { name: 'A', description: '' })
  assert.equal(requireStandaloneCampaign(db, campaign.id).id, campaign.id)
  saveCharacter(db, campaign.id, draft())
  assert.equal(requireStandaloneCampaign(db, campaign.id).id, campaign.id)
  db.prepare('INSERT INTO records VALUES (?,?,?,?)').run('00000000-0000-4000-8000-000000000099','encounter',campaign.scopeId,new Date().toISOString())
  assert.throws(() => requireStandaloneCampaign(db, campaign.id), /not yet supported/)
}))

it('archives, trashes and restores character records with immutable revision history', () => fixture(db => {
  const campaign = createCampaign(db,{name:'Roster',description:''})
  const original = saveCharacter(db,campaign.id,draft())
  const archived = changeCharacterStatus(db,campaign.id,identity(original),'archive')
  assert.equal(archived.status,'archived'); assert.notEqual(archived.revisionId,original.revisionId)
  assert.throws(()=>saveCharacter(db,campaign.id,draft(),identity(archived)),/changed/)
  assert.throws(()=>changeCharacterStatus(db,campaign.id,identity(original),'delete'),/changed/)
  const trashed = changeCharacterStatus(db,campaign.id,identity(archived),'delete')
  assert.equal(trashed.status,'deleted')
  const restored = changeCharacterStatus(db,campaign.id,identity(trashed),'restore')
  assert.equal(restored.status,'active'); assert.deepEqual(characterInput(restored),characterInput(original))
  assert.equal(db.prepare('SELECT count(*) AS n FROM revisions WHERE record_id=?').get(original.id)?.n,4)
  assert.throws(()=>changeCharacterStatus(db,campaign.id,identity(restored),'purge'),/transition/)
  assert.throws(()=>changeCharacterStatus(db,campaign.id,identity(restored),'restore'),/transition/)
}))
it('rejects lifecycle changes across campaign boundaries', () => fixture(db => {
  const a=createCampaign(db,{name:'A',description:''}), b=createCampaign(db,{name:'B',description:''})
  const original=saveCharacter(db,a.id,draft())
  assert.throws(()=>changeCharacterStatus(db,b.id,identity(original),'archive'),/changed/)
  assert.deepEqual(listCharacters(db,a.id),[original])
  assert.equal(nextCharacterStatus('archived','restore'),'active')
  assert.throws(()=>nextCharacterStatus('deleted','archive'),/transition/)
}))
it('filters and sorts roster records without mixing campaign, category or lifecycle',()=>fixture(db=>{
  const a=createCampaign(db,{name:'A',description:''}),b=createCampaign(db,{name:'B',description:''})
  const hero=saveCharacter(db,a.id,{...draft(),name:'Zeta',playerName:'Robin'})
  const other=saveCharacter(db,a.id,{...draft(),name:'Alpha'})
  const npc=saveCharacter(db,a.id,newCharacterDraft('npc'))
  const outside=saveCharacter(db,b.id,{...draft(),name:'Outside'})
  const hidden=changeCharacterStatus(db,a.id,identity(saveCharacter(db,a.id,{...draft(),name:'Hidden'})),'archive')
  const records=[hero,other,npc,outside,hidden]
  assert.deepEqual(filterCharacters(records,a.id,'character','active','','name').map(x=>x.id),[other.id,hero.id])
  assert.deepEqual(filterCharacters(records,a.id,'character','active',' robin ','name').map(x=>x.id),[hero.id])
  assert.deepEqual(filterCharacters(records,a.id,'npc','active','','name').map(x=>x.id),[npc.id])
  assert.deepEqual(filterCharacters(records,a.id,'character','archived','','name').map(x=>x.id),[hidden.id])
  assert.equal(records.length,5)
}))
