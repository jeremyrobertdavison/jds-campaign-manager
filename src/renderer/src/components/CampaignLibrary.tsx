// SPDX-License-Identifier: AGPL-3.0-only
import type { CampaignSummary } from '../../../shared/campaign'
import CampaignBanner from './CampaignBanner'

interface Props { campaigns: CampaignSummary[] | null; error: string; activeId: string | null; onCreate: () => void; onEdit: (campaign: CampaignSummary) => void; onOpen: (campaign: CampaignSummary) => void; onRetry: () => void }
export default function CampaignLibrary({ campaigns, error, activeId, onCreate, onEdit, onOpen, onRetry }: Props): React.JSX.Element {
  return <>
    <p className="eyebrow">YOUR CAMPAIGN WORKSPACE</p>
    <div className="campaign-heading"><div><h1>My Campaigns</h1><p className="subtitle">Create and manage your adventures.</p></div><button className="primary" disabled={campaigns === null || !!error} onClick={onCreate}>+ New Campaign</button></div>
    {error && <div role="alert" className="notice">{error} <button className="outline" onClick={onRetry}>Retry</button></div>}
    {!error && campaigns === null && <p role="status">Loading campaigns…</p>}
    {campaigns?.length === 0 && !error && <section className="panel campaign-empty"><h2>Your adventures begin here</h2><p>Create your first campaign to get started.</p><button className="primary" onClick={onCreate}>Create Campaign</button></section>}
    {!!campaigns?.length && <div className="campaign-grid">{campaigns.map(campaign => <article key={campaign.id} className="panel campaign-card">
      <CampaignBanner campaign={campaign} /><h2>{campaign.name}</h2><p className="muted">D&D 2024{activeId === campaign.id ? ' · Active campaign' : ''}</p><p className="campaign-description">{campaign.description || 'No description yet.'}</p><div className="controls wrap-controls card-actions"><button className="primary" onClick={() => onOpen(campaign)}>Open Campaign</button><button className="outline" aria-label={`Edit ${campaign.name}`} onClick={() => onEdit(campaign)}>Edit</button></div>
    </article>)}</div>}
  </>
}
