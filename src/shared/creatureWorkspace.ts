// SPDX-License-Identifier: AGPL-3.0-only
import type { ContentInput, ContentRecord } from './content'
import { cloneCreatureDesign, upgradeLegacyCreature, validateCreatureDesign, type CreatureDesign } from './creatureDesign'
import { validateMechanics, type Mechanics } from './mechanics'
import { metadata } from './srd/catalog'

export type CreatureDraft = ContentInput & {kind:'creature'; mechanics:Mechanics & {creatureDesign:CreatureDesign}}
export function newCreatureDraft():CreatureDraft {
 return {kind:'creature',name:'New Creature',description:'',mechanics:{fields:{},creatureDesign:{version:1,components:[]}}}
}
/** Load only the input envelope, never copy a record identity into saveContent. */
export function openCreatureDraft(record:ContentRecord):CreatureDraft {
 if(record.kind!=='creature'||record.status!=='active')throw new Error('Choose an active homebrew creature.')
 const mechanics=record.mechanics?.creatureDesign?structuredClone(record.mechanics):upgradeLegacyCreature(record.mechanics?.fields??{}, {kind:record.packages?.length?'package':'homebrew',recordId:record.id,revisionId:record.revisionId,name:record.name})
 return {kind:'creature',name:record.name,description:record.description,mechanics:{fields:mechanics.fields,creatureDesign:mechanics.creatureDesign!}}
}
export function prepareCreatureDraft(input:ContentInput):CreatureDraft {
 if(input.kind!=='creature'||!input.mechanics?.creatureDesign)throw new Error('Creature preparation failed.')
 return {kind:'creature',name:input.name,description:input.description,mechanics:{fields:{...input.mechanics.fields},creatureDesign:validateCreatureDesign(input.mechanics.creatureDesign)}}
}
export function cloneCreatureDraft(draft:CreatureDraft,newId?:()=>string):CreatureDraft {
 return {...draft,name:draft.name.slice(0,112).replace(/[\uD800-\uDBFF]$/,'')+' (Copy)',mechanics:{fields:{...draft.mechanics.fields},creatureDesign:cloneCreatureDesign(draft.mechanics.creatureDesign,newId)}}
}
export function moveCreatureComponent(design:CreatureDesign,id:string,delta:-1|1):CreatureDesign {
 const i=design.components.findIndex(c=>c.id===id),j=i+delta
 if(i<0||j<0||j>=design.components.length)return design
 const components=[...design.components];[components[i],components[j]]=[components[j],components[i]]
 return {...design,components}
}
export function removeCreatureComponent(design:CreatureDesign,id:string):CreatureDesign {
 if(design.components.some(c=>c.activities.some(a=>a.kind==='sequence'&&a.steps.some(s=>s.componentId===id))))throw new Error('This component is referenced by a sequence. Remove the dependent sequence first.')
 return {...design,components:design.components.filter(c=>c.id!==id)}
}
export function creatureDraftDirty(draft:CreatureDraft,baseline:CreatureDraft):boolean {return JSON.stringify(draft)!==JSON.stringify(baseline)}
/** Preserve copied attribution even when the user rewrites the lore or removes all copied components. */
export function creatureSaveInput(draft:CreatureDraft,baseline:CreatureDraft):CreatureDraft {
 const name=draft.name.trim();if(!name||name.length>120)throw new Error('Enter a creature name of 1–120 characters.')
 const needsAttribution=baseline.description.includes(metadata.attribution)||draft.mechanics.creatureDesign.components.some(c=>c.origin?.kind==='srd')
 const description=needsAttribution&&!draft.description.includes(metadata.attribution)?`${draft.description.trimEnd()}\n\n${metadata.attribution}`.trimStart():draft.description
 return prepareCreatureDraft({kind:'creature',name,description,mechanics:validateMechanics('creature',draft.mechanics)})
}
