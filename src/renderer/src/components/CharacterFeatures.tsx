// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect,useMemo,useState } from 'react'
import { createPortal } from 'react-dom'
import type { CharacterInput } from '../../../shared/character'
import type { ContentRecord } from '../../../shared/content'
import { referenceEntries,homebrewEntries,creatureDesignFromSrd,type WorkspaceEntry } from '../../../shared/srd/workspaces'
import { catalog } from '../../../shared/srd/catalog'
import { openCreatureDraft,removeCreatureComponent } from '../../../shared/creatureWorkspace'
import { abilityBundle,abilityBundleType,deserializeBundle,serializeBundle,newAbility,isAbilityTemplate,templateBundle,type AbilityBundle } from '../../../shared/abilityTemplates'
import { abilityTransferType,deserializeAbility } from '../../../shared/abilityLibrary'
import { componentText,type CreatureComponent,type CreatureDesign } from '../../../shared/creatureDesign'
import { featureFromEntry } from '../../../shared/featureSources'
import { emptyFeatures,newFeaturePool,featureCategories,assignFeatureBundle,reconcileFeatureDesign,validateCharacterFeatures,
  featureAvailability,useFeature,recoverFeatureResources,attemptFeatureRecharge,type CharacterFeatures,type FeatureCategory,type FeatureAssignment,type FeaturePool,type RecoveryRule } from '../../../shared/characterFeatures'
import MechanicalAbilityEditor from './MechanicalAbilityEditor'
import { DiceText } from './DiceRoller'

const labels:Record<FeatureCategory,string>={feat:'Feats',class:'Class features',subclass:'Subclass features',species:'Species traits',background:'Background features',custom:'Custom abilities',creature:'Creature abilities'}
const transferType='application/x-jdcm-feature-reference'
const entryKey=(e:WorkspaceEntry)=>e.source+':'+e.id
function Num({label,value,min=0,max=9999,onChange}:{label:string;value:number|null;min?:number;max?:number;onChange:(n:number|null)=>void}):React.JSX.Element{
 return <label>{label}<input type="number" min={min} max={max} step={1} value={value??''} onChange={e=>onChange(e.target.value===''?null:Number(e.target.value))}/></label>
}
function Recovery({label,value,allowDefault=false,onChange}:{label:string;value:RecoveryRule|null;allowDefault?:boolean;onChange:(v:RecoveryRule|null)=>void}):React.JSX.Element{
 const mode=value===null?'default':typeof value==='number'?'partial':value
 return <div><label>{label}<select value={mode} onChange={e=>onChange(e.target.value==='default'?null:e.target.value==='partial'?1:e.target.value as 'none'|'all')}>
 {allowDefault&&<option value="default">Ability default</option>}<option value="none">None</option><option value="all">All</option><option value="partial">Fixed amount</option></select></label>
 {typeof value==='number'&&<Num label={label+' amount'} min={1} value={value} onChange={v=>onChange(v??0)}/>}</div>
}
function PoolEditor({pool,referenced,onChange,onRemove}:{pool:FeaturePool;referenced:boolean;onChange:(p:FeaturePool)=>void;onRemove:()=>void}):React.JSX.Element{
 return <div className="spell-profile"><div className="character-fields">
 <label>Pool name<input required maxLength={120} value={pool.name} onChange={e=>onChange({...pool,name:e.target.value})}/></label>
 <Num label="Maximum" value={pool.max} onChange={v=>onChange({...pool,max:v??0,used:Math.min(pool.used,Math.max(0,v??0))})}/>
 <Num label="Expended" value={pool.used} max={Math.max(0,pool.max)} onChange={v=>onChange({...pool,used:v??0})}/>
 <Recovery label="Short rest recovery" value={pool.short} onChange={v=>onChange({...pool,short:v??'none'})}/>
 <Recovery label="Long rest recovery" value={pool.long} onChange={v=>onChange({...pool,long:v??'none'})}/>
 </div><button type="button" className="outline campaign-danger" disabled={referenced} onClick={onRemove}>Remove pool</button>{referenced&&<p className="muted">Unlink assigned abilities before removing this pool.</p>}</div>
}
function AssignmentEditor({assignment:a,component:c,pools,onChange}:{assignment:FeatureAssignment;component:CreatureComponent;pools:FeaturePool[];onChange:(a:FeatureAssignment)=>void}):React.JSX.Element{
 const patch=(v:Partial<FeatureAssignment>)=>onChange({...a,...v}),passive=c.activation==='passive'||c.activation==='regional'
 return <div className="character-fields">
 <label>Category<select value={a.category} onChange={e=>patch({category:e.target.value as FeatureCategory})}>{featureCategories.map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></label>
 <Num label="Required level (reference)" min={1} max={20} value={a.requiredLevel} onChange={v=>patch({requiredLevel:v})}/>
 <label>Prerequisites (reference)<textarea maxLength={2000} rows={2} value={a.prerequisite} onChange={e=>patch({prerequisite:e.target.value})}/></label>
 {!passive&&<><label>Shared resource pool<select value={a.poolId??''} onChange={e=>patch({poolId:e.target.value||null,poolCost:e.target.value?Math.max(1,a.poolCost):0})}><option value="">None</option>{pools.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 {a.poolId&&<Num label="Pool cost per use" min={1} value={a.poolCost} onChange={v=>patch({poolCost:v??0})}/>}
 {c.usage&&<><Num label="Expended uses" value={a.used} max={c.usage.max} onChange={v=>patch({used:v??0})}/>
 <Recovery label="Short rest recovery override" value={a.short} allowDefault onChange={v=>patch({short:v})}/>
 <Recovery label="Long rest recovery override" value={a.long} allowDefault onChange={v=>patch({long:v})}/></>}
 {c.recharge&&<label><span>Recharge available</span><input type="checkbox" checked={a.charged} onChange={e=>patch({charged:e.target.checked})}/></label>}</>}
 {a.grantId&&<small className="muted">Grant: {a.grantId}</small>}
 </div>
}
interface AbilityEntry{key:string;name:string;source:string;bundle:AbilityBundle}
function abilityEntries(records:ContentRecord[],query:string):AbilityEntry[]{
 const results:AbilityEntry[]=[]
 const add=(design:CreatureDesign,source:string,key:string,record?:ContentRecord):void=>{
  for(const c of design.components){
   if(results.length>=100)return
   if(!(c.name+' '+source).toLowerCase().includes(query))continue
   try{
    const b=abilityBundle(design,c.id)
    if(record)b.design={...b.design,components:b.design.components.map(x=>({...x,origin:x.origin?.kind==='srd'?x.origin:{kind:record.packages?.length?'package':'homebrew',recordId:record.id,name:record.name,revisionId:record.revisionId,...(record.packages?.length?{attribution:JSON.stringify(record.packages)}:{})}}))}
    results.push({key:key+':'+c.id,name:c.name,source,bundle:b})
   }catch{/* Unsupported source stays in the compendium. */}
  }
 }
 for(const record of records){if(results.length>=100)break;if(record.kind!=='creature'||record.status!=='active')continue
  try{if(isAbilityTemplate(record)){const b=templateBundle(record);if((record.name+' '+b.design.components[0].name).toLowerCase().includes(query))add(b.design,record.name,record.id,record)}else add(openCreatureDraft(record).mechanics.creatureDesign,record.name,record.id,record)}catch{/* Invalid legacy ability remains in library. */}}
 if(query)for(const record of catalog){if(results.length>=100)break;if(record.kind!=='creature'||!(record.name+' '+record.text).toLowerCase().includes(query))continue
  try{const d=creatureDesignFromSrd(record)?.mechanics?.creatureDesign;if(d)add(d,record.name,record.id)}catch{/* Unsupported reference remains available in Bestiary. */}}
 return results
}
export function CharacterFeaturesEditor({draft,blocked,onChange}:{draft:CharacterInput;blocked:boolean;onChange:(f:CharacterFeatures)=>void}):React.JSX.Element{
 const state=draft.features??emptyFeatures()
 const [records,setRecords]=useState<ContentRecord[]>([]),[library,setLibrary]=useState<'none'|'references'|'abilities'>('none'),[query,setQuery]=useState(''),[source,setSource]=useState('all')
 const [selected,setSelected]=useState<string|null>(null),[edit,setEdit]=useState<CreatureComponent|null>(null),[creating,setCreating]=useState(false),[error,setError]=useState(''),[drag,setDrag]=useState(false)
 useEffect(()=>{if(library==='none')return;let live=true;void window.jdcm.listContent().then(v=>{if(live)setRecords(v)}).catch(e=>{if(live)setError(String(e))});return()=>{live=false}},[library])
 const q=query.trim().toLowerCase()
 const refs=useMemo(()=>[...referenceEntries,...homebrewEntries(records)].filter(e=>['feat','class','species','background'].includes(e.kind)),[records])
 const options=refs.filter(e=>(source==='all'||e.source===source)&&e.name.toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name)).slice(0,100)
 const abilities=useMemo(()=>library==='abilities'?abilityEntries(records,q):[],[records,q,library])
 const patch=(v:Partial<CharacterFeatures>)=>onChange({...state,...v})
 function apply(next:CharacterFeatures):void{onChange(validateCharacterFeatures(next));setError('')}
 function addBundle(bundle:AbilityBundle,category:FeatureCategory='creature',prerequisite=''):void{
  if(blocked)return
  try{const next=assignFeatureBundle(state,bundle,category),root=next.design.components[state.design.components.length]
   apply({...next,assignments:next.assignments.map(a=>a.componentId===root.id?{...a,prerequisite}:a)});setSelected(root.id)
  }catch(e){setError(String(e))}
 }
 function addReference(e:WorkspaceEntry):void{try{const f=featureFromEntry(e);addBundle(f.bundle,f.category,f.prerequisite)}catch(e){setError(String(e))}}
 function remove(id:string):void{try{apply(reconcileFeatureDesign(state,removeCreatureComponent(state.design,id)));if(selected===id)setSelected(null)}catch(e){setError(String(e))}}
 const c=state.design.components.find(x=>x.id===selected),assignment=state.assignments.find(a=>a.componentId===selected)
 return <fieldset className="character-form-fields" disabled={blocked}><legend>Feats, features and abilities</legend>
 <p className="muted">Assign portable copies of reference features and reusable creature abilities. Class, species and background references preserve source text; individual grants and prerequisites are not automatically resolved yet.</p>
 <h4>Shared resource pools</h4><button type="button" className="outline" onClick={()=>patch({pools:[...state.pools,newFeaturePool(crypto.randomUUID())]})}>+ Resource pool</button>
 {state.pools.map(p=><PoolEditor key={p.id} pool={p} referenced={state.assignments.some(a=>a.poolId===p.id)} onChange={v=>patch({pools:state.pools.map(x=>x.id===v.id?v:x)})} onRemove={()=>patch({pools:state.pools.filter(x=>x.id!==p.id)})}/>)}
 <div className="controls wrap-controls"><button type="button" className="outline" onClick={()=>{setLibrary(library==='references'?'none':'references');setQuery('')}}>Feat / origin library</button>
 <button type="button" className="outline" onClick={()=>{setLibrary(library==='abilities'?'none':'abilities');setQuery('')}}>Ability library</button>
 <button type="button" className="primary" onClick={()=>{setCreating(true);setEdit(newAbility())}}>+ Create ability</button></div>
 {library!=='none'&&<section className="inventory-library"><label>Search {library==='references'?'feats and origins':'abilities or creatures'}<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
 {library==='references'&&<label>Source<select value={source} onChange={e=>setSource(e.target.value)}><option value="all">All sources</option><option value="srd">SRD</option><option value="homebrew">Homebrew</option><option value="package">Imported package</option></select></label>}
 <p className="muted">Showing up to 100 results. Search by name. Drag a result or use Add. {library==='abilities'?'Enter a search to include SRD creatures.':''}</p>
 <div className="inventory-library-list">{library==='references'?options.map(e=><div key={entryKey(e)} className="inventory-library-entry" draggable={!blocked} onDragStart={ev=>{ev.dataTransfer.setData(transferType,entryKey(e));ev.dataTransfer.effectAllowed='copy'}}><span>{e.name} · {e.kind} · {e.source}</span><button type="button" className="outline" onClick={()=>addReference(e)}>Add</button></div>):abilities.map(e=><div key={e.key} className="inventory-library-entry" draggable={!blocked} onDragStart={ev=>{ev.dataTransfer.setData(abilityBundleType,serializeBundle(e.bundle));ev.dataTransfer.effectAllowed='copy'}}><span>{e.name} · {e.source}</span><button type="button" className="outline" onClick={()=>addBundle(e.bundle)}>Add</button></div>)}</div></section>}
 <div className={'inventory-drop'+(drag?' inventory-drop-active':'')} onDragOver={e=>{if(!blocked&&[transferType,abilityBundleType,abilityTransferType].some(t=>e.dataTransfer.types.includes(t))){e.preventDefault();e.dataTransfer.dropEffect='copy';setDrag(true)}}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);if(blocked)return;try{if(e.dataTransfer.types.includes(abilityBundleType))addBundle(deserializeBundle(e.dataTransfer.getData(abilityBundleType)));else if(e.dataTransfer.types.includes(abilityTransferType)){const c=deserializeAbility(e.dataTransfer.getData(abilityTransferType));addBundle(abilityBundle({version:1,components:[c]},c.id))}else{const entry=refs.find(x=>entryKey(x)===e.dataTransfer.getData(transferType));if(entry)addReference(entry);else throw new Error('Reference unavailable.')}}catch(err){setError(String(err))}}}>
 <h4>Assigned features ({state.design.components.length})</h4>{!state.design.components.length&&<p className="muted">Drop a feature here or create a custom ability.</p>}
 {state.design.components.map(c=><div key={c.id} className="inventory-library-entry"><span>{c.name} · {c.activation} · {labels[state.assignments.find(a=>a.componentId===c.id)?.category??'custom']}</span><div className="controls wrap-controls">
 <button type="button" className="outline" onClick={()=>setSelected(c.id===selected?null:c.id)}>Settings</button>
 <button type="button" className="outline" onClick={()=>{setCreating(false);setEdit(c)}}>Edit mechanics</button>
 <button type="button" className="outline" onClick={()=>{try{addBundle(abilityBundle(state.design,c.id),state.assignments.find(a=>a.componentId===c.id)?.category??'custom')}catch(e){setError(String(e))}}}>Duplicate</button>
 <button type="button" className="outline campaign-danger" onClick={()=>remove(c.id)}>Remove</button></div></div>)}</div>
 {c&&assignment&&<div className="spell-profile"><h4>{c.name} settings</h4><AssignmentEditor assignment={assignment} component={c} pools={state.pools} onChange={a=>patch({assignments:state.assignments.map(x=>x.componentId===a.componentId?a:x)})}/></div>}
 {edit&&createPortal(<MechanicalAbilityEditor key={edit.id} component={edit} creating={creating} design={creating?{...state.design,components:[...state.design.components,edit]}:state.design} blocked={blocked} onCancel={()=>setEdit(null)} onApply={next=>{apply(reconcileFeatureDesign(state,next));setSelected(edit.id);setEdit(null);setCreating(false)}} context="character"/>,document.body)}
 {error&&<p className="notice" role="alert">{error}</p>}
 </fieldset>
}
export default function CharacterFeaturesView({record,blocked,onChange}:{record:CharacterInput;blocked:boolean;onChange?:(f:CharacterFeatures)=>void}):React.JSX.Element{
 const state=record.features??emptyFeatures(),[notice,setNotice]=useState(''),[error,setError]=useState(''),[confirm,setConfirm]=useState<'turn'|'round'|'day'|null>(null)
 function run(next:()=>CharacterFeatures):void{if(blocked||!onChange)return;try{onChange(next());setError('')}catch(e){setError(String(e))}}
 return <section className="character-sheet"><h3>Feats, features and abilities</h3>
 {!state.design.components.length&&!state.pools.length&&<p className="muted">No assigned features. Add features and resource pools in Edit.</p>}
 {state.pools.map(p=><div key={p.id} className="spell-profile"><strong>{p.name}: {p.max-p.used} / {p.max}</strong><small>Short rest: {p.short} · Long rest: {p.long}</small></div>)}
 {featureCategories.map(category=>{const list=state.design.components.filter(c=>state.assignments.some(a=>a.componentId===c.id&&a.category===category));return list.length?<section key={category}><h4>{labels[category]}</h4>{list.map(c=>{const a=state.assignments.find(a=>a.componentId===c.id)!,reason=featureAvailability(state,c.id),p=state.pools.find(p=>p.id===a.poolId)
 return <details key={c.id} className="inventory-view-item"><summary>{c.name} · {c.activation}{c.usage?' · '+(c.usage.max-a.used)+' / '+c.usage.max+' uses':''}</summary>
 <p className="muted">{c.origin?.name??'Custom'} · {c.review==='manual'?'Mechanical review required':'Structured'}{a.requiredLevel?' · Level '+a.requiredLevel:''}</p>
 {a.prerequisite&&<p>Prerequisites (reference): {a.prerequisite}</p>}
 <p className="character-notes"><DiceText text={componentText(c,state.design)}/></p>
 {c.origin?.attribution&&<p className="muted character-notes">{c.origin.attribution}</p>}
 {p&&<p>Shared cost: {a.poolCost} {p.name} · {p.max-p.used} available</p>}
 {c.recharge&&<p>{a.charged?'Recharge available':'Needs recharge '+c.recharge.min+'–6'}</p>}
 {onChange&&c.activation!=='passive'&&c.activation!=='regional'&&<div className="controls wrap-controls"><button type="button" className="primary" disabled={blocked||reason!==null} onClick={()=>run(()=>useFeature(state,c.id))}>Use {c.name}</button>
 {c.recharge&&!a.charged&&<button type="button" className="outline" disabled={blocked} onClick={()=>run(()=>{const result=attemptFeatureRecharge(state,c.id);setNotice(c.name+' recharge roll: '+result.roll+' — '+(result.recharged?'success':'not recharged'));return result.state})}>Roll recharge d6</button>}{reason&&<small className="muted">{reason}</small>}</div>}
 </details>})}</section>:null})}
 {onChange&&state.design.components.length>0&&<div className="controls wrap-controls">{(['turn','round','day'] as const).map(period=><button key={period} type="button" className="outline" disabled={blocked} onClick={()=>setConfirm(period)}>Recover {period} uses</button>)}</div>}
 {confirm&&onChange&&<div className="notice"><p>Recover eligible {confirm}-based uses?</p><button type="button" className="outline" onClick={()=>setConfirm(null)}>Cancel</button><button type="button" className="primary" disabled={blocked} onClick={()=>{run(()=>recoverFeatureResources(state,confirm));setConfirm(null)}}>Confirm recovery</button></div>}
 {notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="notice">{error}</p>}
 <p className="muted">Short and long rest actions in Spellcasting recover both spell and feature resources. Use records resource expenditure only. Rolls, sequence execution, passive effects, prerequisites and turn action limits require manual resolution.</p>
 </section>
}
