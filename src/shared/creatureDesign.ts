// SPDX-License-Identifier: AGPL-3.0-only
import { parseDice } from './dice'

export const abilityKeys = ['str','dex','con','int','wis','cha'] as const
export type AbilityKey = typeof abilityKeys[number]
export const creatureActivations = ['passive','action','bonus','reaction','legendary','lair','regional','special'] as const
export type CreatureActivation = typeof creatureActivations[number]
export const creatureDamageTypes = ['Acid','Bludgeoning','Cold','Fire','Force','Lightning','Necrotic','Piercing','Poison','Psychic','Radiant','Slashing','Thunder'] as const
export type DamageType = typeof creatureDamageTypes[number]
export type RollValue = {kind:'dice';formula:string}|{kind:'fixed';value:number}
export interface DamagePart {type:DamageType;roll:RollValue}
export interface TargetDetails {reach?:number;range?:number;longRange?:number;area?:string;target?:string}
export type CreatureActivity =
  | {id:string;kind:'attack';name:string;mode:'melee'|'ranged'|'melee-or-ranged';attackType:'weapon'|'spell'|'other';bonus:number;target?:TargetDetails;damage:DamagePart[]}
  | {id:string;kind:'save';name:string;ability:AbilityKey;dc:number;onSuccess:'none'|'half'|'other';target?:TargetDetails;damage:DamagePart[]}
  | {id:string;kind:'damage';name:string;damage:DamagePart[]}
  | {id:string;kind:'healing';name:string;roll:RollValue;temporary:boolean}
  | {id:string;kind:'utility';name:string;roll?:RollValue}
  | {id:string;kind:'sequence';name:string;steps:{componentId:string;count:number}[]}
export interface ComponentOrigin {kind:'srd'|'homebrew'|'package'|'foundry'|'custom';recordId:string;name:string;attribution?:string;revisionId?:string}
export interface CreatureComponent {
  id:string;name:string;activation:CreatureActivation;cost:number;description:string;
  activities:CreatureActivity[];review:'structured'|'manual';
  usage?:{max:number;recovery:'turn'|'round'|'short-rest'|'long-rest'|'day'|'manual'};
  recharge?:{min:number};origin?:ComponentOrigin
}
export interface CreatureDesign {version:1;components:CreatureComponent[];sectionNotes?:{activation:CreatureActivation;text:string}[]}
export const legacyCreatureSections = {traits:'passive',actions:'action',bonusactions:'bonus',reactions:'reaction',legendaryactions:'legendary',lairactions:'lair',regionaleffects:'regional'} as const
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function object(raw:unknown,keys:readonly string[],label:string):Record<string,unknown>{if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!keys.includes(k)))throw new Error(`Invalid ${label}.`);return raw as Record<string,unknown>}
function string(raw:unknown,label:string,max:number,empty=false):string{if(typeof raw!=='string'||raw.length>max||(!empty&&!raw.trim())||/[\u0000\ud800-\udfff]/u.test(raw))throw new Error(`Invalid ${label}.`);return raw}
function id(raw:unknown):string{if(typeof raw!=='string'||!uuid.test(raw))throw new Error('Invalid creature component identity.');return raw.toLowerCase()}
function integer(raw:unknown,min:number,max:number,label:string):number{if(typeof raw!=='number'||!Number.isInteger(raw)||raw<min||raw>max)throw new Error(`Invalid ${label}: expected ${min}–${max}.`);return raw}
function choice<T extends string>(raw:unknown,choices:readonly T[],label:string):T{if(!choices.some(x=>x===raw))throw new Error(`Invalid ${label}.`);return raw as T}
function array<T>(raw:unknown,max:number,label:string,fn:(v:unknown)=>T,min=0):T[]{if(!Array.isArray(raw)||raw.length<min||raw.length>max)throw new Error(`Invalid ${label}.`);return raw.map(fn)}
function unique(ids:string[],label:string):void{if(new Set(ids).size!==ids.length)throw new Error(`Duplicate ${label}.`)}
export function validateRollValue(raw:unknown):RollValue{
 const r=object(raw,['kind','formula','value'],'roll');if(r.kind==='dice'&&r.value===undefined){const formula=string(r.formula,'dice formula',160);parseDice(formula);return {kind:'dice',formula}}if(r.kind==='fixed'&&r.formula===undefined)return {kind:'fixed',value:integer(r.value,0,1000000,'fixed roll')};throw new Error('Invalid roll kind.')
}
function damage(raw:unknown,min=0):DamagePart[]{return array(raw,12,'damage parts',v=>{const d=object(v,['type','roll'],'damage part');return {type:choice(d.type,creatureDamageTypes,'damage type'),roll:validateRollValue(d.roll)}},min)}
function target(raw:unknown):TargetDetails{
 const t=object(raw,['reach','range','longRange','area','target'],'activity target'),result:TargetDetails={}
 for(const k of ['reach','range','longRange'] as const)if(t[k]!==undefined)result[k]=integer(t[k],0,100000,'distance')
 for(const k of ['area','target'] as const)if(t[k]!==undefined)result[k]=string(t[k],k,500)
 if(result.longRange!==undefined&&(result.range===undefined||result.longRange<result.range))throw new Error('Long range must not be shorter than normal range.')
 return result
}
export function validateCreatureActivity(raw:unknown):CreatureActivity{
 const base=object(raw,['id','kind','name','mode','attackType','bonus','target','damage','ability','dc','onSuccess','roll','temporary','steps'],'creature activity')
 const core={id:id(base.id),name:string(base.name,'activity name',120)}
 const kind=choice(base.kind,['attack','save','damage','healing','utility','sequence'] as const,'activity kind')
 const fields={attack:['mode','attackType','bonus','target','damage'],save:['ability','dc','onSuccess','target','damage'],damage:['damage'],healing:['roll','temporary'],utility:['roll'],sequence:['steps']}[kind]
 object(raw,['id','kind','name',...fields],'activity fields')
 switch(kind){
 case 'attack':return {...core,kind,mode:choice(base.mode,['melee','ranged','melee-or-ranged'],'attack mode'),attackType:choice(base.attackType,['weapon','spell','other'],'attack type'),bonus:integer(base.bonus,-100,100,'attack bonus'),...(base.target===undefined?{}:{target:target(base.target)}),damage:damage(base.damage)}
 case 'save':return {...core,kind,ability:choice(base.ability,abilityKeys,'saving throw ability'),dc:integer(base.dc,0,100,'saving throw DC'),onSuccess:choice(base.onSuccess,['none','half','other'],'save outcome'),...(base.target===undefined?{}:{target:target(base.target)}),damage:damage(base.damage)}
 case 'damage':return {...core,kind,damage:damage(base.damage,1)}
 case 'healing':if(typeof base.temporary!=='boolean')throw new Error('Invalid healing type.');return {...core,kind,roll:validateRollValue(base.roll),temporary:base.temporary}
 case 'utility':return {...core,kind,...(base.roll===undefined?{}:{roll:validateRollValue(base.roll)})}
 case 'sequence':return {...core,kind,steps:array(base.steps,50,'sequence steps',s=>{const v=object(s,['componentId','count'],'sequence step');return {componentId:id(v.componentId),count:integer(v.count,1,100,'sequence count')}},1)}
 }
}
export function validateCreatureComponent(raw:unknown):CreatureComponent{
 const c=object(raw,['id','name','activation','cost','description','activities','review','usage','recharge','origin'],'creature component')
 const activation=choice(c.activation,creatureActivations,'activation'),cost=integer(c.cost,0,100,'activation cost')
 if((activation==='passive'||activation==='regional')&&cost!==0)throw new Error('Passive and regional effects cannot consume an action.')
 if(['action','bonus','reaction','legendary','lair'].includes(activation)&&cost<1)throw new Error('Active abilities require an activation cost.')
 const activities=array(c.activities,32,'activities',validateCreatureActivity);unique(activities.map(a=>a.id),'activity identity')
 const result:CreatureComponent={id:id(c.id),name:string(c.name,'component name',120),activation,cost,description:string(c.description,'component description',60000,true),activities,review:choice(c.review,['structured','manual'],'component review')}
 if(result.review==='structured'&&activation!=='passive'&&activation!=='regional'&&!activities.length)throw new Error('An active structured component requires at least one activity.')
 if(c.usage!==undefined){const u=object(c.usage,['max','recovery'],'limited uses');result.usage={max:integer(u.max,1,9999,'maximum uses'),recovery:choice(u.recovery,['turn','round','short-rest','long-rest','day','manual'],'usage recovery')}}
 if(c.recharge!==undefined){const r=object(c.recharge,['min'],'recharge');result.recharge={min:integer(r.min,2,6,'d6 recharge threshold')}}
 if(c.origin!==undefined){const o=object(c.origin,['kind','recordId','name','attribution','revisionId'],'component source');result.origin={kind:choice(o.kind,['srd','homebrew','package','foundry','custom'],'source kind'),recordId:string(o.recordId,'source identity',200),name:string(o.name,'source name',200),...(o.attribution===undefined?{}:{attribution:string(o.attribution,'source attribution',4000)}),...(o.revisionId===undefined?{}:{revisionId:string(o.revisionId,'source revision',200)})};if(result.origin.kind==='srd'&&!result.origin.attribution)throw new Error('SRD component attribution is required.')}
 return result
}
export function validateCreatureDesign(raw:unknown):CreatureDesign{
 const d=object(raw,['version','components','sectionNotes'],'creature design');if(d.version!==1)throw new Error('Unsupported creature design version.')
 const components=array(d.components,250,'creature components',validateCreatureComponent);unique(components.map(c=>c.id),'component identity');unique(components.flatMap(c=>c.activities.map(a=>a.id)),'activity identity')
 const ids=new Map(components.map(c=>[c.id,c]))
 for(const c of components)for(const a of c.activities)if(a.kind==='sequence')for(const step of a.steps){const member=ids.get(step.componentId);if(!member||member.id===c.id||member.activities.some(x=>x.kind==='sequence'))throw new Error('Sequence must refer to existing non-sequence components in this creature.')}
 const sectionNotes=d.sectionNotes===undefined?undefined:array(d.sectionNotes,50,'section notes',n=>{const v=object(n,['activation','text'],'section note');return {activation:choice(v.activation,creatureActivations,'section activation'),text:string(v.text,'section note text',60000)}})
 if(JSON.stringify({components,sectionNotes}).length>1000000)throw new Error('Creature design exceeds the storage limit.')
 return {version:1,components,...(sectionNotes===undefined?{}:{sectionNotes})}
}
/** Copy the entire graph; allocate fresh component and activity IDs and remap local sequence targets. */
export function cloneCreatureDesign(design:CreatureDesign,newId:()=>string=()=>globalThis.crypto.randomUUID()):CreatureDesign{
 const original=validateCreatureDesign(design),ids=new Map(original.components.map(c=>[c.id,newId()]))
 return validateCreatureDesign({...original,components:original.components.map(c=>({...c,id:ids.get(c.id)!,activities:c.activities.map(a=>({...a,id:newId(),...(a.kind==='sequence'?{steps:a.steps.map(s=>({...s,componentId:ids.get(s.componentId)!}))}:{})}))}))})
}
/** An isolated component copy cannot retain dangling links to a different creature. */
export function copyCreatureComponent(component:CreatureComponent,newId:()=>string=()=>globalThis.crypto.randomUUID()):CreatureComponent{
 const c=validateCreatureComponent(component);if(c.activities.some(a=>a.kind==='sequence'))throw new Error('Copy the sequence with its referenced components, or recreate its links.')
 return validateCreatureComponent({...c,id:newId(),activities:c.activities.map(a=>({...a,id:newId()}))})
}
export function rollAverage(roll:RollValue):number{return roll.kind==='fixed'?roll.value:parseDice(roll.formula).reduce((n,t)=>n+t.sign*('modifier' in t?t.modifier:t.count*(t.sides+1)/2),0)}
export function rollLabel(roll:RollValue):string{return roll.kind==='fixed'?String(roll.value):`${Math.floor(rollAverage(roll))} (${roll.formula})`}
const signed=(n:number)=>`${n<0?'-':'+'}${Math.abs(n)}`
const damageText=(parts:DamagePart[])=>parts.map(p=>`${rollLabel(p.roll)} ${p.type} damage`).join(' plus ')
const targetText=(t?:TargetDetails)=>t?[t.reach===undefined?'':`reach ${t.reach} ft.`,t.range===undefined?'':`range ${t.range}${t.longRange===undefined?'':`/${t.longRange}`} ft.`,t.area??'',t.target??''].filter(Boolean).join(', '):''
export function activityText(a:CreatureActivity):string{
 switch(a.kind){
 case 'attack':return `${a.mode==='melee'?'Melee':a.mode==='ranged'?'Ranged':'Melee or Ranged'} Attack Roll: ${signed(a.bonus)}${targetText(a.target)?`, ${targetText(a.target)}`:''}.${a.damage.length?` Hit: ${damageText(a.damage)}.`:''}`
 case 'save':return `${a.ability.toUpperCase()} Saving Throw: DC ${a.dc}${targetText(a.target)?`, ${targetText(a.target)}`:''}.${a.damage.length?` Failure: ${damageText(a.damage)}.`:''}${a.onSuccess==='half'?' Success: Half damage.':a.onSuccess==='none'?' Success: No damage.':''}`
 case 'damage':return damageText(a.damage)+'.'
 case 'healing':return `${rollLabel(a.roll)} ${a.temporary?'Temporary Hit Points':'Hit Points regained'}.`
 case 'utility':return a.roll?`Roll: ${rollLabel(a.roll)}.`:''
 case 'sequence':return a.steps.map(s=>`${s.count} × ${s.componentId}`).join(', ')
 }
}
export function componentText(c:CreatureComponent,design?:CreatureDesign):string{
 const mechanics=c.activities.map(a=>a.kind==='sequence'?a.steps.map(s=>`${s.count} × ${design?.components.find(x=>x.id===s.componentId)?.name??'Referenced component'}`).join(', '):activityText(a)).filter(Boolean)
 return [c.review==='manual'&&c.description.startsWith(`${c.name}.`)?'':`${c.name}.`,...mechanics,c.usage?`${c.usage.max} uses (${c.usage.recovery}).`:'',c.recharge?`Recharge ${c.recharge.min}–6.`:'',c.description].filter(Boolean).join(' ')
}
export function componentWarnings(design:CreatureDesign):string[]{return design.components.flatMap(c=>[...(c.review==='manual'?[`${c.name}: requires mechanical review before automated export.`]:[]),...(c.activities.some(a=>a.kind==='sequence')?[`${c.name}: verify sequence execution in the target system.`]:[]),...(c.activities.some(a=>a.kind==='save'&&a.onSuccess==='other')?[`${c.name}: success effect requires explicit handling.`]:[])])}
/** Explicit conversion of legacy prose. Preserve every section verbatim; do not invent rolls or silently automate ambiguous rules. */
export function upgradeLegacyCreature(fields:Readonly<Record<string,string>>,origin?:ComponentOrigin,newId:()=>string=()=>globalThis.crypto.randomUUID()):{fields:Record<string,string>;creatureDesign:CreatureDesign}{
 const remaining={...fields},components:CreatureComponent[]=[]
 for(const [key,activation] of Object.entries(legacyCreatureSections) as [keyof typeof legacyCreatureSections,CreatureActivation][]){
  const prose=remaining[key];delete remaining[key];if(!prose?.trim())continue
  for(const block of prose.split(/\n\s*\n/).filter(x=>x.trim())){const title=block.match(/^([^.!?\n]{1,119})\./)?.[1]??`${key} ${components.length+1}`;components.push({id:newId(),name:title.trim()||key,activation,cost:['passive','regional'].includes(activation)?0:1,description:block,activities:[],review:'manual',...(origin?{origin}:{})})}
 }
 return {fields:remaining,creatureDesign:validateCreatureDesign({version:1,components})}
}
const crs=['0','1/8','1/4','1/2',...Array.from({length:30},(_,i)=>String(i+1))]
const xp=[0,25,50,100,200,450,700,1100,1800,2300,2900,3900,5000,5900,7200,8400,10000,11500,13000,15000,18000,20000,22000,25000,33000,41000,50000,62000,75000,90000,105000,120000,135000,155000]
export function derivedCreatureStats(fields:Readonly<Record<string,string>>){
 const number=(key:string):number|undefined=>/^[+-]?\d+$/.test(fields[key]??'')?Number(fields[key]):undefined
 const cr=fields.challengeRating??'',index=crs.indexOf(cr),rating=Number(cr)
 const proficiency=number('proficiencyBonus')??(index<0?undefined:index<=7?2:Math.ceil(rating/4)+1)
 return {proficiency,xp:number('experiencePoints')??(index<0||index===0?undefined:xp[index]),abilities:Object.fromEntries(abilityKeys.map(k=>{const score=number(k);return [k,{score,modifier:score===undefined?undefined:Math.floor((score-10)/2),save:number(k+'Save')}] })),warnings:[...(index===0&&number('experiencePoints')===undefined?['CR 0 XP may be 0 or 10; assign explicitly.']:[]),...(cr&&index<0?['Custom CR: assign XP and proficiency explicitly.']:[])]}
}
