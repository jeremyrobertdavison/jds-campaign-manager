// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from 'react'
import type { CampaignActivity, CampaignSummary, CampaignAction } from '../../../shared/campaign'
import { DiceText, DiceRoller } from './DiceRoller'
import CampaignBanner from './CampaignBanner'

const labels: Record<CampaignActivity['changes'][number], string> = {
  name: 'Campaign name changed',
  description: 'Description updated',
  'banner-added': 'Banner added',
  'banner-replaced': 'Banner replaced',
  'banner-removed': 'Banner removed',
  archived: 'Campaign archived',
  deleted: 'Campaign moved to trash',
  restored: 'Campaign restored'
}

function dateLabel(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export default function CampaignDashboard({ campaign, onEdit, onLibrary, onAction, onExport, archiveBusy,onHistory }: { campaign: CampaignSummary; onHistory:()=>void; onExport: () => void; archiveBusy: boolean; onEdit: () => void; onLibrary: () => void; onAction: (action: CampaignAction) => void }): React.JSX.Element {
  const [activity, setActivity] = useState<CampaignActivity[] | null>(null)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let current = true
    setActivity(null)
    setError(false)
    void window.jdcm.listCampaignActivity(campaign.id).then(result => {
      if (current) setActivity(result)
    }).catch(() => { if (current) setError(true) })
    return () => { current = false }
  }, [campaign, retry])
  return <>
    <p className="eyebrow">CAMPAIGN DASHBOARD</p>
    <CampaignBanner campaign={campaign} wide />
    <div className="campaign-heading"><div><h1 className="campaign-title">{campaign.name}</h1><p className="subtitle">D&D 2024 · Campaign overview</p></div><div className="controls wrap-controls"><button className="outline" onClick={onLibrary}>All Campaigns</button><button className="outline" disabled={archiveBusy} onClick={onExport}>Export Campaign</button><button className="outline" disabled={archiveBusy} onClick={onHistory}>{campaign.hasRevisionConflict?'Resolve Conflict':'Revision History'}</button><button className="primary" onClick={onEdit}>Campaign Settings</button></div></div>
    {campaign.hasRevisionConflict && <p role="status" className="notice">This campaign has divergent revision histories. The active revision is retained; the other history is preserved. Use Revision History to resolve the conflict.</p>}
    <DiceRoller/>
    <section className="panel"><h2>Campaign description</h2><p className="campaign-description"><DiceText text={campaign.description || 'No description yet.'}/></p><p className="muted">Created {dateLabel(campaign.createdAt)}</p></section>
    <section className="panel"><h2>Campaign administration</h2><p className="muted">Archive or move this campaign to Trash. Both actions are reversible.</p><div className="controls wrap-controls"><button className="outline" onClick={() => onAction('archive')}>Archive campaign</button><button className="outline campaign-danger" onClick={() => onAction('delete')}>Delete campaign</button></div></section>
    <h2>Campaign at a glance</h2>
    <div className="dashboard-stats">{['Player Characters', 'NPCs', 'Sessions', 'Campaign Notes'].map(label => <section key={label} className="panel dashboard-stat"><h3>{label}</h3><p className="muted">Not yet available</p></section>)}</div>
    <div className="dashboard-panels">
      <section className="panel"><h2>Upcoming Session</h2><p className="muted">Session planning will be available in a future milestone.</p></section>
      <section className="panel"><h2>Recent Campaign Activity</h2><p className="muted">Latest 10 campaign revisions</p>
        {error ? <div role="alert">Activity could not be loaded. <button className="outline" onClick={() => setRetry(n => n + 1)}>Retry</button></div> : activity === null ? <p role="status">Loading activity…</p> : activity.length === 0 ? <p className="muted">No activity available.</p> : <ol className="campaign-activity">{activity.map(event => <li key={event.revisionId}><strong>{event.kind === 'created' ? 'Campaign created' : event.changes.length === 0 ? 'Campaign updated' : event.changes.map(change => labels[change]).join(' · ')}</strong><time dateTime={event.occurredAt}>{dateLabel(event.occurredAt)}</time></li>)}</ol>}
      </section>
    </div>
  </>
}
