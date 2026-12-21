// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { it } from 'vitest'
import { newCharacterDraft, validateCharacter, duplicateCharacterDraft } from '../../src/shared/character'
import { characterProficiency, deriveCharacterSheet, emptyCharacterSheet, validateCharacterSheet, characterD20Formula, characterSkills } from '../../src/shared/characterSheet'
import { rollDice } from '../../src/shared/dice'

const base=()=>({...newCharacterDraft('character'),name:'Test Hero',level:5,
  abilityScores:{str:8,dex:16,con:12,int:null,wis:14,cha:10},sheet:emptyCharacterSheet()})
it('calculates PC proficiency at every level boundary and does not guess NPC proficiency',()=>{
  for(let level=1;level<=20;level++) assert.equal(characterProficiency({...base(),level}),level<=4?2:level<=8?3:level<=12?4:level<=16?5:6)
  assert.equal(characterProficiency({...base(),level:null}),null)
  assert.equal(characterProficiency({...base(),kind:'npc'}),null)
  const npc={...base(),kind:'npc' as const};npc.sheet.proficiencyOverride=4
  assert.equal(characterProficiency(npc),4)
  npc.sheet.proficiencyOverride=0;assert.equal(characterProficiency(npc),0)
})
it('maps all 18 skills to the appropriate ability, calculating half proficiency and expertise',()=>{
  const r=base()
  assert.equal(Object.keys(characterSkills).length,18)
  r.sheet.skills.stealth.proficiency='expertise'
  r.sheet.skills.athletics.proficiency='half'
  r.sheet.skills.perception.proficiency='proficient'
  r.sheet.skills.persuasion.proficiency='none'
  r.sheet.skills.arcana.proficiency='proficient'
  const d=deriveCharacterSheet(r)
  assert.equal(d.skills.stealth.value,9)
  assert.equal(d.skills.athletics.value,0)
  assert.equal(d.skills.perception.value,5);assert.equal(d.passivePerception.value,15)
  assert.equal(d.skills.persuasion.value,0);assert.equal(d.skills.arcana.value,null)
})
it('derives ability checks, saves and initiative without conflating overrides or unknown values',()=>{
  const r=base();r.sheet.saves.dex.proficiency='proficient';r.sheet.saves.str.proficiency='none'
  r.sheet.checks.dex=8
  const d=deriveCharacterSheet(r)
  assert.deepEqual(d.checks.dex,{value:8,overridden:true})
  assert.equal(d.saves.dex.value,6);assert.equal(d.initiative.value,3);assert.equal(d.saves.str.value,-1)
  assert.equal(d.saves.con.value,null);assert.equal(d.checks.int.value,null)
  assert.equal(d.passivePerception.value,null)
})
it('uses explicit total overrides including zero, even when base statistics are unknown',()=>{
  const r=base();r.sheet.proficiencyOverride=5;r.sheet.initiativeOverride=-2;r.sheet.passivePerceptionOverride=0
  r.sheet.saves.int.override=7;r.sheet.skills.arcana.override=0
  r.sheet.skills.perception.proficiency='proficient'
  const d=deriveCharacterSheet(r)
  assert.deepEqual(d.proficiency,{value:5,overridden:true})
  assert.deepEqual(d.initiative,{value:-2,overridden:true})
  assert.deepEqual(d.passivePerception,{value:0,overridden:true})
  assert.deepEqual(d.saves.int,{value:7,overridden:true})
  assert.deepEqual(d.skills.arcana,{value:0,overridden:true})
  assert.equal(d.skills.perception.value,7)
  r.sheet.passivePerceptionOverride=null;r.sheet.initiativeOverride=null
  assert.equal(deriveCharacterSheet(r).passivePerception.value,17);assert.equal(deriveCharacterSheet(r).initiative.value,3)
})
it('keeps unknown rolls disabled and generates valid labelled-roll formulas for signed and zero bonuses',()=>{
  assert.equal(characterD20Formula(null),null)
  assert.equal(characterD20Formula(0),'1d20')
  assert.equal(characterD20Formula(-3),'1d20 - 3')
  assert.equal(characterD20Formula(9),'1d20 + 9')
  for(const n of [0,-3,9]) assert.equal(rollDice(characterD20Formula(n)!,()=>10).total,10+n)
  assert.throws(()=>characterD20Formula(NaN));assert.throws(()=>characterD20Formula(1.5))
})
it('validates complete settings, rejects injected properties and invalid proficiency or overrides',()=>{
  const s=emptyCharacterSheet()
  assert.deepEqual(validateCharacterSheet(s),s)
  assert.throws(()=>validateCharacterSheet({...s,proficiencyOverride:-1}))
  assert.throws(()=>validateCharacterSheet({...s,initiativeOverride:1.5}))
  assert.throws(()=>validateCharacterSheet({...s,saves:{...s.saves,dex:{proficiency:'expertise',override:null}}}))
  assert.throws(()=>validateCharacterSheet({...s,skills:{...s.skills,stealth:{proficiency:'invalid',override:null}}}))
  assert.throws(()=>validateCharacterSheet({...s,checks:{...s.checks,foo:0}}))
  assert.throws(()=>validateCharacter({...base(),sheet:undefined}))
  assert.throws(()=>validateCharacter({...base(),sheet:{...s,extra:0}}))
})
it('keeps legacy inputs unchanged and deep-copies new settings independently',()=>{
  const old=newCharacterDraft('character')
  assert.deepEqual(validateCharacter(old),old);assert.equal(Object.hasOwn(old,'sheet'),false)
  const r=base();r.sheet.skills.stealth.proficiency='expertise'
  const copy=duplicateCharacterDraft(r);copy.sheet!.skills.stealth.override=0
  assert.equal(r.sheet.skills.stealth.override,null)
  assert.equal(copy.sheet!.skills.stealth.proficiency,'expertise')
})
