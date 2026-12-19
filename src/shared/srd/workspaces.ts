// SPDX-License-Identifier: AGPL-3.0-only
import { catalog, formattedSrdText, srdLabels, metadata } from './catalog'
import type { SrdKind, SrdRecord } from './types'
import type { ContentRecord, ContentInput, ContentKind } from '../content'
import { componentText, legacyCreatureSections, type CreatureComponent, type CreatureActivation, type ComponentOrigin } from '../creatureDesign'
import { mechanicalFields, validateMechanics, MAX_STRUCTURED_DESCRIPTION, itemTypes } from '../mechanics'

export type WorkspaceKind = SrdKind | 'item'
export type WorkspaceSource = 'srd' | 'homebrew' | 'package'
export interface WorkspaceEntry {
  id:string; name:string; kind:WorkspaceKind; source:WorkspaceSource
  fields:Readonly<Record<string,string>>; facets:Readonly<Record<string,readonly string[]>>
  searchText:string; reference?:SrdRecord; content?:ContentRecord
}
export interface WorkspaceFilter { key:string; label:string; values?:readonly string[] }
const unique=(values:string[]):string[]=>[...new Set(values.filter(Boolean))]
const words=(text:string):string[]=>text.split(/,\s*|\s+and\s+/).map(s=>s.trim()).filter(Boolean)
const matchWords=(text:string,options:readonly string[]):string[]=>options.filter(v=>new RegExp(`\\b${v}\\b`,'i').test(text))
const sizes=['Tiny','Small','Medium','Large','Huge','Gargantuan']
const types=['Aberration','Beast','Celestial','Construct','Dragon','Elemental','Fey','Fiend','Giant','Humanoid','Monstrosity','Ooze','Plant','Undead']
const rarities=['Common','Uncommon','Rare','Very Rare','Legendary','Artifact','Varies']
const abilities=['Strength','Dexterity','Constitution','Intelligence','Wisdom','Charisma']
const skills=['Acrobatics','Animal Handling','Arcana','Athletics','Deception','History','Insight','Intimidation','Investigation','Medicine','Nature','Perception','Performance','Persuasion','Religion','Sleight of Hand','Stealth','Survival']
const crOrder=['0','1/8','1/4','1/2',...Array.from({length:30},(_,i)=>String(i+1))]
const paragraph=(r:SrdRecord):string=>r.layout[0]?.type==='table'?'':r.layout[0]?.text??''
const line=(r:SrdRecord,label:string):string=>r.text.match(new RegExp(`^${label}: (.+)$`,'m'))?.[1]?.trim()??''
function ruleGroup(r:SrdRecord):string {
  const p=r.pageStart
  if(p<=18)return 'Playing the Game'
  if(p<=27)return 'Character Creation'
  if(p<=106)return 'Spellcasting Rules'
  if(p<=191)return 'Rules Glossary'
  if(p<=203)return 'Gameplay Toolbox'
  if(p<=208)return 'Magic Item Rules'
  return 'Monster Rules'
}
function costValue(value:string):number|null {
  const m=value.match(/^([\d,]+(?:\.\d+)?)\s*(CP|SP|EP|GP|PP)$/i)
  return m?Number(m[1].replace(/,/g,''))*({CP:0.01,SP:0.1,EP:0.5,GP:1,PP:10}[m[2].toUpperCase()]??0):null
}
function weightValue(value:string):number|null {
  const m=value.match(/^(\d+)(½)?\s*lb\./);if(m)return Number(m[1])+(m[2]?0.5:0)
  return value.startsWith('1/2 lb.')?0.5:null
}
function band(n:number|null,limits:readonly number[],labels:readonly string[]):string {
  if(n===null)return 'Unspecified / varies'
  const i=limits.findIndex(v=>n<=v);return labels[i<0?limits.length:i]
}
export function referenceEntry(r:SrdRecord):WorkspaceEntry {
  const f={...r.fields}, facets:Record<string,string[]>={}
  const set=(key:string,values:string|string[])=>{const list=unique(typeof values==='string'?[values]:values);if(list.length)facets[key]=list}
  if(r.kind==='creature'){
    const [identity,alignment]=paragraph(r).split(/,\s*(?=[^,]+$)/)
    const cleanType=f.creatureType.replace(/^or Small /,'').replace(/^Swarm of Tiny /,'').replace(/Beasts$/,'Beast').replace(/\s*\(.+\)$/,'')
    set('size',matchWords(identity,sizes).filter(s=>s===f.size||identity.startsWith(`${f.size} or ${s}`)))
    set('creatureType',types.includes(cleanType)?cleanType:[]);set('alignment',alignment??'');set('challengeRating',f.challengeRating)
    f.identity=paragraph(r);f.alignment=alignment??''
  }else if(r.kind==='spell'){
    const header=r.text.split('Casting Time:')[0].replace(/\s+/g,' ')
    const classes=words(header.match(/\(([^()]*)\)/)?.[1]??'')
    f.classes=classes.join(', ');f.concentration=/\bConcentration\b/i.test(f.duration)?'Yes':'No';f.ritual=/\bRitual\b/i.test(f.castingTime)?'Yes':'No'
    for(const key of ['level','school','concentration','ritual'])set(key,f[key]);set('classes',classes)
  }else if(r.kind==='magic-item'){
    const header=paragraph(r);f.category=header.split(/\s*\(|,/)[0].trim()
    // Match the longest rarity token first, so Very Rare doesn't also match Rare.
    const declared=unique(Array.from(header.matchAll(/\b(Very Rare|Uncommon|Common|Rare|Legendary|Artifact|Varies)\b/g),m=>m[1]))
    const variantRarities:string[]=[]
    if(declared.includes('Varies'))for(const block of r.layout){
      if(block.type==='table')for(const row of block.rows)for(const cell of row)if(rarities.includes(cell.trim()))variantRarities.push(cell.trim())
    }
    if(declared.includes('Varies'))for(const block of r.layout)if(block.type==='paragraph'&&block.lead)for(const m of block.lead.matchAll(/\((Common|Uncommon|Rare|Very Rare|Legendary|Artifact)\)/g))variantRarities.push(m[1])
    f.rarity=unique([...declared,...variantRarities]).join(', ');f.attunement=/Requires Attunement/i.test(header)?'Required':'Not indicated'
    set('category',f.category);set('rarity',unique([...declared,...variantRarities]));set('attunement',f.attunement)
  }else if(r.kind==='weapon'||r.kind==='armor'||r.kind==='gear'){
    if(f.category)set('category',f.category)
    if(r.kind==='weapon'){
      set('damageType',f.damage.match(/\b(Bludgeoning|Piercing|Slashing)\b/g)??[]);set('mastery',f.mastery)
      set('properties',f.properties.split(/,(?![^()]*\))/).map(s=>s.trim().replace(/\s*\(.+\)$/,'')))
    }
    if(r.kind==='armor')set('armorClass',f.armorClass)
    set('costBand',band(costValue(f.cost??''),[1,10,100],['Up to 1 GP','Over 1–10 GP','Over 10–100 GP','Over 100 GP']))
    set('weightBand',band(weightValue(f.weight??''),[1,5,20],['Up to 1 lb.','Over 1–5 lb.','Over 5–20 lb.','Over 20 lb.']))
  }else if(r.kind==='feat'){
    const header=paragraph(r);f.prerequisite=header.match(/Prerequisite:\s*(.*)\)$/)?.[1]??'None listed';set('category',f.category);set('prerequisite',f.prerequisite==='None listed'?'None listed':'Has prerequisite')
  }else if(r.kind==='species'){
    const size=r.text.match(/^Size: ([\s\S]*?)\nSpeed:/m)?.[1]?.replace(/\s+/g,' ')??'';f.size=size;f.speed=line(r,'Speed');f.creatureType=line(r,'Creature Type');set('size',matchWords(size,sizes));set('speed',f.speed)
  }else if(r.kind==='background'){
    f.abilityScores=line(r,'Ability Scores');f.skills=line(r,'Skill Proficiencies');f.originFeat=line(r,'Feat').replace(/\s*\(see .+$/,'');set('abilityScores',matchWords(f.abilityScores,abilities));set('skills',matchWords(f.skills,skills));set('originFeat',f.originFeat)
  }else if(r.kind==='class'){
    const traits=r.layout.find(b=>b.type==='table'&&b.caption===`Core ${r.name} Traits`)
    if(traits?.type==='table'){f.primaryAbility=traits.rows.find(row=>row[0]==='Primary Ability')?.[1]??'';f.hitDie=traits.rows.find(row=>row[0]==='Hit Point Die')?.[1]??''}
    const i=r.layout.findIndex(b=>b.type==='heading'&&b.text.startsWith(`${r.name} Subclass:`))
    if(i>=0){const b=r.layout[i];if(b.type==='heading'){const next=r.layout[i+1];f.subclass=[b.text.replace(`${r.name} Subclass:`,'').trim(),next?.type==='heading'&&!next.text.startsWith('Level ')?next.text:''].filter(Boolean).join(' ')}}
    set('primaryAbility',matchWords(f.primaryAbility??'',abilities));set('subclass',f.subclass??'')
  }else if(r.kind==='rule'){f.category=ruleGroup(r);set('category',f.category)}
  return {id:r.id,name:r.name,kind:r.kind,source:'srd',fields:f,facets,reference:r,searchText:`${r.name}\n${r.text}\n${formattedSrdText(r)}\n${Object.values(f).join(' ')}`.toLowerCase()}
}
export const referenceEntries:readonly WorkspaceEntry[]=catalog.map(referenceEntry)
export function structuredFromSrd(r:SrdRecord):ContentInput|null {
  const e=referenceEntry(r), subtype=itemTypes.find(t=>t===r.kind)
  if(!subtype&&!['creature','spell','feat','class','species','background'].includes(r.kind))return null
  const kind:ContentKind=subtype?'item':r.kind as ContentKind
  const candidates:Record<string,string>={...e.fields,...(subtype?{itemType:subtype}:{})}
  if(kind==='creature'){
    for(const label of ['Speed','Initiative','Skills','Resistances','Vulnerabilities','Immunities','Senses','Languages']){
      const fact=r.layout.find(b=>b.type==='fact'&&b.text.startsWith(label+' '));if(fact&&fact.type!=='table')candidates[label.toLowerCase()]=fact.text.slice(label.length+1)
    }
    const hp=r.layout.find(b=>b.type==='fact'&&b.text.startsWith('HP '));if(hp&&hp.type!=='table')candidates.hitDice=hp.text.match(/\((.*)\)/)?.[1]??''
    let section='';for(const b of r.layout){if(b.type==='heading'){section=b.text.toLowerCase().replace(/ /g,'');continue}if(b.type==='paragraph'&&Object.prototype.hasOwnProperty.call(legacyCreatureSections,section))candidates[section]=[candidates[section],b.text].filter(Boolean).join('\n\n')}
  }else if(kind==='item'){
    if(subtype==='weapon')candidates.damageType=e.facets.damageType?.[0]??''
    if(subtype!=='magic-item')candidates.rarity='Nonmagical'
    else if(e.facets.rarity?.length>1)candidates.rarity='Varies'
  }else if(kind==='class'){
    const t=r.layout.find(b=>b.type==='table'&&b.caption===`${r.name} Features`);if(t?.type==='table')candidates.progression=t.rows.map(row=>row.join(' | ')).join('\n')
    const core=r.layout.find(b=>b.type==='table'&&b.caption===`Core ${r.name} Traits`)
    if(core?.type==='table')for(const [key,label] of [['savingThrows','Saving Throw Proficiencies'],['skills','Skill Proficiencies'],['weapons','Weapon Proficiencies'],['armor','Armor Training'],['tools','Tool Proficiencies'],['startingEquipment','Starting Equipment']])candidates[key]=core.rows.find(row=>row[0]===label)?.[1]??''
  }
  const fields:Record<string,string>={}
  for(const d of mechanicalFields(kind,subtype??'')){
    const v=candidates[d.key];if(!v)continue
    if(d.options&&!d.options.includes(v))continue
    if(d.min!==undefined&&(!/^[+-]?\d+$/.test(v)||Number(v)<d.min||Number(v)>d.max!))continue
    fields[d.key]=v
  }
  const name=r.name.length<=113?`${r.name} (Copy)`:r.name
  const description=`${formattedSrdText(r)}\n\nSource: SRD ${metadata.version}, pages ${r.pageStart}–${r.pageEnd}. Adapted into homebrew.\n${metadata.attribution}`
  if(name.length>120||description.length>MAX_STRUCTURED_DESCRIPTION)return null
  return {kind,name,description,mechanics:validateMechanics(kind,{fields})}
}
export function homebrewEntries(records:readonly ContentRecord[]):WorkspaceEntry[]{
  return records.filter(r=>r.status==='active'&&r.mechanics?.fields.abilityTemplate!=='Yes').map(r=>{
    const fields={...r.mechanics?.fields},kind:WorkspaceKind=r.kind==='item'&&itemTypes.some(t=>t===fields.itemType)?fields.itemType as WorkspaceKind:r.kind
    const facets:Record<string,string[]>={};const set=(key:string,values:string|string[])=>{const list=unique(typeof values==='string'?[values]:values);if(list.length)facets[key]=list}
    if(r.mechanics){
      for(const filter of filtersFor(kind))if(fields[filter.key])set(filter.key,fields[filter.key])
      if(kind==='creature'){set('size',matchWords(fields.size??'',sizes));fields.identity=[fields.size,fields.creatureType,fields.alignment].filter(Boolean).join(' ')}
      if(kind==='spell')set('classes',words(fields.classes??''))
      if(kind==='weapon')set('properties',(fields.properties??'').split(/,(?![^()]*\))/).map(s=>s.trim().replace(/\s*\(.+\)$/,'')))
      if(kind==='feat'&&fields.prerequisite)set('prerequisite',fields.prerequisite==='None listed'?'None listed':'Has prerequisite')
      if(kind==='species')set('size',matchWords(fields.size??'',sizes))
      if(kind==='class')set('primaryAbility',matchWords(fields.primaryAbility??'',abilities))
      if(kind==='background'){set('abilityScores',matchWords(fields.abilityScores??'',abilities));set('skills',matchWords(fields.skills??'',skills))}
      if(['weapon','armor','gear'].includes(kind)){
        if(fields.cost)set('costBand',band(costValue(fields.cost),[1,10,100],['Up to 1 GP','Over 1–10 GP','Over 10–100 GP','Over 100 GP']))
        if(fields.weight)set('weightBand',band(weightValue(fields.weight),[1,5,20],['Up to 1 lb.','Over 1–5 lb.','Over 5–20 lb.','Over 20 lb.']))
      }
    }
    return {id:r.id,name:r.name,kind,source:r.packages?.length?'package':'homebrew',fields,facets,content:r,searchText:`${r.name}\n${r.description}\n${Object.values(fields).join(' ')}\n${r.mechanics?.creatureDesign?.components.map(c=>componentText(c,r.mechanics?.creatureDesign)).join(' ')??''}\n${r.packages?.map(p=>p.name).join(' ')??''}`.toLowerCase()}
  })
}
export const workspaceLabel=(kind:WorkspaceKind):string=>kind==='item'?'Homebrew Items':srdLabels[kind]
export function filtersFor(kind:WorkspaceKind|'all'):WorkspaceFilter[]{
  switch(kind){
    case 'creature':return [{key:'challengeRating',label:'Challenge rating',values:crOrder},{key:'creatureType',label:'Creature type'},{key:'size',label:'Size',values:sizes},{key:'alignment',label:'Alignment'}]
    case 'spell':return [{key:'level',label:'Spell level',values:Array.from({length:10},(_,i)=>String(i))},{key:'school',label:'School'},{key:'classes',label:'Class'},{key:'concentration',label:'Concentration'},{key:'ritual',label:'Ritual'}]
    case 'magic-item':return [{key:'category',label:'Item category'},{key:'rarity',label:'Rarity',values:rarities},{key:'attunement',label:'Attunement'}]
    case 'weapon':return [{key:'category',label:'Weapon category'},{key:'damageType',label:'Damage type'},{key:'mastery',label:'Mastery'},{key:'properties',label:'Property'}]
    case 'armor':return [{key:'category',label:'Armor category'},{key:'armorClass',label:'Armor class'},{key:'costBand',label:'Cost'}]
    case 'gear':return [{key:'costBand',label:'Cost'},{key:'weightBand',label:'Weight'}]
    case 'feat':return [{key:'category',label:'Feat category'},{key:'prerequisite',label:'Prerequisite'}]
    case 'class':return [{key:'primaryAbility',label:'Primary ability'},{key:'subclass',label:'Subclass'}]
    case 'species':return [{key:'size',label:'Size'},{key:'speed',label:'Speed'}]
    case 'background':return [{key:'abilityScores',label:'Ability score'},{key:'skills',label:'Skill proficiency'},{key:'originFeat',label:'Origin feat'}]
    case 'rule':return [{key:'category',label:'Rules category'}]
    default:return []
  }
}
export function filterOptions(entries:readonly WorkspaceEntry[],filter:WorkspaceFilter):string[]{
  const found=unique(entries.flatMap(e=>[...(e.facets[filter.key]??[])]));const ordered=filter.values??[]
  return [...ordered.filter(v=>found.includes(v)),...found.filter(v=>!ordered.includes(v)).sort((a,b)=>a.localeCompare(b))]
}
export function filterWorkspace(entries:readonly WorkspaceEntry[],query:string,source:WorkspaceSource|'all',facets:Readonly<Record<string,string>>):WorkspaceEntry[]{
  const q=query.trim().toLowerCase()
  return entries.filter(e=>(source==='all'||source===e.source)&&(!q||e.searchText.includes(q))&&Object.entries(facets).every(([k,v])=>!v||e.facets[k]?.includes(v)))
}
export function sortWorkspace(entries:readonly WorkspaceEntry[],key:string,descending=false):WorkspaceEntry[]{
  function value(e:WorkspaceEntry):string|number|null{
    if(key==='name')return e.name
    const v=e.fields[key];if(!v)return null
    if(key==='cost')return costValue(v)
    if(key==='weight')return weightValue(v)
    if(key==='armorClass')return /^\d+/.test(v)?Number(v.match(/^\d+/)?.[0]):null
    return v
  }
  return [...entries].sort((a,b)=>{const x=value(a),y=value(b);if(x===null&&y!==null)return 1;if(y===null&&x!==null)return -1;const order=x===null||y===null?0:typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),undefined,{numeric:true});return (descending?-order:order)||a.name.localeCompare(b.name)||a.id.localeCompare(b.id)})
}

export function classLevelReference(record:SrdRecord,level:string):SrdRecord {
  if(record.kind!=='class'||!/^([1-9]|1\d|20)$/.test(level))return record
  const layout: SrdRecord['layout'][number][]=[]
  let include=false
  for(const b of record.layout){
    if(b.type==='table'&&b.caption===`${record.name} Features`){layout.push({...b,rows:[...b.rows.slice(0,b.headerRows),...b.rows.slice(b.headerRows).filter(row=>row[0]===level)]});continue}
    if(b.type==='heading'){
      if(b.text.startsWith(`${record.name} Subclass:`)||b.text===`${record.name} Spell List`)break
      const match=b.text.match(/^Level (\d+):/);if(match)include=match[1]===level
    }
    if(include)layout.push(b)
  }
  return {...record,layout}
}

/** Explicit Creator preparation: group source paragraphs by their named leads. Preserve continuations, spell lists and section rules. */
export function creatureDesignFromSrd(r:SrdRecord,newId:()=>string=()=>globalThis.crypto.randomUUID()):ContentInput|null {
  if(r.kind!=='creature')return null
  const input=structuredFromSrd(r);if(!input?.mechanics)return null
  const fields={...input.mechanics.fields},components:CreatureComponent[]=[],sectionNotes:{activation:CreatureActivation;text:string}[]=[]
  for(const key of Object.keys(legacyCreatureSections))delete fields[key]
  const origin:ComponentOrigin={kind:'srd',recordId:r.id,name:r.name,attribution:metadata.attribution}
  let activation:CreatureActivation|undefined,current:CreatureComponent|undefined
  for(const b of r.layout){
    if(b.type==='heading'){activation=legacyCreatureSections[b.text.toLowerCase().replace(/ /g,'') as keyof typeof legacyCreatureSections];current=undefined;continue}
    if(!activation)continue
    const text=b.type==='table'?[b.caption??'',...b.rows.map(row=>row.join(' | '))].filter(Boolean).join('\n'):b.text
    if(!text.trim())continue
    if(b.type==='paragraph'&&b.lead){const name=b.lead.replace(/\.$/,'').trim();current={id:newId(),name:name.length<=120&&name?name:`${activation} ${components.length+1}`,activation,cost:['passive','regional'].includes(activation)?0:1,description:text,activities:[],review:'manual',origin};components.push(current)}
    else if(current)current.description+='\n\n'+text
    else sectionNotes.push({activation,text})
  }
  return {...input,mechanics:validateMechanics('creature',{fields,creatureDesign:{version:1,components,sectionNotes}})}
}
