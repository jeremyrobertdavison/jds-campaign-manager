// SPDX-License-Identifier: AGPL-3.0-only
import { it, expect } from 'vitest'
import { applyAbilityEdit, changeActivation, newActivity, sequenceChoices } from '../../src/shared/abilityEditor'
import { componentText, type CreatureComponent, type CreatureDesign } from '../../src/shared/creatureDesign'
import { splitDiceText } from '../../src/shared/dice'
import { newCreatureDraft, creatureSaveInput, openCreatureDraft } from '../../src/shared/creatureWorkspace'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openStorage } from '../../src/main/storage/database'
import { saveContent } from '../../src/main/storage/content'
const ability=():CreatureComponent=>({id:crypto.randomUUID(),name:'Claw',activation:'action',cost:1,description:'',review:'structured',origin:{kind:'custom',recordId:'original',name:'Original'},activities:[{id:crypto.randomUUID(),name:'Claw',kind:'attack',mode:'melee',attackType:'weapon',bonus:9,damage:[{type:'Slashing',roll:{kind:'dice',formula:'2d6 + 5'}}]}]})
it('edits mechanical properties atomically, preserves identity and provenance, updates roll links',()=>{
 const original=ability(),design:CreatureDesign={version:1,components:[original]},before=JSON.stringify(design),edited=structuredClone(original)
 const attack=edited.activities[0];if(attack.kind!=='attack')throw Error('Expected attack')
 attack.bonus=12;attack.target={reach:15};attack.damage=[{type:'Fire',roll:{kind:'dice',formula:'3d8 + 4'}},{type:'Cold',roll:{kind:'fixed',value:5}}]
 edited.usage={max:2,recovery:'day'};edited.recharge={min:5};edited.origin=undefined
 const next=applyAbilityEdit(design,edited),c=next.components[0]
 expect(c.id).toBe(original.id);expect(c.origin).toEqual(original.origin);expect(c.activities).toEqual(edited.activities)
 expect(splitDiceText(componentText(c)).filter(x=>x.formula).map(x=>x.formula)).toEqual(['1d20 + 12','3d8 + 4'])
 expect(JSON.stringify(design)).toBe(before)
})
it('validates invalid rolls, action costs, ranges, and missing activities without modifying original',()=>{
 const c=ability(),design:CreatureDesign={version:1,components:[c]}
 expect(()=>applyAbilityEdit(design,{...c,cost:0})).toThrow()
 expect(()=>applyAbilityEdit(design,{...c,activities:[]})).toThrow()
 const a=c.activities[0];if(a.kind!=='attack')throw Error('Expected attack')
 expect(()=>applyAbilityEdit(design,{...c,activities:[{...a,target:{range:60,longRange:30}}]})).toThrow()
 expect(()=>applyAbilityEdit(design,{...c,activities:[{...a,damage:[{type:'Fire',roll:{kind:'dice',formula:'invalid'}}]}]})).toThrow()
 expect(changeActivation(c,'passive').cost).toBe(0)
 expect(changeActivation(changeActivation(c,'passive'),'reaction').cost).toBe(1)
})
it('supports all activity types and validates sequence dependencies',()=>{
 const c=ability(),b=ability(),design:CreatureDesign={version:1,components:[c,b]}
 const sequence=newActivity('sequence','Multiattack');if(sequence.kind!=='sequence')throw Error('Expected sequence')
 expect(sequenceChoices(design,c.id).map(x=>x.id)).toEqual([b.id])
 expect(()=>applyAbilityEdit(design,{...c,activities:[sequence]})).toThrow()
 const next=applyAbilityEdit(design,{...c,activities:[{...sequence,steps:[{componentId:b.id,count:2}]},...(['attack','save','damage','healing','utility'] as const).map(k=>newActivity(k,k))]})
 expect(next.components[0].activities.map(a=>a.kind)).toEqual(['sequence','attack','save','damage','healing','utility'])
 expect(()=>applyAbilityEdit(next,{...b,activities:[{...sequence,id:crypto.randomUUID(),steps:[{componentId:c.id,count:1}]}]})).toThrow()
})
it('persists edited mechanical activities in SQLite and reloads independently',async()=>{
 const root=mkdtempSync(join(tmpdir(),'jdcm-ability-edit-'));const {db}=await openStorage(root)
 try{
  const draft=newCreatureDraft(),c=ability();draft.mechanics.creatureDesign.components=[c]
  const first=saveContent(db,creatureSaveInput(draft,draft)),opened=openCreatureDraft(first)
  const changed={...c,name:'Flame Claw',activation:'bonus' as const,usage:{max:3,recovery:'long-rest' as const}}
  opened.mechanics.creatureDesign=applyAbilityEdit(opened.mechanics.creatureDesign,changed)
  const saved=saveContent(db,creatureSaveInput(opened,draft),{id:first.id,revisionId:first.revisionId})
  expect(openCreatureDraft(saved).mechanics.creatureDesign.components[0]).toEqual(changed)
  expect(first.mechanics?.creatureDesign?.components[0].name).toBe('Claw')
 }finally{db.close();rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:100})}
})
