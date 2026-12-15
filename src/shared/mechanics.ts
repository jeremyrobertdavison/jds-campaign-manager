// SPDX-License-Identifier: AGPL-3.0-only
import { artworkReferences } from './creatureArtwork'
import type { ContentKind } from './content'
import { validateCreatureDesign, legacyCreatureSections, type CreatureDesign } from './creatureDesign'
export interface MechanicalField { key:string; label:string; options?:readonly string[]; min?:number; max?:number; multiline?:boolean }
export interface Mechanics { fields:Record<string,string>; creatureDesign?:CreatureDesign }
const f=(key:string,label:string,extra:Partial<MechanicalField>={}):MechanicalField=>({key,label,...extra})
const n=(key:string,label:string,min:number,max:number)=>f(key,label,{min,max})
const select=(key:string,label:string,options:readonly string[])=>f(key,label,{options})
const text=(key:string,label:string)=>f(key,label,{multiline:true})
export const itemTypes=['weapon','armor','gear','magic-item'] as const
export const damageTypes=['Acid','Bludgeoning','Cold','Fire','Force','Lightning','Necrotic','Piercing','Poison','Psychic','Radiant','Slashing','Thunder']
const yesNo=['Yes','No'], abilities=['str','dex','con','int','wis','cha']
const itemCommon=[f('cost','Cost (e.g. 2 GP)'),f('weight','Weight (e.g. 1 lb.)'),select('rarity','Rarity',['Nonmagical','Common','Uncommon','Rare','Very Rare','Legendary','Artifact','Varies']),select('attunement','Attunement',['Required','Not indicated']),f('attunementRequirements','Attunement requirements'),n('bonus','Magical bonus',-10,10),n('charges','Charges',0,9999),f('recharge','Recharge conditions')]
export function mechanicalFields(kind:ContentKind, subtype=''):MechanicalField[]{
 switch(kind){
 case 'creature':return [select('abilityTemplate','Reusable ability template',['Yes']),f('artPortraitId','Portrait asset'),f('artTokenId','Token asset'),...['Portrait','Token'].flatMap(role=>[f('art'+role+'Artist',role+' artist'),f('art'+role+'Source',role+' source'),f('art'+role+'License',role+' license')]),n('artTokenWidth','Token width',1,20),n('artTokenHeight','Token height',1,20),n('artTokenScale','Token scale (%)',25,300),n('crLegendaryBudget','Legendary actions per round',0,10),n('crReactionPercent','Reaction trigger probability (%)',0,100),n('crAreaTargets','Area effect targets',1,10),select('crIncludeLair','Include lair actions in CR estimate',yesNo),select('size','Size',['Tiny','Small','Medium','Large','Huge','Gargantuan','Small or Medium','Medium or Small']),f('creatureType','Creature type'),f('alignment','Alignment'),select('challengeRating','Challenge rating',['0','1/8','1/4','1/2',...Array.from({length:30},(_,i)=>String(i+1))]),n('armorClass','Armor class',0,99),n('hitPoints','Hit points',0,100000),f('hitDice','Hit dice'),f('speed','Speed'),f('initiative','Initiative'),...abilities.flatMap(a=>[n(a,a.toUpperCase(),1,30),n(a+'Save',a.toUpperCase()+' saving throw',-30,30)]),f('skills','Skills'),f('resistances','Resistances'),f('vulnerabilities','Vulnerabilities'),f('immunities','Immunities'),f('senses','Senses'),f('languages','Languages'),f('subtype','Subtype'),n('proficiencyBonus','Proficiency bonus override',0,30),n('experiencePoints','XP override',0,100000000),f('conditionImmunities','Condition immunities'),n('passivePerception','Passive Perception',0,100),...['Traits','Actions','Bonus Actions','Reactions','Legendary Actions','Lair Actions','Regional Effects'].map(k=>text(k.toLowerCase().replace(/ /g,''),k))]
 case 'spell':return [n('level','Spell level (0 = cantrip)',0,9),select('school','School',['Abjuration','Conjuration','Divination','Enchantment','Evocation','Illusion','Necromancy','Transmutation']),f('castingTime','Casting time'),f('range','Range (Self, Touch, distance…)'),f('components','Components (V, S, M and materials)'),f('materialCost','Material component cost'),f('duration','Duration'),select('concentration','Concentration',yesNo),select('ritual','Ritual',yesNo),f('classes','Spell lists (comma separated)'),f('damageFormula','Damage formula'),select('damageType','Damage type',damageTypes),f('healing','Healing formula'),f('savingThrow','Saving throw'),f('spellAttack','Spell attack'),f('area','Area of effect'),text('higherLevels','Higher-level casting')]
 case 'item':return [select('itemType','Item type',itemTypes),...(subtype==='weapon'?[f('category','Weapon category'),f('damage','Damage (e.g. 1d8 Slashing)'),select('damageType','Damage type',damageTypes),select('mastery','Mastery',['None','Cleave','Graze','Nick','Push','Sap','Slow','Topple','Vex']),f('properties','Properties'),f('versatileDamage','Versatile damage'),f('range','Range')]:subtype==='armor'?[f('category','Armor category'),f('armorClass','Armor class (e.g. 14 + Dex modifier)'),f('strength','Strength requirement'),f('stealth','Stealth')]:[f('category','Item category (ring, potion, wondrous item…)')]),...itemCommon]
 case 'feat':return [select('category','Feat category',['Origin','General','Fighting Style','Epic Boon']),f('prerequisite','Prerequisite'),text('benefits','Benefits')]
 case 'class':return [f('primaryAbility','Primary ability'),f('hitDie','Hit point die'),f('savingThrows','Saving throw proficiencies'),f('skills','Skill proficiencies'),f('weapons','Weapon proficiencies'),f('armor','Armor training'),f('tools','Tool proficiencies'),text('startingEquipment','Starting equipment'),f('subclass','Subclass'),text('progression','Level progression (one row per level)'),text('features','Class and subclass features')]
 case 'species':return [f('size','Size'),f('speed','Speed'),f('creatureType','Creature type'),text('traits','Species traits')]
 case 'background':return [f('abilityScores','Ability scores'),f('skills','Skill proficiencies'),f('tools','Tool proficiencies'),f('originFeat','Origin feat'),text('startingEquipment','Starting equipment')]
 }
}
export const MAX_STRUCTURED_DESCRIPTION=100000
export function validateMechanics(kind:ContentKind, raw:unknown):Mechanics {
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>k!=='fields'&&(kind!=='creature'||k!=='creatureDesign'))||!('fields' in raw))throw new Error('Invalid mechanical data.')
 const fields=raw.fields
 if(!fields||typeof fields!=='object'||Array.isArray(fields))throw new Error('Invalid mechanical fields.')
 const values=fields as Record<string,unknown>, subtype=values.itemType
 if(kind==='item'&&!itemTypes.some(t=>t===subtype))throw new Error('Choose an item type.')
 const defs=mechanicalFields(kind,typeof subtype==='string'?subtype:'')
 const result:Record<string,string>={}
 for(const [key,value] of Object.entries(values)){
  const def=defs.find(d=>d.key===key)
  if(!def||typeof value!=='string'||value.length>(def.multiline?60000:2000)||/[\u0000\ud800-\udfff]/u.test(value))throw new Error(`Invalid mechanical field: ${key}.`)
  if(!value.trim())continue
  if(def.options&&!def.options.includes(value))throw new Error(`Choose a valid ${def.label}.`)
  if(def.min!==undefined&&(!/^[+-]?\d+$/.test(value)||Number(value)<def.min||Number(value)>def.max!))throw new Error(`${def.label} must be a whole number from ${def.min} to ${def.max}.`)
  result[key]=def.min!==undefined?String(Number(value)):value
 }
 if(kind==='creature')artworkReferences(result)
 const design='creatureDesign' in raw?validateCreatureDesign(raw.creatureDesign):undefined
 if(design&&Object.keys(legacyCreatureSections).some(k=>result[k]))throw new Error('Use creature components or legacy ability text, not both.')
 return {fields:result,...(design?{creatureDesign:design}:{})}
}
