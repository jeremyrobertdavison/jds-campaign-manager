// SPDX-License-Identifier: AGPL-3.0-only
import { useMemo, useState } from 'react'
import type { ContentRecord } from '../../../shared/content'
import { catalog } from '../../../shared/srd/catalog'
import { creatureDesignFromSrd } from '../../../shared/srd/workspaces'
import { openCreatureDraft } from '../../../shared/creatureWorkspace'
import { creatureActivations, componentText, type CreatureComponent } from '../../../shared/creatureDesign'
import { abilityTransferType, prepareLibraryAbility, serializeAbility } from '../../../shared/abilityLibrary'
import { DiceText } from './DiceRoller'

export function AbilityCard({component,source,onAdd}:{component:CreatureComponent;source:string;onAdd?:(c:CreatureComponent)=>void}):React.JSX.Element {
 return <section className="creator-component"><div className="controls wrap-controls"><button type="button" className="outline" draggable title="Drag into assigned components" style={{cursor:'grab'}} onDragStart={e=>{e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData(abilityTransferType,serializeAbility(component))}} onClick={()=>onAdd?.(component)} aria-label={'Drag or add '+component.name}>↕ {component.name}{onAdd?' · Add':''}</button><small className="muted">{source} · {component.activation}</small></div><p className="campaign-description"><DiceText text={component.description||componentText(component)}/></p>{component.review==='manual'&&<small className="muted">Mechanical review required; explicit rolls retained when recognized.</small>}</section>
}
export default function AbilityLibrary({records,onAdd}:{records:ContentRecord[];onAdd:(c:CreatureComponent)=>void}):React.JSX.Element {
 const [query,setQuery]=useState(''),[category,setCategory]=useState('all'),[source,setSource]=useState('all'),[page,setPage]=useState(0)
 const entries=useMemo(()=>{
  const all:{component:CreatureComponent;source:string;kind:string}[]=[]
  for(const r of catalog){if(r.kind!=='creature')continue;try{const d=creatureDesignFromSrd(r)?.mechanics?.creatureDesign;for(const c of d?.components??[])all.push({component:prepareLibraryAbility(c),source:r.name,kind:'srd'})}catch{/* Unsupported source record remains in Bestiary. */}}
  for(const r of records){if(r.kind!=='creature'||r.status!=='active')continue;try{for(const c of openCreatureDraft(r).mechanics.creatureDesign.components)all.push({component:prepareLibraryAbility(c),source:r.name,kind:r.packages?.length?'package':'homebrew'})}catch{/* Invalid legacy record cannot supply components. */}}
  return all.sort((a,b)=>a.component.name.localeCompare(b.component.name)||a.source.localeCompare(b.source))
 },[records])
 const q=query.trim().toLowerCase()
 const matches=entries.filter(e=>(category==='all'||e.component.activation===category)&&(source==='all'||e.kind===source)&&(!q||(e.component.name+' '+e.source+' '+e.component.description).toLowerCase().includes(q)))
 const start=Math.min(page*20,Math.max(0,Math.floor((matches.length-1)/20)*20))
 return <section className="panel" aria-label="Ability Library"><h2>Ability Library</h2><p className="muted">Drag an ability handle into Assigned components, or click Add. Copies are independent.</p><div className="creator-field"><label>Search abilities or creatures<input type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}} placeholder="Aboleth, Tentacle, etc."/></label><label>Activation<select value={category} onChange={e=>{setCategory(e.target.value);setPage(0)}}><option value="all">All activations</option>{creatureActivations.map(a=><option key={a}>{a}</option>)}</select></label><label>Source<select value={source} onChange={e=>{setSource(e.target.value);setPage(0)}}><option value="all">All sources</option><option value="srd">SRD</option><option value="homebrew">Homebrew</option><option value="package">Package</option></select></label></div><p role="status">{matches.length} abilities</p>{matches.slice(start,start+20).map(e=><AbilityCard key={e.component.id+e.source} component={e.component} source={e.source} onAdd={onAdd}/>)}<div className="controls"><button className="outline" disabled={start===0} onClick={()=>setPage(Math.max(0,start/20-1))}>Previous</button><button className="outline" disabled={start+20>=matches.length} onClick={()=>setPage(start/20+1)}>Next</button></div></section>
}
