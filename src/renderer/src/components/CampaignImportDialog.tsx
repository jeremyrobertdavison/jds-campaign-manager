// SPDX-License-Identifier: AGPL-3.0-only
import { DiceText } from './DiceRoller'
import ActionModal from './ActionModal'
import { useState } from 'react'
import type { CampaignArchivePreview } from '../../../shared/backup'

export default function CampaignImportDialog({preview,busy,error,onCancel,onImport}:{preview:CampaignArchivePreview;busy:boolean;error:string;onCancel:()=>void;onImport:(mode:'merge'|'copy',name:string)=>void}):React.JSX.Element {
  const [mode,setMode]=useState<'merge'|'copy'>('merge')
  const [name,setName]=useState(`${preview.campaign.name.slice(0,113)} (Copy)`)
  const c=preview.campaign, plan=preview.campaigns[0]
  return <ActionModal titleId="campaign-import-title" busy={busy} initialFocus="#campaign-import-title" onCancel={onCancel}>
    <div className="campaign-form"><h2 id="campaign-import-title" tabIndex={-1}>Import Campaign</h2>
    <p className="notice" role="status">Archive validation successful.</p>
    <p className="muted" style={{overflowWrap:'anywhere'}}>{preview.inspection.path}</p>
    <div className="campaign-cover campaign-cover-wide campaign-cover-placeholder">{preview.bannerDataUrl ? <img src={preview.bannerDataUrl} alt="Campaign banner" /> : <span className="muted">No campaign banner</span>}</div>
    <h3>{c.name}</h3><p className="campaign-description"><DiceText text={c.description || 'No description yet.'}/></p>
    <p>D&D 2024 · {c.status==='deleted'?'In Trash':c.status} · {preview.inspection.revisionCount} revisions · {preview.inspection.blobCount} artwork blobs</p>
    <h4>Campaign characters and NPCs ({preview.characters.length})</h4>
    {preview.characters.length ? <ul>{preview.characters.map(c=><li key={c.id}>{c.name} · {c.kind==='character'?'PC':'NPC'} · {mode==='copy'?'Independent copy':c.disposition}{mode==='merge'&&c.hasConflict?' · divergent history preserved':''}</li>)}</ul> : <p className="muted">No character records in this archive.</p>}
    <fieldset disabled={busy}><legend>Import options</legend>
      <label><input type="radio" name="campaign-import-mode" checked={mode==='merge'} onChange={()=>setMode('merge')} /> Import or merge campaign</label>
      <p className="muted">Preserve identity and revision history. Result: {plan.disposition}{plan.hasConflict?' — divergent history preserved':''}.</p>
      <label><input type="radio" name="campaign-import-mode" checked={mode==='copy'} onChange={()=>setMode('copy')} /> Import as a new campaign</label>
      <p className="muted">Start an independent active campaign from the exported current version, banner and current character records. All copied records get new identities. The original history stays in the archive.</p>
      {mode==='copy' && <label>New campaign name<input value={name} maxLength={120} onChange={e=>setName(e.target.value)} /></label>}
    </fieldset>
    <label><input type="checkbox" checked disabled /> Create a safety backup before importing (required)</label>
    <p className="muted">Unrelated campaigns, reusable content and local preferences are preserved. Only import archives you trust.</p>
    {error&&<p role="alert" className="notice">{error} Close and preview the campaign again before retrying.</p>}
    <div className="controls editor-actions"><button className="outline" disabled={busy} onClick={onCancel}>{error?'Close':'Cancel'}</button><button className="primary" disabled={busy||!!error||(mode==='copy'&&!name.trim())} onClick={()=>onImport(mode,name)}>{busy?'Importing…':'Import Campaign'}</button></div>
    </div>
  </ActionModal>
}
