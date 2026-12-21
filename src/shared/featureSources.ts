// SPDX-License-Identifier: AGPL-3.0-only
import { formattedSrdText, metadata } from './srd/catalog'
import type { WorkspaceEntry } from './srd/workspaces'
import type { CreatureComponent, ComponentOrigin } from './creatureDesign'
import { abilityBundle, type AbilityBundle } from './abilityTemplates'
import type { FeatureCategory } from './characterFeatures'

export function featureFromEntry(entry:WorkspaceEntry,allocate:()=>string=()=>globalThis.crypto.randomUUID()):{bundle:AbilityBundle;category:FeatureCategory;prerequisite:string}{
  if(!['feat','class','species','background'].includes(entry.kind))throw new Error('Choose a feat or character origin reference.')
  let origin:ComponentOrigin,description:string
  if(entry.source==='srd'&&entry.reference){
    origin={kind:'srd',recordId:entry.reference.id,name:entry.name,attribution:metadata.attribution}
    description=formattedSrdText(entry.reference)
  }else if(entry.content&&(entry.source==='homebrew'||entry.source==='package')){
    origin={kind:entry.source,recordId:entry.content.id,name:entry.name,revisionId:entry.content.revisionId,
      ...(entry.content.packages?.length?{attribution:JSON.stringify(entry.content.packages).slice(0,4000)}:{})}
    description=entry.content.description
  }else throw new Error('Feature source unavailable.')
  if(description.length>60000)throw new Error('Reference exceeds feature text capacity; select an individual feature instead.')
  const component:CreatureComponent={id:allocate(),name:entry.name,activation:'passive',cost:0,description,activities:[],review:'manual',origin}
  return {bundle:abilityBundle({version:1,components:[component]},component.id),category:entry.kind as FeatureCategory,prerequisite:entry.fields.prerequisite??''}
}
