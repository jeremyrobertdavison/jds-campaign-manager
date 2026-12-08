// SPDX-License-Identifier: AGPL-3.0-only
import { DiceText } from './DiceRoller'
import { useState } from 'react'
import type { CampaignSummary, CampaignStatus, CampaignSort, CampaignAction } from '../../../shared/campaign'
import { filterCampaigns } from '../../../shared/campaign'
import CampaignBanner from './CampaignBanner'

interface Props { onHistory:(campaign:CampaignSummary)=>void; onImport: () => void; onExport: (campaign: CampaignSummary) => void; archiveBusy: boolean; campaigns: CampaignSummary[] | null; error: string; activeId: string | null; onCreate: () => void; onEdit: (campaign: CampaignSummary) => void; onOpen: (campaign: CampaignSummary) => void; onRetry: () => void; onAction: (campaign: CampaignSummary, action: CampaignAction) => void }
const tabs: { status: CampaignStatus; label: string }[] = [{ status: 'active', label: 'Active' }, { status: 'archived', label: 'Archived' }, { status: 'deleted', label: 'Trash' }]
export default function CampaignLibrary({ campaigns, error, activeId, onCreate, onEdit, onOpen, onRetry, onAction, onImport, onExport, archiveBusy,onHistory }: Props): React.JSX.Element {
  const [status, setStatus] = useState<CampaignStatus>('active')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<CampaignSort>('created')
  const results = filterCampaigns(campaigns ?? [], status, search, sort)
  function create(): void { setStatus('active'); setSearch(''); onCreate() }
  return <>
    <p className="eyebrow">YOUR CAMPAIGN WORKSPACE</p>
    <div className="campaign-heading"><div><h1>My Campaigns</h1><p className="subtitle">Create and manage your adventures.</p></div><div className="controls wrap-controls"><button className="outline" disabled={archiveBusy || campaigns === null || !!error} onClick={onImport}>Import Campaign</button><button className="primary" disabled={campaigns === null || !!error || archiveBusy} onClick={create}>+ New Campaign</button></div></div>
    {error && <div role="alert" className="notice">{error} <button className="outline" onClick={onRetry}>Retry</button></div>}
    {!error && campaigns === null && <p role="status">Loading campaigns…</p>}
    {campaigns !== null && !error && <>
      <div className="campaign-tools">
        <div className="controls wrap-controls" role="group" aria-label="Campaign status">{tabs.map(tab => <button key={tab.status} className={status === tab.status ? 'primary' : 'outline'} aria-pressed={status === tab.status} onClick={() => setStatus(tab.status)}>{tab.label} ({campaigns.filter(c => c.status === tab.status).length})</button>)}</div>
        <div className="campaign-query"><label htmlFor="campaign-search">Search campaigns<input id="campaign-search" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Name or description" /></label><label htmlFor="campaign-sort">Sort by<select id="campaign-sort" value={sort} onChange={event => setSort(event.target.value as CampaignSort)}><option value="created">Newest created</option><option value="modified">Recently modified</option><option value="name">Name (A–Z)</option></select></label></div>
      </div>
      {status === 'deleted' && <p className="muted">Campaigns in the trash are recoverable. No campaign data is permanently deleted.</p>}
      {results.length === 0 && <section className="panel campaign-empty"><h2>{search.trim() ? 'No matching campaigns' : status === 'active' ? 'Your adventures begin here' : status === 'archived' ? 'No archived campaigns' : 'Trash is empty'}</h2>{search.trim() ? <button className="outline" onClick={() => setSearch('')}>Clear search</button> : status === 'active' ? <><p>Create a campaign to get started, or restore one from Archived or Trash.</p><button className="primary" onClick={create}>Create Campaign</button></> : <p className="muted">Campaigns will appear here when you {status === 'archived' ? 'archive' : 'delete'} them.</p>}</section>}
      {results.length > 0 && <div className="campaign-grid">{results.map(campaign => <article key={campaign.id} className="panel campaign-card">
        <CampaignBanner campaign={campaign} /><h2>{campaign.name}</h2>{campaign.hasRevisionConflict && <p className="notice">Revision conflict — both histories preserved.</p>}<p className="muted">D&D 2024{campaign.status === 'archived' ? ' · Archived' : campaign.status === 'deleted' ? ' · In trash' : activeId === campaign.id ? ' · Active campaign' : ''}</p><p className="campaign-description"><DiceText text={campaign.description || 'No description yet.'}/></p><p className="muted campaign-date">Modified {new Date(campaign.updatedAt).toLocaleString()}</p>
        <div className="controls wrap-controls card-actions"><button className="outline" disabled={archiveBusy} onClick={()=>onHistory(campaign)}>{campaign.hasRevisionConflict?'Resolve Conflict':'Revision History'}</button><button className="outline" disabled={archiveBusy} onClick={() => onExport(campaign)}>Export</button>{campaign.status === 'active' ? <><button className="primary" onClick={() => onOpen(campaign)}>Open Campaign</button><button className="outline" aria-label={`Edit ${campaign.name}`} onClick={() => onEdit(campaign)}>Edit</button><button className="outline" aria-label={`Archive ${campaign.name}`} onClick={() => onAction(campaign, 'archive')}>Archive</button></> : <button className="primary" aria-label={`Restore ${campaign.name}`} onClick={() => onAction(campaign, 'restore')}>Restore</button>}{campaign.status === 'deleted' && <button className="outline campaign-danger" aria-label={`Permanently delete ${campaign.name}`} onClick={() => onAction(campaign, 'purge')}>Permanently Delete</button>}{campaign.status !== 'deleted' && <button className="outline campaign-danger" aria-label={`Delete ${campaign.name}`} onClick={() => onAction(campaign, 'delete')}>Delete</button>}</div>
      </article>)}</div>}
    </>}
  </>
}
