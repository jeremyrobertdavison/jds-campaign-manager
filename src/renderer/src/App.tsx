import CharacterManager from './components/CharacterManager'
import type { AbilityBundle } from '../../shared/abilityTemplates'
import CreatureCreator, { type CreatorNavigationGuard } from './components/CreatureCreator'
import FoundryIntegration from './components/FoundryIntegration'
import QuickReference from './components/QuickReference'
import { emptyQuickReference, parseQuickReference, toggleFavorite, recordViewed, entryKey, pageForEntry } from '../../shared/srd/quickReference'
import type { WorkspaceEntry } from '../../shared/srd/workspaces'
import { DiceProvider, OpenDiceButton } from './components/DiceRoller'
import SrdCompendium from './components/SrdCompendium'
import { compendiumPages, isCompendiumPage } from '../../shared/srd/catalog'
import RevisionManager from './components/RevisionManager'
import CampaignImportDialog from './components/CampaignImportDialog'
import type { CampaignArchivePreview } from '../../shared/backup'
import ContentManager from './components/ContentManager'
import { useEffect, useRef, useState } from 'react'
import type { BackupResult, BackupInspection, RestorePreview, RestoreResult, BackupManagementStatus } from '../../shared/backup'
import type { AppInfo, StorageInfo } from '../../preload/index.d'
import Versions from './components/Versions'
import BackupPage from './components/BackupPage'
import CampaignLibrary from './components/CampaignLibrary'
import { BookMark } from './components/CampaignBanner'
import CampaignDashboard from './components/CampaignDashboard'
import CampaignEditor from './components/CampaignEditor'
import CampaignActionDialog from './components/CampaignActionDialog'
import type { CampaignSummary, CampaignAction } from '../../shared/campaign'

type Theme = 'dark' | 'light'
const groups = [
  { name: 'Campaign', pages: ['Dashboard', 'Campaigns', 'Characters', 'NPCs', 'Campaign Notes', 'Quick Notes', 'Session Planner', 'Session History', 'Timeline', 'World & Factions', 'Quests', 'Mind Maps'] },
  { name: 'Compendium', pages: ['Quick Reference', ...Object.keys(compendiumPages)] },
  { name: 'Workshop', pages: ['Creature Creator', 'Encounter Builder', 'Asset Manager', 'Maps & Tokens'] },
  { name: 'Administration', pages: ['Content Manager', 'Foundry Integration', 'Backup & Restore', 'Reports & Exports', 'Settings', 'About'] }
]

function initialTheme(): Theme {
  try { return localStorage.getItem('jdcm.theme') === 'light' ? 'light' : 'dark' } catch { return 'dark' }
}

const activeCampaignKey = 'jdcm.activeCampaignId'
function initialCampaignId(): string | null {
  try { return localStorage.getItem(activeCampaignKey) || null } catch { return null }
}

const collapsedGroupsKey = 'jdcm.collapsedNavGroups'
function initialCollapsedGroups(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(collapsedGroupsKey) ?? '[]')
    return Array.isArray(value) ? groups.map(g => g.name).filter(name => value.includes(name)) : []
  } catch { return [] }
}

export default function App(): React.JSX.Element {
  const [quick,setQuick]=useState(()=>{try{return parseQuickReference(JSON.parse(localStorage.getItem('jdcm.quickReference')??'null'))}catch{return emptyQuickReference()}})
  const [searchOpen,setSearchOpen]=useState(false),[quickTarget,setQuickTarget]=useState<string|null>(null),[quickError,setQuickError]=useState('')
  useEffect(()=>{try{localStorage.setItem('jdcm.quickReference',JSON.stringify(quick))}catch{setQuickError('Quick references could not be saved locally.')}},[quick])
  useEffect(()=>{const handle=(e:KeyboardEvent):void=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){e.preventDefault();setSearchOpen(true)}};window.addEventListener('keydown',handle);return()=>window.removeEventListener('keydown',handle)},[])
  function favorite(key:string):void {try{setQuick(toggleFavorite(quick,key));setQuickError('')}catch(e){setQuickError(String(e))}}
  function viewed(entry:WorkspaceEntry):void {setQuick(old=>recordViewed(old,entryKey(entry)))}
  function openQuick(entry:WorkspaceEntry):void {setSearchOpen(false);navigate(()=>{setQuickTarget(entryKey(entry));setPage(pageForEntry(entry))})}
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>(initialCollapsedGroups)
  const [inspectionBusy, setInspectionBusy] = useState(false)
  const [inspection, setInspection] = useState<BackupInspection | null>(null)
  const [inspectionError, setInspectionError] = useState('')
  const [restoreBusy, setRestoreBusy] = useState(false)
  const [restorePreview, setRestorePreview] = useState<RestorePreview | null>(null)
  const [restoreResult, setRestoreResult] = useState<RestoreResult | null>(null)
  const [restoreError, setRestoreError] = useState('')
  useEffect(() => {
    try { localStorage.setItem(collapsedGroupsKey, JSON.stringify(collapsedGroups)) } catch { /* Use in-memory preferences. */ }
  }, [collapsedGroups])
  function toggleGroup(name: string): void {
    setCollapsedGroups(previous => previous.includes(name) ? previous.filter(item => item !== name) : [...previous, name])
  }
  const [backupBusy, setBackupBusy] = useState(false)
  const [backupResult, setBackupResult] = useState<BackupResult | null>(null)
  const [backupError, setBackupError] = useState('')
  const [theme, setTheme] = useState<Theme>(initialTheme)
  const [page, setPage] = useState(() => initialCampaignId() ? 'Dashboard' : 'Campaigns')
  const creatorGuard=useRef<CreatorNavigationGuard|null>(null)
  const [incomingAbility,setIncomingAbility]=useState<AbilityBundle|null>(null)
  function navigate(next:()=>void):void {if(page==='Creature Creator'&&creatorGuard.current)creatorGuard.current(next);else next()}
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [storage, setStorage] = useState<StorageInfo | null>(null)
  const [storageError, setStorageError] = useState(false)
  const [error, setError] = useState(false)

  const [campaigns, setCampaigns] = useState<CampaignSummary[] | null>(null)
  const [purgeNotice, setPurgeNotice] = useState('')
  const [archiveBusy,setArchiveBusy]=useState(false)
  const [archivePreview,setArchivePreview]=useState<CampaignArchivePreview|null>(null)
  const [archiveNotice,setArchiveNotice]=useState('')
  const [archiveError,setArchiveError]=useState('')
  const [campaignError, setCampaignError] = useState('')
  const [activeId, setActiveId] = useState<string | null>(initialCampaignId)
  const [management, setManagement] = useState<BackupManagementStatus | null>(null)
  const [managementError, setManagementError] = useState('')
  useEffect(() => { void window.jdcm.backupPreferences({theme,activeCampaignId:activeId,quickReference:quick}).catch(err=>setManagementError(String(err))) }, [theme,activeId,quick])
  useEffect(() => {
    let active=true
    const refresh=(): void=>{ void window.jdcm.backupManagement().then(value=>{if(active){setManagement(value);setManagementError('')}}).catch(err=>{if(active)setManagementError(String(err))}) }
    refresh(); const timer=setInterval(refresh,2000)
    return ()=>{active=false;clearInterval(timer)}
  }, [])
  const [reload, setReload] = useState(0)
  const [revisionCampaign,setRevisionCampaign]=useState<string|null>(null)
  useEffect(()=>setRevisionCampaign(null),[page])
  const [editor, setEditor] = useState<{ campaign?: CampaignSummary } | null>(null)
  const [pendingAction, setPendingAction] = useState<{ campaign: CampaignSummary; action: CampaignAction } | null>(null)
  const activeCampaign = campaigns?.find(campaign => campaign.id === activeId && campaign.status === 'active')

  useEffect(() => {
    let active = true
    void window.jdcm.listCampaigns().then(value => { if (active) { setCampaigns(value); setCampaignError('') } }).catch(() => { if (active) setCampaignError('Campaign library could not be loaded.') })
    return () => { active = false }
  }, [reload])

  // Remember only a validated active campaign. A failed library read must not erase the preference.
  useEffect(() => {
    if (campaigns === null || campaignError) return
    if (activeId && !campaigns.some(campaign => campaign.id === activeId && campaign.status === 'active')) {
      setActiveId(null)
      if(page!=='Creature Creator')setPage('Campaigns')
      try { localStorage.removeItem(activeCampaignKey) } catch { /* Local preference unavailable. */ }
      return
    }
    try {
      if (activeId) localStorage.setItem(activeCampaignKey, activeId)
      else localStorage.removeItem(activeCampaignKey)
    } catch { /* Keep the workspace usable in memory. */ }
  }, [campaigns, activeId, campaignError])

  async function exportBackup(managed = false): Promise<void> {
    if (backupBusy || inspectionBusy || restoreBusy) return
    setBackupBusy(true); setBackupError('')
    try {
      const result = await (managed ? window.jdcm.backupNow({theme,activeCampaignId:activeId,quickReference:quick}) : window.jdcm.createBackup({ theme, activeCampaignId: activeId, quickReference:quick }))
      if (result) setBackupResult(result)
    } catch (error) { setBackupError(error instanceof Error ? error.message : 'Backup creation failed.') }
    finally { setBackupBusy(false) }
  }

  async function inspectSelectedBackup(historyId?: string): Promise<void> {
    if (backupBusy || inspectionBusy || restoreBusy) return
    setInspectionBusy(true); setInspectionError(''); setInspection(null)
    try {
      const result = await window.jdcm.inspectBackup(historyId)
      if (result) setInspection(result)
    } catch (error) { setInspectionError(error instanceof Error ? error.message : 'Backup inspection failed.') }
    finally { setInspectionBusy(false) }
  }

  async function chooseRestore(historyId?: string): Promise<void> {
    if (backupBusy || inspectionBusy || restoreBusy) return
    setRestoreBusy(true); setRestorePreview(null); setRestoreResult(null); setRestoreError('')
    try { setRestorePreview(await window.jdcm.previewRestore(historyId)) }
    catch (error) { setRestoreError(error instanceof Error ? error.message : 'Restore preview failed.') }
    finally { setRestoreBusy(false) }
  }
  async function applyRestore(restorePrefs: boolean): Promise<void> {
    if (!restorePreview || restoreError || backupBusy || inspectionBusy || restoreBusy) return
    setRestoreBusy(true); setRestoreError('')
    try {
      const result = await window.jdcm.restoreBackup(restorePreview.token, { theme, activeCampaignId: activeId, quickReference:quick }, restorePrefs)
      setCampaigns(result.library); setCampaignError(''); setEditor(null); setPendingAction(null)
      if (result.preferences) { setTheme(result.preferences.theme); setActiveId(result.preferences.activeCampaignId); if(result.preferences.quickReference)setQuick(result.preferences.quickReference) }
      else if (activeId && !result.library.some(c => c.id === activeId && c.status === 'active')) setActiveId(null)
      setRestorePreview(null); setRestoreResult(result)
    } catch (error) { setRestoreError(error instanceof Error ? error.message : 'Restoration failed.') }
    finally { setRestoreBusy(false) }
  }

  async function exportCampaign(campaign: CampaignSummary): Promise<void> {
    if (archiveBusy) return
    setArchiveBusy(true); setArchiveError(''); setArchiveNotice('')
    try { const result=await window.jdcm.exportCampaign(campaign.id); if(result) setArchiveNotice(`Campaign exported to ${result.path} (${result.revisionCount} revisions, ${result.blobCount} artwork blobs).`) }
    catch(error) { setArchiveError(String(error)) }
    finally { setArchiveBusy(false) }
  }
  async function chooseCampaignImport(): Promise<void> {
    if (archiveBusy) return
    setArchiveBusy(true); setArchivePreview(null); setArchiveNotice(''); setArchiveError('')
    try { setArchivePreview(await window.jdcm.previewCampaignImport()) }
    catch(error) { setArchiveError(String(error)) }
    finally { setArchiveBusy(false) }
  }
  async function applyCampaignImport(mode:'merge'|'copy', name:string): Promise<void> {
    if (!archivePreview || archiveError || archiveBusy) return
    setArchiveBusy(true); setArchiveError('')
    try {
      const result=await window.jdcm.importCampaign(archivePreview.token,{theme,activeCampaignId:activeId,quickReference:quick},mode,name)
      setCampaigns(result.library); setCampaignError(''); setArchivePreview(null)
      setArchiveNotice(`Campaign import complete: ${result.campaigns.map(c=>`${c.name} (${c.disposition}${c.hasConflict?', revision conflict':''})`).join(', ')}. Safety backup: ${result.safetyBackup.path}`)
    } catch(error) { setArchiveError(String(error)) }
    finally { setArchiveBusy(false) }
  }

  function goToLibrary(): void {
    navigate(()=>{
    try { localStorage.removeItem(activeCampaignKey) } catch { /* Local preference unavailable. */ }
    setActiveId(null)
    setPage('Campaigns')
    })
  }

  function openCampaign(campaign: CampaignSummary): void {
    if (campaign.status !== 'active') return
    try { localStorage.setItem(activeCampaignKey, campaign.id) } catch { /* Local preference unavailable. */ }
    setActiveId(campaign.id)
    setPage('Dashboard')
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('jdcm.theme', theme) } catch { /* Keep theme usable in memory. */ }
  }, [theme])

  useEffect(() => {
    let active = true
    void window.jdcm.getAppInfo().then((value) => { if (active) setInfo(value) }).catch(() => { if (active) setError(true) })
    void window.jdcm.getStorageInfo().then((value) => { if (active) setStorage(value) }).catch(() => { if (active) setStorageError(true) })
    return () => { active = false }
  }, [])

  return (
    <DiceProvider><div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="monogram"><BookMark /></span><div><strong>JD’s Campaign Manager</strong><small>Dungeon Master's workspace</small></div></div>
        <nav aria-label="Main navigation">
          {activeCampaign && <section className="active-workspace"><p className="eyebrow">ACTIVE CAMPAIGN</p><strong>{activeCampaign.name}</strong><button className="nav-item library-link" onClick={goToLibrary}>← All Campaigns</button></section>}
          {groups.map(group => <section key={group.name} className="nav-group">
            <h2><button type="button" className="nav-group-toggle" aria-expanded={!collapsedGroups.includes(group.name)} aria-controls={`nav-group-${group.name}`} onClick={() => toggleGroup(group.name)}><span>{group.name==='Workshop'?'DM Workshop':group.name}</span><span className="nav-chevron" aria-hidden="true">{collapsedGroups.includes(group.name) ? '▸' : '▾'}</span></button></h2>
            <div id={`nav-group-${group.name}`} hidden={collapsedGroups.includes(group.name)}>
            {(group.name === 'Campaign' ? activeCampaign ? group.pages.filter(item => item !== 'Campaigns') : ['Campaigns'] : group.pages).map(item => <button type="button" key={item} className={page === item ? 'nav-item active' : 'nav-item'} aria-current={page === item ? 'page' : undefined} onClick={() => {if(item==='Campaigns')goToLibrary();else if(item!==page)navigate(()=>{setQuickTarget(null);setPage(item)})}}>{item}</button>)}
            {group.name === 'Campaign' && activeCampaign && <button className="nav-item" onClick={() => setEditor({ campaign: activeCampaign })}>Campaign Settings</button>}
            </div>
          </section>)}
        </nav>
        <div className="sidebar-footer">{info ? `v${info.version}` : 'Version unavailable'} <span>Local desktop</span></div>
      </aside>
      <div className="workspace">
        <header className="topbar"><span className="workspace-crumb">{activeCampaign ? activeCampaign.name : 'JDCM'} / {page}</span><div className="controls wrap-controls"><button className="outline" onClick={()=>setSearchOpen(true)}>Search · Ctrl+K</button><OpenDiceButton/><button className="outline" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</button></div></header>
        <main>
          {quickError&&<p role="alert" className="notice">{quickError} <button className="outline" onClick={()=>setQuickError('')}>Dismiss</button></p>}
          {(backupBusy || restoreBusy || management?.busy) && page !== 'Backup & Restore' && <p role="status" className="notice">Backup operation in progress. Campaign changes are temporarily disabled.</p>}
          {(managementError || management?.error) && page !== 'Backup & Restore' && <p role="alert" className="notice">{managementError || management?.error} <button className="outline" onClick={()=>navigate(()=>setPage('Backup & Restore'))}>Backup &amp; Restore</button></p>}
          {archiveNotice && <p role="status" className="notice">{archiveNotice} <button className="outline" onClick={()=>setArchiveNotice('')}>Dismiss</button></p>}
          {archiveError && !archivePreview && <p role="alert" className="notice">{archiveError} <button className="outline" onClick={()=>setArchiveError('')}>Dismiss</button></p>}
          {archiveBusy && <p role="status" className="notice">Campaign archive operation in progress…</p>}
          {purgeNotice && <p role="status" className="notice">{purgeNotice} <button className="outline" onClick={() => setPurgeNotice('')}>Dismiss</button></p>}
          {error && <p role="alert" className="notice">Application information could not be retrieved from the desktop process.</p>}
          {revisionCampaign&&(page==='Campaigns'||page==='Dashboard')&&<RevisionManager id={revisionCampaign} blocked={backupBusy||restoreBusy||inspectionBusy||archiveBusy||!!management?.busy} onClose={()=>setRevisionCampaign(null)} onChanged={()=>setReload(n=>n+1)}/>}
          {page === 'Campaigns' ? <CampaignLibrary onHistory={c=>setRevisionCampaign(c.id)} archiveBusy={archiveBusy || !!management?.busy} onImport={()=>void chooseCampaignImport()} onExport={c=>void exportCampaign(c)} campaigns={campaigns} error={campaignError} activeId={activeId} onRetry={() => setReload(value => value + 1)} onCreate={() => setEditor({})} onEdit={campaign => setEditor({ campaign })} onOpen={openCampaign} onAction={(campaign, action) => setPendingAction({ campaign, action })} /> : page === 'Dashboard' && activeCampaign ? <CampaignDashboard onHistory={()=>setRevisionCampaign(activeCampaign.id)} archiveBusy={archiveBusy || !!management?.busy} onExport={()=>void exportCampaign(activeCampaign)} key={activeCampaign.id} campaign={activeCampaign} onEdit={() => setEditor({ campaign: activeCampaign })} onLibrary={goToLibrary} onAction={action => setPendingAction({ campaign: activeCampaign, action })} /> : page === 'Dashboard' ? <>
            {campaignError ? <div className="notice" role="alert">{campaignError} <button className="outline" onClick={() => setReload(value => value + 1)}>Retry</button> <button className="outline" onClick={goToLibrary}>All Campaigns</button></div> : campaigns === null ? <p role="status">Opening campaign…</p> : <section className="panel"><h2>Choose a campaign</h2><p>Open a campaign to enter its workspace.</p><button className="primary" onClick={goToLibrary}>All Campaigns</button></section>}
          </> : (page === 'Characters' || page === 'NPCs') && activeCampaign ? <CharacterManager key={activeCampaign.id+':'+page} campaign={activeCampaign} kind={page==='Characters'?'character':'npc'} blocked={backupBusy||restoreBusy||inspectionBusy||archiveBusy||!!management?.busy}/> : page === 'Backup & Restore' ? <BackupPage management={management} managementError={managementError} onManagement={setManagement} onBackupNow={()=>void exportBackup(true)} busy={backupBusy} result={backupResult} error={backupError} onCreate={() => void exportBackup()} inspectionBusy={inspectionBusy} inspection={inspection} inspectionError={inspectionError} onInspect={id => void inspectSelectedBackup(id)} restoreBusy={restoreBusy} restorePreview={restorePreview} restoreResult={restoreResult} restoreError={restoreError} onChooseRestore={id => void chooseRestore(id)} onRestore={value => void applyRestore(value)} onCancelRestore={() => { setRestorePreview(null); setRestoreError('') }} /> : page==='Quick Reference' ? <QuickReference preferences={quick} onOpen={openQuick} onFavorite={favorite} onClearRecent={()=>setQuick(old=>({...old,recent:[]}))}/> : isCompendiumPage(page) ? <SrdCompendium onTransferAbility={bundle=>{setIncomingAbility(bundle);setPage('Creature Creator')}} key={page} page={page} quickTarget={quickTarget} onTargetHandled={()=>setQuickTarget(null)} quick={quick} onViewed={viewed} onFavorite={favorite} blocked={backupBusy || restoreBusy || inspectionBusy || !!management?.busy} /> : page === 'Creature Creator' ? <CreatureCreator incoming={incomingAbility} onIncomingHandled={()=>setIncomingAbility(null)} guard={creatorGuard} blocked={backupBusy || restoreBusy || inspectionBusy || !!management?.busy}/> : page === 'Foundry Integration' ? <FoundryIntegration blocked={backupBusy || restoreBusy || inspectionBusy || !!management?.busy}/> : page === 'Content Manager' ? <ContentManager preferences={{theme,activeCampaignId:activeId,quickReference:quick}} blocked={backupBusy || restoreBusy || inspectionBusy || !!management?.busy} /> : page === 'Settings' ? <><h1>Settings</h1><section className="panel"><h2>Appearance</h2><p>Choose your preferred application theme.</p><div className="controls"><button className={theme === 'dark' ? 'primary' : 'outline'} aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>Dark</button><button className={theme === 'light' ? 'primary' : 'outline'} aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>Light</button></div></section><section className="panel"><h2>Local storage</h2>{storage ? <dl className="details" style={{ overflowWrap: 'anywhere' }}><dt>Database status</dt><dd>{storage.status}</dd><dt>SQLite version</dt><dd>{storage.sqliteVersion}</dd><dt>Schema version</dt><dd>{storage.schemaVersion}</dd><dt>Installation ID</dt><dd>{storage.installationId}</dd><dt>Data directory</dt><dd>{storage.dataDirectory}</dd><dt>Database file</dt><dd>{storage.databasePath}</dd></dl> : <p role="status">{storageError ? 'Storage information unavailable.' : 'Loading storage information…'}</p>}<p className="muted">Campaign records are stored locally. Create a portable backup using Backup & Restore. Restore a compatible backup to merge campaign records.</p></section></> : page === 'About'  ? <><h1>About JDCM</h1><section className="panel"><h2>JD's Campaign Manager</h2><p>Free and open-source campaign management software in development.</p>{info ? <Versions info={info} /> : <p>{error ? 'Desktop bridge unavailable.' : 'Loading application information…'}</p>}</section></> : <><p className="eyebrow">PLANNED MODULE</p><h1>{page}</h1><section className="panel"><h2>Not implemented yet</h2><p>This workspace is reserved for a future development milestone. No records can be created or modified here yet.</p><button className="outline" onClick={() => activeCampaign ? setPage('Dashboard') : goToLibrary()}>{activeCampaign ? 'Return to dashboard' : 'All Campaigns'}</button></section></>}
          {archivePreview && <CampaignImportDialog preview={archivePreview} busy={archiveBusy} error={archiveError} onCancel={()=>{setArchivePreview(null);setArchiveError('')}} onImport={(mode,name)=>void applyCampaignImport(mode,name)} />}
          {pendingAction && <CampaignActionDialog campaign={pendingAction.campaign} action={pendingAction.action} onCancel={() => setPendingAction(null)} onPurged={result => {
            setCampaigns(previous => previous?.filter(item => item.id !== result.id) ?? [])
            if (activeId === result.id) goToLibrary()
            setPurgeNotice(result.artworkCleanupPending ? 'Campaign permanently deleted. Some unused artwork files could not be removed.' : 'Campaign permanently deleted.')
            setPendingAction(null)
          }} onSaved={saved => {
            setCampaigns(previous => previous?.map(item => item.id === saved.id ? saved : item) ?? [saved])
            if (activeId === saved.id && saved.status !== 'active') goToLibrary()
            setPendingAction(null)
          }} />}
          {editor && <CampaignEditor key={editor.campaign?.id ?? 'new'} campaign={editor.campaign} onCancel={() => setEditor(null)} onSaved={saved => {
            setCampaigns(previous => previous?.some(item => item.id === saved.id) ? previous.map(item => item.id === saved.id ? saved : item) : [saved, ...(previous ?? [])])
            setEditor(null)
          }} />}
        </main>
        <footer>Development preview <span>{activeCampaign ? `Active: ${activeCampaign.name}` : 'Campaign Management · Local storage'}</span></footer>
      </div>
    {searchOpen&&<QuickReference modal preferenceError={quickError} preferences={quick} onOpen={openQuick} onFavorite={favorite} onClearRecent={()=>setQuick(old=>({...old,recent:[]}))} onClose={()=>setSearchOpen(false)}/>}</div></DiceProvider>
  )
}
