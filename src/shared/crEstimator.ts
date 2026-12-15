// SPDX-License-Identifier: AGPL-3.0-only
import { rollAverage, creatureDamageTypes, validateCreatureDesign, type CreatureComponent, type CreatureDesign } from './creatureDesign'

export const crLabels=['0','1/8','1/4','1/2',...Array.from({length:30},(_,i)=>String(i+1))]
export const crValue=(cr:string):number=>cr==='1/8'?0.125:cr==='1/4'?0.25:cr==='1/2'?0.5:Number(cr)
export interface CrOptions { legendaryBudget:number; reactionChance:number; areaTargets:number; includeLair:boolean }
export const defaultCrOptions:CrOptions={legendaryBudget:3,reactionChance:0.5,areaTargets:1,includeLair:false}
const finite=(n:number,min:number,max:number,fallback:number)=>Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback
export function crOptions(fields:Readonly<Record<string,string>>):CrOptions {
 const read=(k:string,fallback:number,min:number,max:number)=>fields[k]?.trim()?finite(Number(fields[k]),min,max,fallback):fallback
 return {legendaryBudget:Math.floor(read('crLegendaryBudget',3,0,10)),reactionChance:read('crReactionPercent',50,0,100)/100,areaTargets:Math.floor(read('crAreaTargets',1,1,10)),includeLair:fields.crIncludeLair==='Yes'}
}
type Effect={damage:number;healing:number;temporary:number;attackWeight:number;attackSum:number;saveWeight:number;saveSum:number}
const empty=():Effect=>({damage:0,healing:0,temporary:0,attackWeight:0,attackSum:0,saveWeight:0,saveSum:0})
function plus(a:Effect,b:Effect,n=1):Effect{return {damage:a.damage+b.damage*n,healing:a.healing+b.healing*n,temporary:Math.max(a.temporary,b.temporary*Math.min(1,n)),attackWeight:a.attackWeight+b.attackWeight*n,attackSum:a.attackSum+b.attackSum*n,saveWeight:a.saveWeight+b.saveWeight*n,saveSum:a.saveSum+b.saveSum*n}}
export interface CrUse {name:string;activation:string;uses:number;damage:number;healing:number}
export interface CombatProfile {dpr:number;healing:number;temporary:number;attackBonus?:number;saveDc?:number;attackWeight:number;saveWeight:number;roundDamage:number[];uses:CrUse[];warnings:string[];hasOffense:boolean}
const positive=(n:number)=>Math.max(0,n)
/** Expected resource budget, three rounds, greedy priority by modeled damage + half healing per slot.
 * No simulation of hit probabilities, saves, conditional triggers or targeting choices. */
export function combatProfile(raw:CreatureDesign,options:CrOptions=defaultCrOptions):CombatProfile {
 const design=validateCreatureDesign(raw),components=design.components,byId=new Map(components.map(c=>[c.id,c]))
 const warnings=new Set<string>(),effects=new Map<string,Effect>(),requirements=new Map<string,Map<string,number>>()
 const intrinsic=(c:CreatureComponent):Effect=>{
  let out=empty()
  for(const a of c.activities){
   if(a.kind==='attack'||a.kind==='save'||a.kind==='damage'){
    const targets=(a.kind!=='damage'&&a.target?.area)?options.areaTargets:1
    const damage=a.damage.reduce((n,p)=>n+positive(rollAverage(p.roll)),0)*targets
    const e=empty();e.damage=damage
    if(a.kind==='attack'){e.attackWeight=damage;e.attackSum=damage*a.bonus}
    if(a.kind==='save'){e.saveWeight=damage;e.saveSum=damage*a.dc;if(a.onSuccess==='other')warnings.add('Some save outcomes are unmodeled.')}
    out=plus(out,e)
   }else if(a.kind==='healing'){const e=empty();if(a.temporary)e.temporary=positive(rollAverage(a.roll));else e.healing=positive(rollAverage(a.roll));out=plus(out,e)}
   else if(a.kind==='utility')warnings.add('Utility, control and other non-damage effects are not priced.')
  }
  return out
 }
 for(const c of components){effects.set(c.id,intrinsic(c));requirements.set(c.id,new Map([[c.id,1]]))}
 for(const c of components){
  if(c.review==='manual')warnings.add(c.name+': mechanical review required; prose is not counted.')
  if(c.activities.filter(a=>a.kind==='attack'||a.kind==='save'||a.kind==='damage'||a.kind==='sequence').length>1)warnings.add(c.name+': activities are assumed cumulative, not alternate choices.')
  let e=effects.get(c.id)!
  const needs=requirements.get(c.id)!
  for(const a of c.activities)if(a.kind==='sequence')for(const step of a.steps){
   const member=byId.get(step.componentId)!
   e=plus(e,effects.get(member.id)!,step.count)
   needs.set(member.id,(needs.get(member.id)??0)+step.count)
  }
  effects.set(c.id,e)
  if(['passive','regional','special'].includes(c.activation)&&(e.damage||e.healing||e.temporary))warnings.add(c.name+': conditional or passive effects excluded from automatic scheduling.')
  if(c.recharge)warnings.add('Recharge uses expected d6 availability, not a guaranteed sequence.')
  if(c.usage&&(c.usage.recovery==='turn'||c.usage.recovery==='round'))warnings.add('Turn/round recovery is approximated as once per modeled round.')
 }
 if(design.sectionNotes?.length)warnings.add('Section rules and prose notes may change action budgets or combat effects.')
 if(components.some(c=>c.activation==='reaction'))warnings.add('Reaction trigger frequency is an assumption.')
 if(components.some(c=>c.activation==='legendary'))warnings.add('Legendary budget is configurable; verify the creature-specific action limit.')
 if(components.some(c=>c.activation==='lair'))warnings.add(options.includeLair?'Lair actions included once per modeled round.':'Lair actions excluded.')
 const remaining=new Map<string,number>(),recharge=new Map<string,number>()
 for(const c of components){remaining.set(c.id,c.usage?.max??Infinity);recharge.set(c.id,1)}
 let total=empty();const roundDamage:number[]=[],useMap=new Map<string,CrUse>()
 const eps=1e-8
 for(let round=0;round<3;round++){
  for(const c of components){
   if(c.usage&&['round','turn'].includes(c.usage.recovery))remaining.set(c.id,c.usage.max)
   if(round&&c.recharge){const previous=recharge.get(c.id)!;recharge.set(c.id,previous+(1-previous)*(7-c.recharge.min)/6)}
  }
  let current=empty()
  const pools:{activation:CreatureComponent['activation'];budget:number;maxCost:number}[]=[
   {activation:'action',budget:1,maxCost:1},{activation:'bonus',budget:1,maxCost:1},
   {activation:'reaction',budget:options.reactionChance,maxCost:1},{activation:'legendary',budget:options.legendaryBudget,maxCost:options.legendaryBudget},
   {activation:'lair',budget:options.includeLair?1:0,maxCost:1}]
  for(const pool of pools){
   let budget=pool.budget
   const candidates=components.filter(c=>c.activation===pool.activation&&c.cost>0&&c.cost<=pool.maxCost).sort((a,b)=>{
    const score=(c:CreatureComponent)=>{const e=effects.get(c.id)!;return (e.damage+0.5*(e.healing+e.temporary))/c.cost}
    return score(b)-score(a)
   })
   for(const c of candidates){
    if(budget<=eps)break
    const e=effects.get(c.id)!
    if(e.damage+e.healing+e.temporary<=0)continue
    let count=budget/c.cost
    if(pool.activation!=='legendary')count=Math.min(1,count)
    // Unrestricted legendary actions must fit a whole slot. Fractional remainder
    // is meaningful only when a previous choice consumed an expected fraction.
    if(pool.activation==='legendary'&&Math.abs(budget-Math.round(budget))<eps)count=Math.floor(count)
    const needs=requirements.get(c.id)!
    for(const [id,n] of needs){
     count=Math.min(count,remaining.get(id)!/n)
     if(byId.get(id)!.recharge)count=Math.min(count,recharge.get(id)!/n)
    }
    if(count<=eps)continue
    budget-=count*c.cost
    for(const [id,n] of needs){
     remaining.set(id,Math.max(0,remaining.get(id)!-count*n))
     if(byId.get(id)!.recharge)recharge.set(id,Math.max(0,recharge.get(id)!-count*n))
    }
    current=plus(current,e,count)
    const used=useMap.get(c.id)??{name:c.name,activation:c.activation,uses:0,damage:0,healing:0}
    used.uses+=count;used.damage+=e.damage*count;used.healing+=e.healing*count;useMap.set(c.id,used)
   }
  }
  roundDamage.push(current.damage);total=plus(total,current)
 }
 const hasOffense=total.damage>0||components.some(c=>c.review==='structured'&&c.activities.some(a=>a.kind==='healing'||a.kind==='utility'||a.kind==='damage'||a.kind==='attack'||a.kind==='save'))
 return {dpr:total.damage/3,healing:total.healing,temporary:total.temporary,attackBonus:total.attackWeight?total.attackSum/total.attackWeight:undefined,saveDc:total.saveWeight?total.saveSum/total.saveWeight:undefined,attackWeight:total.attackWeight,saveWeight:total.saveWeight,roundDamage,uses:[...useMap.values()],warnings:[...warnings],hasOffense}
}
const numberField=(f:Readonly<Record<string,string>>,key:string,min:number,max:number):number|undefined=>{
 const v=f[key];if(!v?.trim()||!/^\d+$/.test(v))return undefined
 const n=Number(v);return n>=min&&n<=max?n:undefined
}
export interface DefenseProfile {hp?:number;ac?:number;effectiveHp?:number;multiplier:number;warnings:string[]}
export function defenseProfile(fields:Readonly<Record<string,string>>,combat:CombatProfile):DefenseProfile {
 const hp=numberField(fields,'hitPoints',0,100000),ac=numberField(fields,'armorClass',0,99),warnings:string[]=[]
 const types=(key:string)=>creatureDamageTypes.filter(t=>new RegExp('\\b'+t+'\\b','i').test(fields[key]??''))
 const immune=types('immunities'),resist=types('resistances').filter(t=>!immune.includes(t)),vulnerable=types('vulnerabilities').filter(t=>!immune.includes(t)&&!resist.includes(t))
 // Original bounded heuristic: equal weight per recognized damage type.
 const multiplier=1/Math.max(0.5,1-immune.length/13-resist.length/26+vulnerable.length/13)
 if(['resistances','immunities','vulnerabilities'].some(k=>fields[k]?.trim()))warnings.push('Damage defenses use equal-weight recognized damage types (maximum 2× HP). Conditions and conditional defenses are not modeled.')
 if(fields.conditionImmunities?.trim())warnings.push('Condition immunities are not assigned a numeric CR adjustment.')
 if(combat.healing||combat.temporary)warnings.push('Scheduled healing assumes self-healing is usable; temporary HP do not stack.')
 if(hp===undefined||ac===undefined)warnings.push('Enter valid hit points and armor class to calculate defensive CR.')
 return {hp,ac,effectiveHp:hp===undefined?undefined:(hp+combat.healing+combat.temporary)*multiplier,multiplier,warnings}
}
export interface CrBenchmark {cr:string;hp:number;ac:number;dpr:number;attack:number;dc:number;defenseSamples:number;offenseSamples:number}
export interface CrEstimate {recommended?:string;offensive?:string;defensive?:string;combat:CombatProfile;defense:DefenseProfile;warnings:string[];offenseReference?:CrBenchmark;defenseReference?:CrBenchmark}
function nearest(value:number,refs:readonly CrBenchmark[],key:'hp'|'dpr'):number {
 let best=0,dist=Infinity
 refs.forEach((r,i)=>{const d=Math.abs(Math.log1p(value)-Math.log1p(r[key]));if(d<dist){best=i;dist=d}})
 return best
}
const adjusted=(i:number,change:number)=>Math.max(0,Math.min(crLabels.length-1,i+Math.trunc(change/2)))
export function estimateChallenge(fields:Readonly<Record<string,string>>,design:CreatureDesign,refs:readonly CrBenchmark[],options=crOptions(fields)):CrEstimate {
 if(refs.length!==crLabels.length||refs.some((r,i)=>r.cr!==crLabels[i]||[r.hp,r.ac,r.dpr,r.attack,r.dc].some(v=>!Number.isFinite(v)||v<0)))throw new Error('Invalid CR benchmark ladder.')
 const combat=combatProfile(design,options),defense=defenseProfile(fields,combat),warnings=[...combat.warnings,...defense.warnings]
 if(refs.reduce((n,r)=>n+r.offenseSamples,0)===0)warnings.push('No eligible SRD offense samples; offensive references use fallback heuristics.')
 let o:number|undefined,d:number|undefined,offenseReference:CrBenchmark|undefined,defenseReference:CrBenchmark|undefined
 if(combat.hasOffense){const base=nearest(combat.dpr,refs,'dpr');offenseReference=refs[base]
  const w=combat.attackWeight+combat.saveWeight
  const delta=w?((combat.attackBonus??0)-offenseReference.attack)*combat.attackWeight/w+((combat.saveDc??0)-offenseReference.dc)*combat.saveWeight/w:0
  o=adjusted(base,delta)
  if(offenseReference.offenseSamples===0)warnings.push('Offensive benchmark uses an interpolated, extrapolated or fallback reference, not a direct sample at this CR.')
  else if(offenseReference.offenseSamples<3)warnings.push('Offensive benchmark has fewer than three direct samples.')
 }else warnings.push('No modeled offensive or explicit non-damage activities; offensive CR is unavailable.')
 if(defense.effectiveHp!==undefined&&defense.ac!==undefined){const base=nearest(defense.effectiveHp,refs,'hp');defenseReference=refs[base];d=adjusted(base,defense.ac-defenseReference.ac)
  if(!defenseReference.defenseSamples)warnings.push('Defensive benchmark uses an interpolated, extrapolated or fallback reference.')
  else if(defenseReference.defenseSamples<3)warnings.push('Defensive benchmark has fewer than three direct samples.')
 }
 const recommended=o===undefined||d===undefined?undefined:crLabels.reduce((best,cr)=>Math.abs(crValue(cr)-(crValue(crLabels[o!])+crValue(crLabels[d!]))/2)<Math.abs(crValue(best)-(crValue(crLabels[o!])+crValue(crLabels[d!]))/2)?cr:best,crLabels[0])
 if(combat.dpr>refs[refs.length-1].dpr||((defense.effectiveHp??0)>refs[refs.length-1].hp))warnings.push('One or more statistics exceed the benchmark range; CR is capped at 30.')
 return {recommended,offensive:o===undefined?undefined:crLabels[o],defensive:d===undefined?undefined:crLabels[d],combat,defense,warnings,offenseReference,defenseReference}
}
/** Apply only CR, not an automatic rewrite of the creature. Explicit XP/PB overrides are retained. */
export function applyRecommendedCr(fields:Readonly<Record<string,string>>,cr:string):Record<string,string>{
 if(!crLabels.includes(cr))throw new Error('Invalid recommended CR.')
 return {...fields,challengeRating:cr}
}
