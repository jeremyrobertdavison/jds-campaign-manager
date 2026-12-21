// SPDX-License-Identifier: AGPL-3.0-only
import type { CharacterInput, CharacterAbility } from './character'
import { characterProficiency, characterD20Formula } from './characterSheet'
import { validateInventorySource, type InventorySource } from './characterInventory'
import { parseDice } from './dice'

export const spellAbilities=['str','dex','con','int','wis','cha'] as const
export const spellStatuses=['known','prepared','always-prepared','unprepared'] as const
export type SpellStatus=typeof spellStatuses[number]
export interface CastingProfile {
  id:string; name:string; ability:CharacterAbility|null; attackOverride:number|null; dcOverride:number|null
  unpreparedRituals:boolean
}
export interface SpellResource { max:number; used:number }
export interface LimitedSpellResource extends SpellResource { recovery:'short'|'long'|'manual' }
export interface AssignedSpell {
  id:string; grantId:string|null; profileId:string; name:string; level:number|null; status:SpellStatus
  description:string; source:InventorySource; ritual:boolean|null; concentration:boolean|null
  attack:boolean|null; damageFormula:string; damageType:string; healingFormula:string
  atWill:boolean; limited:LimitedSpellResource|null
}
export interface SpellcastingState {
  profiles:CastingProfile[]; spells:AssignedSpell[]; slots:SpellResource[]
  pact:SpellResource & {level:number}; concentration:{spellId:string;level:number}|null
}
export function emptySpellcasting():SpellcastingState{
  return {profiles:[],spells:[],slots:Array.from({length:9},()=>({max:0,used:0})),pact:{level:1,max:0,used:0},concentration:null}
}
export function newCastingProfile(id:string):CastingProfile{
  return {id,name:'Spellcasting',ability:null,attackOverride:null,dcOverride:null,unpreparedRituals:false}
}
export function newAssignedSpell(id:string,profileId:string):AssignedSpell{
  return {id,grantId:null,profileId,name:'New Spell',level:null,status:'known',description:'',
    source:{kind:'custom',id:'',revisionId:'',label:'Custom spell',attribution:'',fields:{}},
    ritual:null,concentration:null,attack:null,damageFormula:'',damageType:'',healingFormula:'',atWill:false,limited:null}
}
function exact(v:unknown,keys:readonly string[]):Record<string,unknown>{
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.prototype.hasOwnProperty.call(v,k)))throw new Error('Invalid spellcasting data.')
  return v as Record<string,unknown>
}
function txt(v:unknown,max:number,required=false):string{
  if(typeof v!=='string'||v.length>max||/[\u0000\ud800-\udfff]/u.test(v)||(required&&!v.trim()))throw new Error('Invalid spellcasting text.')
  return v
}
function id(v:unknown):string{
  const s=txt(v,100,true);if(!/^[a-zA-Z0-9_-]+$/.test(s))throw new Error('Invalid spellcasting identity.');return s
}
function integer(v:unknown,min:number,max:number):number{
  if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw new Error('Invalid spellcasting number.');return v
}
function nullable(v:unknown,min:number,max:number):number|null{return v===null?null:integer(v,min,max)}
function bool(v:unknown):boolean{if(typeof v!=='boolean')throw new Error('Invalid spellcasting flag.');return v}
function tri(v:unknown):boolean|null{return v===null?null:bool(v)}
function choose<T extends string>(v:unknown,values:readonly T[]):T{
  if(typeof v!=='string'||!values.includes(v as T))throw new Error('Invalid spellcasting option.');return v as T
}
function dice(v:unknown):string{
  const s=txt(v,160).trim();if(s)parseDice(s);return s
}
function resource(v:Record<string,unknown>):SpellResource{
  const max=integer(v.max,0,9999);return {max,used:integer(v.used,0,max)}
}
function profile(v:unknown):CastingProfile{
  const p=exact(v,['id','name','ability','attackOverride','dcOverride','unpreparedRituals'])
  return {id:id(p.id),name:txt(p.name,120,true).trim(),ability:p.ability===null?null:choose(p.ability,spellAbilities),
    attackOverride:nullable(p.attackOverride,-1000,1000),dcOverride:nullable(p.dcOverride,0,1000),unpreparedRituals:bool(p.unpreparedRituals)}
}
export function validateAssignedSpell(v:unknown):AssignedSpell{
  const s=exact(v,['id','grantId','profileId','name','level','status','description','source','ritual','concentration','attack','damageFormula','damageType','healingFormula','atWill','limited'])
  const limited=s.limited===null?null:exact(s.limited,['max','used','recovery'])
  return {id:id(s.id),grantId:s.grantId===null?null:txt(s.grantId,200,true),profileId:id(s.profileId),name:txt(s.name,120,true).trim(),
    level:nullable(s.level,0,9),status:choose(s.status,spellStatuses),description:txt(s.description,100000),source:validateInventorySource(s.source),
    ritual:tri(s.ritual),concentration:tri(s.concentration),attack:tri(s.attack),damageFormula:dice(s.damageFormula),damageType:txt(s.damageType,120),
    healingFormula:dice(s.healingFormula),atWill:bool(s.atWill),limited:limited?{...resource(limited),recovery:choose(limited.recovery,['short','long','manual'] as const)}:null}
}
export function validateSpellcasting(v:unknown):SpellcastingState{
  const s=exact(v,['profiles','spells','slots','pact','concentration'])
  if(!Array.isArray(s.profiles)||s.profiles.length>40||!Array.isArray(s.spells)||s.spells.length>500||!Array.isArray(s.slots)||s.slots.length!==9)throw new Error('Invalid spellcasting collection.')
  const profiles=s.profiles.map(profile),spells=s.spells.map(validateAssignedSpell)
  const ids=new Set(profiles.map(p=>p.id)),grants=spells.map(x=>x.grantId).filter(x=>x!==null)
  if(ids.size!==profiles.length||new Set(spells.map(x=>x.id)).size!==spells.length||new Set(grants).size!==grants.length||spells.some(x=>!ids.has(x.profileId)))throw new Error('Duplicate or missing spellcasting identity.')
  if(JSON.stringify(spells).length>2000000)throw new Error('Spell snapshot collection exceeds the supported size.')
  const pact=exact(s.pact,['level','max','used'])
  const c=s.concentration===null?null:exact(s.concentration,['spellId','level'])
  const concentration=c?{spellId:id(c.spellId),level:integer(c.level,0,9)}:null
  if(concentration&&!spells.some(x=>x.id===concentration.spellId&&x.concentration===true&&x.level!==null&&x.level<=concentration.level&&(x.level!==0||concentration.level===0)))throw new Error('Concentration spell is unavailable or invalid.')
  return {profiles,spells,slots:s.slots.map(x=>resource(exact(x,['max','used']))),pact:{...resource(pact),level:integer(pact.level,1,5)},concentration}
}
export function spellcastingBonuses(record:CharacterInput,p:CastingProfile){
  const score=p.ability===null?null:record.abilityScores[p.ability],pb=characterProficiency(record)
  const base=score===null||pb===null?null:Math.floor((score-10)/2)+pb
  return {attack:p.attackOverride??base,dc:p.dcOverride??(base===null?null:8+base)}
}
export function spellAttackFormula(record:CharacterInput,p:CastingProfile,s:AssignedSpell):string|null{
  return s.attack===true?characterD20Formula(spellcastingBonuses(record,p).attack):null
}
export type CastChoice={mode:'slot';level:number}|{mode:'pact'|'ritual'|'cantrip'|'at-will'|'limited'}
export interface CastOption {key:string;label:string;choice:CastChoice}
export function castOptions(state:SpellcastingState,spell:AssignedSpell):CastOption[]{
  const p=state.profiles.find(x=>x.id===spell.profileId),level=spell.level
  if(!p||level===null)return []
  const available=spell.status!=='unprepared', options:CastOption[]=[]
  if(available&&level===0)options.push({key:'cantrip',label:'Cantrip (no slot)',choice:{mode:'cantrip'}})
  if(available&&level>0){
    state.slots.forEach((slot,i)=>{if(i+1>=level&&slot.used<slot.max)options.push({key:'slot-'+(i+1),label:'Level '+(i+1)+' slot',choice:{mode:'slot',level:i+1}})})
    if(state.pact.level>=level&&state.pact.used<state.pact.max)options.push({key:'pact',label:'Pact Magic (level '+state.pact.level+')',choice:{mode:'pact'}})
    if(spell.atWill)options.push({key:'at-will',label:'At will (no slot)',choice:{mode:'at-will'}})
    if(spell.limited&&spell.limited.used<spell.limited.max)options.push({key:'limited',label:'Limited free use',choice:{mode:'limited'}})
  }
  if(level>0&&spell.ritual===true&&(available||p.unpreparedRituals))options.push({key:'ritual',label:'Ritual (no slot)',choice:{mode:'ritual'}})
  return options
}
/** No mutations, no automatic damage rolls, no hidden slot expenditure. */
export function castSpell(raw:SpellcastingState,spellId:string,choice:CastChoice,replaceConcentration=false):SpellcastingState{
  const state=validateSpellcasting(raw),spell=state.spells.find(s=>s.id===spellId)
  if(!spell||!castOptions(state,spell).some(o=>o.choice.mode===choice.mode&&(o.choice.mode!=='slot'||(choice.mode==='slot'&&o.choice.level===choice.level))))throw new Error('This casting option is unavailable.')
  if(spell.concentration===null)throw new Error('Specify whether the spell requires concentration before casting.')
  if(spell.concentration&&state.concentration&&!replaceConcentration)throw new Error('Confirm replacing the existing concentration spell.')
  const castLevel=choice.mode==='slot'?choice.level:choice.mode==='pact'?state.pact.level:spell.level!
  if(choice.mode==='slot')state.slots[choice.level-1].used++
  if(choice.mode==='pact')state.pact.used++
  if(choice.mode==='limited'&&spell.limited)spell.limited.used++
  if(spell.concentration)state.concentration={spellId:spell.id,level:castLevel}
  return state
}
export function restoreSpellResources(raw:SpellcastingState,rest:'short'|'long'):SpellcastingState{
  if(rest!=='short'&&rest!=='long')throw new Error('Invalid rest.')
  const state=validateSpellcasting(raw)
  if(rest==='long')state.slots.forEach(x=>{x.used=0})
  state.pact.used=0
  for(const s of state.spells)if(s.limited&&(s.limited.recovery==='short'||(rest==='long'&&s.limited.recovery==='long')))s.limited.used=0
  return state
}
