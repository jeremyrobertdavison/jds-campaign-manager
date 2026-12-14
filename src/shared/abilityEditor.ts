// SPDX-License-Identifier: AGPL-3.0-only
import { validateCreatureDesign, type CreatureActivity, type CreatureActivation, type CreatureComponent, type CreatureDesign, type RollValue } from './creatureDesign'

export type ActivityKind = CreatureActivity['kind']
export const activityKinds = ['attack','save','damage','healing','utility','sequence'] as const
export const recoveryPeriods = ['turn','round','short-rest','long-rest','day','manual'] as const
export const defaultRoll = ():RollValue => ({kind:'dice',formula:'1d6'})
export function changeActivation(c:CreatureComponent,activation:CreatureActivation):CreatureComponent {
 const zero=activation==='passive'||activation==='regional'
 return {...c,activation,cost:zero?0:activation==='special'?c.cost:Math.max(1,c.cost)}
}
/** Defaults are editable placeholders for explicitly requested new activities, never inferred source mechanics. */
export function newActivity(kind:ActivityKind, name:string, allocate:()=>string=()=>globalThis.crypto.randomUUID()):CreatureActivity {
 const base={id:allocate(),name}
 switch(kind){
 case 'attack':return {...base,kind,mode:'melee',attackType:'other',bonus:0,damage:[]}
 case 'save':return {...base,kind,ability:'dex',dc:10,onSuccess:'other',damage:[]}
 case 'damage':return {...base,kind,damage:[{type:'Force',roll:defaultRoll()}]}
 case 'healing':return {...base,kind,roll:defaultRoll(),temporary:false}
 case 'utility':return {...base,kind}
 case 'sequence':return {...base,kind,steps:[]}
 }
}
export function sequenceChoices(design:CreatureDesign,componentId:string):CreatureComponent[] {
 return design.components.filter(c=>c.id!==componentId&&!c.activities.some(a=>a.kind==='sequence'))
}
/** Validate the whole graph (including other components' dependencies) atomically.
 * Component identity and source provenance cannot be changed by the editor. */
export function applyAbilityEdit(design:CreatureDesign,edited:CreatureComponent):CreatureDesign {
 const original=design.components.find(c=>c.id===edited.id)
 if(!original)throw new Error('The ability is no longer assigned to this creature.')
 const candidate={...edited,origin:original.origin}
 return validateCreatureDesign({...design,components:design.components.map(c=>c.id===original.id?candidate:c)})
}
