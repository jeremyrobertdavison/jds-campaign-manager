// SPDX-License-Identifier: AGPL-3.0-only
import { abilityKeys, copyCreatureComponent, creatureDamageTypes, validateCreatureComponent, validateCreatureDesign, validateRollValue, type CreatureActivity, type CreatureComponent, type CreatureDesign, type DamagePart, type TargetDetails } from './creatureDesign'

export const abilityTransferType = 'application/x-jdcm-creature-component+json'
const newId=()=>globalThis.crypto.randomUUID()

function damageParts(text:string):DamagePart[] {
 const result:DamagePart[]=[]
 const pattern=new RegExp('\\b(\\d+)\\s*(?:\\(([^()]+)\\)\\s*)?('+creatureDamageTypes.join('|')+')\\s+damage\\b','gi')
 for(const m of text.matchAll(pattern)){
  const type=creatureDamageTypes.find(t=>t.toLowerCase()===m[3].toLowerCase())!
  try {result.push({type,roll:validateRollValue(m[2]?{kind:'dice',formula:m[2].trim()}:{kind:'fixed',value:Number(m[1])})})} catch { /* leave unsupported formulas in source text */ }
 }
 return result
}
function targetDetails(text:string):TargetDetails|undefined {
 const target:TargetDetails={}
 const reach=text.match(/\breach\s+(\d+)\s*ft\b/i)
 const range=text.match(/\brange\s+(\d+)(?:\s*\/\s*(\d+))?\s*ft\b/i)
 if(reach)target.reach=Number(reach[1])
 if(range){target.range=Number(range[1]);if(range[2])target.longRange=Number(range[2])}
 return Object.keys(target).length?target:undefined
}
/** Extract only explicit, recognizable rolls. Original rules remain intact and review is still required. */
export function prepareLibraryAbility(raw:CreatureComponent, allocate:()=>string=newId):CreatureComponent {
 const c=validateCreatureComponent(raw)
 if(c.review!=='manual'||c.activities.length)return c
 const text=c.description.replace(/\s+/g,' ').replace(/−/g,'-')
 const activities:CreatureActivity[]=[]
 const attack=text.match(/\b(Melee or Ranged|Melee|Ranged)\s+(?:(Weapon|Spell)\s+Attack|Attack Roll)\s*:\s*([+-]\s*\d+)([^]*?)(?=\bHit\s*:|$)/i)
 if(attack){
  const after=text.slice((attack.index??0)+attack[0].length)
  const hit=after.match(/^Hit\s*:\s*([^]*?)(?=\.(?:\s|$)|$)/i)
  const mode=attack[1].toLowerCase()==='melee or ranged'?'melee-or-ranged':attack[1].toLowerCase()==='melee'?'melee':'ranged'
  const attackType=attack[2]?.toLowerCase()==='weapon'?'weapon':attack[2]?.toLowerCase()==='spell'?'spell':'other'
  const target=targetDetails(attack[4])
  activities.push({id:allocate(),kind:'attack',name:c.name,mode,attackType,bonus:Number(attack[3].replace(/\s/g,'')),...(target?{target}:{}),damage:damageParts(hit?.[1]??'')})
 }
 const save=text.match(/\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma|STR|DEX|CON|INT|WIS|CHA)\s+Saving Throw\s*:\s*DC\s*(\d+)\b/i)
 if(save){
  const ability=abilityKeys.find(k=>k===save[1].slice(0,3).toLowerCase())!
  const tail=text.slice((save.index??0)+save[0].length)
  const failure=tail.match(/\bFailure\s*:\s*([^]*?)(?=\b(?:Success|Failure or Success)\s*:|$)/i)
  const target=targetDetails(tail.split(/\bFailure\s*:/i)[0])
  activities.push({id:allocate(),kind:'save',name:c.name,ability,dc:Number(save[2]),onSuccess:/\bSuccess\s*:\s*Half damage\b/i.test(tail)?'half':/\bSuccess\s*:\s*No damage\b/i.test(tail)?'none':'other',...(target?{target}:{}),damage:damageParts(failure?.[1]??'')})
 }
 const recharge=text.match(/\bRecharge\s+([2-6])(?:\s*[-–—]\s*6)?\b/i)
 const uses=(c.name+' '+text).match(/\b(\d+)\s*\/\s*(Day|Short Rest|Long Rest|Turn|Round)\b/i)
 const recoveries={'day':'day','short rest':'short-rest','long rest':'long-rest','turn':'turn','round':'round'} as const
 const usage=uses?{max:Number(uses[1]),recovery:recoveries[uses[2].toLowerCase() as keyof typeof recoveries]}:undefined
 const cost=text.match(/\bCosts?\s+(\d+)\s+Actions?\b/i)
 const candidate={...c,activities,...(!c.recharge&&recharge?{recharge:{min:Number(recharge[1])}}:{}),...(!c.usage&&usage?{usage}:{}),...(c.activation==='legendary'&&cost?{cost:Number(cost[1])}:{})}
 try{return validateCreatureComponent(candidate)}catch{return c}
}
export function serializeAbility(component:CreatureComponent):string {
 return JSON.stringify(validateCreatureComponent(component))
}
export function deserializeAbility(payload:string):CreatureComponent {
 if(!payload||payload.length>500000)throw new Error('Invalid ability transfer.')
 return validateCreatureComponent(JSON.parse(payload))
}
export function addLibraryAbility(design:CreatureDesign,component:CreatureComponent,allocate:()=>string=newId):CreatureDesign {
 const independent=copyCreatureComponent(prepareLibraryAbility(component,allocate),allocate)
 return validateCreatureDesign({...design,components:[...design.components,independent]})
}
