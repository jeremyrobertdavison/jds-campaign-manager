// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { it } from 'vitest'
import { newCharacterDraft, duplicateCharacterDraft, validateCharacter } from '../../src/shared/character'
import { emptySpellcasting, newCastingProfile, newAssignedSpell, validateSpellcasting, spellcastingBonuses, spellAttackFormula,
  castOptions, castSpell, restoreSpellResources } from '../../src/shared/characterSpellcasting'
import { spellFromEntry, parseSpellLevel } from '../../src/shared/spellSources'
import { referenceEntries, homebrewEntries } from '../../src/shared/srd/workspaces'
import type { ContentRecord } from '../../src/shared/content'
const fixture=()=>{
  const state=emptySpellcasting()
  state.profiles=[{...newCastingProfile('wizard'),name:'Wizard',ability:'int'},{...newCastingProfile('warlock'),name:'Warlock',ability:'cha'}]
  state.spells=[{...newAssignedSpell('bolt','wizard'),name:'Bolt',level:0,attack:true,concentration:false},
    {...newAssignedSpell('shield','wizard'),name:'Shield',level:1,concentration:false,ritual:false,status:'prepared'},
    {...newAssignedSpell('web','wizard'),name:'Web',level:2,concentration:true,status:'prepared'},
    {...newAssignedSpell('ritual','wizard'),name:'Ritual',level:1,ritual:true,concentration:false,status:'unprepared'},
    {...newAssignedSpell('hex','warlock'),name:'Hex',level:1,concentration:true},
    {...newAssignedSpell('gift','warlock'),name:'Gift',level:1,concentration:false,atWill:true,limited:{max:2,used:0,recovery:'long'}}]
  state.slots[0]={max:2,used:0};state.slots[1]={max:1,used:0};state.slots[2]={max:1,used:0}
  state.pact={max:2,used:0,level:2}
  return state
}
it('calculates multiple spellcasting profiles and explicit overrides without guessing missing ability scores',()=>{
  const state=fixture(),record={...newCharacterDraft('character'),level:5,abilityScores:{str:8,dex:10,con:12,int:18,wis:null,cha:14}}
  assert.deepEqual(spellcastingBonuses(record,state.profiles[0]),{attack:7,dc:15})
  assert.deepEqual(spellcastingBonuses(record,state.profiles[1]),{attack:5,dc:13})
  assert.deepEqual(spellcastingBonuses(record,{...state.profiles[0],ability:'wis'}),{attack:null,dc:null})
  assert.deepEqual(spellcastingBonuses(record,{...state.profiles[0],ability:null,attackOverride:0,dcOverride:19}),{attack:0,dc:19})
  assert.equal(spellAttackFormula(record,state.profiles[0],state.spells[0]),'1d20 + 7')
  assert.equal(spellAttackFormula(record,state.profiles[0],state.spells[1]),null)
})
it('spends only selected normal slots or Pact Magic slots and preserves the original draft',()=>{
  const s=fixture(),up=castSpell(s,'shield',{mode:'slot',level:3})
  assert.equal(up.slots[2].used,1);assert.equal(up.slots[0].used,0);assert.equal(s.slots[2].used,0)
  const pact=castSpell(up,'shield',{mode:'pact'})
  assert.equal(pact.pact.used,1);assert.deepEqual(pact.slots,up.slots)
  assert.throws(()=>castSpell(up,'shield',{mode:'slot',level:3}),/unavailable/)
  assert.throws(()=>castSpell(s,'web',{mode:'slot',level:1}),/unavailable/)
  assert.throws(()=>castSpell(s,'bolt',{mode:'slot',level:1}),/unavailable/)
  assert.deepEqual(castSpell(s,'bolt',{mode:'cantrip'}),s)
})
it('enforces spell availability, explicit ritual permission and free-use limits',()=>{
  const s=fixture()
  assert.equal(castOptions(s,s.spells[3]).length,0)
  assert.throws(()=>castSpell(s,'ritual',{mode:'ritual'}),/unavailable/)
  s.profiles[0].unpreparedRituals=true
  assert.deepEqual(castSpell(s,'ritual',{mode:'ritual'}),s)
  assert.throws(()=>castSpell(s,'ritual',{mode:'slot',level:1}),/unavailable/)
  assert.deepEqual(castSpell(s,'gift',{mode:'at-will'}),s)
  const a=castSpell(s,'gift',{mode:'limited'}),b=castSpell(a,'gift',{mode:'limited'})
  assert.equal(b.spells[5].limited?.used,2);assert.equal(s.spells[5].limited?.used,0)
  assert.throws(()=>castSpell(b,'gift',{mode:'limited'}),/unavailable/)
})
it('requires explicit concentration replacement before consuming resources',()=>{
  const s=fixture(),a=castSpell(s,'web',{mode:'slot',level:2})
  assert.deepEqual(a.concentration,{spellId:'web',level:2})
  assert.throws(()=>castSpell(a,'hex',{mode:'pact'}),/Confirm/)
  assert.equal(a.pact.used,0)
  const b=castSpell(a,'hex',{mode:'pact'},true)
  assert.deepEqual(b.concentration,{spellId:'hex',level:2});assert.equal(b.pact.used,1)
  assert.deepEqual(castSpell(b,'shield',{mode:'slot',level:1}).concentration,b.concentration)
  s.spells[0].concentration=null
  assert.throws(()=>castSpell(s,'bolt',{mode:'cantrip'}),/Specify/)
})
it('restores correct short and long rest resources without silently ending concentration',()=>{
  const s=fixture();s.slots[0].used=2;s.pact.used=2;s.spells[5].limited!.used=2
  s.spells[0].limited={max:1,used:1,recovery:'short'}
  s.spells[1].limited={max:1,used:1,recovery:'manual'}
  s.concentration={spellId:'web',level:2}
  const short=restoreSpellResources(s,'short')
  assert.equal(short.pact.used,0);assert.equal(short.slots[0].used,2);assert.equal(short.spells[0].limited?.used,0)
  assert.equal(short.spells[5].limited?.used,2);assert.equal(short.spells[1].limited?.used,1)
  const long=restoreSpellResources(short,'long')
  assert.equal(long.slots[0].used,0);assert.equal(long.spells[5].limited?.used,0);assert.equal(long.spells[1].limited?.used,1)
  assert.deepEqual(long.concentration,s.concentration)
})
it('rejects invalid resources, formulas, duplicate grants and missing profile or concentration references',()=>{
  const s=fixture()
  assert.deepEqual(validateSpellcasting(s),s)
  for(const bad of [{...s,profiles:[s.profiles[0],s.profiles[0]]},{...s,profiles:[]},
    {...s,spells:[s.spells[0],s.spells[0]]},{...s,spells:[{...s.spells[0],grantId:'grant'},{...s.spells[1],grantId:'grant'}]},
    {...s,pact:{max:1,used:2,level:2}},{...s,pact:{max:1,used:0,level:6}},
    {...s,slots:s.slots.slice(0,8)},{...s,concentration:{spellId:'missing',level:1}},
    {...s,spells:[{...s.spells[0],damageFormula:'eval()'}]}])assert.throws(()=>validateSpellcasting(bad))
})
it('snapshots actual SRD spells and local structured spells without mutating the catalog',()=>{
  const srd=referenceEntries.find(e=>e.kind==='spell'&&e.name.toLowerCase()==='fireball');assert.ok(srd)
  const fire=spellFromEntry(srd,'fire','wizard')
  assert.equal(fire.level,3);assert.equal(fire.concentration,false);assert.equal(fire.source.id,srd.id)
  assert.ok(fire.source.attribution);assert.ok(fire.description.length>0)
  fire.source.fields.level='changed';assert.notEqual(srd.fields.level,'changed')
  const local:ContentRecord={id:'local-spell',revisionId:'local-rev',name:'Moonbeam Gift',description:'Custom healing',kind:'spell',status:'active',createdAt:'2026-12-21',updatedAt:'2026-12-21',hasRevisionConflict:false,
    mechanics:{fields:{level:'1',healing:'2d8 + 3',concentration:'No',ritual:'No'}}}
  const spell=spellFromEntry(homebrewEntries([local])[0],'gift','wizard')
  assert.equal(spell.healingFormula,'2d8 + 3');assert.equal(spell.source.revisionId,'local-rev')
  spell.healingFormula='1d8';assert.equal(local.mechanics?.fields.healing,'2d8 + 3')
  for(const [input,value] of [['Cantrip',0],['3',3],['Level 3',3],['3rd level',3],['unknown',null]] as const)assert.equal(parseSpellLevel(input),value)
})
it('preserves old character inputs and independently duplicates spell resources and assignments',()=>{
  const old=newCharacterDraft('character');assert.deepEqual(validateCharacter(old),old)
  const original={...old,spellcasting:fixture()},copy=duplicateCharacterDraft(original)
  copy.spellcasting!.slots[0].used=1;copy.spellcasting!.spells[0].name='Changed'
  assert.equal(original.spellcasting.slots[0].used,0);assert.equal(original.spellcasting.spells[0].name,'Bolt')
})
