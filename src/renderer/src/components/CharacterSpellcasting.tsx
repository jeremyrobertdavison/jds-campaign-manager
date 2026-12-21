// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useMemo, useState } from 'react'
import type { CharacterInput, CharacterAbility } from '../../../shared/character'
import type { ContentRecord } from '../../../shared/content'
import { referenceEntries, homebrewEntries, type WorkspaceEntry } from '../../../shared/srd/workspaces'
import { spellFromEntry, parseSpellLevel } from '../../../shared/spellSources'
import { emptySpellcasting, newCastingProfile, newAssignedSpell, spellAbilities, spellStatuses,
  spellcastingBonuses, spellAttackFormula, castOptions, castSpell, restoreSpellResources,
  type SpellcastingState, type AssignedSpell, type CastingProfile, type SpellResource, type SpellStatus, type LimitedSpellResource } from '../../../shared/characterSpellcasting'
import { CharacterRollButton, DiceText } from './DiceRoller'

const dragType='application/x-jdcm-spell-entry'
const keyFor=(e:WorkspaceEntry)=>e.source+':'+e.id
const signed=(n:number|null)=>n===null?'—':n>=0?'+'+n:String(n)
const levelLabel=(n:number|null)=>n===null?'Unknown level':n===0?'Cantrip':'Level '+n
const statusLabels:Record<SpellStatus,string>={known:'Known / available',prepared:'Prepared','always-prepared':'Always prepared',unprepared:'Unprepared'}
function Num({label,value,min=0,max=9999,onChange}:{label:string;value:number|null;min?:number;max?:number;onChange:(n:number|null)=>void}):React.JSX.Element{
  return <label>{label}<input type="number" min={min} max={max} step={1} value={value??''} onChange={e=>onChange(e.target.value===''?null:Number(e.target.value))}/></label>
}
function Tri({label,value,onChange}:{label:string;value:boolean|null;onChange:(v:boolean|null)=>void}):React.JSX.Element{
  return <label>{label}<select value={value===null?'':String(value)} onChange={e=>onChange(e.target.value===''?null:e.target.value==='true')}><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></label>
}
function ResourceEditor({label,resource,onChange}:{label:string;resource:SpellResource;onChange:(r:SpellResource)=>void}):React.JSX.Element{
  return <div className="spell-resource-editor"><strong>{label}</strong>
    <Num label={label+' maximum'} value={resource.max} onChange={v=>{const max=v??0;onChange({max,used:Math.min(resource.used,Math.max(0,max))})}}/>
    <Num label={label+' expended'} value={resource.used} max={Math.max(0,resource.max)} onChange={v=>onChange({...resource,used:v??0})}/>
  </div>
}
function ProfileEditor({profile,record,onChange}:{profile:CastingProfile;record:CharacterInput;onChange:(p:CastingProfile)=>void}):React.JSX.Element{
  const patch=(v:Partial<CastingProfile>)=>onChange({...profile,...v}),bonuses=spellcastingBonuses(record,profile)
  return <div className="character-form-fields spell-profile">
    <div className="character-fields">
      <label>Profile name<input required maxLength={120} value={profile.name} onChange={e=>patch({name:e.target.value})}/></label>
      <label>Spellcasting ability<select value={profile.ability??''} onChange={e=>patch({ability:e.target.value===''?null:e.target.value as CharacterAbility})}><option value="">Unknown</option>{spellAbilities.map(a=><option key={a} value={a}>{a.toUpperCase()}</option>)}</select></label>
      <Num label="Spell attack override" min={-1000} max={1000} value={profile.attackOverride} onChange={v=>patch({attackOverride:v})}/>
      <Num label="Spell save DC override" max={1000} value={profile.dcOverride} onChange={v=>patch({dcOverride:v})}/>
    </div>
    <label><span>Allow unprepared ritual casting for this profile (if granted)</span><input type="checkbox" checked={profile.unpreparedRituals} onChange={e=>patch({unpreparedRituals:e.target.checked})}/></label>
    <p className="muted">Spell attack {signed(bonuses.attack)} · Save DC {bonuses.dc??'—'}</p>
  </div>
}
function SpellEditor({spell,profiles,onChange}:{spell:AssignedSpell;profiles:CastingProfile[];onChange:(s:AssignedSpell)=>void}):React.JSX.Element{
  const patch=(v:Partial<AssignedSpell>)=>onChange({...spell,...v})
  const limited=(v:Partial<LimitedSpellResource>)=>{if(spell.limited)patch({limited:{...spell.limited,...v}})}
  return <div className="character-form-fields spell-profile">
    <div className="character-fields">
      <label>Name<input required maxLength={120} value={spell.name} onChange={e=>patch({name:e.target.value})}/></label>
      <label>Casting profile<select value={spell.profileId} onChange={e=>patch({profileId:e.target.value})}>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <Num label="Spell level (0 = cantrip)" value={spell.level} max={9} onChange={v=>patch({level:v})}/>
      <label>Availability<select value={spell.status} onChange={e=>patch({status:e.target.value as SpellStatus})}>{spellStatuses.map(s=><option key={s} value={s}>{statusLabels[s]}</option>)}</select></label>
      <Tri label="Ritual" value={spell.ritual} onChange={v=>patch({ritual:v})}/>
      <Tri label="Concentration" value={spell.concentration} onChange={v=>patch({concentration:v})}/>
      <Tri label="Uses spell attack" value={spell.attack} onChange={v=>patch({attack:v})}/>
      <label>Damage roll formula<input maxLength={160} placeholder="e.g. 8d6" value={spell.damageFormula} onChange={e=>patch({damageFormula:e.target.value})}/></label>
      <label>Damage type<input maxLength={120} value={spell.damageType} onChange={e=>patch({damageType:e.target.value})}/></label>
      <label>Healing roll formula<input maxLength={160} placeholder="e.g. 2d8 + 4" value={spell.healingFormula} onChange={e=>patch({healingFormula:e.target.value})}/></label>
    </div>
    <label><span>At-will casting (explicit grant)</span><input type="checkbox" checked={spell.atWill} onChange={e=>patch({atWill:e.target.checked})}/></label>
    <label><span>Limited free uses (explicit grant)</span><input type="checkbox" checked={spell.limited!==null} onChange={e=>patch({limited:e.target.checked?{max:1,used:0,recovery:'long'}:null})}/></label>
    {spell.limited&&<><ResourceEditor label="Free uses" resource={spell.limited} onChange={v=>limited(v)}/><label>Recovery<select value={spell.limited.recovery} onChange={e=>limited({recovery:e.target.value as LimitedSpellResource['recovery']})}><option value="short">Short or long rest</option><option value="long">Long rest</option><option value="manual">Manual only</option></select></label></>}
    <label>Description<textarea maxLength={100000} rows={5} value={spell.description} onChange={e=>patch({description:e.target.value})}/></label>
    <details><summary>Source and original reference fields</summary><p className="character-notes">{spell.source.label}</p><dl>{Object.entries(spell.source.fields).map(([k,v])=><div key={k}><dt>{k}</dt><dd className="character-notes">{v}</dd></div>)}</dl><p className="character-notes">{spell.source.attribution}</p></details>
  </div>
}
export function SpellcastingEditor({draft,blocked,onChange}:{draft:CharacterInput;blocked:boolean;onChange:(s:SpellcastingState)=>void}):React.JSX.Element{
  const state=draft.spellcasting??emptySpellcasting()
  const [records,setRecords]=useState<ContentRecord[]>([]),[error,setError]=useState(''),[query,setQuery]=useState(''),[source,setSource]=useState('all'),[level,setLevel]=useState('all')
  const [picker,setPicker]=useState(false),[profileId,setProfileId]=useState(''),[selected,setSelected]=useState<string|null>(null),[dragOver,setDragOver]=useState(false)
  useEffect(()=>{if(!picker)return;let live=true;void window.jdcm.listContent().then(v=>{if(live)setRecords(v)}).catch(e=>{if(live)setError(String(e))});return()=>{live=false}},[picker])
  const entries=useMemo(()=>[...referenceEntries.filter(e=>e.kind==='spell'),...homebrewEntries(records).filter(e=>e.kind==='spell')],[records])
  const activeProfile=state.profiles.find(p=>p.id===profileId)??state.profiles[0]
  const options=entries.filter(e=>(source==='all'||e.source===source)&&(level==='all'||parseSpellLevel(e.fields.level??'')===Number(level))&&e.name.toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>a.name.localeCompare(b.name)).slice(0,100)
  const patch=(v:Partial<SpellcastingState>)=>onChange({...state,...v})
  function add(s:AssignedSpell):void{if(blocked)return;patch({spells:[...state.spells,s]});setSelected(s.id);setError('')}
  function addReference(e:WorkspaceEntry):void{if(!activeProfile)return;try{add(spellFromEntry(e,crypto.randomUUID(),activeProfile.id))}catch(e){setError(String(e))}}
  const current=state.spells.find(s=>s.id===selected)
  return <fieldset className="character-form-fields" disabled={blocked}><legend>Spellcasting and spells</legend>
    <p className="muted">Configure casting sources and resources manually for now. Normal spell slots are shared across profiles; Pact Magic is tracked separately. The future rules engine will assign class eligibility and progression.</p>
    <h4>Casting profiles</h4>
    <button type="button" className="outline" onClick={()=>{const p=newCastingProfile(crypto.randomUUID());patch({profiles:[...state.profiles,p]});setProfileId(p.id)}}>+ Casting profile</button>
    {state.profiles.map(p=><details key={p.id} className="spell-profile"><summary>{p.name} · {p.ability?.toUpperCase()??'Unknown ability'}</summary>
      <ProfileEditor profile={p} record={draft} onChange={v=>patch({profiles:state.profiles.map(x=>x.id===v.id?v:x)})}/>
      <button type="button" className="outline campaign-danger" disabled={state.spells.some(s=>s.profileId===p.id)} onClick={()=>patch({profiles:state.profiles.filter(x=>x.id!==p.id)})}>Remove empty profile</button>
    </details>)}
    <details><summary>Spell slot allocation (levels 1–9)</summary><div className="character-mechanics-editor">{state.slots.map((s,i)=><ResourceEditor key={i} label={'Level '+(i+1)} resource={s} onChange={v=>patch({slots:state.slots.map((x,j)=>j===i?v:x)})}/>)}</div></details>
    <details><summary>Pact Magic allocation</summary><Num label="Pact slot level" min={1} max={5} value={state.pact.level} onChange={v=>patch({pact:{...state.pact,level:v??1}})}/><ResourceEditor label="Pact slots" resource={state.pact} onChange={v=>patch({pact:{...state.pact,...v}})}/></details>
    <div className="character-fields"><label>Assign spells to<select value={activeProfile?.id??''} onChange={e=>setProfileId(e.target.value)} disabled={!activeProfile}><option value="" disabled>Choose or create a profile</option>{state.profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>
    <div className="controls wrap-controls"><button type="button" className="outline" disabled={!activeProfile} onClick={()=>setPicker(v=>!v)}>{picker?'Hide spell library':'Browse spell library'}</button>
      <button type="button" className="primary" disabled={!activeProfile} onClick={()=>{if(activeProfile)add(newAssignedSpell(crypto.randomUUID(),activeProfile.id))}}>+ Custom spell</button></div>
    {picker&&<section className="inventory-library">
      <div className="character-fields"><label>Search spells<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <label>Source<select value={source} onChange={e=>setSource(e.target.value)}><option value="all">All sources</option><option value="srd">SRD</option><option value="homebrew">Homebrew</option><option value="package">Imported package</option></select></label>
        <label>Level<select value={level} onChange={e=>setLevel(e.target.value)}><option value="all">All levels</option>{Array.from({length:10},(_,i)=><option key={i} value={i}>{levelLabel(i)}</option>)}</select></label></div>
      <p className="muted">Showing up to 100 matches. Drag to assigned spells or use Add. Confirm availability and rules for the selected profile.</p>
      <div className="inventory-library-list">{options.map(e=><div className="inventory-library-entry" key={keyFor(e)} draggable={!blocked&&!!activeProfile} onDragStart={ev=>{ev.dataTransfer.setData(dragType,keyFor(e));ev.dataTransfer.effectAllowed='copy'}}><span>{e.name} · {e.fields.level??'Unknown level'} · {e.source}</span><button type="button" className="outline" disabled={!activeProfile} onClick={()=>addReference(e)}>Add</button></div>)}</div>
    </section>}
    <div className={'inventory-drop'+(dragOver?' inventory-drop-active':'')} onDragOver={e=>{if(!blocked&&activeProfile&&e.dataTransfer.types.includes(dragType)){e.preventDefault();e.dataTransfer.dropEffect='copy';setDragOver(true)}}} onDragLeave={()=>setDragOver(false)} onDrop={e=>{e.preventDefault();setDragOver(false);if(blocked)return;const entry=entries.find(x=>keyFor(x)===e.dataTransfer.getData(dragType));if(entry)addReference(entry);else setError('Spell reference unavailable.')}}>
      <h4>Assigned spells ({state.spells.length})</h4>
      {!state.spells.length&&<p className="muted">Add or drop spells here.</p>}
      {state.spells.map(s=><div className="inventory-library-entry" key={s.id}><span>{s.name} · {levelLabel(s.level)} · {state.profiles.find(p=>p.id===s.profileId)?.name} · {statusLabels[s.status]}</span><div className="controls wrap-controls">
        <button type="button" className="outline" onClick={()=>setSelected(s.id===selected?null:s.id)}>{selected===s.id?'Close details':'Edit'}</button>
        <button type="button" className="outline campaign-danger" onClick={()=>{patch({spells:state.spells.filter(x=>x.id!==s.id),concentration:state.concentration?.spellId===s.id?null:state.concentration});if(selected===s.id)setSelected(null)}}>Remove</button>
      </div></div>)}
    </div>
    {current&&<SpellEditor key={current.id} spell={current} profiles={state.profiles} onChange={s=>patch({spells:state.spells.map(x=>x.id===s.id?s:x),concentration:state.concentration?.spellId===s.id&&(s.concentration!==true||s.level===null||s.level>state.concentration.level||(s.level===0&&state.concentration.level!==0))?null:state.concentration})}/>}
    {error&&<p role="alert" className="notice">{error}</p>}
  </fieldset>
}

function CastControls({spell,state,blocked,onChange}:{spell:AssignedSpell;state:SpellcastingState;blocked:boolean;onChange:(s:SpellcastingState)=>void}):React.JSX.Element{
  const options=castOptions(state,spell),[key,setKey]=useState(''),[replace,setReplace]=useState(false),[error,setError]=useState('')
  const selected=options.find(o=>o.key===key)??options[0]
  const confirm=spell.concentration===true&&state.concentration!==null
  return <div className="character-form-fields">
    {options.length?<><label>Cast using<select value={selected?.key??''} disabled={blocked} onChange={e=>setKey(e.target.value)}>{options.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select></label>
      {confirm&&<label><span>End current concentration and replace it</span><input type="checkbox" disabled={blocked} checked={replace} onChange={e=>setReplace(e.target.checked)}/></label>}
      <button type="button" className="primary" disabled={blocked||!selected||(confirm&&!replace)||spell.concentration===null} onClick={()=>{try{if(selected){onChange(castSpell(state,spell.id,selected.choice,replace));setReplace(false);setError('')}}catch(e){setError(String(e))}}}>Cast (save resource usage)</button>
      {spell.concentration===null&&<p className="muted">Set concentration to Yes or No in Edit before casting.</p>}</>:<p className="muted">No eligible casting resource or availability.</p>}
    {error&&<p role="alert" className="notice">{error}</p>}
  </div>
}
export default function SpellcastingView({record,blocked,onChange,onRest}:{record:CharacterInput;blocked:boolean;onChange?:(s:SpellcastingState)=>void;onRest?:(rest:'short'|'long')=>void}):React.JSX.Element{
  const state=record.spellcasting??emptySpellcasting(),[confirmRest,setConfirmRest]=useState<'short'|'long'|null>(null)
  const concentration=state.spells.find(s=>s.id===state.concentration?.spellId)
  return <section className="character-sheet"><h3>Spellcasting</h3>
    {!state.profiles.length&&<p className="muted">No spellcasting profiles. Add a profile in Edit.</p>}
    {state.profiles.map(p=>{const b=spellcastingBonuses(record,p);return <div key={p.id} className="spell-profile"><strong>{p.name}</strong><div className="character-sheet-summary"><div><small>Ability</small><strong>{p.ability?.toUpperCase()??'—'}</strong></div><div><small>Spell attack</small><strong>{signed(b.attack)}</strong>{p.attackOverride!==null&&<small>Manual</small>}</div><div><small>Spell save DC</small><strong>{b.dc??'—'}</strong>{p.dcOverride!==null&&<small>Manual</small>}</div></div></div>})}
    <h4>Shared spell slots</h4><div className="spell-slot-grid">{state.slots.map((s,i)=><div key={i}><small>Level {i+1}</small><strong>{s.max-s.used} / {s.max}</strong></div>)}</div>
    <p>Pact Magic · Level {state.pact.level} · {state.pact.max-state.pact.used} / {state.pact.max} slots</p>
    <p>Concentration: {concentration?concentration.name+' · '+levelLabel(state.concentration!.level):'None'}</p>
    {onChange&&<div className="controls wrap-controls">
      <button type="button" className="outline" disabled={blocked||!concentration} onClick={()=>onChange({...state,concentration:null})}>End concentration</button>
      <button type="button" className="outline" disabled={blocked} onClick={()=>setConfirmRest('short')}>Short rest</button>
      <button type="button" className="outline" disabled={blocked} onClick={()=>setConfirmRest('long')}>Long rest</button>
    </div>}
    {confirmRest&&onChange&&<div className="notice"><p>Restore {confirmRest==='long'?'normal slots, Pact Magic and eligible short/long-rest uses':'Pact Magic and eligible short-rest uses'}? Also recover configured feature resources. This does not alter HP or automatically end concentration.</p><div className="controls wrap-controls"><button type="button" className="outline" onClick={()=>setConfirmRest(null)}>Cancel</button><button type="button" className="primary" disabled={blocked} onClick={()=>{if(onRest)onRest(confirmRest);else onChange(restoreSpellResources(state,confirmRest));setConfirmRest(null)}}>Confirm {confirmRest} rest</button></div></div>}
    {state.profiles.map(p=><div key={p.id} className="character-mechanics-editor"><h4>{p.name} spells</h4>
      {state.spells.filter(s=>s.profileId===p.id).sort((a,b)=>(a.level??10)-(b.level??10)||a.name.localeCompare(b.name)).map(s=><details key={s.id} className="inventory-view-item"><summary>{s.name} · {levelLabel(s.level)} · {statusLabels[s.status]}{s.concentration?' · Concentration':''}{s.ritual?' · Ritual':''}</summary>
        <p className="muted">{s.source.label}{s.limited?' · Free uses: '+(s.limited.max-s.limited.used)+' / '+s.limited.max:''}{s.atWill?' · At will':''}</p>
        {onChange&&<CastControls spell={s} state={state} blocked={blocked} onChange={onChange}/>}
        <div className="controls wrap-controls">
          {s.attack===true&&<CharacterRollButton formula={spellAttackFormula(record,p,s)} label={record.name+' — '+s.name+' attack'} text={'Spell attack '+signed(spellcastingBonuses(record,p).attack)}/>}
          {s.damageFormula&&<CharacterRollButton formula={s.damageFormula} label={record.name+' — '+s.name+' damage'} text={'Damage '+s.damageFormula+' '+s.damageType}/>}
          {s.healingFormula&&<CharacterRollButton formula={s.healingFormula} label={record.name+' — '+s.name+' healing'} text={'Healing '+s.healingFormula}/>}
        </div>
        <p className="character-notes"><DiceText text={s.description}/></p>{s.source.attribution&&<p className="muted character-notes">{s.source.attribution}</p>}
      </details>)}
    </div>)}
    <p className="muted">Casting tracks resources and concentration; rolls are separate and do not spend slots. Upcast damage, component costs, targets, saving throw resolution and class-specific eligibility require manual handling. Configured formulas are not automatically scaled.</p>
  </section>
}
