import { FoundryExportDialog } from './FoundryIntegration'
import { supportedFoundry } from '../../../shared/foundry'
// SPDX-License-Identifier: AGPL-3.0-only
import { entryKey, randomReference, referenceClipboard, type QuickReferencePreferences } from '../../../shared/srd/quickReference'
import { DiceText } from './DiceRoller'
import { useEffect, useMemo, useState } from 'react'
import { catalog, metadata, compendiumPages, type CompendiumPage } from '../../../shared/srd/catalog'
import type { ContentInput, ContentRecord } from '../../../shared/content'
import { referenceEntries, homebrewEntries, structuredFromSrd, creatureDesignFromSrd, filterWorkspace, filterOptions, filtersFor, sortWorkspace, workspaceLabel, classLevelReference, type WorkspaceEntry, type WorkspaceKind, type WorkspaceSource } from '../../../shared/srd/workspaces'
import ActionModal from './ActionModal'
import MechanicalEditor, {MechanicalDetails} from './MechanicalEditor'
import { MAX_STRUCTURED_DESCRIPTION } from '../../../shared/mechanics'
import RevisionManager from './RevisionManager'
import SrdReferenceText from './SrdReferenceText'
import { abilityBundle, type AbilityBundle } from '../../../shared/abilityTemplates'
import { openCreatureDraft } from '../../../shared/creatureWorkspace'
import { AbilityCard } from './AbilityLibrary'
import { prepareLibraryAbility } from '../../../shared/abilityLibrary'
const PAGE_SIZE=50
const sourceLabels:Record<WorkspaceSource,string>={srd:'SRD 5.2.1',homebrew:'Local homebrew',package:'Package-associated homebrew'}
const identity=(r:ContentRecord)=>({id:r.id,revisionId:r.revisionId})
const tableColumns:Partial<Record<WorkspaceKind,readonly [string,string][]>>={
  weapon:[['name','Weapon'],['damage','Damage'],['mastery','Mastery'],['properties','Properties'],['weight','Weight'],['cost','Cost']],
  armor:[['name','Armor / shield'],['armorClass','AC formula'],['strength','Strength'],['stealth','Stealth'],['weight','Weight'],['cost','Cost']],
  gear:[['name','Item'],['weight','Weight'],['cost','Cost']]
}
function summary(r:WorkspaceEntry):string {
  const f=r.fields
  if(r.content&&!r.content.mechanics)return 'Editable draft · Mechanical fields not yet assigned'
  if(r.content)return Object.entries(f).filter(([k,v])=>['size','creatureType','challengeRating','level','school','category','rarity','mastery','primaryAbility','originFeat','speed'].includes(k)&&v).map(([k,v])=>k==='challengeRating'?`CR ${v}`:k==='level'?`Level ${v}`:v).join(' · ')||'Editable structured homebrew'
  switch(r.kind){
    case 'creature':return `${f.identity} · CR ${f.challengeRating} · AC ${f.armorClass} · HP ${f.hitPoints}`
    case 'spell':return `${f.level==='0'?'Cantrip':`Level ${f.level}`} · ${f.school} · ${f.castingTime} · ${f.range}${f.concentration==='Yes'?' · Concentration':''}${f.ritual==='Yes'?' · Ritual':''}`
    case 'magic-item':return `${f.category} · ${f.rarity} · Attunement: ${f.attunement}`
    case 'weapon':return `${f.category} · ${f.damage} · ${f.mastery} · ${f.cost}`
    case 'armor':return `${f.category} · AC ${f.armorClass} · ${f.cost}`
    case 'gear':return `${f.weight} · ${f.cost}`
    case 'feat':return `${f.category} · ${f.prerequisite}`
    case 'class':return `${f.primaryAbility} · ${f.hitDie} · ${f.subclass??''}`
    case 'species':return `${f.size} · Speed ${f.speed}`
    case 'background':return `${f.abilityScores} · ${f.originFeat}`
    case 'rule':return f.category
    default:return workspaceLabel(r.kind)
  }
}
function ReferenceDetail({entry,level,onLevel}:{entry:WorkspaceEntry;level:string;onLevel:(v:string)=>void}):React.JSX.Element {
  const r=entry.reference!,f=entry.fields
  return <>
    {r.kind==='creature'&&<div className="compendium-statblock"><p className="compendium-identity">{f.identity}</p><div className="compendium-metrics">{[['Armor Class',f.armorClass],['Hit Points',f.hitPoints],['Challenge Rating',f.challengeRating]].map(([label,value])=><div key={label}><span>{label}</span><strong><DiceText text={value}/></strong></div>)}</div></div>}
    {r.kind==='spell'&&<div className="compendium-spell"><p className="compendium-identity">{f.level==='0'?'Cantrip':`Level ${f.level}`} · {f.school} · {f.classes}</p><dl className="compendium-facts">{[['Casting time',f.castingTime],['Range',f.range],['Components',f.components],['Duration',f.duration],['Concentration',f.concentration],['Ritual',f.ritual]].map(([label,value])=><div key={label}><dt>{label}</dt><dd><DiceText text={value}/></dd></div>)}</dl></div>}
    {r.kind==='gear'&&<p className="muted">This record contains the equipment table values. See Equipment Reference for additional rules and descriptions.</p>}
    {r.kind==='magic-item'&&<p className="compendium-identity">{f.category} · {f.rarity} · Attunement: {f.attunement}</p>}
    {r.kind==='class'&&<div className="campaign-query"><label>Class progression and feature view<select value={level} onChange={e=>onLevel(e.target.value)}><option value="all">Complete class and subclass</option>{Array.from({length:20},(_,i)=><option key={i} value={i+1}>Level {i+1} features</option>)}</select></label><p className="muted">Level view shows the progression row and explicitly labeled base-class features. Use the complete view for subclass features, cumulative features, options and spell lists.</p></div>}
    <SrdReferenceText record={r.kind==='class'?classLevelReference(r,level):r}/>
  </>
}
export default function SrdCompendium({page,blocked,quickTarget,onTargetHandled,quick,onViewed,onFavorite,onTransferAbility}:{onTransferAbility?:(b:AbilityBundle)=>void;page:CompendiumPage;blocked:boolean;quickTarget:string|null;onTargetHandled:()=>void;quick:QuickReferencePreferences;onViewed:(e:WorkspaceEntry)=>void;onFavorite:(key:string)=>void}):React.JSX.Element {
  const kinds:readonly WorkspaceKind[]=page==='Items & Equipment'?[...compendiumPages[page],'item']:compendiumPages[page]
  const [query,setQuery]=useState(''),[kind,setKind]=useState<WorkspaceKind|'all'>(kinds.length===1?kinds[0]:'all'),[source,setSource]=useState<WorkspaceSource|'all'>('all'),[facets,setFacets]=useState<Record<string,string>>({}),[offset,setOffset]=useState(0),[sort,setSort]=useState({key:'name',descending:false})
  const [records,setRecords]=useState<ContentRecord[]>([]),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(''),[reload,setReload]=useState(0)
  const [selected,setSelected]=useState<WorkspaceEntry|null>(null),[level,setLevel]=useState('all'),[editor,setEditor]=useState<{input:ContentInput;existing?:ContentRecord}|null>(null),[pending,setPending]=useState<ContentRecord|null>(null),[history,setHistory]=useState<string|null>(null)
  const [foundryExport,setFoundryExport]=useState(false)
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[copyNotice,setCopyNotice]=useState('')
  useEffect(()=>{let live=true;setLoading(true);void window.jdcm.listContent().then(items=>{if(live){setRecords(items);setLoadError('')}}).catch(e=>{if(live)setLoadError(String(e))}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[reload,blocked])
  const entries=useMemo(()=>[...referenceEntries,...homebrewEntries(records)],[records])
  const scoped=entries.filter(e=>kinds.includes(e.kind)&&(kind==='all'||e.kind===kind))
  const filters=filtersFor(kind), results=sortWorkspace(filterWorkspace(scoped,query,source,facets),sort.key,sort.descending)
  const start=Math.min(offset,Math.max(0,Math.floor((results.length-1)/PAGE_SIZE)*PAGE_SIZE)), current=results.slice(start,start+PAGE_SIZE)
  const columns=kind==='all'?undefined:tableColumns[kind]
  const reset=():void=>{setFacets({});setOffset(0);setSort({key:'name',descending:false})}
  function open(entry:WorkspaceEntry):void{onViewed(entry);setSelected(entry);setCopyNotice('');setLevel('all');setError('');setNotice('')}
  useEffect(()=>{if(!quickTarget||loading)return;const entry=entries.find(e=>entryKey(e)===quickTarget&&kinds.includes(e.kind));if(entry)open(entry);else setNotice('That record is no longer available.');onTargetHandled()},[quickTarget,loading,entries])
  async function copy(entry:WorkspaceEntry):Promise<void>{try{await window.jdcm.copyReference(referenceClipboard(entry));setCopyNotice('Copied reference to clipboard.')}catch(e){setCopyNotice(`Clipboard failed: ${String(e)}`)}}
  function edit(r:ContentRecord):void{setError('');setSelected(null);setEditor({input:{kind:r.kind,name:r.name,description:r.description,mechanics:r.mechanics},existing:r})}
  function refresh():void{setReload(n=>n+1)}
  async function save():Promise<void>{
    if(!editor||busy||blocked)return
    setBusy(true);setError('')
    try{const saved=await window.jdcm.saveContent(editor.input,editor.existing?identity(editor.existing):undefined);setRecords(old=>[...old.filter(r=>r.id!==saved.id),saved]);setNotice(`${editor.existing?'Saved':'Created'} ${saved.name}.`);setKind(homebrewEntries([saved])[0].kind);setSource(saved.packages?.length?'package':'homebrew');setQuery('');reset();setEditor(null);setSelected(null);refresh()}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
  }
  async function duplicate(r:ContentRecord):Promise<void>{if(busy||blocked)return;setBusy(true);setError('');try{const copy=await window.jdcm.duplicateContent(identity(r));setRecords(old=>[...old,copy]);setSelected(null);setNotice(`Created ${copy.name}.`);setKind(homebrewEntries([copy])[0].kind);setSource('homebrew');setQuery('');reset();refresh()}catch(e){setError(String(e))}finally{setBusy(false)}}
  async function remove():Promise<void>{if(!pending||busy||blocked)return;setBusy(true);setError('');try{setRecords(await window.jdcm.administerContent([identity(pending)],'delete',''));setNotice(`Moved ${pending.name} to Trash. Restore it in Content Manager.`);setPending(null);setSelected(null);refresh()}catch(e){setError(String(e))}finally{setBusy(false)}}
  const abilityDesign=useMemo(()=>{if(selected?.kind!=='creature')return undefined;try{return selected.reference?creatureDesignFromSrd(selected.reference)?.mechanics?.creatureDesign:selected.content?openCreatureDraft(selected.content).mechanics.creatureDesign:undefined}catch{return undefined}},[selected])
  function changeSort(key:string):void{setSort(old=>({key,descending:old.key===key?!old.descending:false}));setOffset(0)}
  return <>
    <p className="eyebrow">OFFLINE COMPENDIUM · SRD {metadata.version}</p><div className="campaign-heading"><h1>{page==='Spells'?'Spellbook':page}</h1>{page!=='Rules Reference'&&<button className="primary" disabled={blocked||busy} onClick={()=>{const k=kind==='all'?'item':kind;const contentKind=['weapon','armor','gear','magic-item','equipment-reference','item'].includes(k)?'item':k as ContentInput['kind'];setError('');setEditor({input:{kind:contentKind,name:'',description:'',mechanics:{fields:contentKind==='item'?{itemType:['weapon','armor','gear','magic-item'].includes(k)?k:'gear'}:{}}}})}}>+ New Content</button>}</div>
    <p className="subtitle">Protected SRD references and your active reusable content. {catalog.length.toLocaleString()} bundled entries across all compendiums.</p>
    {notice&&<p className="notice" role="status">{notice}</p>}
    {loadError&&<p className="notice" role="alert">Homebrew could not be loaded: {loadError} <button className="outline" onClick={refresh}>Retry</button></p>}
    {loading&&<p className="muted" role="status">Loading local content…</p>}
    {kinds.length>1&&<div className="controls wrap-controls compendium-tabs" role="group" aria-label="Compendium category">{(['all',...kinds] as const).map(k=><button key={k} className={kind===k?'primary':'outline'} aria-pressed={kind===k} onClick={()=>{setKind(k);reset()}}>{k==='all'?'All categories':workspaceLabel(k)} ({entries.filter(e=>k==='all'?kinds.includes(e.kind):e.kind===k).length})</button>)}</div>}
    <div className="campaign-query compendium-filters">
      <label>Search records<input type="search" value={query} placeholder="Name or rules text" onChange={e=>{setQuery(e.target.value);setOffset(0)}}/></label>
      <label>Source<select value={source} onChange={e=>{setSource(e.target.value as WorkspaceSource|'all');setOffset(0)}}><option value="all">All sources</option>{Object.entries(sourceLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      {filters.map(filter=><label key={filter.key}>{filter.label}<select value={facets[filter.key]??''} onChange={e=>{setFacets(old=>({...old,[filter.key]:e.target.value}));setOffset(0)}}><option value="">All</option>{filterOptions(scoped,filter).map(value=><option key={value} value={value}>{filter.key==='level'&&value==='0'?'Cantrip':value}</option>)}</select></label>)}
      <button className="outline" onClick={()=>{setQuery('');setSource('all');reset()}}>Clear filters</button>
    </div>
    {Object.values(facets).some(Boolean)&&<p className="muted">Descriptive homebrew drafts without the selected mechanical fields are excluded. Clear filters to see them.</p>}
    <div className="controls wrap-controls compendium-pagination"><button className="outline" disabled={!results.length} onClick={()=>{const entry=randomReference(results);if(entry)open(entry)}}>Random record</button><p role="status">{results.length?`${start+1}–${Math.min(start+PAGE_SIZE,results.length)} of ${results.length}`:'No matching records'}</p><button className="outline" disabled={start===0} onClick={()=>setOffset(Math.max(0,start-PAGE_SIZE))}>Previous</button><button className="outline" disabled={start+PAGE_SIZE>=results.length} onClick={()=>setOffset(start+PAGE_SIZE)}>Next</button></div>
    {columns?<div className="compendium-table-scroll" tabIndex={0} aria-label={`${workspaceLabel(kind as WorkspaceKind)} table`}><table className="compendium-table"><thead><tr>{columns.map(([key,label])=><th key={key} scope="col" aria-sort={sort.key===key?(sort.descending?'descending':'ascending'):'none'}><button onClick={()=>changeSort(key)}>{label}{sort.key===key?(sort.descending?' ↓':' ↑'):''}</button></th>)}</tr></thead><tbody>{current.map(r=><tr key={`${r.source}:${r.id}`}>{columns.map(([key])=><td key={key}>{key==='name'?<button className="compendium-link" onClick={()=>open(r)}>{r.name}</button>:<DiceText text={r.fields[key]??'—'}/>}</td>)}</tr>)}</tbody></table>{!current.length&&<p className="muted">No matching equipment.</p>}</div>:<div className={`compendium-grid${kind==='condition'?' compendium-conditions':''}`}>{current.map(r=><article className="panel compendium-card" key={`${r.source}:${r.id}`}><div className="compendium-card-heading"><h2>{r.name}</h2><span className="compendium-source">{sourceLabels[r.source]}</span></div><p className="compendium-summary"><DiceText text={summary(r)}/></p>{r.content?.hasRevisionConflict&&<p className="notice">Revision conflict</p>}{r.kind==='condition'&&r.reference?<SrdReferenceText record={r.reference}/>:r.content?<p className="compendium-excerpt"><DiceText text={r.content.description||'No description.'}/></p>:null}<div className="controls wrap-controls"><button className="outline" onClick={()=>open(r)}>{r.reference?'View reference':r.content?.mechanics?'View content':'View draft'}</button>{r.content&&<button className="outline" disabled={blocked||busy} onClick={()=>edit(r.content!)}>Edit</button>}</div></article>)}</div>}
    <details className="panel compendium-attribution"><summary>SRD source and attribution</summary><p>Reference text and tables adapted from SRD {metadata.version} · {metadata.license}.</p><p className="srd-attribution">{metadata.attribution}</p></details>
    {selected&&!editor&&!pending&&!history&&<ActionModal titleId="srd-reference-title" wide busy={busy} onCancel={()=>{setSelected(null);setError('')}}><div className="campaign-heading"><h2 id="srd-reference-title">{selected.name}</h2><button className="outline" disabled={busy} onClick={()=>setSelected(null)}>Close</button></div>
      <div className="controls wrap-controls"><button className="outline" aria-pressed={quick.favorites.includes(entryKey(selected))} onClick={()=>onFavorite(entryKey(selected))}>{quick.favorites.includes(entryKey(selected))?'★ Remove favorite':'☆ Favorite'}</button><button className="outline" onClick={()=>void copy(selected)}>Copy reference</button>{supportedFoundry(selected)&&<button className="outline" disabled={blocked||busy} onClick={()=>setFoundryExport(true)}>Export to Foundry</button>}</div>{copyNotice&&<p role="status" className="notice">{copyNotice}</p>}
      {abilityDesign&&<details><summary>Transfer abilities to Creature Creator</summary><p className="muted">Choose an ability to open a new creature draft with an independent copy. The source stays unchanged.</p>{abilityDesign.components.map(c=><AbilityCard key={c.id} component={prepareLibraryAbility(c)} source={selected.name} bundle={abilityBundle(abilityDesign,c.id)} onAdd={blocked||!onTransferAbility?undefined:()=>onTransferAbility(abilityBundle(abilityDesign,c.id))}/>)}</details>}{selected.reference?<><p className="muted">Read-only · {workspaceLabel(selected.kind)} · SRD {metadata.version}, pages {selected.reference.pageStart}{selected.reference.pageEnd!==selected.reference.pageStart?`–${selected.reference.pageEnd}`:''}</p><ReferenceDetail entry={selected} level={level} onLevel={setLevel}/><p className="srd-attribution">{metadata.attribution}</p><div className="controls wrap-controls editor-actions">{structuredFromSrd(selected.reference)&&<button className="primary" disabled={blocked} onClick={()=>{const input=structuredFromSrd(selected.reference!);if(input)setEditor({input});setError('')}}>Create homebrew copy</button>}{selected.reference.kind==='creature'&&<button className="outline" disabled={blocked} onClick={()=>{try{const input=creatureDesignFromSrd(selected.reference!);if(input)setEditor({input});setError('')}catch(e){setError(e instanceof Error?e.message:String(e))}}}>Prepare creature copy</button>}</div></>:selected.content?<><p className="muted">{sourceLabels[selected.source]} · {selected.content.mechanics?'Editable structured content':'Editable descriptive draft'}</p>{selected.content.packages?.map(p=><p key={`${p.id}:${p.version}`} className="muted">{p.name} · {p.version} · {p.author} · {p.license||'License not specified'}</p>)}{selected.content.mechanics&&<MechanicalDetails kind={selected.content.kind} mechanics={selected.content.mechanics}/>}<p className="campaign-description"><DiceText text={selected.content.description||'No description.'}/></p>{error&&<p role="alert" className="notice">{error}</p>}<div className="controls wrap-controls editor-actions"><button className="outline" disabled={busy||blocked} onClick={()=>{setHistory(selected.id);setSelected(null)}}>Revision History</button><button className="primary" disabled={busy||blocked} onClick={()=>edit(selected.content!)}>Edit</button><button className="outline" disabled={busy||blocked} onClick={()=>void duplicate(selected.content!)}>Duplicate</button><button className="outline campaign-danger" disabled={busy||blocked} onClick={()=>{setPending(selected.content!);setSelected(null);setError('')}}>Move to Trash</button></div></>:null}
    </ActionModal>}
    {foundryExport&&selected&&<FoundryExportDialog entries={[selected]} blocked={blocked} onClose={()=>setFoundryExport(false)}/>}
    {editor&&<ActionModal titleId="srd-copy-title" wide busy={busy} blocked={blocked} initialFocus='input[name="srd-copy-name"]' onCancel={()=>{setEditor(null);setError('')}}><form className="campaign-form" onSubmit={e=>{e.preventDefault();void save()}}><h2 id="srd-copy-title">{editor.existing?'Edit homebrew content':'Create homebrew content'}</h2><p>{editor.existing?'Changes create a new revision.':'A new independent record will be saved to Content Manager. The original source remains unchanged.'} Unknown mechanical values may be left empty. If you change a copied rule, update its descriptive text as needed.</p><label>Name<input name="srd-copy-name" maxLength={120} required value={editor.input.name} disabled={busy||blocked} onChange={e=>setEditor({...editor,input:{...editor.input,name:e.target.value}})}/></label><label>Description<textarea rows={10} maxLength={editor.input.mechanics?MAX_STRUCTURED_DESCRIPTION:10000} value={editor.input.description} disabled={busy||blocked} onChange={e=>setEditor({...editor,input:{...editor.input,description:e.target.value}})}/></label><MechanicalEditor input={editor.input} disabled={busy||blocked} onChange={input=>setEditor({...editor,input})}/>{!editor.existing&&<p className="muted">Preserve the included source attribution when adapting or distributing the record.</p>}{error&&<p role="alert" className="notice">{error}</p>}<div className="controls wrap-controls editor-actions"><button type="button" className="outline" disabled={busy} onClick={()=>{setEditor(null);setError('')}}>Cancel</button><button type="submit" className="primary" disabled={busy||blocked||!editor.input.name.trim()}>{busy?'Saving…':editor.existing?'Save changes':'Create content'}</button></div></form></ActionModal>}
    {pending&&<ActionModal titleId="compendium-delete-title" busy={busy} blocked={blocked} compact initialFocus="[data-cancel]" onCancel={()=>{setPending(null);setError('')}}><h2 id="compendium-delete-title">Move {pending.name} to Trash?</h2><p>You can restore this record in Content Manager. Original SRD entries are unaffected.</p>{error&&<p role="alert" className="notice">{error}</p>}<div className="controls wrap-controls editor-actions"><button className="outline" data-cancel disabled={busy} onClick={()=>{setPending(null);setError('')}}>Cancel</button><button className="outline campaign-danger" disabled={busy||blocked} onClick={()=>void remove()}>{busy?'Working…':'Move to Trash'}</button></div></ActionModal>}
    {history&&<RevisionManager id={history} blocked={blocked||busy} onChanged={refresh} onClose={()=>setHistory(null)}/>}
  </>
}
