// SPDX-License-Identifier: AGPL-3.0-only
import type { ContentInput, ContentRecord } from './content'
import { cloneCreatureDesign, validateCreatureDesign, type CreatureComponent, type CreatureDesign } from './creatureDesign'
import { prepareLibraryAbility } from './abilityLibrary'
import { metadata } from './srd/catalog'

export interface AbilityBundle { rootId:string; design:CreatureDesign }
export const abilityBundleType='application/x-jdcm-ability-bundle+json'
export function newAbility():CreatureComponent {
 return {id:globalThis.crypto.randomUUID(),name:'New Ability',activation:'action',cost:1,description:'',activities:[],review:'manual'}
}
export function isAbilityTemplate(record:ContentInput):boolean {
 return record.kind==='creature'&&record.mechanics?.fields.abilityTemplate==='Yes'
}
/** The root is first; dependencies are included once, with original IDs until copying. */
export function abilityBundle(design:CreatureDesign,rootId:string):AbilityBundle {
 const valid=validateCreatureDesign(design),root=valid.components.find(c=>c.id===rootId)
 if(!root)throw new Error('Ability is no longer available.')
 const ids=new Set(root.activities.flatMap(a=>a.kind==='sequence'?a.steps.map(s=>s.componentId):[]))
 return {rootId,design:validateCreatureDesign({version:1,components:[root,...valid.components.filter(c=>ids.has(c.id))]})}
}
export function serializeBundle(bundle:AbilityBundle):string {
 return JSON.stringify(abilityBundle(bundle.design,bundle.rootId))
}
export function deserializeBundle(text:string):AbilityBundle {
 if(!text||text.length>1100000)throw new Error('Invalid ability bundle.')
 const raw=JSON.parse(text) as AbilityBundle
 return abilityBundle(raw.design,raw.rootId)
}
export function addAbilityBundle(destination:CreatureDesign,bundle:AbilityBundle):CreatureDesign {
 const valid=abilityBundle(bundle.design,bundle.rootId)
 const prepared=validateCreatureDesign({...valid.design,components:valid.design.components.map(c=>prepareLibraryAbility(c))})
 const copy=cloneCreatureDesign(prepared)
 return validateCreatureDesign({...destination,components:[...destination.components,...copy.components]})
}
export function templateInput(bundle:AbilityBundle):ContentInput {
 const copy=cloneCreatureDesign(abilityBundle(bundle.design,bundle.rootId).design),root=copy.components[0]
 const attribution=copy.components.some(c=>c.origin?.kind==='srd')?'\n\n'+metadata.attribution:''
 return {kind:'creature',name:root.name,description:'Reusable ability template. '+root.description.slice(0,60000)+attribution,mechanics:{fields:{abilityTemplate:'Yes'},creatureDesign:copy}}
}
export function templateBundle(record:ContentRecord):AbilityBundle {
 const design=record.mechanics?.creatureDesign
 if(!isAbilityTemplate(record)||!design?.components[0]||record.status!=='active')throw new Error('Choose an active ability template.')
 return abilityBundle(design,design.components[0].id)
}
