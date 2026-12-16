// SPDX-License-Identifier: AGPL-3.0-only
import { useMemo, useState } from 'react'
import type { ContentIdentity } from '../../../shared/content'
import type { CreatureDraft } from '../../../shared/creatureWorkspace'
import { foundryProfiles, type FoundryProfile } from '../../../shared/foundry'
import { exportFoundryNpc } from '../../../shared/foundryNpc'
import ActionModal from './ActionModal'

export default function FoundryNpcExport({draft,identity,blocked,onClose,onComplete,onBusy}:{draft:CreatureDraft;identity:ContentIdentity;blocked:boolean;onClose:()=>void;onComplete:(notice:string)=>void;onBusy:(busy:boolean)=>void}):React.JSX.Element {
 const [profile,setProfile]=useState<FoundryProfile>('14'),[portrait,setPortrait]=useState(Boolean(draft.mechanics.fields.artPortraitId)),[token,setToken]=useState(Boolean(draft.mechanics.fields.artTokenId)),[provenance,setProvenance]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const preview=useMemo(()=>{try{return {result:exportFoundryNpc(draft,profile,provenance),error:''}}catch(e){return {result:null,error:e instanceof Error?e.message:String(e)}}},[draft,profile,provenance])
 async function run(){if(blocked||busy||!preview.result)return;setBusy(true);onBusy(true);setError('');try{const result=await window.jdcm.exportFoundryNpc(identity,{profile,portrait,token,provenance});if(result)onComplete('Exported Foundry NPC to '+result.path+' ('+result.artworkCount+' artwork files).')}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false);onBusy(false)}}
 const items=preview.result?.actor.items??[],activities=items.reduce((n,i)=>n+Object.keys(i.system.activities).length,0)
 return <ActionModal titleId="foundry-npc-title" wide blocked={blocked} busy={busy} onCancel={onClose}>
 <p className="eyebrow">NATIVE NPC ACTOR</p><h2 id="foundry-npc-title">Export Creature to Foundry VTT</h2><h3>{draft.name}</h3><p className="muted">Saved revision · CR {draft.mechanics.fields.challengeRating||'Unassigned'}</p>
 <fieldset disabled={blocked||busy}><legend>Target Foundry version</legend>{(Object.keys(foundryProfiles) as FoundryProfile[]).map(v=><label key={v}><input type="radio" name="foundry-profile" checked={profile===v} onChange={()=>setProfile(v)}/> Foundry V{v} — D&amp;D5e {foundryProfiles[v]}</label>)}</fieldset>
 <fieldset disabled={blocked||busy}><legend>Export options</legend><label><input type="checkbox" checked={portrait} disabled={!draft.mechanics.fields.artPortraitId} onChange={e=>setPortrait(e.target.checked)}/> Include creature portrait</label><label><input type="checkbox" checked={token} disabled={!draft.mechanics.fields.artTokenId} onChange={e=>setToken(e.target.checked)}/> Include prototype token artwork</label><label><input type="checkbox" checked={provenance} onChange={e=>setProvenance(e.target.checked)}/> Include JDCM source provenance</label></fieldset>
 {preview.result&&<><h3>Compatibility report</h3><p>{items.length} embedded features · {activities} native activities · {items.filter(i=>!Object.keys(i.system.activities).length).length} descriptive/passive features</p><p className="muted">Review these warnings before importing. Generated data is not proof of runtime compatibility.</p><ul>{preview.result.warnings.map(w=><li key={w}>{w}</li>)}</ul></>}
 <h3>Export contents</h3><p>Actor JSON, compatibility and import instructions, {Number(portrait)+Number(token)} selected image files. Extract the ZIP and copy the artwork to matching paths in Foundry user data before importing the Actor. No modules or scripts are installed.</p>
 {(error||preview.error)&&<p className="notice" role="alert">{error||preview.error}</p>}
 <div className="controls wrap-controls"><button className="outline" disabled={busy} onClick={onClose}>Cancel</button><button className="primary" disabled={blocked||busy||!preview.result} onClick={()=>void run()}>{busy?'Exporting…':'Export for Foundry V'+profile}</button></div></ActionModal>
}
