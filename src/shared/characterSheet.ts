// SPDX-License-Identifier: AGPL-3.0-only
import type { CharacterAbility, CharacterInput } from './character'

const abilities = ['str','dex','con','int','wis','cha'] as const
export const characterSkills = {
  acrobatics:{name:'Acrobatics',ability:'dex'}, animalHandling:{name:'Animal Handling',ability:'wis'},
  arcana:{name:'Arcana',ability:'int'}, athletics:{name:'Athletics',ability:'str'},
  deception:{name:'Deception',ability:'cha'}, history:{name:'History',ability:'int'},
  insight:{name:'Insight',ability:'wis'}, intimidation:{name:'Intimidation',ability:'cha'},
  investigation:{name:'Investigation',ability:'int'}, medicine:{name:'Medicine',ability:'wis'},
  nature:{name:'Nature',ability:'int'}, perception:{name:'Perception',ability:'wis'},
  performance:{name:'Performance',ability:'cha'}, persuasion:{name:'Persuasion',ability:'cha'},
  religion:{name:'Religion',ability:'int'}, sleightOfHand:{name:'Sleight of Hand',ability:'dex'},
  stealth:{name:'Stealth',ability:'dex'}, survival:{name:'Survival',ability:'wis'}
} as const satisfies Record<string,{name:string;ability:CharacterAbility}>
export type CharacterSkill = keyof typeof characterSkills
export const skillKeys = Object.keys(characterSkills) as CharacterSkill[]
export type SaveProficiency = 'none' | 'proficient' | null
export type SkillProficiency = SaveProficiency | 'half' | 'expertise'
export interface CheckSettings<P> { proficiency:P; override:number|null }
export interface CharacterSheetSettings {
  proficiencyOverride:number|null
  initiativeOverride:number|null
  passivePerceptionOverride:number|null
  checks:Record<CharacterAbility,number|null>
  saves:Record<CharacterAbility,CheckSettings<SaveProficiency>>
  skills:Record<CharacterSkill,CheckSettings<SkillProficiency>>
}
function map<K extends string,V>(keys:readonly K[],value:(key:K)=>V):Record<K,V> {
  return Object.fromEntries(keys.map(k=>[k,value(k)])) as Record<K,V>
}
export function emptyCharacterSheet():CharacterSheetSettings {
  return {proficiencyOverride:null,initiativeOverride:null,passivePerceptionOverride:null,
    checks:map(abilities,()=>null),saves:map(abilities,()=>({proficiency:null,override:null})),
    skills:map(skillKeys,()=>({proficiency:null,override:null}))}
}
function exact(value:unknown,keys:readonly string[]):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||
    keys.some(k=>!Object.prototype.hasOwnProperty.call(value,k)))throw new Error('Invalid character sheet settings.')
  return value as Record<string,unknown>
}
function integer(value:unknown,min=-1000,max=1000):number|null{
  if(value===null)return null
  if(typeof value!=='number'||!Number.isSafeInteger(value)||value<min||value>max)throw new Error('Invalid character sheet modifier.')
  return value
}
function proficiency(value:unknown,allowExpertise:boolean):SkillProficiency{
  if(value===null||value==='none'||value==='proficient'||(allowExpertise&&(value==='half'||value==='expertise')))return value
  throw new Error('Invalid character sheet proficiency.')
}
export function validateCharacterSheet(value:unknown):CharacterSheetSettings{
  const v=exact(value,['proficiencyOverride','initiativeOverride','passivePerceptionOverride','checks','saves','skills'])
  const checks=exact(v.checks,abilities),saves=exact(v.saves,abilities),skills=exact(v.skills,skillKeys)
  return {proficiencyOverride:integer(v.proficiencyOverride,0,100),initiativeOverride:integer(v.initiativeOverride),
    passivePerceptionOverride:integer(v.passivePerceptionOverride),checks:map(abilities,k=>integer(checks[k])),
    saves:map(abilities,k=>{const e=exact(saves[k],['proficiency','override']);return {proficiency:proficiency(e.proficiency,false) as SaveProficiency,override:integer(e.override)}}),
    skills:map(skillKeys,k=>{const e=exact(skills[k],['proficiency','override']);return {proficiency:proficiency(e.proficiency,true),override:integer(e.override)}})}
}
export function characterProficiency(record:CharacterInput):number|null {
  const manual=record.sheet?.proficiencyOverride
  if(manual!==undefined&&manual!==null)return manual
  // NPC proficiency is not inferred from a class label or level; enter an explicit bonus.
  return record.kind==='character'&&record.level!==null?2+Math.floor((record.level-1)/4):null
}
function modifier(record:CharacterInput,ability:CharacterAbility):number|null{
  const score=record.abilityScores[ability]
  return score===null?null:Math.floor((score-10)/2)
}
export interface DerivedBonus {value:number|null; overridden:boolean}
function result(auto:number|null,manual:number|null):DerivedBonus{
  return {value:manual??auto,overridden:manual!==null}
}
function trained(base:number|null,pb:number|null,p:SkillProficiency):number|null{
  if(base===null||p===null)return null
  if(p==='none')return base
  if(pb===null)return null
  return base+(p==='half'?Math.floor(pb/2):p==='expertise'?2*pb:pb)
}
export function deriveCharacterSheet(record:CharacterInput){
  const sheet=record.sheet??emptyCharacterSheet(),pb=characterProficiency(record)
  const checks=map(abilities,a=>result(modifier(record,a),sheet.checks[a]))
  const saves=map(abilities,a=>result(trained(modifier(record,a),pb,sheet.saves[a].proficiency),sheet.saves[a].override))
  const skills=map(skillKeys,k=>result(trained(modifier(record,characterSkills[k].ability),pb,sheet.skills[k].proficiency),sheet.skills[k].override))
  const perception=skills.perception.value
  return {proficiency:result(pb,sheet.proficiencyOverride),initiative:result(modifier(record,'dex'),sheet.initiativeOverride),
    passivePerception:result(perception===null?null:10+perception,sheet.passivePerceptionOverride),checks,saves,skills}
}
/** Unknown bonuses cannot silently become a flat d20 roll. Zero is known. */
export function characterD20Formula(bonus:number|null):string|null{
  if(bonus===null)return null
  if(!Number.isSafeInteger(bonus)||Math.abs(bonus)>1000000)throw new Error('Invalid character roll bonus.')
  return bonus===0?'1d20':'1d20 '+(bonus<0?'- ':'+ ')+Math.abs(bonus)
}
