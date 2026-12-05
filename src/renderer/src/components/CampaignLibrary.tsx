// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { CampaignSummary } from '../../../shared/campaign'

interface Props { campaigns: CampaignSummary[] | null; error: string; activeId: string | null; onCreated: (campaign: CampaignSummary) => void; onOpen: (campaign: CampaignSummary) => void; onRetry: () => void }
export default function CampaignLibrary({ campaigns, error, activeId, onCreated, onOpen, onRetry }: Props): React.JSX.Element {
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const submitting = useRef(false)
  const nameRef = useRef<HTMLInputElement>(null)
  useEffect(() => { if (creating) nameRef.current?.focus() }, [creating])
  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (submitting.current || !name.trim()) return
    submitting.current = true
    setSaving(true); setSaveError('')
    try {
      const campaign = await window.jdcm.createCampaign({ name, description })
      onCreated(campaign)
      setCreating(false); setName(''); setDescription('')
    } catch { setSaveError('Campaign could not be saved. Your draft is still here; try again.') }
    finally { submitting.current = false; setSaving(false) }
  }
  return <>
    <p className="eyebrow">YOUR CAMPAIGN WORKSPACE</p>
    <div className="campaign-heading"><div><h1>My Campaigns</h1><p className="subtitle">Create and manage your adventures.</p></div><button className="primary" disabled={creating || campaigns === null || !!error} onClick={() => { setSaveError(''); setCreating(true) }}>+ New Campaign</button></div>
    {error && <div role="alert" className="notice">{error} <button className="outline" onClick={onRetry}>Retry</button></div>}
    {creating && <form className="panel campaign-form" onSubmit={save}>
      <h2>Create Campaign</h2>
      <label htmlFor="campaign-name">Campaign name</label><input ref={nameRef} id="campaign-name" value={name} onChange={event => setName(event.target.value)} required maxLength={120} disabled={saving} placeholder="e.g. Valorstell — Call of the Red" />
      <label htmlFor="campaign-description">Description (optional)</label><textarea id="campaign-description" value={description} onChange={event => setDescription(event.target.value)} maxLength={10000} rows={5} disabled={saving} />
      <p className="muted">Ruleset: D&D 2024</p>
      {saveError && <p role="alert" className="notice">{saveError}</p>}
      <div className="controls"><button className="primary" type="submit" disabled={saving || !name.trim()}>{saving ? 'Saving…' : 'Create Campaign'}</button><button className="outline" type="button" disabled={saving} onClick={() => { setCreating(false); setName(''); setDescription(''); setSaveError('') }}>Cancel</button></div>
    </form>}
    {!error && campaigns === null && <p role="status">Loading campaigns…</p>}
    {campaigns?.length === 0 && !creating && !error && <section className="panel campaign-empty"><h2>Your adventures begin here</h2><p>Create your first campaign to get started.</p></section>}
    {!!campaigns?.length && <div className="campaign-grid">{campaigns.map(campaign => <article key={campaign.id} className="panel campaign-card">
      <div className="campaign-cover" aria-hidden="true">JD</div><h2>{campaign.name}</h2><p className="muted">D&D 2024{activeId === campaign.id ? ' · Active campaign' : ''}</p><p className="campaign-description">{campaign.description || 'No description yet.'}</p><button className="outline" onClick={() => onOpen(campaign)}>Open Campaign</button>
    </article>)}</div>}
  </>
}
