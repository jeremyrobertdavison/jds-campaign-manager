// SPDX-License-Identifier: AGPL-3.0-only
import type { CharacterInput } from './character'
import { characterProficiency, characterD20Formula } from './characterSheet'
import { parseDice } from './dice'

export const inventoryKinds=['weapon','armor','gear','magic-item'] as const
export type InventoryKind=typeof inventoryKinds[number]
export const coinKinds=['cp','sp','ep','gp','pp'] as const
export type CoinKind=typeof coinKinds[number]
export const inventorySizes=['Tiny','Small','Medium','Large','Huge','Gargantuan'] as const
export type InventorySize=typeof inventorySizes[number]
export interface InventorySource {
  kind:'srd'|'homebrew'|'package'|'custom'; id:string; revisionId:string; label:string; attribution:string
  fields:Record<string,string>
}
export interface WeaponSettings {
  ability:'str'|'dex'|null; proficient:boolean|null; damage:string; damageType:string
  magicBonus:number; attackOverride:number|null; damageBonusOverride:number|null
}
export interface ArmorSettings { mode:'fixed'|'dex'|'shield'; base:number; dexCap:number|null }
export interface InventoryItem {
  id:string; grantId:string|null; name:string; kind:InventoryKind; description:string; source:InventorySource
  quantity:number; weight:number|null; equipped:boolean; requiresAttunement:boolean|null; attuned:boolean
  weapon:WeaponSettings|null; armor:ArmorSettings|null
}
export interface CharacterInventory {
  items:InventoryItem[]; coins:Record<CoinKind,number>; size:InventorySize|null
  capacityOverride:number|null; armorMode:'manual'|'standard'
}
export function emptyInventory():CharacterInventory{
  return {items:[],coins:{cp:0,sp:0,ep:0,gp:0,pp:0},size:null,capacityOverride:null,armorMode:'manual'}
}
export function newInventoryItem(id:string,kind:InventoryKind='gear'):InventoryItem{
  return {id,grantId:null,name:'New Item',kind,description:'',source:{kind:'custom',id:'',revisionId:'',label:'Custom item',attribution:'',fields:{}},
    quantity:1,weight:null,equipped:false,requiresAttunement:null,attuned:false,
    weapon:kind==='weapon'?{ability:null,proficient:null,damage:'',damageType:'',magicBonus:0,attackOverride:null,damageBonusOverride:null}:null,
    armor:null}
}
function exact(v:unknown,keys:readonly string[]):Record<string,unknown>{
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.prototype.hasOwnProperty.call(v,k)))throw new Error('Invalid inventory data.')
  return v as Record<string,unknown>
}
function txt(v:unknown,max:number,required=false):string{
  if(typeof v!=='string'||v.length>max||/[\u0000\ud800-\udfff]/u.test(v)||(required&&!v.trim()))throw new Error('Invalid inventory text.')
  return v
}
function num(v:unknown,min:number,max:number,integer=true):number{
  if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isSafeInteger(v)))throw new Error('Invalid inventory number.')
  return v
}
function nullable(v:unknown,min:number,max:number,integer=true):number|null{return v===null?null:num(v,min,max,integer)}
function bool(v:unknown):boolean{if(typeof v!=='boolean')throw new Error('Invalid inventory flag.');return v}
function nullableBool(v:unknown):boolean|null{return v===null?null:bool(v)}
function choose<T extends string>(v:unknown,values:readonly T[]):T{
  if(typeof v!=='string'||!values.includes(v as T))throw new Error('Invalid inventory option.')
  return v as T
}
export function validateInventorySource(v:unknown):InventorySource{
  const s=exact(v,['kind','id','revisionId','label','attribution','fields'])
  const kind=choose(s.kind,['srd','homebrew','package','custom'] as const)
  if(!s.fields||typeof s.fields!=='object'||Array.isArray(s.fields)||Object.keys(s.fields).length>80)throw new Error('Invalid inventory source fields.')
  const fields=Object.fromEntries(Object.entries(s.fields).map(([k,v])=>{if(!/^[a-zA-Z][a-zA-Z0-9_-]{0,79}$/.test(k)||['constructor','prototype','__proto__'].includes(k))throw new Error('Invalid source field.');return [k,txt(v,6000)]}))
  return {kind,id:txt(s.id,200,kind!=='custom'),revisionId:txt(s.revisionId,200,kind==='homebrew'||kind==='package'),
    label:txt(s.label,500,true),attribution:txt(s.attribution,10000),fields}
}
function weapon(v:unknown):WeaponSettings|null{
  if(v===null)return null
  const w=exact(v,['ability','proficient','damage','damageType','magicBonus','attackOverride','damageBonusOverride'])
  const damage=txt(w.damage,160)
  if(damage.trim()&&!/^\d{1,4}$/.test(damage.trim()))parseDice(damage)
  return {ability:w.ability===null?null:choose(w.ability,['str','dex'] as const),proficient:nullableBool(w.proficient),
    damage,damageType:txt(w.damageType,120),magicBonus:num(w.magicBonus,-10,10),attackOverride:nullable(w.attackOverride,-1000,1000),damageBonusOverride:nullable(w.damageBonusOverride,-1000,1000)}
}
function armor(v:unknown):ArmorSettings|null{
  if(v===null)return null
  const a=exact(v,['mode','base','dexCap']),mode=choose(a.mode,['fixed','dex','shield'] as const)
  const dexCap=nullable(a.dexCap,0,30)
  if(mode!=='dex'&&dexCap!==null)throw new Error('Dexterity cap applies only to Dexterity-based armor.')
  return {mode,base:num(a.base,0,99),dexCap}
}
export function validateInventoryItem(v:unknown):InventoryItem{
  const i=exact(v,['id','grantId','name','kind','description','source','quantity','weight','equipped','requiresAttunement','attuned','weapon','armor'])
  const id=txt(i.id,100,true),kind=choose(i.kind,inventoryKinds),w=weapon(i.weapon),a=armor(i.armor)
  if(!/^[a-zA-Z0-9_-]+$/.test(id)||((kind!=='weapon'&&kind!=='magic-item')&&w)||((kind!=='armor'&&kind!=='magic-item')&&a)||(w&&a))throw new Error('Invalid inventory item mechanics.')
  return {id,grantId:i.grantId===null?null:txt(i.grantId,200,true),name:txt(i.name,120,true).trim(),kind,description:txt(i.description,100000),
    source:validateInventorySource(i.source),quantity:num(i.quantity,1,100000),weight:nullable(i.weight,0,100000,false),equipped:bool(i.equipped),
    requiresAttunement:nullableBool(i.requiresAttunement),attuned:bool(i.attuned),weapon:w,armor:a}
}
export function validateInventory(v:unknown):CharacterInventory{
  const i=exact(v,['items','coins','size','capacityOverride','armorMode'])
  if(!Array.isArray(i.items)||i.items.length>500)throw new Error('Inventory supports up to 500 item stacks.')
  const items=i.items.map(validateInventoryItem)
  if(JSON.stringify(items).length>2000000)throw new Error('Inventory snapshot exceeds the supported size.')
  if(new Set(items.map(x=>x.id)).size!==items.length)throw new Error('Duplicate inventory identity.')
  const grants=items.map(x=>x.grantId).filter(x=>x!==null)
  if(new Set(grants).size!==grants.length)throw new Error('Duplicate inventory grant.')
  const coins=exact(i.coins,coinKinds)
  return {items,coins:Object.fromEntries(coinKinds.map(k=>[k,num(coins[k],0,100000000)])) as CharacterInventory['coins'],
    size:i.size===null?null:choose(i.size,inventorySizes),capacityOverride:nullable(i.capacityOverride,0,10000000,false),
    armorMode:choose(i.armorMode,['manual','standard'] as const)}
}
export function inventoryTotals(record:CharacterInput){
  const inventory=record.inventory??emptyInventory(),coinCount=Object.values(inventory.coins).reduce((a,b)=>a+b,0)
  const knownWeight=inventory.items.reduce((n,i)=>n+(i.weight??0)*i.quantity,0)+coinCount/50
  const unknownStacks=inventory.items.filter(i=>i.weight===null).length
  const strength=record.abilityScores.str, size=inventory.size
  const capacity=inventory.capacityOverride??(strength===null||size===null?null:strength*15*({Tiny:.5,Small:1,Medium:1,Large:2,Huge:4,Gargantuan:8}[size]))
  return {knownWeight,unknownStacks,capacity,coinCount,attuned:inventory.items.filter(i=>i.attuned).length,
    overweight:capacity!==null&&knownWeight>capacity}
}
export function equipmentArmorClass(record:CharacterInput):{value:number|null;reason:string}{
  if(record.armorClass!==null)return {value:record.armorClass,reason:'Manual AC override'}
  if(record.inventory?.armorMode!=='standard')return {value:null,reason:'Manual AC not entered'}
  const equipped=record.inventory.items.filter(i=>i.equipped)
  if(equipped.some(i=>(i.kind==='armor'&&!i.armor)||(i.kind==='magic-item'&&!i.armor&&/armor|shield/i.test(i.source.fields.category??''))))return {value:null,reason:'Equipped armor has unspecified mechanics'}
  if(equipped.some(i=>i.armor&&i.requiresAttunement===true&&!i.attuned))return {value:null,reason:'Equipped armor requires attunement'}
  const armors=equipped.filter(i=>i.armor&&i.armor.mode!=='shield'),shields=equipped.filter(i=>i.armor?.mode==='shield')
  if(armors.length>1||shields.length>1)return {value:null,reason:'Choose one armor and one shield'}
  const armor=armors[0]?.armor, dex=record.abilityScores.dex, mod=dex===null?null:Math.floor((dex-10)/2)
  const base=armor?.mode==='fixed'?armor.base:mod===null?null:(armor?.base??10)+(armor?.dexCap==null?mod:Math.min(mod,armor.dexCap))
  return {value:base===null?null:base+(shields[0]?.armor?.base??0),reason:base===null?'Dexterity is unknown':'Standard equipped armor calculation'}
}
export function weaponRolls(record:CharacterInput,item:InventoryItem){
  const w=item.weapon
  if(!w||!item.equipped||(item.requiresAttunement===true&&!item.attuned))return {attack:null,damage:null,flatDamage:null}
  const score=w.ability===null?null:record.abilityScores[w.ability],mod=score===null?null:Math.floor((score-10)/2),pb=characterProficiency(record)
  const attack=w.attackOverride??(mod===null||w.proficient===null||(w.proficient&&pb===null)?null:mod+w.magicBonus+(w.proficient?(pb??0):0))
  const damageBonus=w.damageBonusOverride??(mod===null?null:mod+w.magicBonus)
  const base=w.damage.trim()
  if(!base||damageBonus===null)return {attack:characterD20Formula(attack),damage:null,flatDamage:null}
  if(/^\d{1,4}$/.test(base))return {attack:characterD20Formula(attack),damage:null,flatDamage:Math.max(0,Number(base)+damageBonus)}
  const formula=base+(damageBonus===0?'':damageBonus<0?' - '+Math.abs(damageBonus):' + '+damageBonus)
  try{parseDice(formula);return {attack:characterD20Formula(attack),damage:formula,flatDamage:null}}
  catch{return {attack:characterD20Formula(attack),damage:null,flatDamage:null}}
}
