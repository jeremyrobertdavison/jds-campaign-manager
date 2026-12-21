// SPDX-License-Identifier: AGPL-3.0-only
import { cloneCreatureDesign, validateCreatureDesign, type CreatureDesign, type CreatureComponent } from './creatureDesign'
import { abilityBundle, addAbilityBundle, type AbilityBundle } from './abilityTemplates'
import { rollDice } from './dice'

export const featureCategories=['feat','class','subclass','species','background','custom','creature'] as const
export type FeatureCategory=typeof featureCategories[number]
export type RecoveryRule='none'|'all'|number
export interface FeaturePool {id:string; name:string; max:number; used:number; short:RecoveryRule; long:RecoveryRule}
export interface FeatureAssignment {
  componentId:string; category:FeatureCategory; grantId:string|null; requiredLevel:number|null; prerequisite:string
  used:number; charged:boolean; poolId:string|null; poolCost:number
  short:RecoveryRule|null; long:RecoveryRule|null
}
export interface CharacterFeatures {design:CreatureDesign; assignments:FeatureAssignment[]; pools:FeaturePool[]}
export function emptyFeatures():CharacterFeatures{return {design:{version:1,components:[]},assignments:[],pools:[]}}
export function newFeatureAssignment(component:CreatureComponent,category:FeatureCategory='custom'):FeatureAssignment{
  return {componentId:component.id,category,grantId:null,requiredLevel:null,prerequisite:'',used:0,charged:true,poolId:null,poolCost:0,short:null,long:null}
}
export function newFeaturePool(id:string):FeaturePool{return {id,name:'Resource pool',max:1,used:0,short:'none',long:'all'}}
function exact(v:unknown,keys:readonly string[]):Record<string,unknown>{
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.prototype.hasOwnProperty.call(v,k)))throw new Error('Invalid character feature data.')
  return v as Record<string,unknown>
}
function txt(v:unknown,max:number,required=false):string{
  if(typeof v!=='string'||v.length>max||/[\u0000\ud800-\udfff]/u.test(v)||(required&&!v.trim()))throw new Error('Invalid feature text.')
  return v
}
function id(v:unknown):string{const s=txt(v,100,true);if(!/^[a-zA-Z0-9_-]+$/.test(s))throw new Error('Invalid feature identity.');return s}
function int(v:unknown,min:number,max:number):number{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw new Error('Invalid feature resource number.');return v}
function recovery(v:unknown):RecoveryRule{return v==='none'||v==='all'?v:int(v,1,9999)}
function optionalRecovery(v:unknown):RecoveryRule|null{return v===null?null:recovery(v)}
export function validateCharacterFeatures(v:unknown):CharacterFeatures{
  const f=exact(v,['design','assignments','pools']),design=validateCreatureDesign(f.design)
  if(design.sectionNotes!==undefined)throw new Error('Character features do not support creature section notes.')
  if(!Array.isArray(f.assignments)||f.assignments.length!==design.components.length||!Array.isArray(f.pools)||f.pools.length>100)throw new Error('Invalid feature collections.')
  const pools=f.pools.map(raw=>{const p=exact(raw,['id','name','max','used','short','long']),max=int(p.max,0,9999)
    return {id:id(p.id),name:txt(p.name,120,true).trim(),max,used:int(p.used,0,max),short:recovery(p.short),long:recovery(p.long)}})
  if(new Set(pools.map(p=>p.id)).size!==pools.length)throw new Error('Duplicate feature pool.')
  const components=new Map(design.components.map(c=>[c.id,c])),poolIds=new Set(pools.map(p=>p.id))
  const assignments=f.assignments.map(raw=>{
    const a=exact(raw,['componentId','category','grantId','requiredLevel','prerequisite','used','charged','poolId','poolCost','short','long'])
    const componentId=id(a.componentId),c=components.get(componentId)
    if(!c||!featureCategories.some(k=>k===a.category)||typeof a.charged!=='boolean')throw new Error('Invalid feature assignment.')
    const poolId=a.poolId===null?null:id(a.poolId),poolCost=int(a.poolCost,0,9999)
    if((poolId===null&&poolCost!==0)||(poolId!==null&&(!poolIds.has(poolId)||poolCost===0)))throw new Error('Invalid feature pool reference or cost.')
    const passive=c.activation==='passive'||c.activation==='regional'
    if(passive&&(poolId!==null||c.usage||c.recharge))throw new Error('Passive features cannot consume resources.')
    if(!c.recharge&&!a.charged)throw new Error('Only recharge features can be uncharged.')
    const short=optionalRecovery(a.short),long=optionalRecovery(a.long)
    if(!c.usage&&(short!==null||long!==null))throw new Error('Rest overrides require limited uses.')
    return {componentId,category:a.category as FeatureCategory,grantId:a.grantId===null?null:txt(a.grantId,200,true),
      requiredLevel:a.requiredLevel===null?null:int(a.requiredLevel,1,20),prerequisite:txt(a.prerequisite,2000),
      used:int(a.used,0,c.usage?.max??0),charged:a.charged,poolId,poolCost,short,long}
  })
  const grants=assignments.map(a=>a.grantId).filter(x=>x!==null)
  if(new Set(assignments.map(a=>a.componentId)).size!==assignments.length||new Set(grants).size!==grants.length)throw new Error('Duplicate feature identity or grant.')
  return {design,assignments,pools}
}
export function assignFeatureBundle(raw:CharacterFeatures,bundle:AbilityBundle,category:FeatureCategory='creature'):CharacterFeatures{
  const state=validateCharacterFeatures(raw),valid=abilityBundle(bundle.design,bundle.rootId)
  // Reference text is not an executable grant. Do not extract incidental monster-style rolls from entire class/origin references.
  const design=category==='creature'?addAbilityBundle(state.design,valid):validateCreatureDesign({...state.design,components:[...state.design.components,...cloneCreatureDesign(valid.design).components]})
  const added=design.components.slice(state.design.components.length)
  return validateCharacterFeatures({...state,design,assignments:[...state.assignments,...added.map(c=>newFeatureAssignment(c,category))]})
}
export function reconcileFeatureDesign(raw:CharacterFeatures,design:CreatureDesign,category:FeatureCategory='custom'):CharacterFeatures{
  const state=validateCharacterFeatures(raw),valid=validateCreatureDesign(design)
  const assignments=valid.components.map(c=>{
    const old=state.assignments.find(a=>a.componentId===c.id)
    if(!old)return newFeatureAssignment(c,category)
    const passive=c.activation==='passive'||c.activation==='regional'
    return {...old,used:Math.min(old.used,c.usage?.max??0),charged:c.recharge?old.charged:true,
      poolId:passive?null:old.poolId,poolCost:passive?0:old.poolCost,short:c.usage?old.short:null,long:c.usage?old.long:null}
  })
  return validateCharacterFeatures({...state,design:valid,assignments})
}
export function featureAvailability(state:CharacterFeatures,componentId:string):string|null{
  const c=state.design.components.find(c=>c.id===componentId),a=state.assignments.find(a=>a.componentId===componentId)
  if(!c||!a)return 'Feature unavailable.'
  if(c.activation==='passive'||c.activation==='regional')return 'Passive feature.'
  if(c.usage&&a.used>=c.usage.max)return 'No uses remaining.'
  if(c.recharge&&!a.charged)return 'Recharge required.'
  if(a.poolId){const p=state.pools.find(x=>x.id===a.poolId);if(!p||p.max-p.used<a.poolCost)return 'Insufficient shared resources.'}
  return null
}
export function useFeature(raw:CharacterFeatures,componentId:string):CharacterFeatures{
  const state=validateCharacterFeatures(raw),unavailable=featureAvailability(state,componentId)
  if(unavailable)throw new Error(unavailable)
  const c=state.design.components.find(c=>c.id===componentId)!,a=state.assignments.find(a=>a.componentId===componentId)!
  if(c.usage)a.used++
  if(c.recharge)a.charged=false
  if(a.poolId)state.pools.find(p=>p.id===a.poolId)!.used+=a.poolCost
  return state
}
export function recoverFeatureResources(raw:CharacterFeatures,period:'short'|'long'|'turn'|'round'|'day'):CharacterFeatures{
  if(!['short','long','turn','round','day'].includes(period))throw new Error('Invalid recovery period.')
  const state=validateCharacterFeatures(raw)
  const recover=(used:number,rule:RecoveryRule)=>rule==='all'?0:rule==='none'?used:Math.max(0,used-rule)
  for(const a of state.assignments){
    const c=state.design.components.find(c=>c.id===a.componentId)!
    if(c.usage){
      const standard=c.usage.recovery==='short-rest'&&(period==='short'||period==='long')||c.usage.recovery==='long-rest'&&period==='long'||c.usage.recovery===period
      const override=period==='short'?a.short:period==='long'?a.long:null
      a.used=recover(a.used,override??(standard?'all':'none'))
    }
  }
  if(period==='short'||period==='long')for(const p of state.pools)p.used=recover(p.used,p[period])
  return state
}
/** Caller displays the actual d6 result; recharge does not consume uses or shared pools. */
export function attemptFeatureRecharge(raw:CharacterFeatures,componentId:string,draw?:(sides:number)=>number){
  const state=validateCharacterFeatures(raw),c=state.design.components.find(c=>c.id===componentId),a=state.assignments.find(a=>a.componentId===componentId)
  if(!c?.recharge||!a||a.charged)throw new Error('No recharge roll needed.')
  const roll=rollDice('1d6',draw)
  a.charged=roll.total>=c.recharge.min
  return {state,roll:roll.total,recharged:a.charged}
}
