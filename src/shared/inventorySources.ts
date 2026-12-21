// SPDX-License-Identifier: AGPL-3.0-only
import { formattedSrdText, metadata } from './srd/catalog'
import type { WorkspaceEntry } from './srd/workspaces'
import { inventoryKinds, newInventoryItem, validateInventoryItem, type InventoryItem, type InventoryKind, type ArmorSettings } from './characterInventory'
import { parseDice } from './dice'

export function isInventoryEntry(e:WorkspaceEntry):boolean {
  return e.kind==='item'||inventoryKinds.some(k=>k===e.kind)
}
export function parseInventoryWeight(text:string):number|null{
  const s=text.trim().replace(/\u00a0/g,' ')
  const m=s.match(/^(?:(\d+(?:\.\d+)?)\s*(½|¼|¾)?|(½|¼|¾)|(\d+)\/(\d+))\s*(?:lb\.?|lbs\.?|pounds?)$/i)
  if(!m)return null
  const fractions:Record<string,number>={'½':.5,'¼':.25,'¾':.75}
  const value=m[5]?Number(m[4])/Number(m[5]):Number(m[1]??0)+(fractions[m[2]??m[3]??'']??0)
  return Number.isFinite(value)&&value>=0&&value<=100000?value:null
}
export function parseInventoryArmor(text:string):ArmorSettings|null{
  const s=text.trim().replace(/\u00a0/g,' ').replace(/\s+/g,' ')
  const shield=s.match(/^\+\s*(\d{1,2})$/)
  if(shield)return {mode:'shield',base:Number(shield[1]),dexCap:null}
  const fixed=s.match(/^(\d{1,2})$/)
  if(fixed)return {mode:'fixed',base:Number(fixed[1]),dexCap:null}
  const dex=s.match(/^(\d{1,2})\s*\+\s*Dex(?:terity)?(?:\s+modifier|\s+mod\.?)?(?:\s*\(max(?:imum)?\s*[:=]?\s*(\d{1,2})\))?$/i)
  if(dex)return {mode:'dex',base:Number(dex[1]),dexCap:dex[2]===undefined?null:Number(dex[2])}
  return null
}
function damageParts(text:string):{damage:string;damageType:string}{
  const m=text.trim().match(/^((?:\d+d\d+|\d+)(?:\s*[+-]\s*\d+)?)\s+([a-z]+)$/i)
  if(!m)return {damage:'',damageType:''}
  try{if(!/^\d+$/.test(m[1]))parseDice(m[1]);return {damage:m[1],damageType:m[2]}}catch{return {damage:'',damageType:''}}
}
/** Snapshot the selected reference or local revision, not a mutable cross-record link. */
export function inventoryItemFromEntry(entry:WorkspaceEntry,id:string):InventoryItem{
  if(!isInventoryEntry(entry))throw new Error('Choose equipment or an item.')
  const kind:InventoryKind=entry.kind==='item'?'gear':entry.kind as InventoryKind
  const item=newInventoryItem(id,kind),f=entry.fields
  if(entry.reference&&entry.source==='srd'){
    item.source={kind:'srd',id:entry.reference.id,revisionId:'',label:'SRD '+metadata.version+' · '+entry.name,
      attribution:metadata.attribution+' Source pages '+entry.reference.pageStart+'–'+entry.reference.pageEnd+'. Adapted into an inventory snapshot.',fields:{...f}}
    item.description=formattedSrdText(entry.reference)
  }else if(entry.content&&(entry.source==='homebrew'||entry.source==='package')){
    item.source={kind:entry.source,id:entry.content.id,revisionId:entry.content.revisionId,label:entry.name,
      attribution:(entry.content.packages??[]).map(p=>JSON.stringify(p)).join('\n'),fields:{...f}}
    item.description=entry.content.description
  }else throw new Error('Item source unavailable.')
  item.name=entry.name
  item.weight=parseInventoryWeight(f.weight??'')
  item.requiresAttunement=f.attunement==='Required'?true:f.rarity==='Nonmagical'||['weapon','armor','gear'].includes(kind)&&entry.source==='srd'?false:null
  if(kind==='weapon'&&item.weapon){
    const dmg=damageParts(f.damage??'')
    item.weapon={...item.weapon,...dmg,damageType:f.damageType||dmg.damageType,
      ability:/\branged\b/i.test(f.category??'')?'dex':/\bmelee\b/i.test(f.category??'')?'str':null,
      magicBonus:/^[+-]?\d+$/.test(f.bonus??'')?Number(f.bonus):0}
  }
  if(kind==='armor')item.armor=parseInventoryArmor(f.armorClass??'')
  return validateInventoryItem(item)
}
