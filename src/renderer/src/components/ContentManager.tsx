// SPDX-License-Identifier: AGPL-3.0-only
import { DiceText } from './DiceRoller'
import ActionModal from './ActionModal'
import MechanicalEditor from './MechanicalEditor'
import { MAX_STRUCTURED_DESCRIPTION } from '../../../shared/mechanics'
import ContentPackages from './ContentPackages'
import RevisionManager from './RevisionManager'
import type { BackupPreferences } from '../../../shared/backup'
import { useEffect, useState } from 'react'
import { contentKinds, contentLabels, filterContent, type ContentKind, type ContentInput, type ContentRecord, type ContentStatus, type ContentAction, type ContentIdentity } from '../../../shared/content'
const blank = (): ContentInput => ({kind:'creature',name:'',description:''})
const identity=(r:ContentRecord):ContentIdentity=>({id:r.id,revisionId:r.revisionId})
const actions:Record<ContentAction,string>={archive:'Archive',delete:'Move to Trash',restore:'Restore',purge:'Permanently Delete'}
export default function ContentManager({blocked,preferences}:{blocked:boolean;preferences:BackupPreferences}): React.JSX.Element {
  const [records,setRecords]=useState<ContentRecord[]|null>(null),[error,setError]=useState(''),[reload,setReload]=useState(0)
  const [kind,setKind]=useState<ContentKind|'all'>('all'),[query,setQuery]=useState(''),[status,setStatus]=useState<ContentStatus>('active'),[source,setSource]=useState('all')
  const [editor,setEditor]=useState<{input:ContentInput;existing?:ContentRecord}|null>(null),[busy,setBusy]=useState(false),[packageWorking,setPackageWorking]=useState(false)
  const [selected,setSelected]=useState<string[]>([]),[pending,setPending]=useState<{action:ContentAction;records:ContentRecord[]}|null>(null),[confirm,setConfirm]=useState(''),[history,setHistory]=useState<string|null>(null)
  const [exportRequest,setExportRequest]=useState<{ids:string[];nonce:number}|null>(null)
  const locked=blocked||busy||packageWorking||!!editor||!!history||!!pending
  useEffect(()=>{let live=true; void window.jdcm.listContent().then(items=>{if(live){setRecords(items);setSelected([]);setError('')}}).catch(e=>{if(live)setError(e instanceof Error?e.message:String(e))});return()=>{live=false}},[reload,blocked])
  async function save():Promise<void>{
    if(!editor||blocked||busy)return
    setBusy(true);setError('')
    try{const {input,existing}=editor;const saved=await window.jdcm.saveContent(input,existing?identity(existing):undefined);setRecords(old=>[...(old??[]).filter(r=>r.id!==saved.id),saved]);setEditor(null);setKind('all');setQuery('');setStatus('active');setSource('all');setSelected([])}
    catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
  }
  async function duplicate(r:ContentRecord):Promise<void>{setBusy(true);setError('');try{const copy=await window.jdcm.duplicateContent(identity(r));setRecords(old=>[...(old??[]),copy]);setStatus('active');setSource('all');setQuery('');setSelected([])}catch(e){setError(String(e))}finally{setBusy(false)}}
  async function execute():Promise<void>{if(!pending||blocked||busy)return;setBusy(true);setError('');try{setRecords(await window.jdcm.administerContent(pending.records.map(identity),pending.action,confirm));setSelected([]);setPending(null);setConfirm('')}catch(e){setError(String(e))}finally{setBusy(false)}}
  function ask(action:ContentAction,items:ContentRecord[]):void{setPending({action,records:items});setConfirm('');setError('')}
  const all=records??[], sources=[...new Map(all.flatMap(r=>(r.packages??[]).map(p=>[p.id,p.name] as const))).entries()]
  const scoped=all.filter(r=>r.status===status&&(source==='all'||(source==='homebrew'?!r.packages?.length:r.packages?.some(p=>p.id===source))))
  const filtered=filterContent(scoped,kind,query), picked=filtered.filter(r=>selected.includes(r.id))
  const toggle=(id:string,checked:boolean):void=>setSelected(old=>checked?[...new Set([...old,id])]:old.filter(x=>x!==id))
  function exportSelected():void{setExportRequest(old=>({ids:picked.map(r=>r.id),nonce:(old?.nonce??0)+1}))}
  const viewPackage=(id:string):void=>{setSource(id);setKind('all');setQuery('');setStatus('active');setSelected([])}
  return <>
    <p className="eyebrow">REUSABLE HOMEBREW</p>
    <div className="campaign-heading"><div><h1>Content Manager</h1><p className="subtitle">Build a local library of content, available across campaigns.</p></div><button className="primary" disabled={locked||!records} onClick={()=>{setError('');setEditor({input:{...blank(),kind:kind==='all'?'creature':kind}})}}>+ New Content</button></div>
    <p className="muted">Create descriptive drafts or add mechanical properties. Artwork and campaign associations are not yet available.</p>
    {records&&<ContentPackages records={records} blocked={blocked||busy||!!editor||!!history||!!pending} preferences={preferences} onChanged={()=>setReload(n=>n+1)} exportRequest={exportRequest} onViewPackage={viewPackage} onWorking={setPackageWorking}/>}
    {error&&!editor&&!pending&&<p role="alert" className="notice">{error} <button className="outline" disabled={busy} onClick={()=>{setError('');setPending(null);setReload(n=>n+1)}}>Reload library</button></p>}
    {history&&<RevisionManager id={history} blocked={blocked||busy} onClose={()=>setHistory(null)} onChanged={()=>setReload(n=>n+1)}/>}
    {editor&&<ActionModal titleId="content-editor-title" wide busy={busy} blocked={blocked} initialFocus='input[name="content-name"]' onCancel={()=>{setEditor(null);setError('')}}>
      <form className="campaign-form" onSubmit={e=>{e.preventDefault();void save()}}><h2 id="content-editor-title">{editor.existing?'Edit content':'Create content'}</h2>
      <div className="content-fields"><label>Category<select value={editor.input.kind} disabled={!!editor.existing||busy||blocked} onChange={e=>setEditor({...editor,input:{...editor.input,kind:e.target.value as ContentKind,mechanics:undefined}})}>{contentKinds.map(k=><option key={k} value={k}>{contentLabels[k]}</option>)}</select></label>
      <label>Name<input name="content-name" required maxLength={120} value={editor.input.name} disabled={busy||blocked} onChange={e=>setEditor({...editor,input:{...editor.input,name:e.target.value}})}/></label>
      <label>Description<textarea rows={7} maxLength={editor.input.mechanics?MAX_STRUCTURED_DESCRIPTION:10000} value={editor.input.description} disabled={busy||blocked} onChange={e=>setEditor({...editor,input:{...editor.input,description:e.target.value}})}/></label></div><MechanicalEditor input={editor.input} disabled={busy||blocked} onChange={input=>setEditor({...editor,input})}/>{error&&<p role="alert" className="notice">{error}</p>}<div className="controls wrap-controls editor-actions"><button className="outline" type="button" disabled={busy} onClick={()=>{setEditor(null);setError('')}}>Cancel</button><button className="primary" type="submit" disabled={blocked||busy||!editor.input.name.trim()}>{busy?'Saving…':'Save Content'}</button></div></form></ActionModal>}
    {pending&&<ActionModal titleId="content-action-title" compact busy={busy} blocked={blocked} initialFocus="[data-cancel]" onCancel={()=>{setPending(null);setConfirm('');setError('')}}>
      <h2 id="content-action-title">{actions[pending.action]} {pending.records.length} record(s)?</h2>
      <ul className="action-record-list">{pending.records.map(r=><li key={r.id}>{r.name}</li>)}</ul>
      <p>{pending.action==='purge'?'This permanently removes selected records, revisions and package membership. Existing backups remain untouched.':pending.action==='delete'?'Move the selected records to Trash. They can be restored later.':'This action creates a new revision; previous versions are preserved.'}</p>
      {pending.action==='purge'&&<label className="purge-confirmation">Type DELETE to confirm<input autoComplete="off" value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)}/></label>}
      {error&&<p className="notice" role="alert">{error}</p>}
      <div className="controls wrap-controls editor-actions"><button className="outline" data-cancel disabled={busy} onClick={()=>{setPending(null);setConfirm('');setError('')}}>Cancel</button><button className={pending.action==='purge'||pending.action==='delete'?'outline campaign-danger':'primary'} disabled={busy||blocked||(pending.action==='purge'&&confirm!=='DELETE')} onClick={()=>void execute()}>{busy?'Working…':actions[pending.action]}</button></div>
    </ActionModal>}
    {!records?<p role="status">{error?'Library unavailable.':'Loading content…'}</p>:<>
      <div className="controls wrap-controls" role="group" aria-label="Content status">{(['active','archived','deleted'] as const).map(s=><button key={s} className={s===status?'primary':'outline'} aria-pressed={s===status} onClick={()=>{setStatus(s);setSelected([])}}>{s==='deleted'?'Trash':s==='active'?'Active':'Archived'} ({all.filter(r=>r.status===s).length})</button>)}</div>
      <div className="campaign-tools"><div className="controls wrap-controls" role="group" aria-label="Content category">{(['all',...contentKinds] as const).map(k=><button key={k} className={kind===k?'primary':'outline'} aria-pressed={kind===k} onClick={()=>{setKind(k);setSelected([])}}>{k==='all'?'All':contentLabels[k]} ({scoped.filter(r=>k==='all'||r.kind===k).length})</button>)}</div><div className="campaign-query"><label>Search content<input type="search" placeholder="Name or description" value={query} onChange={e=>{setQuery(e.target.value);setSelected([])}}/></label><label>Source<select value={source} onChange={e=>{setSource(e.target.value);setSelected([])}}><option value="all">All sources</option><option value="homebrew">Homebrew (no package)</option>{sources.map(([id,name])=><option value={id} key={id}>{name} ({id.slice(0,8)})</option>)}</select></label></div></div>
      <div className="controls wrap-controls"><label><input type="checkbox" disabled={locked||!filtered.length} checked={!!filtered.length&&filtered.every(r=>selected.includes(r.id))} onChange={e=>setSelected(e.target.checked?filtered.map(r=>r.id):[])}/> Select all visible</label><span>{picked.length} selected</span>{picked.length>0&&<><button className="outline" disabled={locked} onClick={exportSelected}>Export selected</button>{status==='active'?<button className="outline" disabled={locked} onClick={()=>ask('archive',picked)}>Archive selected</button>:<button className="outline" disabled={locked} onClick={()=>ask('restore',picked)}>Restore selected</button>}{status!=='deleted'?<button className="outline campaign-danger" disabled={locked} onClick={()=>ask('delete',picked)}>Delete selected</button>:<button className="outline campaign-danger" disabled={locked} onClick={()=>ask('purge',picked)}>Permanently delete selected</button>}</>}</div>
      {!filtered.length?<section className="panel"><h2>{records.length?'No matching content':'Your content library is empty'}</h2><p>{records.length?'Try another status, source, category or search term.':'Create a homebrew draft to get started.'}</p></section>:<div className="campaign-grid">{filtered.map(r=><article className="panel campaign-card" key={r.id}><label><input type="checkbox" disabled={locked} checked={selected.includes(r.id)} onChange={e=>toggle(r.id,e.target.checked)}/> Select {r.name}</label><h2>{r.name}</h2><p className="muted">{contentLabels[r.kind]} · {r.mechanics?'Structured homebrew':'Homebrew draft'} · D&D 2024</p>{r.packages?.map(p=><p key={`${p.id}:${p.version}`} className="muted">Package: {p.name} v{p.version} · {p.author} · {p.license||'License not specified'}</p>)}{r.hasRevisionConflict&&<p className="notice">Revision conflict — both histories preserved.</p>}<p className="campaign-description"><DiceText text={r.description||'No description yet.'}/></p><p className="muted">Modified {new Date(r.updatedAt).toLocaleString()}</p><div className="controls wrap-controls"><button className="outline" disabled={locked} onClick={()=>setHistory(r.id)}>{r.hasRevisionConflict?'Resolve Conflict':'Revision History'}</button>{r.status==='active'?<><button className="outline" disabled={locked} onClick={()=>{setError('');setEditor({input:{kind:r.kind,name:r.name,description:r.description,mechanics:r.mechanics},existing:r})}}>Edit {r.name}</button><button className="outline" disabled={locked} onClick={()=>void duplicate(r)}>Duplicate</button><button className="outline" disabled={locked} onClick={()=>ask('archive',[r])}>Archive</button></>:<button className="outline" disabled={locked} onClick={()=>ask('restore',[r])}>Restore</button>}{r.status!=='deleted'?<button className="outline campaign-danger" disabled={locked} onClick={()=>ask('delete',[r])}>Delete</button>:<button className="outline campaign-danger" disabled={locked} onClick={()=>ask('purge',[r])}>Permanently Delete</button>}</div></article>)}</div>}
    </>}
  </>
}
