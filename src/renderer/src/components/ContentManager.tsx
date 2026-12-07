// SPDX-License-Identifier: AGPL-3.0-only
import ContentPackages from './ContentPackages'
import type { BackupPreferences } from '../../../shared/backup'
import { useEffect, useState } from 'react'
import { contentKinds, contentLabels, filterContent, type ContentKind, type ContentInput, type ContentRecord } from '../../../shared/content'
const blank = (): ContentInput => ({kind:'creature',name:'',description:''})
export default function ContentManager({blocked,preferences}:{blocked:boolean;preferences:BackupPreferences}): React.JSX.Element {
  const [records,setRecords]=useState<ContentRecord[]|null>(null)
  const [error,setError]=useState('')
  const [reload,setReload]=useState(0)
  const [kind,setKind]=useState<ContentKind|'all'>('all')
  const [query,setQuery]=useState('')
  const [editor,setEditor]=useState<{input:ContentInput;existing?:ContentRecord}|null>(null)
  const [busy,setBusy]=useState(false)
  useEffect(()=>{let live=true; void window.jdcm.listContent().then(items=>{if(live){setRecords(items);setError('')}}).catch(e=>{if(live)setError(e instanceof Error?e.message:String(e))});return()=>{live=false}},[reload,blocked])
  async function save():Promise<void>{
    if(!editor||blocked||busy)return
    setBusy(true);setError('')
    try{const {input,existing}=editor;const saved=await window.jdcm.saveContent(input,existing?{id:existing.id,revisionId:existing.revisionId}:undefined);setRecords(old=>[...(old??[]).filter(r=>r.id!==saved.id),saved]);setEditor(null);setKind('all');setQuery('')}
    catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
  }
  const filtered=filterContent(records??[],kind,query)
  return <>
    <p className="eyebrow">REUSABLE HOMEBREW</p>
    <div className="campaign-heading"><div><h1>Content Manager</h1><p className="subtitle">Build a local library of content drafts, available across campaigns.</p></div><button className="primary" disabled={blocked||busy||!records||!!editor} onClick={()=>{setError('');setEditor({input:{...blank(),kind:kind==='all'?'creature':kind}})}}>+ New Content</button></div>
    <p className="muted">Drafts contain names and descriptive text. Rules-specific mechanics, artwork, and campaign associations are not yet available.</p>
    {records&&<ContentPackages records={records} blocked={blocked||busy||!!editor} preferences={preferences} onChanged={()=>setReload(n=>n+1)}/>}
    {error&&<p role="alert" className="notice">{error} <button className="outline" disabled={busy} onClick={()=>{setError('');setReload(n=>n+1)}}>Reload library</button></p>}
    {editor&&<section className="panel"><h2>{editor.existing?'Edit content':'Create content'}</h2><form onSubmit={e=>{e.preventDefault();void save()}}>
      <div className="content-fields">
      <label>Category<select value={editor.input.kind} disabled={!!editor.existing||busy||blocked} onChange={e=>setEditor({...editor,input:{...editor.input,kind:e.target.value as ContentKind}})}>{contentKinds.map(k=><option key={k} value={k}>{contentLabels[k]}</option>)}</select></label>
      <label>Name<input required maxLength={120} value={editor.input.name} disabled={busy||blocked} onChange={e=>setEditor({...editor,input:{...editor.input,name:e.target.value}})}/></label>
      <label>Description<textarea rows={7} maxLength={10000} value={editor.input.description} disabled={busy||blocked} onChange={e=>setEditor({...editor,input:{...editor.input,description:e.target.value}})}/></label>
      </div><div className="controls wrap-controls"><button className="outline" type="button" disabled={busy} onClick={()=>{setEditor(null);setError('')}}>Cancel</button><button className="primary" type="submit" disabled={blocked||busy||!editor.input.name.trim()}>{busy?'Saving…':'Save Content'}</button></div></form></section>}
    {!records?<p role="status">{error?'Library unavailable.':'Loading content…'}</p>:<>
      <div className="campaign-tools"><div className="controls wrap-controls" role="group" aria-label="Content category">{(['all',...contentKinds] as const).map(k=><button key={k} className={kind===k?'primary':'outline'} aria-pressed={kind===k} onClick={()=>setKind(k)}>{k==='all'?'All':contentLabels[k]} ({records.filter(r=>k==='all'||r.kind===k).length})</button>)}</div><div className="campaign-query"><label>Search content<input type="search" placeholder="Name or description" value={query} onChange={e=>setQuery(e.target.value)}/></label></div></div>
      {!filtered.length?<section className="panel"><h2>{records.length?'No matching content':'Your content library is empty'}</h2><p>{records.length?'Try another category or search term.':'Create a homebrew draft to get started.'}</p></section>:<div className="campaign-grid">{filtered.map(r=><article className="panel campaign-card" key={r.id}><h2>{r.name}</h2><p className="muted">{contentLabels[r.kind]} · Homebrew draft · D&D 2024</p>{r.packages?.map(p=><p key={`${p.id}:${p.version}`} className="muted">Package: {p.name} v{p.version} · {p.author} · {p.license||'License not specified'}</p>)}{r.hasRevisionConflict&&<p className="notice">Revision conflict — both histories preserved.</p>}<p className="campaign-description">{r.description||'No description yet.'}</p><p className="muted">Modified {new Date(r.updatedAt).toLocaleString()}</p><button className="outline" disabled={busy||blocked||!!editor} onClick={()=>{setError('');setEditor({input:{kind:r.kind,name:r.name,description:r.description},existing:r})}}>Edit {r.name}</button></article>)}</div>}
    </>}
  </>
}
