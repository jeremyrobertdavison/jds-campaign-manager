// SPDX-License-Identifier: AGPL-3.0-only
import { expect,it } from 'vitest'
import { abilityBundle, addAbilityBundle, deserializeBundle, serializeBundle, newAbility, templateInput, templateBundle, isAbilityTemplate } from '../../src/shared/abilityTemplates'
import { newActivity, applyAbilityEdit } from '../../src/shared/abilityEditor'
import { validateMechanics } from '../../src/shared/mechanics'
import { type CreatureDesign } from '../../src/shared/creatureDesign'
import { homebrewEntries } from '../../src/shared/srd/workspaces'
import { openStorage } from '../../src/main/storage/database'
import { saveContent, listContent } from '../../src/main/storage/content'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
it('creates a new independently editable ability without modifying the destination before apply',()=>{
 const c=newAbility(),base:CreatureDesign={version:1,components:[c]}
 const next=applyAbilityEdit(base,{...c,name:'Flame Strike',review:'structured',activities:[newActivity('attack','Flame Strike')]})
 expect(next.components[0].name).toBe('Flame Strike')
 expect(base.components[0].name).toBe('New Ability')
})
it('copies a sequence with its dependencies exactly once and remaps all identities',()=>{
 const claw={...newAbility(),name:'Claw',activities:[newActivity('attack','Claw')]}
 const seq=newActivity('sequence','Multiattack')
 if(seq.kind!=='sequence')throw Error('Expected sequence')
 const root={...newAbility(),name:'Multiattack',activities:[{...seq,steps:[{componentId:claw.id,count:2},{componentId:claw.id,count:1}]}]}
 const original:CreatureDesign={version:1,components:[claw,root]},before=JSON.stringify(original)
 const bundle=deserializeBundle(serializeBundle(abilityBundle(original,root.id)))
 const next=addAbilityBundle({version:1,components:[]},bundle)
 expect(next.components).toHaveLength(2)
 const a=next.components[0].activities[0]
 if(a.kind!=='sequence')throw Error('Expected sequence')
 expect(a.steps.map(s=>s.componentId)).toEqual([next.components[1].id,next.components[1].id])
 expect(next.components[1].id).not.toBe(claw.id)
 expect(JSON.stringify(original)).toBe(before)
})
it('saves reusable templates as revisioned portable records, excluded from creature reference results',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jdcm-template-'));const {db}=await openStorage(dir)
 try{
  const c={...newAbility(),name:'Flame Strike',activities:[newActivity('damage','Flame Strike')]}
  const input=templateInput(abilityBundle({version:1,components:[c]},c.id))
  expect(validateMechanics('creature',input.mechanics).fields.abilityTemplate).toBe('Yes')
  const saved=saveContent(db,input),loaded=listContent(db).find(r=>r.id===saved.id)!
  expect(isAbilityTemplate(loaded)).toBe(true)
  expect(homebrewEntries([loaded])).toHaveLength(0)
  const copy=addAbilityBundle({version:1,components:[]},templateBundle(loaded))
  expect(copy.components[0].name).toBe(c.name)
  expect(copy.components[0].id).not.toBe(loaded.mechanics!.creatureDesign!.components[0].id)
  const edited=templateBundle(loaded);edited.design.components[0].name='New Flame'
  saveContent(db,templateInput(edited),{id:loaded.id,revisionId:loaded.revisionId})
  expect(copy.components[0].name).toBe('Flame Strike')
 }finally{db.close();rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})}
})
