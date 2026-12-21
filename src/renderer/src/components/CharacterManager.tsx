// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { CampaignSummary, CampaignStatus } from '../../../shared/campaign'
import { characterAbilities, characterInput, characterModifier, filterCharacters, newCharacterDraft, validateCharacter,
  type CharacterAction, type CharacterInput, type CharacterKind, type CharacterRecord, type CharacterSort } from '../../../shared/character'
import ActionModal from './ActionModal'
import CharacterSheet, { CharacterSheetEditor } from './CharacterSheet'
import InventoryView, { CharacterInventoryEditor } from './CharacterInventory'
import SpellcastingView, { SpellcastingEditor } from './CharacterSpellcasting'
import { restoreSpellResources, type SpellcastingState } from '../../../shared/characterSpellcasting'
import CharacterFeaturesView, { CharacterFeaturesEditor } from './CharacterFeatures'
import { recoverFeatureResources, type CharacterFeatures } from '../../../shared/characterFeatures'
import { equipmentArmorClass } from '../../../shared/characterInventory'

const tabs: { value: CampaignStatus; label: string }[] = [
  { value: 'active', label: 'Active' }, { value: 'archived', label: 'Archived' }, { value: 'deleted', label: 'Trash' }
]
const display = (value: number | null) => value === null ? '—' : String(value)
const labelFor = (kind: CharacterKind) => kind === 'character' ? 'Character' : 'NPC'
const identity = (record: CharacterRecord) => ({ id: record.id, revisionId: record.revisionId })
const subtitle = (record: CharacterInput) => [record.species, record.className, record.level === null ? '' : 'Level ' + record.level].filter(Boolean).join(' · ') || 'Character details not entered'
const abilityNames = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' }
type Dialog = { type: 'edit'; record?: CharacterRecord } | { type: 'view'; record: CharacterRecord } |
  { type: 'action'; record: CharacterRecord; action: CharacterAction | 'duplicate' }

function StatBlock({record}: {record: CharacterInput}): React.JSX.Element {
  return <div className="character-stat-block">
    <dl className="character-vitals"><div><dt>Armor Class</dt><dd>{display(equipmentArmorClass(record).value)}</dd></div>
      <div><dt>Hit Points</dt><dd>{display(record.currentHP)} / {display(record.maxHP)}</dd></div>
      <div><dt>Temp HP</dt><dd>{display(record.temporaryHP)}</dd></div><div><dt>Speed</dt><dd>{record.speed || '—'}</dd></div></dl>
    <div className="character-abilities">{characterAbilities.map(a=>{
      const modifier=characterModifier(record.abilityScores[a])
      return <div key={a} title={abilityNames[a]}><strong>{a.toUpperCase()}</strong><span>{display(record.abilityScores[a])}</span><small>{modifier===null?'—':modifier>=0?'+'+modifier:String(modifier)}</small></div>
    })}</div>
  </div>
}

function NumberField({label,value,min,max,onChange}: {label:string;value:number|null;min:number;max:number;onChange:(value:number|null)=>void}): React.JSX.Element {
  return <label>{label}<input type="number" min={min} max={max} step={1} value={value??''} placeholder="Unset"
    onChange={e=>onChange(e.target.value===''?null:Number(e.target.value))}/></label>
}

function CharacterEditor({campaignId,kind,record,blocked,onCancel,onSaved}: {
  campaignId:string;kind:CharacterKind;record?:CharacterRecord;blocked:boolean;onCancel:()=>void;onSaved:(r:CharacterRecord)=>void
}): React.JSX.Element {
  const [draft,setDraft]=useState(()=>record?characterInput(record):newCharacterDraft(kind))
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  const lock=useRef(false)
  const title=labelFor(kind)
  function field<K extends keyof CharacterInput>(key:K,value:CharacterInput[K]):void {setDraft(old=>({...old,[key]:value}))}
  async function save(e:FormEvent<HTMLFormElement>):Promise<void>{
    e.preventDefault()
    if(lock.current||blocked)return
    lock.current=true;setBusy(true);setError('')
    try{const saved=await window.jdcm.saveCharacter(campaignId,validateCharacter(draft),record?identity(record):undefined);onSaved(saved)}
    catch(e){setError(String(e))}
    finally{lock.current=false;setBusy(false)}
  }
  return <ActionModal titleId="character-editor-title" busy={busy} blocked={blocked} wide initialFocus="#character-name" canCancel={()=>!lock.current} onCancel={onCancel}>
    <form className="campaign-form" onSubmit={e=>void save(e)}>
      <div><p className="eyebrow">D&amp;D 2024 · CAMPAIGN ROSTER</p><h2 id="character-editor-title">{record?'Edit':'Create'} {title}</h2></div>
      <fieldset disabled={busy||blocked} className="character-form-fields"><legend>Identity and details</legend>
        <label htmlFor="character-name">Name</label><input id="character-name" value={draft.name} maxLength={120} required onChange={e=>field('name',e.target.value)}/>
        <div className="character-fields">
          {kind==='character'&&<label>Player name<input value={draft.playerName} maxLength={120} onChange={e=>field('playerName',e.target.value)}/></label>}
          <label>Species<input value={draft.species} maxLength={120} onChange={e=>field('species',e.target.value)}/></label>
          <label>Class / profession<input value={draft.className} maxLength={120} onChange={e=>field('className',e.target.value)}/></label>
          <NumberField label="Level" value={draft.level} min={1} max={20} onChange={v=>field('level',v)}/>
        </div>
      </fieldset>
      <fieldset disabled={busy||blocked} className="character-form-fields"><legend>Ability scores</legend>
        <div className="character-fields character-score-fields">{characterAbilities.map(a=><NumberField key={a} label={abilityNames[a]} value={draft.abilityScores[a]} min={1} max={30}
          onChange={v=>setDraft(old=>({...old,abilityScores:{...old.abilityScores,[a]:v}}))}/>)}</div>
      </fieldset>
      <fieldset disabled={busy||blocked} className="character-form-fields"><legend>Combat statistics</legend>
        <div className="character-fields">
          <NumberField label="Armor class" value={draft.armorClass} min={0} max={99} onChange={v=>field('armorClass',v)}/>
          <NumberField label="Maximum HP" value={draft.maxHP} min={0} max={100000} onChange={v=>field('maxHP',v)}/>
          <NumberField label="Current HP" value={draft.currentHP} min={0} max={100000} onChange={v=>field('currentHP',v)}/>
          <NumberField label="Temporary HP" value={draft.temporaryHP} min={0} max={100000} onChange={v=>field('temporaryHP',v)}/>
          <label>Movement<input value={draft.speed} maxLength={200} placeholder="30 ft., fly 60 ft." onChange={e=>field('speed',e.target.value)}/></label>
        </div>
        <label>Notes<textarea rows={5} maxLength={10000} value={draft.notes} onChange={e=>field('notes',e.target.value)}/></label>
      </fieldset>
      <CharacterSheetEditor draft={draft} blocked={busy||blocked} onChange={sheet=>field('sheet',sheet)}/>
      <CharacterInventoryEditor draft={draft} blocked={busy||blocked} onChange={inventory=>field('inventory',inventory)}/>
      <SpellcastingEditor draft={draft} blocked={busy||blocked} onChange={spellcasting=>field('spellcasting',spellcasting)}/>
      <CharacterFeaturesEditor draft={draft} blocked={busy||blocked} onChange={features=>field('features',features)}/>
      <p className="muted">Blank numbers remain unknown; no class, species, armor or hit point rules are applied automatically. All changes are local until saved.</p>
      {error&&<p className="notice" role="alert">{error}</p>}
      <div className="controls editor-actions"><button type="button" className="outline" disabled={busy} onClick={onCancel}>Cancel</button>
        <button type="submit" className="primary" disabled={busy||blocked||!draft.name.trim()}>{busy?'Saving…':record?'Save changes':'Create '+title}</button></div>
    </form>
  </ActionModal>
}

function CharacterActionDialog({campaignId,record,action,blocked,onCancel,onSaved}: {
  campaignId:string;record:CharacterRecord;action:CharacterAction|'duplicate';blocked:boolean;onCancel:()=>void;onSaved:(r:CharacterRecord)=>void
}): React.JSX.Element {
  const [busy,setBusy]=useState(false),[error,setError]=useState('')
  const lock=useRef(false)
  const title=action==='delete'?'Move to Trash':action==='duplicate'?'Duplicate':action==='archive'?'Archive':'Restore'
  async function confirm():Promise<void>{
    if(lock.current||blocked)return
    lock.current=true;setBusy(true);setError('')
    try{onSaved(await (action==='duplicate'?window.jdcm.duplicateCharacter(campaignId,identity(record)):window.jdcm.changeCharacterStatus(campaignId,identity(record),action)))}
    catch(e){setError(String(e))}
    finally{lock.current=false;setBusy(false)}
  }
  return <ActionModal titleId="character-action-title" busy={busy} blocked={blocked} compact initialFocus="#character-action-cancel" canCancel={()=>!lock.current} onCancel={onCancel}>
    <div className="campaign-form"><h2 id="character-action-title">{title} {record.name}?</h2>
      <p>{action==='duplicate'?'Create an independent record from the current details. Original identity and history are unchanged.':
        action==='delete'?'Move this record to Trash. It remains recoverable and all history is preserved.':
        action==='archive'?'Remove this record from the active roster without deleting it.':'Return this record to the active roster.'}</p>
      {error&&<p role="alert" className="notice">{error}</p>}
      <div className="controls editor-actions"><button id="character-action-cancel" className="outline" disabled={busy} onClick={onCancel}>Cancel</button>
        <button className="primary" disabled={busy||blocked} onClick={()=>void confirm()}>{busy?'Working…':title}</button></div>
    </div>
  </ActionModal>
}

export default function CharacterManager({campaign,kind,blocked}: {campaign:CampaignSummary;kind:CharacterKind;blocked:boolean}):React.JSX.Element {
  const [records,setRecords]=useState<CharacterRecord[]|null>(null)
  const [error,setError]=useState(''),[reload,setReload]=useState(0)
  const [status,setStatus]=useState<CampaignStatus>('active'),[search,setSearch]=useState(''),[sort,setSort]=useState<CharacterSort>('name')
  const [dialog,setDialog]=useState<Dialog|null>(null),[notice,setNotice]=useState('')
  const [castingBusy,setCastingBusy]=useState(false),[castingError,setCastingError]=useState('')
  const castingLock=useRef(false)
  const title=labelFor(kind)
  useEffect(()=>{
    let active=true
    void window.jdcm.listCharacters(campaign.id).then(value=>{if(active){setRecords(value);setError('')}})
      .catch(e=>{if(active){setRecords(null);setError(String(e))}})
    return()=>{active=false}
  },[campaign.id,reload])
  const visible=filterCharacters(records??[],campaign.id,kind,status,search,sort)
  const canWrite=!blocked&&campaign.status==='active'&&records!==null&&!error
  async function saveResources(record:CharacterRecord,patch:Partial<{spellcasting:SpellcastingState;features:CharacterFeatures}>):Promise<void>{
    if(castingLock.current||!canWrite||record.status!=='active'||record.hasRevisionConflict)return
    castingLock.current=true;setCastingBusy(true);setCastingError('')
    try{
      const updated=await window.jdcm.saveCharacter(campaign.id,validateCharacter({...characterInput(record),...patch}),identity(record))
      setRecords(old=>[...(old??[]).filter(r=>r.id!==updated.id),updated])
      setDialog(old=>old?.type==='view'&&old.record.id===updated.id?{type:'view',record:updated}:old)
      setNotice(updated.name+' resources saved.')
    }catch(e){setCastingError(String(e))}
    finally{castingLock.current=false;setCastingBusy(false)}
  }
  function create():void {setDialog({type:'edit'});setNotice('')}
  function saved(record:CharacterRecord):void{
    setRecords(old=>[...(old??[]).filter(r=>r.id!==record.id),record])
    setDialog(null);setStatus(record.status);setSearch('');setNotice(record.name+' saved.')
  }
  return <>
    <p className="eyebrow">CAMPAIGN ROSTER</p>
    <div className="campaign-heading"><div><h1>{kind==='character'?'Characters':'NPCs'}</h1>
      <p className="subtitle">{campaign.name} · {kind==='character'?'Player characters':'Non-player characters'}</p></div>
      <div className="controls wrap-controls"><button className="outline" disabled={blocked} onClick={()=>{setRecords(null);setError('');setReload(n=>n+1)}}>Refresh</button>
      <button className="primary" disabled={!canWrite} onClick={create}>+ New {title}</button></div></div>
    {notice&&<p role="status" className="notice">{notice}</p>}
    {error&&<p role="alert" className="notice">{error}</p>}
    {!error&&records===null&&<p role="status">Loading roster…</p>}
    {records!==null&&<>
      <div className="campaign-tools"><div className="controls wrap-controls" role="group" aria-label={title+' status'}>
        {tabs.map(t=><button key={t.value} className={status===t.value?'primary':'outline'} aria-pressed={status===t.value} onClick={()=>setStatus(t.value)}>
          {t.label} ({records.filter(r=>r.kind===kind&&r.status===t.value).length})</button>)}</div>
        <div className="campaign-query"><label>Search {kind==='character'?'characters':'NPCs'}<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, player, class, species or notes"/></label>
          <label>Sort by<select value={sort} onChange={e=>setSort(e.target.value as CharacterSort)}><option value="name">Name (A–Z)</option><option value="modified">Recently modified</option><option value="created">Newest created</option></select></label></div>
      </div>
      {status==='deleted'&&<p className="muted">Records in Trash are recoverable. Permanent deletion is not available in this stage.</p>}
      {visible.length===0?<section className="panel campaign-empty"><h2>{search.trim()?'No matching records':'No '+status+' '+(kind==='character'?'characters':'NPCs')}</h2>
        {search.trim()?<button className="outline" onClick={()=>setSearch('')}>Clear search</button>:status==='active'?<button className="primary" disabled={!canWrite} onClick={create}>Create {title}</button>:null}</section>:
      <div className="campaign-grid character-grid">{visible.map(r=><article key={r.id} className="panel campaign-card">
        <div><h2>{r.name}</h2><p className="muted">{subtitle(r)}{r.playerName?' · '+r.playerName:''}</p></div>
        {r.hasRevisionConflict&&<p className="notice">Revision conflict — both histories preserved. Editing is disabled until resolution is supported.</p>}
        <StatBlock record={r}/>
        <p className="character-note-preview">{r.notes||'No notes yet.'}</p>
        <p className="muted campaign-date">Modified {new Date(r.updatedAt).toLocaleString()}</p>
        <div className="controls wrap-controls card-actions">
          <button className="primary" onClick={()=>{setCastingError('');setDialog({type:'view',record:r})}}>View</button>
          {r.status==='active'?<>
            <button className="outline" disabled={!canWrite||r.hasRevisionConflict} onClick={()=>setDialog({type:'edit',record:r})}>Edit</button>
            <button className="outline" disabled={!canWrite||r.hasRevisionConflict} onClick={()=>setDialog({type:'action',record:r,action:'duplicate'})}>Duplicate</button>
            <button className="outline" disabled={!canWrite||r.hasRevisionConflict} onClick={()=>setDialog({type:'action',record:r,action:'archive'})}>Archive</button>
          </>:<button className="outline" disabled={!canWrite||r.hasRevisionConflict} onClick={()=>setDialog({type:'action',record:r,action:'restore'})}>Restore</button>}
          {r.status!=='deleted'&&<button className="outline campaign-danger" disabled={!canWrite||r.hasRevisionConflict} onClick={()=>setDialog({type:'action',record:r,action:'delete'})}>Trash</button>}
        </div>
      </article>)}</div>}
    </>}
    {dialog?.type==='edit'&&<CharacterEditor campaignId={campaign.id} kind={kind} record={dialog.record} blocked={blocked} onCancel={()=>setDialog(null)} onSaved={saved}/>}
    {dialog?.type==='action'&&<CharacterActionDialog campaignId={campaign.id} record={dialog.record} action={dialog.action} blocked={blocked} onCancel={()=>setDialog(null)} onSaved={saved}/>}
    {dialog?.type==='view'&&<ActionModal titleId="character-detail-title" wide busy={castingBusy} canCancel={()=>!castingLock.current} onCancel={()=>{if(!castingLock.current)setDialog(null)}} initialFocus="#character-detail-title">
      <div className="campaign-form"><div><p className="eyebrow">{title.toUpperCase()} · {dialog.record.status.toUpperCase()}</p><h2 tabIndex={-1} id="character-detail-title">{dialog.record.name}</h2>
        <p>{subtitle(dialog.record)}{dialog.record.playerName?' · Player: '+dialog.record.playerName:''}</p></div>
        <StatBlock record={dialog.record}/><CharacterSheet record={dialog.record}/><InventoryView record={dialog.record}/><SpellcastingView record={dialog.record} blocked={blocked||castingBusy} onChange={canWrite&&dialog.record.status==='active'&&!dialog.record.hasRevisionConflict?s=>{void saveResources(dialog.record,{spellcasting:s})}:undefined} onRest={canWrite&&dialog.record.status==='active'&&!dialog.record.hasRevisionConflict?rest=>{const record=dialog.record;void saveResources(record,{...(record.spellcasting?{spellcasting:restoreSpellResources(record.spellcasting,rest)}:{}),...(record.features?{features:recoverFeatureResources(record.features,rest)}:{})})}:undefined}/><CharacterFeaturesView record={dialog.record} blocked={blocked||castingBusy} onChange={canWrite&&dialog.record.status==='active'&&!dialog.record.hasRevisionConflict?features=>{void saveResources(dialog.record,{features})}:undefined}/>{castingError&&<p role="alert" className="notice">{castingError}</p>}{castingBusy&&<p role="status">Saving character resources…</p>}<h3>Notes</h3><p className="character-notes">{dialog.record.notes||'No notes yet.'}</p>
        <div className="controls editor-actions">{dialog.record.status==='active'&&!dialog.record.hasRevisionConflict&&<button className="outline" disabled={!canWrite||castingBusy} onClick={()=>setDialog({type:'edit',record:dialog.record})}>Edit character</button>}<button className="outline" disabled={castingBusy} onClick={()=>setDialog(null)}>Close</button></div></div>
    </ActionModal>}
  </>
}
