// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { openStorage } from '../../src/main/storage/database'
import { createCampaign, changeCampaignStatus, listCampaigns } from '../../src/main/storage/campaigns'
import { listCharacters, saveCharacter } from '../../src/main/storage/characters'
import { newCharacterDraft, characterInput } from '../../src/shared/character'
import { emptyCharacterSheet, deriveCharacterSheet } from '../../src/shared/characterSheet'
import { emptyInventory, newInventoryItem } from '../../src/shared/characterInventory'
import { emptySpellcasting, newCastingProfile, newAssignedSpell, castSpell } from '../../src/shared/characterSpellcasting'
import { emptyFeatures, newFeatureAssignment, newFeaturePool, useFeature, recoverFeatureResources } from '../../src/shared/characterFeatures'
import { newAbility } from '../../src/shared/abilityTemplates'
import { restoreSpellResources } from '../../src/shared/characterSpellcasting'
import { createBackup } from '../../src/main/backup/createBackup'
import { inspectBackup, withInspectedBackup } from '../../src/main/backup/inspectBackup'
import { previewCampaignImport, previewRestore, restoreBackup } from '../../src/main/backup/restoreBackup'

const prefs = { theme: 'dark', activeCampaignId: null } as const
const identity = (r: { id: string; revisionId: string }) => ({ id: r.id, revisionId: r.revisionId })
const draft = (name: string, kind: 'character' | 'npc' = 'character') => ({
  ...newCharacterDraft(kind), name, maxHP: 30, currentHP: 21
})
async function fixture(run: (a: DatabaseSync, ar: string, b: DatabaseSync, br: string, dir: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'jdcm-character-archive-')), ar=join(dir,'a'), br=join(dir,'b')
  const a = await openStorage(ar), b = await openStorage(br)
  try { await run(a.db,ar,b.db,br,dir) }
  finally { a.db.close(); b.db.close(); rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100}) }
}
async function merge(db: DatabaseSync, root: string, path: string, copyName?: string) {
  const p = await previewCampaignImport(db,root,path)
  return restoreBackup(db,root,path,p.token,'0.6.0',prefs,false,undefined,'jdccmp',copyName)
}
it('full backup restores PC and NPC history and includes them in inventory and preview', () => fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Adventure',description:''}), unrelated=createCampaign(b,{name:'Local',description:''})
  const original=saveCharacter(a,c.id,draft('Alder')), npc=saveCharacter(a,c.id,draft('Guide','npc'))
  const updated=saveCharacter(a,c.id,{...characterInput(original),currentHP:7},identity(original))
  const path=join(dir,'full.jdcbak')
  const result=await createBackup(a,ar,path,'0.6.0',prefs)
  assert.equal(result.recordCount,3);assert.equal(result.revisionCount,4)
  const inspected=await inspectBackup(br,path)
  assert.deepEqual(inspected.characters.map(x=>x.id).sort(),[updated.id,npc.id].sort())
  const preview=await previewRestore(b,br,path)
  assert.equal(preview.characters.length,2);assert.ok(preview.characters.every(x=>x.disposition==='import'&&x.campaignId===c.id))
  const restored=await restoreBackup(b,br,path,preview.token,'0.6.0',prefs,false)
  assert.equal(restored.characters.length,2);assert.ok(existsSync(restored.safetyBackup.path))
  assert.deepEqual(listCharacters(b,c.id),listCharacters(a,c.id))
  assert.equal(b.prepare('SELECT count(*) AS n FROM revisions WHERE record_id=?').get(original.id)?.n,2)
  assert.ok(listCampaigns(b).some(x=>x.id===unrelated.id))
  const reopened=await openStorage(br)
  try { assert.deepEqual(listCharacters(reopened.db,c.id),listCharacters(a,c.id)) } finally { reopened.db.close() }
}))
it('campaign archive includes all selected child revisions and excludes unrelated campaign records',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Selected',description:''}), other=createCampaign(a,{name:'Private',description:''})
  const pc=saveCharacter(a,c.id,draft('Hero'));saveCharacter(a,c.id,{...characterInput(pc),currentHP:11},identity(pc))
  const npc=saveCharacter(a,c.id,draft('Guide','npc')), hidden=saveCharacter(a,other.id,draft('Private character'))
  const path=join(dir,'selected.jdccmp')
  const exported=await createBackup(a,ar,path,'0.6.0',prefs,c.id)
  assert.equal(exported.recordCount,3);assert.equal(exported.revisionCount,4)
  await withInspectedBackup(br,path,async(i,db)=>{
    assert.deepEqual(i.characters.map(x=>x.id).sort(),[pc.id,npc.id].sort())
    assert.equal(db.prepare('SELECT 1 FROM records WHERE record_id=?').get(hidden.id),undefined)
    assert.equal(db.prepare('SELECT count(*) AS n FROM scopes').get()?.n,2)
  },false,'jdccmp')
  const result=await merge(b,br,path);assert.equal(result.characters.length,2)
  assert.deepEqual(listCharacters(b,c.id),listCharacters(a,c.id));assert.equal(listCampaigns(b).length,1)
  assert.ok((await merge(b,br,path)).characters.every(x=>x.disposition==='unchanged'))
}))
it('independent campaign copy assigns fresh child identities and retains only current heads',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Original',description:''}), pc=saveCharacter(a,c.id,draft('Hero'))
  saveCharacter(a,c.id,{...characterInput(pc),currentHP:9},identity(pc));saveCharacter(a,c.id,draft('Guide','npc'))
  changeCampaignStatus(a,c.id,'archive','active')
  const path=join(dir,'copy.jdccmp');await createBackup(a,ar,path,'0.6.0',prefs,c.id)
  await merge(b,br,path)
  const copied=await merge(b,br,path,'Independent'), campaign=copied.library.find(x=>x.name==='Independent')!
  const original=listCharacters(b,c.id), copies=listCharacters(b,campaign.id)
  assert.equal(campaign.status,'active');assert.equal(copies.length,2)
  for(const copy of copies){
    const old=original.find(x=>x.name===copy.name)!
    assert.notEqual(copy.id,old.id);assert.notEqual(copy.revisionId,old.revisionId);assert.equal(copy.scopeId,campaign.scopeId)
    assert.deepEqual(characterInput(copy),characterInput(old))
    assert.equal(b.prepare('SELECT count(*) AS n FROM revisions WHERE record_id=?').get(copy.id)?.n,1)
  }
  const hero=copies.find(x=>x.name==='Hero')!
  saveCharacter(b,campaign.id,{...characterInput(hero),currentHP:0},identity(hero))
  assert.equal(listCharacters(b,c.id).find(x=>x.name==='Hero')?.currentHP,9)
}))
it('merges character descendants, retains newer local heads and preserves divergent histories',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Adventure',description:''}), root=saveCharacter(a,c.id,draft('Hero'))
  const p1=join(dir,'1.jdccmp');await createBackup(a,ar,p1,'0.6.0',prefs,c.id);await merge(b,br,p1)
  const newer=saveCharacter(a,c.id,{...characterInput(root),currentHP:15},identity(root))
  const p2=join(dir,'2.jdccmp');await createBackup(a,ar,p2,'0.6.0',prefs,c.id)
  assert.equal((await merge(b,br,p2)).characters[0].disposition,'update')
  assert.equal((await merge(b,br,p1)).characters[0].disposition,'keep-local')
  const local=listCharacters(b,c.id)[0];saveCharacter(b,c.id,{...characterInput(local),currentHP:3},identity(local))
  saveCharacter(a,c.id,{...characterInput(newer),currentHP:5},identity(newer))
  const p3=join(dir,'3.jdccmp');await createBackup(a,ar,p3,'0.6.0',prefs,c.id)
  const result=await merge(b,br,p3)
  assert.equal(result.characters[0].disposition,'conflict');assert.equal(result.characters[0].hasConflict,true)
  const active=listCharacters(b,c.id)[0];assert.equal(active.currentHP,3);assert.equal(active.hasRevisionConflict,true)
  assert.equal(b.prepare('SELECT count(*) AS n FROM revisions WHERE record_id=?').get(root.id)?.n,4)
  assert.throws(()=>saveCharacter(b,c.id,{...characterInput(active),currentHP:2},identity(active)),/changed/)
}))
it('full backup preserves characters belonging to campaigns in Trash',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Trashed',description:''}), pc=saveCharacter(a,c.id,draft('Hero'))
  changeCampaignStatus(a,c.id,'delete','active')
  const path=join(dir,'trash.jdcbak');await createBackup(a,ar,path,'0.6.0',prefs)
  const p=await previewRestore(b,br,path);assert.equal(p.characters[0].id,pc.id)
  await restoreBackup(b,br,path,p.token,'0.6.0',prefs,false)
  assert.equal(listCampaigns(b)[0].status,'deleted')
  assert.equal(b.prepare('SELECT count(*) AS n FROM records WHERE record_id=?').get(pc.id)?.n,1)
}))
it('rejects stale restore previews when local character revisions change',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Adventure',description:''});saveCharacter(a,c.id,draft('Hero'))
  const path=join(dir,'stale.jdccmp');await createBackup(a,ar,path,'0.6.0',prefs,c.id);await merge(b,br,path)
  const p=await previewCampaignImport(b,br,path), local=listCharacters(b,c.id)[0]
  saveCharacter(b,c.id,{...characterInput(local),currentHP:2},identity(local))
  await assert.rejects(restoreBackup(b,br,path,p.token,'0.6.0',prefs,false,undefined,'jdccmp'),/changed/)
  assert.equal(listCharacters(b,c.id)[0].currentHP,2)
}))

it('preserves legacy revision bytes when adding sheet settings and round-trips both formats in full backup',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Mixed history',description:''}), old=saveCharacter(a,c.id,draft('Hero'))
  const original=a.prepare('SELECT envelope_json,revision_hash FROM revisions WHERE revision_id=?').get(old.revisionId)
  const sheet=emptyCharacterSheet();sheet.proficiencyOverride=3;sheet.skills.perception.proficiency='expertise';sheet.initiativeOverride=0
  const updated=saveCharacter(a,c.id,{...characterInput(old),sheet,abilityScores:{...old.abilityScores,wis:14}},identity(old))
  assert.deepEqual(a.prepare('SELECT envelope_json,revision_hash FROM revisions WHERE revision_id=?').get(old.revisionId),original)
  assert.equal(JSON.parse(String(original?.envelope_json)).content.data.format,'character-v1')
  const v2=a.prepare('SELECT envelope_json FROM revisions WHERE revision_id=?').get(updated.revisionId)
  assert.equal(JSON.parse(String(v2?.envelope_json)).content.data.format,'character-v2')
  assert.throws(()=>saveCharacter(a,c.id,draft('Hero'),identity(updated)),/silently removed/)
  const path=join(dir,'sheets.jdcbak');await createBackup(a,ar,path,'0.6.0',prefs)
  const p=await previewRestore(b,br,path);await restoreBackup(b,br,path,p.token,'0.6.0',prefs,false)
  assert.deepEqual(listCharacters(b,c.id),[updated])
  assert.deepEqual(b.prepare('SELECT envelope_json,revision_hash FROM revisions WHERE revision_id=?').get(old.revisionId),original)
  assert.equal(deriveCharacterSheet(listCharacters(b,c.id)[0]).passivePerception.value,18)
}))
it('copies sheet settings through campaign archives without coupling the original and new characters',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Original sheet',description:''}),sheet=emptyCharacterSheet()
  sheet.proficiencyOverride=4;sheet.saves.dex.proficiency='proficient';sheet.skills.stealth.override=-2
  const original=saveCharacter(a,c.id,{...draft('Guide','npc'),sheet})
  const path=join(dir,'sheets.jdccmp');await createBackup(a,ar,path,'0.6.0',prefs,c.id)
  await merge(b,br,path)
  const result=await merge(b,br,path,'Copied sheet'), copied=result.library.find(x=>x.name==='Copied sheet')!
  const copy=listCharacters(b,copied.id)[0]
  assert.notEqual(copy.id,original.id);assert.deepEqual(copy.sheet,original.sheet)
  const changed=characterInput(copy);changed.sheet!.skills.stealth.override=0
  saveCharacter(b,copied.id,changed,identity(copy))
  assert.equal(listCharacters(b,c.id)[0].sheet!.skills.stealth.override,-2)
  assert.equal(listCharacters(b,copied.id)[0].sheet!.skills.stealth.override,0)
}))

it('round-trips inventory with prior revisions, coins and independent campaign copies',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Inventory history',description:''}),old=saveCharacter(a,c.id,draft('Hero'))
  const previous=a.prepare('SELECT envelope_json,revision_hash FROM revisions WHERE revision_id=?').get(old.revisionId)
  const inventory=emptyInventory();inventory.coins.gp=125;inventory.size='Medium'
  inventory.items=[{...newInventoryItem('weapon-1','weapon'),name:'Custom sword',weight:3,equipped:true}]
  const updated=saveCharacter(a,c.id,{...characterInput(old),inventory},identity(old))
  assert.deepEqual(a.prepare('SELECT envelope_json,revision_hash FROM revisions WHERE revision_id=?').get(old.revisionId),previous)
  assert.throws(()=>saveCharacter(a,c.id,draft('Hero'),identity(updated)),/inventory cannot be silently removed/)
  const backup=join(dir,'inventory.jdcbak');await createBackup(a,ar,backup,'0.6.0',prefs)
  const p=await previewRestore(b,br,backup);await restoreBackup(b,br,backup,p.token,'0.6.0',prefs,false)
  assert.deepEqual(listCharacters(b,c.id),[updated])
  const path=join(dir,'inventory.jdccmp');await createBackup(a,ar,path,'0.6.0',prefs,c.id)
  const result=await merge(b,br,path,'Copied inventory'),copied=result.library.find(x=>x.name==='Copied inventory')!
  const copy=listCharacters(b,copied.id)[0];assert.deepEqual(copy.inventory,updated.inventory)
  const changed=characterInput(copy);changed.inventory!.coins.gp=3
  saveCharacter(b,copied.id,changed,identity(copy))
  assert.equal(listCharacters(b,c.id)[0].inventory!.coins.gp,125)
  assert.equal(listCharacters(b,copied.id)[0].inventory!.coins.gp,3)
}))

it('preserves earlier character revisions and restores spellcasting resources through backup and campaign copy',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Spellcasting history',description:''}),inventory=emptyInventory(),old=saveCharacter(a,c.id,{...draft('Caster'),inventory})
  const previous=a.prepare('SELECT envelope_json,revision_hash FROM revisions WHERE revision_id=?').get(old.revisionId)
  const spellcasting=emptySpellcasting()
  spellcasting.profiles=[{...newCastingProfile('wizard'),ability:'int'}]
  spellcasting.spells=[{...newAssignedSpell('web','wizard'),name:'Web',level:2,concentration:true,status:'prepared'}]
  spellcasting.slots[1]={max:2,used:0}
  const updated=saveCharacter(a,c.id,{...characterInput(old),spellcasting},identity(old))
  const cast=saveCharacter(a,c.id,{...characterInput(updated),spellcasting:castSpell(updated.spellcasting!,'web',{mode:'slot',level:2})},identity(updated))
  assert.equal(cast.spellcasting!.slots[1].used,1)
  assert.deepEqual(a.prepare('SELECT envelope_json,revision_hash FROM revisions WHERE revision_id=?').get(old.revisionId),previous)
  assert.throws(()=>saveCharacter(a,c.id,{...characterInput(old)},identity(cast)),/spellcasting cannot be silently removed/)
  assert.throws(()=>saveCharacter(a,c.id,characterInput(cast),identity(updated)),/changed/)
  const backup=join(dir,'spellcasting.jdcbak');await createBackup(a,ar,backup,'0.6.0',prefs)
  const p=await previewRestore(b,br,backup);await restoreBackup(b,br,backup,p.token,'0.6.0',prefs,false)
  assert.deepEqual(listCharacters(b,c.id),[cast])
  const path=join(dir,'spellcasting.jdccmp');await createBackup(a,ar,path,'0.6.0',prefs,c.id)
  const result=await merge(b,br,path,'Copied spellcasting'),copied=result.library.find(x=>x.name==='Copied spellcasting')!
  const copy=listCharacters(b,copied.id)[0]
  assert.deepEqual(copy.spellcasting,cast.spellcasting)
  const changed=characterInput(copy);changed.spellcasting!.concentration=null;changed.spellcasting!.slots[1].used=0
  saveCharacter(b,copied.id,changed,identity(copy))
  assert.equal(listCharacters(b,c.id)[0].spellcasting!.slots[1].used,1)
  assert.deepEqual(listCharacters(b,c.id)[0].spellcasting!.concentration,{spellId:'web',level:2})
}))

it('preserves feature resources, source data and earlier revisions in full backup and independent campaign copies',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Feature history',description:''}),spellcasting=emptySpellcasting()
  spellcasting.slots[0]={max:2,used:1}
  const old=saveCharacter(a,c.id,{...draft('Hero'),spellcasting})
  const previous=a.prepare('SELECT envelope_json,revision_hash FROM revisions WHERE revision_id=?').get(old.revisionId)
  const features=emptyFeatures(),component={...newAbility(),name:'Focus',usage:{max:3,recovery:'long-rest' as const}}
  features.design.components=[component]
  features.pools=[{...newFeaturePool('focus'),max:5,short:1}]
  features.assignments=[{...newFeatureAssignment(component),poolId:'focus',poolCost:2,short:1}]
  const used=useFeature(useFeature(features,component.id),component.id)
  const updated=saveCharacter(a,c.id,{...characterInput(old),features:used},identity(old))
  assert.equal(updated.features!.pools[0].used,4)
  assert.deepEqual(a.prepare('SELECT envelope_json,revision_hash FROM revisions WHERE revision_id=?').get(old.revisionId),previous)
  assert.throws(()=>saveCharacter(a,c.id,characterInput(old),identity(updated)),/features cannot be silently removed/)
  const rested=saveCharacter(a,c.id,{...characterInput(updated),features:recoverFeatureResources(used,'short'),spellcasting:restoreSpellResources(updated.spellcasting!,'short')},identity(updated))
  assert.equal(rested.features!.pools[0].used,3)
  assert.equal(rested.features!.assignments[0].used,1)
  assert.equal(rested.spellcasting!.slots[0].used,1)
  const backup=join(dir,'features.jdcbak');await createBackup(a,ar,backup,'0.6.0',prefs)
  const preview=await previewRestore(b,br,backup);await restoreBackup(b,br,backup,preview.token,'0.6.0',prefs,false)
  assert.deepEqual(listCharacters(b,c.id),[rested])
  const archive=join(dir,'features.jdccmp');await createBackup(a,ar,archive,'0.6.0',prefs,c.id)
  const result=await merge(b,br,archive,'Copied features'),copied=result.library.find(x=>x.name==='Copied features')!
  const copy=listCharacters(b,copied.id)[0]
  assert.deepEqual(copy.features,rested.features)
  const changed=characterInput(copy);changed.features!.pools[0].used=0
  saveCharacter(b,copied.id,changed,identity(copy))
  assert.equal(listCharacters(b,c.id)[0].features!.pools[0].used,3)
  assert.equal(listCharacters(b,copied.id)[0].features!.pools[0].used,0)
}))
