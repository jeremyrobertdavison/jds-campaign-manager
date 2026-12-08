// SPDX-License-Identifier: AGPL-3.0-only
import type { ContentInput } from './content'
import { validateMechanics, damageTypes } from './mechanics'
import type { WorkspaceEntry } from './srd/workspaces'
import { referenceClipboard } from './srd/quickReference'
export const foundryProfiles = { '12': '4.4.4', '13': '5.2.4', '14': '6.1.2' } as const
export type FoundryProfile=keyof typeof foundryProfiles
export interface FoundryItem {name:string;type:string;system:Record<string,unknown>;effects:never[];flags:Record<string,unknown>}
export interface FoundryConversion {item:FoundryItem;warnings:string[]}
export interface FoundryPreview {input:ContentInput;warnings:string[]}
export const supportedFoundry=(e:WorkspaceEntry):boolean=>['spell','feat','weapon','armor','gear','magic-item'].includes(e.kind)
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{}
const str=(v:unknown):string=>typeof v==='string'?v:''
const num=(v:unknown):number|undefined=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:undefined
const escapeHtml=(s:string):string=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;').replace(/@(?=[A-Za-z]+\[)/g,'＠').replace(/\[\[/g,'［［')
const html=(s:string):string=>`<p>${escapeHtml(s).replace(/\n/g,'<br>')}</p>`
const schools:Record<string,string>={Abjuration:'abj',Conjuration:'con',Divination:'div',Enchantment:'enc',Evocation:'evo',Illusion:'ill',Necromancy:'nec',Transmutation:'trs'}
const weaponTypes:Record<string,string>={'Simple Melee':'simpleM','Simple Ranged':'simpleR','Martial Melee':'martialM','Martial Ranged':'martialR'}
const armorTypes:Record<string,string>={Light:'light',Medium:'medium',Heavy:'heavy',Shield:'shield'}
const props:Record<string,string>={Ammunition:'amm',Finesse:'fin',Heavy:'hvy',Light:'lgt',Loading:'lod',Reach:'rch',Thrown:'thr','Two-Handed':'two',Versatile:'ver',Reload:'rel'}
const rarities:Record<string,string>={Common:'common',Uncommon:'uncommon',Rare:'rare','Very Rare':'veryRare',Legendary:'legendary',Artifact:'artifact'}
const reverse=(m:Record<string,string>,v:unknown):string=>Object.keys(m).find(k=>m[k]===v)??''
const category=(v:string):string=>v.replace(/\s*\([^)]*\)\s*$/,'').replace(/\s+(?:Weapons?|Armor)$/i,'').trim()
function damagePart(formula:string,type:string):Record<string,unknown>|undefined {const m=formula.match(/^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/i);if(!m||!damageTypes.some(t=>t.toLowerCase()===type.toLowerCase()))return undefined;return {number:Number(m[1]),denomination:Number(m[2]),bonus:m[3]?`${m[3]==='-'?'-':''}${m[4]}`:'',types:[type.toLowerCase()],custom:{enabled:false,formula:''},scaling:{mode:'',number:1,formula:''}}}
function timing(value:string):Record<string,unknown>|undefined {const m=value.match(/^(?:(\d+)\s+)?(Bonus Action|Reaction|Action|Minutes?|Hours?|Days?)\b/i);if(!m)return;const t=m[2].toLowerCase();return {type:t==='bonus action'?'bonus':t.replace(/s$/,''),value:Number(m[1]??1),condition:''}}
function distance(v:string):Record<string,unknown>|undefined {if(/^(Self|Touch|Sight|Unlimited)$/i.test(v))return {units:v.toLowerCase()};const m=v.match(/^([\d,]+)\s*(feet|foot|ft\.?|miles?)$/i);return m?{value:Number(m[1].replace(/,/g,'')),units:/mile/i.test(m[2])?'mi':'ft'}:undefined}
export function exportFoundry(e:WorkspaceEntry,profile:FoundryProfile,provenance=true):FoundryConversion {
 if(!Object.prototype.hasOwnProperty.call(foundryProfiles,profile)||!supportedFoundry(e))throw new Error('Unsupported Foundry export target or record type.')
 const f=e.fields,warnings=['Activities, active effects, advanced scaling and automation are not generated. Review the Item before use.'];let type:string=e.kind==='spell'?'spell':e.kind==='feat'?'feat':e.kind==='weapon'?'weapon':e.kind==='gear'?'loot':'equipment'
 const details=e.reference?Object.entries(f).filter(([,v])=>v).map(([k,v])=>`${k}: ${v}`).join('\n'):'';const system:Record<string,unknown>={description:{value:html([referenceClipboard(e),details].filter(Boolean).join('\n\n')),chat:''}}
 if(e.kind==='spell'){
  if(f.level!==undefined&&/^\d$/.test(f.level))system.level=Number(f.level);else warnings.push('Spell level missing; Foundry may apply its default.')
  if(schools[f.school])system.school=schools[f.school]
  const p:string[]=[];const comp=(f.components??'').split('(')[0];for(const [letter,key] of [['V','vocal'],['S','somatic'],['M','material']])if(new RegExp(`\\b${letter}\\b`,'i').test(comp))p.push(key)
  if(f.concentration==='Yes')p.push('concentration');if(f.ritual==='Yes')p.push('ritual');system.properties=p
  if(p.includes('material'))system.materials={value:f.components?.match(/\((.*)\)/)?.[1]??f.components??'',...( /^\d+(?:\.\d+)?(?:\s*GP)?$/i.test(f.materialCost??'')?{cost:parseFloat(f.materialCost)}:{})}
  const activation=timing(f.castingTime??'');if(activation)system.activation=activation
  const range=distance(f.range??'');if(range)system.range=range
  const d=(f.duration??'').replace(/^Concentration,?\s*/i,'').replace(/^up to\s*/i,'');const duration=d.match(/^(\d+)\s+(rounds?|minutes?|hours?|days?|years?)$/i);if(duration)system.duration={value:Number(duration[1]),units:duration[2].toLowerCase().replace(/s$/,'')};else if(/^instantaneous$/i.test(d))system.duration={units:'inst'}
  if(profile==='12')system.preparation={mode:'prepared',prepared:false};else {system.method='spell';system.prepared=0}
 }else if(e.kind==='feat'){
  system.type={value:'feat'};if(f.prerequisite&&f.prerequisite!=='None listed')system.requirements=f.prerequisite
 }else{
  if(e.kind==='magic-item'&&/^(potion|scroll)\b/i.test(f.category??'')){type='consumable';system.type={value:/scroll/i.test(f.category)?'scroll':'potion'}}
  const cost=(f.cost??'').match(/^([\d,]+(?:\.\d+)?)\s*(cp|sp|ep|gp|pp)$/i);if(cost)system.price={value:Number(cost[1].replace(/,/g,'')),denomination:cost[2].toLowerCase()}
  const weight=(f.weight??'').match(/^(\d+(?:\.\d+)?)(½)?\s*lb\.?$/i);if(weight)system.weight={value:Number(weight[1])+(weight[2]?0.5:0),units:'lb'}
  const r=Object.prototype.hasOwnProperty.call(rarities,f.rarity)?rarities[f.rarity]:undefined;if(r){if(profile==='14')system.rarities=[r];else system.rarity=r}else if(f.rarity&&f.rarity!=='Nonmagical')warnings.push('Grouped or variable rarity retained in description; choose a specific variant in Foundry.')
  if(type==='weapon'){
   const wt=Object.entries(weaponTypes).find(([k])=>k===category(f.category??''))?.[1];if(wt)system.type={value:wt}
   const damage=(f.damage??'').match(/^(.*?)\s+(Acid|Bludgeoning|Cold|Fire|Force|Lightning|Necrotic|Piercing|Poison|Psychic|Radiant|Slashing|Thunder)$/i);const base=damagePart(damage?.[1]??f.damage??'',f.damageType??damage?.[2]??'');if(base){const versatile=damagePart(f.versatileDamage??f.properties?.match(/Versatile \(([^)]+)\)/i)?.[1]??'',f.damageType??damage?.[2]??'');system.damage={base,...(versatile?{versatile}:{})}}
   if(f.mastery&&f.mastery!=='None')system.mastery=f.mastery.toLowerCase();const range=(f.range||f.properties||'').match(/(?:Range\s*)?(\d+)\s*\/\s*(\d+)/i);if(range)system.range={value:Number(range[1]),long:Number(range[2]),units:'ft'}
   system.properties=Object.entries(props).filter(([k])=>new RegExp(`\\b${k}\\b`,'i').test(f.properties??'')).map(([,v])=>v)
   if(f.bonus)system.magicalBonus=f.bonus
  }else if(e.kind==='armor'){
   const ac=(f.armorClass??'').match(/^\+?(\d+)/),at=Object.entries(armorTypes).find(([k])=>k===category(f.category??''))?.[1];if(at)system.type={value:at}
   if(ac)system.armor={value:Number(ac[1]),...(at==='medium'?{dex:2}:at==='heavy'?{dex:0}:{}),...(f.bonus?{magicalBonus:f.bonus}:{})}
   const strength=(f.strength??'').match(/\d+/);if(strength)system.strength=Number(strength[0]);if(/disadvantage/i.test(f.stealth??''))system.properties=['stealthDisadvantage']
  }else if(type==='equipment'){const known=['ring','rod','wand','wondrous'];system.type={value:known.find(v=>(f.category??'').toLowerCase().startsWith(v))??'wondrous'}}else if(type==='loot')system.type={value:'gear'}
  if(e.kind==='magic-item'||r||f.attunement==='Required'||Number(f.bonus))system.properties=[...new Set([...(Array.isArray(system.properties)?system.properties:[]),'mgc'])]
  if(type==='weapon'||type==='equipment'){if(f.attunement==='Required')system.attunement='required';if(f.attunementRequirements)warnings.push('Special attunement requirements remain in the description.')}else if(f.attunement==='Required')warnings.push('Attunement requirement retained in description.')
 }
 const flags:Record<string,unknown>=provenance?{jdcm:{profile,systemVersion:foundryProfiles[profile],source:e.source,id:e.id}}:{}
 return {item:{name:e.name,type,system,effects:[],flags},warnings}
}
// Import descriptions as inert plain text, never HTML, and never follow document links.
export function plainFoundryText(s:string):string {return s.replace(/<!--[^]*?-->/g,'').replace(/<(script|style)\b[^>]*>[^]*?<\/\1\s*>/gi,'').replace(/<br\s*\/?\s*>|<\/(?:p|div|li|tr|h[1-6])\s*>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g,(_,k:string)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ','#39':"'"}[k]??'')).trim()}
export function importFoundry(raw:unknown):FoundryPreview {
 const d=obj(raw),s=obj(d.system),type=str(d.type),name=str(d.name).trim()
 if(!['spell','feat','weapon','equipment','loot','consumable','tool','container','backpack'].includes(type)||!name||name.length>120||!d.system||Array.isArray(d.system)||typeof d.system!=='object'||'items' in d||'prototypeToken' in d||'pages' in d)throw new Error('Only supported standalone D&D5e Item JSON documents can be imported.')
 const stats=obj(d._stats);if(stats.systemId&&stats.systemId!=='dnd5e')throw new Error('This document is not from the D&D5e system.')
 const warnings=['Imports create independent homebrew. Activities, active effects, macros, flags, advancement and images are not imported. Review mechanical fields before use.']
 const kind=type==='spell'?'spell':type==='feat'?'feat':'item';const fields:Record<string,string>={};const put=(k:string,v:unknown)=>{if(typeof v==='string'&&v.trim())fields[k]=v}
 if(type==='spell'){
  const level=num(s.level);if(level!==undefined&&Number.isInteger(level)&&level<=9)put('level',String(level));put('school',reverse(schools,s.school));const p=Array.isArray(s.properties)?s.properties:[];const m=obj(s.materials);put('components',[p.includes('vocal')?'V':'',p.includes('somatic')?'S':'',p.includes('material')?`M${m.value?` (${str(m.value)})`:''}`:''].filter(Boolean).join(', '));if(Array.isArray(s.properties)){put('concentration',p.includes('concentration')?'Yes':'No');put('ritual',p.includes('ritual')?'Yes':'No');}if(num(m.cost)!==undefined)put('materialCost',`${m.cost} GP`)
  const a=obj(s.activation),r=obj(s.range),du=obj(s.duration);put('castingTime',[a.value,a.type==='bonus'?'Bonus Action':a.type].filter(Boolean).join(' '));put('range',[r.value,r.units].filter(v=>v!==undefined&&v!==null&&v!=='').join(' '));put('duration',[du.value,du.units==='inst'?'Instantaneous':du.units].filter(Boolean).join(' '))
 }else if(type==='feat'){put('prerequisite',s.requirements)}else{
  const t=str(obj(s.type).value),armor=reverse(armorTypes,t),rarity=reverse(rarities,Array.isArray(s.rarities)&&s.rarities.length===1?s.rarities[0]:s.rarity);fields.itemType=type==='weapon'?'weapon':armor?'armor':rarity||(Array.isArray(s.rarities)&&s.rarities.length>0)||type==='consumable'||(Array.isArray(s.properties)&&s.properties.includes('mgc'))?'magic-item':'gear'
  if(type==='weapon'){
   put('category',reverse(weaponTypes,t));const base=obj(obj(s.damage).base),damageType=Array.isArray(base.types)&&base.types.length===1?damageTypes.find(x=>x.toLowerCase()===String((base.types as unknown[])[0])):undefined
   if(damageType)put('damageType',damageType);if(num(base.number)!==undefined&&num(base.denomination)!==undefined&&!obj(base.custom).enabled)put('damage',`${base.number}d${base.denomination}${str(base.bonus)?(str(base.bonus).startsWith('-')?` - ${str(base.bonus).slice(1)}`:` + ${base.bonus}`):''}${damageType?` ${damageType}`:''}`)
   const mastery=str(s.mastery);if(['cleave','graze','nick','push','sap','slow','topple','vex'].includes(mastery))put('mastery',mastery[0].toUpperCase()+mastery.slice(1));if(Array.isArray(s.properties))put('properties',s.properties.map(v=>reverse(props,v)).filter(Boolean).join(', '));const range=obj(s.range);if(num(range.value)!==undefined&&num(range.long)!==undefined)put('range',`${range.value}/${range.long} ${str(range.units)||'ft'}`);const versatile=obj(obj(s.damage).versatile);if(num(versatile.number)!==undefined&&num(versatile.denomination)!==undefined&&!obj(versatile.custom).enabled)put('versatileDamage',`${versatile.number}d${versatile.denomination}`)
  }else if(armor){put('category',armor);const ac=num(obj(s.armor).value);if(ac!==undefined)put('armorClass',`${ac}${armor==='medium'?' + Dex modifier (max 2)':armor==='light'?' + Dex modifier':''}`);if(num(s.strength)!==undefined)put('strength',String(s.strength));if(Array.isArray(s.properties)&&s.properties.includes('stealthDisadvantage'))put('stealth','Disadvantage')}else put('category',t)
  if(rarity)put('rarity',rarity);else if(Array.isArray(s.rarities)&&s.rarities.length>1)put('rarity','Varies');if(s.attunement==='required'||s.attunement===1||s.attunement===2)put('attunement','Required');if(s.attunement==='')put('attunement','Not indicated');const bonus=type==='weapon'?s.magicalBonus:obj(s.armor).magicalBonus;if((typeof bonus==='string'||typeof bonus==='number')&&/^[+-]?\d+$/.test(String(bonus))&&Math.abs(Number(bonus))<=10)put('bonus',String(bonus));const price=obj(s.price),weight=obj(s.weight);if(num(price.value)!==undefined&&typeof price.denomination==='string')put('cost',`${price.value} ${price.denomination.toUpperCase()}`);if(num(weight.value)!==undefined)put('weight',`${weight.value} ${str(weight.units)||'lb'}.`)
 }
 const source=obj(s.source);const sourceText=[str(source.book),str(source.custom),str(source.page),str(source.license)].filter(Boolean).join(' · ');const description=[plainFoundryText(str(obj(s.description).value)),sourceText?`Foundry source: ${sourceText}`:''].filter(Boolean).join('\n\n');const input:ContentInput={name,kind,description,mechanics:validateMechanics(kind,{fields})};return {input,warnings}
}
