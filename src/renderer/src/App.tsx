import { useEffect, useState } from 'react'
import type { AppInfo, StorageInfo } from '../../preload/index.d'
import Versions from './components/Versions'
import CampaignLibrary from './components/CampaignLibrary'
import CampaignBanner, { BookMark } from './components/CampaignBanner'
import CampaignEditor from './components/CampaignEditor'
import type { CampaignSummary } from '../../shared/campaign'

type Theme = 'dark' | 'light'
const groups = [
  { name: 'Campaign', pages: ['Dashboard', 'Campaigns', 'Characters', 'NPCs', 'Campaign Notes', 'Quick Notes', 'Session Planner', 'Session History', 'Timeline', 'World & Factions', 'Quests', 'Mind Maps'] },
  { name: 'Compendium', pages: ['Bestiary', 'Spells', 'Items & Equipment', 'Feats', 'Classes & Species', 'Rules Reference'] },
  { name: 'Workshop', pages: ['Creature Creator', 'Encounter Builder', 'Asset Manager', 'Maps & Tokens'] },
  { name: 'Administration', pages: ['Content Manager', 'Foundry Integration', 'Backup & Restore', 'Reports & Exports', 'Settings', 'About'] }
]

function initialTheme(): Theme {
  try { return localStorage.getItem('jdcm.theme') === 'light' ? 'light' : 'dark' } catch { return 'dark' }
}

export default function App(): React.JSX.Element {
  const [theme, setTheme] = useState<Theme>(initialTheme)
  const [page, setPage] = useState('Campaigns')
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [storage, setStorage] = useState<StorageInfo | null>(null)
  const [storageError, setStorageError] = useState(false)
  const [error, setError] = useState(false)

  const [campaigns, setCampaigns] = useState<CampaignSummary[] | null>(null)
  const [campaignError, setCampaignError] = useState('')
  const [activeId, setActiveId] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [editor, setEditor] = useState<{ campaign?: CampaignSummary } | null>(null)
  const activeCampaign = campaigns?.find(campaign => campaign.id === activeId)

  useEffect(() => {
    let active = true
    void window.jdcm.listCampaigns().then(value => { if (active) { setCampaigns(value); setCampaignError('') } }).catch(() => { if (active) setCampaignError('Campaign library could not be loaded.') })
    return () => { active = false }
  }, [reload])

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
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="monogram"><BookMark /></span><div><strong>JD’s Campaign Manager</strong><small>Dungeon Master's workspace</small></div></div>
        <nav aria-label="Main navigation">
          {groups.map(group => <section key={group.name} className="nav-group">
            <h2>{group.name}</h2>
            {group.pages.map(item => <button type="button" key={item} className={page === item ? 'nav-item active' : 'nav-item'} aria-current={page === item ? 'page' : undefined} onClick={() => setPage(item)}>{item}</button>)}
          </section>)}
        </nav>
        <div className="sidebar-footer">{info ? `v${info.version}` : 'Version unavailable'} <span>Local desktop</span></div>
      </aside>
      <div className="workspace">
        <header className="topbar"><span>JDCM / {page}</span><button className="outline" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</button></header>
        <main>
          {error && <p role="alert" className="notice">Application information could not be retrieved from the desktop process.</p>}
          {page === 'Campaigns' ? <CampaignLibrary campaigns={campaigns} error={campaignError} activeId={activeId} onRetry={() => setReload(value => value + 1)} onCreate={() => setEditor({})} onEdit={campaign => setEditor({ campaign })} onOpen={campaign => { setActiveId(campaign.id); setPage('Dashboard') }} /> : page === 'Dashboard' && activeCampaign ? <>
            <p className="eyebrow">ACTIVE CAMPAIGN</p><CampaignBanner campaign={activeCampaign} wide /><div className="campaign-heading"><div><h1 className="campaign-title">{activeCampaign.name}</h1><p className="subtitle">D&D 2024 · Campaign overview</p></div><button className="outline" onClick={() => setEditor({ campaign: activeCampaign })}>Edit Campaign</button></div><section className="panel"><h2>Campaign description</h2><p className="campaign-description">{activeCampaign.description || 'No description yet.'}</p><button className="outline" onClick={() => setPage('Campaigns')}>Switch campaign</button></section><p className="muted">Campaign tools will be enabled as they are implemented.</p>
          </> : page === 'Dashboard' ? <>
            <p className="eyebrow">YOUR CAMPAIGN WORKSPACE</p>
            <h1>Welcome to JD's Campaign Manager</h1>
            <p className="subtitle">Create. Prepare. Play. Remember.</p>
            <section className="hero"><p className="eyebrow">CAMPAIGN MANAGEMENT</p><h2>Every adventure starts somewhere.</h2><p>Create or open a campaign in your local library.</p><button className="primary" onClick={() => setPage('Campaigns')}>Explore campaigns</button></section>
            <div className="tiles">{[['Bestiary', 'Browse and create creatures.'], ['Session Planner', 'Prepare your next adventure.'], ['Quick Notes', 'Capture ideas as they arrive.']].map(([name, text]) => <button className="tile" key={name} onClick={() => setPage(name)}><strong>{name}</strong><span>{text}</span><small>Planned module</small></button>)}</div>
            <section className="panel"><h2>Application foundation</h2><p>Local desktop application · D&D 2024 target ruleset · No account required</p><p className="muted">Campaign creation is available. Other modules and the SRD are planned.</p></section>
          </> : page === 'Settings' ? <><h1>Settings</h1><section className="panel"><h2>Appearance</h2><p>Choose your preferred application theme.</p><div className="controls"><button className={theme === 'dark' ? 'primary' : 'outline'} aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>Dark</button><button className={theme === 'light' ? 'primary' : 'outline'} aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>Light</button></div></section><section className="panel"><h2>Local storage</h2>{storage ? <dl className="details" style={{ overflowWrap: 'anywhere' }}><dt>Database status</dt><dd>{storage.status}</dd><dt>SQLite version</dt><dd>{storage.sqliteVersion}</dd><dt>Schema version</dt><dd>{storage.schemaVersion}</dd><dt>Installation ID</dt><dd>{storage.installationId}</dd><dt>Data directory</dt><dd>{storage.dataDirectory}</dd><dt>Database file</dt><dd>{storage.databasePath}</dd></dl> : <p role="status">{storageError ? 'Storage information unavailable.' : 'Loading storage information…'}</p>}<p className="muted">Campaign records are stored locally. Full backup tools are planned for a later milestone.</p></section></> : page === 'About'  ? <><h1>About JDCM</h1><section className="panel"><h2>JD's Campaign Manager</h2><p>Free and open-source campaign management software in development.</p>{info ? <Versions info={info} /> : <p>{error ? 'Desktop bridge unavailable.' : 'Loading application information…'}</p>}</section></> : <><p className="eyebrow">PLANNED MODULE</p><h1>{page}</h1><section className="panel"><h2>Not implemented yet</h2><p>This workspace is reserved for a future development milestone. No records can be created or modified here yet.</p><button className="outline" onClick={() => setPage('Dashboard')}>Return to dashboard</button></section></>}
          {editor && <CampaignEditor key={editor.campaign?.id ?? 'new'} campaign={editor.campaign} onCancel={() => setEditor(null)} onSaved={saved => {
            setCampaigns(previous => previous?.some(item => item.id === saved.id) ? previous.map(item => item.id === saved.id ? saved : item) : [saved, ...(previous ?? [])])
            setEditor(null)
          }} />}
        </main>
        <footer>Development preview <span>{activeCampaign ? `Active: ${activeCampaign.name}` : 'Campaign Management · Local storage'}</span></footer>
      </div>
    </div>
  )
}
