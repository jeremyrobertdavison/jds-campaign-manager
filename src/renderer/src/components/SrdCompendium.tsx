// SPDX-License-Identifier: AGPL-3.0-only
import { useMemo, useState } from 'react'
import { catalog, metadata, compendiumPages, searchSrd, srdLabels, draftFromSrd, type CompendiumPage } from '../../../shared/srd/catalog'
import type { SrdKind, SrdRecord } from '../../../shared/srd/types'
import type { ContentInput } from '../../../shared/content'
import ActionModal from './ActionModal'
import SrdReferenceText from './SrdReferenceText'
const PAGE_SIZE=50
export default function SrdCompendium({page,blocked}:{page:CompendiumPage;blocked:boolean}):React.JSX.Element {
  const [query,setQuery]=useState(''),[kind,setKind]=useState<SrdKind|'all'>('all'),[offset,setOffset]=useState(0),[selected,setSelected]=useState<SrdRecord|null>(null)
  const [draft,setDraft]=useState<ContentInput|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const kinds:readonly SrdKind[]=compendiumPages[page]
  const results=useMemo(()=>searchSrd(kind==='all'?kinds:[kind],query),[kinds,kind,query])
  const current=results.slice(offset,offset+PAGE_SIZE)
  async function save():Promise<void>{
    if(!draft||busy||blocked)return
    setBusy(true);setError('')
    try{const saved=await window.jdcm.saveContent(draft);setNotice(`Created ${saved.name}. Edit it in Administration → Content Manager.`);setDraft(null);setSelected(null)}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
  }
  return <>
    <p className="eyebrow">BUNDLED SRD {metadata.version}</p><h1>{page}</h1>
    <p className="subtitle">Offline reference library · Protected source records · {catalog.length.toLocaleString()} catalog entries across all compendiums.</p>
    <section className="panel"><p className="muted">Source: SRD {metadata.version} · {metadata.license}. Reference text and tables are adapted from the source PDF.</p><p className="srd-attribution">{metadata.attribution}</p></section>
    {notice&&<p className="notice" role="status">{notice}</p>}
    <div className="campaign-query"><label>Search reference records<input type="search" value={query} placeholder="Name, rules text or field" onChange={e=>{setQuery(e.target.value);setOffset(0)}}/></label>{kinds.length>1&&<label>Category<select value={kind} onChange={e=>{setKind(e.target.value as SrdKind|'all');setOffset(0)}}><option value="all">All categories</option>{kinds.map(k=><option key={k} value={k}>{srdLabels[k]} ({metadata.counts[k]})</option>)}</select></label>}</div>
    <div className="controls wrap-controls"><p role="status">{results.length?`${offset+1}–${Math.min(offset+PAGE_SIZE,results.length)} of ${results.length}`:'No matching records'}</p><button className="outline" disabled={offset===0} onClick={()=>setOffset(o=>Math.max(0,o-PAGE_SIZE))}>Previous</button><button className="outline" disabled={offset+PAGE_SIZE>=results.length} onClick={()=>setOffset(o=>o+PAGE_SIZE)}>Next</button></div>
    <div className="campaign-grid">{current.map(r=><article className="panel campaign-card" key={r.id}><h2>{r.name}</h2><p className="muted">{srdLabels[r.kind]} · SRD p. {r.pageStart}</p>{r.kind==='creature'&&<p>CR {r.fields.challengeRating} · AC {r.fields.armorClass} · HP {r.fields.hitPoints}</p>}{r.kind==='spell'&&<p>{r.fields.level==='0'?'Cantrip':`Level ${r.fields.level}`} · {r.fields.school}</p>}<button className="outline" onClick={()=>{setSelected(r);setNotice('');setError('')}}>View reference</button></article>)}</div>
    {selected&&!draft&&<ActionModal titleId="srd-reference-title" wide onCancel={()=>setSelected(null)}><h2 id="srd-reference-title">{selected.name}</h2><p className="muted">Read-only · {srdLabels[selected.kind]} · SRD {metadata.version}, page{selected.pageStart===selected.pageEnd?'':'s'} {selected.pageStart}{selected.pageStart===selected.pageEnd?'':`–${selected.pageEnd}`}</p>{Object.keys(selected.fields).length>0&&<dl className="details srd-fields">{Object.entries(selected.fields).map(([k,v])=><div key={k}><dt>{k.replace(/([A-Z])/g,' $1')}</dt><dd>{v}</dd></div>)}</dl>}<SrdReferenceText record={selected}/><p className="srd-attribution">{metadata.attribution}</p><div className="controls wrap-controls editor-actions"><button className="outline" onClick={()=>setSelected(null)}>Close</button>{draftFromSrd(selected)&&<button className="primary" disabled={blocked} onClick={()=>{setDraft(draftFromSrd(selected));setError('')}}>Create homebrew draft</button>}</div></ActionModal>}
    {draft&&<ActionModal titleId="srd-copy-title" busy={busy} blocked={blocked} initialFocus='input[name="srd-copy-name"]' onCancel={()=>{setDraft(null);setError('')}}><form className="campaign-form" onSubmit={e=>{e.preventDefault();void save()}}><h2 id="srd-copy-title">Create homebrew draft</h2><p>A new independent record will be saved to Content Manager. The original source remains unchanged. This is a text draft, not yet a structured stat block.</p><label>Name<input name="srd-copy-name" maxLength={120} required value={draft.name} disabled={busy||blocked} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><p className="muted">Source text and attribution will be included in the new record.</p>{error&&<p role="alert" className="notice">{error}</p>}<div className="controls wrap-controls editor-actions"><button type="button" className="outline" disabled={busy} onClick={()=>{setDraft(null);setError('')}}>Cancel</button><button type="submit" className="primary" disabled={busy||blocked||!draft.name.trim()}>{busy?'Saving…':'Create copy'}</button></div></form></ActionModal>}
  </>
}
