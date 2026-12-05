// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { BannerChange, CampaignSummary } from '../../../shared/campaign'
import CampaignBanner from './CampaignBanner'

export default function CampaignEditor({ campaign, onSaved, onCancel }: { campaign?: CampaignSummary; onSaved: (campaign: CampaignSummary) => void; onCancel: () => void }): React.JSX.Element {
  const [name, setName] = useState(campaign?.name ?? '')
  const [description, setDescription] = useState(campaign?.description ?? '')
  const [change, setChange] = useState<BannerChange>({ kind: 'keep' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const modal = useRef<HTMLDialogElement>(null)
  useEffect(() => { const dialog = modal.current; dialog?.showModal(); return () => { dialog?.close() } }, [])
  const preview = change.kind === 'replace' ? `data:${change.draft.mediaType};base64,${change.draft.base64}` : change.kind === 'remove' ? null : undefined
  async function choose(): Promise<void> {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try {
      const draft = await window.jdcm.chooseCampaignBanner()
      if (draft) setChange({ kind: 'replace', draft })
    } catch { setError('Choose a readable PNG or JPEG image, up to 10 MiB and 8192 pixels per side (32 megapixels maximum).') }
    finally { lock.current = false; setBusy(false) }
  }
  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (lock.current || !name.trim()) return
    lock.current = true; setBusy(true); setError('')
    try {
      const input = { name, description, rulesProfile: 'dnd-2024' as const }
      const saved = campaign ? await window.jdcm.updateCampaign(campaign.id, input, change) : await window.jdcm.createCampaign(input, change)
      onSaved(saved)
    } catch { setError('Campaign could not be saved. Your changes are still here; check the details and try again.') }
    finally { lock.current = false; setBusy(false) }
  }
  return <dialog ref={modal} className="campaign-dialog" aria-labelledby="campaign-editor-title" onCancel={event => { event.preventDefault(); if (!lock.current) onCancel() }}>
    <form className="campaign-form" onSubmit={save}>
      <div><p className="eyebrow">CAMPAIGN SETTINGS</p><h2 id="campaign-editor-title">{campaign ? 'Edit Campaign' : 'Create Campaign'}</h2></div>
      <label htmlFor="campaign-name">Campaign name</label><input id="campaign-name" value={name} onChange={event => setName(event.target.value)} required maxLength={120} disabled={busy} placeholder="e.g. Valorstell — Call of the Red" />
      <label htmlFor="campaign-description">Description (optional)</label><textarea id="campaign-description" value={description} onChange={event => setDescription(event.target.value)} maxLength={10000} rows={4} disabled={busy} />
      <label htmlFor="campaign-rules">Ruleset</label><select id="campaign-rules" value="dnd-2024" disabled={busy} onChange={() => { /* D&D 2024 is the only supported profile in this version. */ }}><option value="dnd-2024">Dungeons & Dragons (2024)</option></select>
      <label>Campaign banner</label><CampaignBanner campaign={campaign} preview={preview} wide />
      <div className="controls wrap-controls"><button className="outline" type="button" disabled={busy} onClick={() => void choose()}>Choose image</button><button className="outline" type="button" disabled={busy || change.kind === 'remove' || (change.kind === 'keep' && !campaign?.bannerAssetId)} onClick={() => setChange({ kind: 'remove' })}>Remove banner</button>{campaign && change.kind !== 'keep' && <button className="outline" type="button" disabled={busy} onClick={() => setChange({ kind: 'keep' })}>Revert banner</button>}</div>
      <small className="muted">PNG or JPEG · up to 10 MiB · wide images work best. JDCM keeps a local copy. Changes apply only when saved.</small>
      {change.kind === 'replace' && <small className="muted selected-banner">{change.draft.originalName}</small>}
      {error && <p role="alert" className="notice">{error}</p>}
      <div className="controls editor-actions"><button className="outline" type="button" disabled={busy} onClick={onCancel}>Cancel</button><button className="primary" type="submit" disabled={busy || !name.trim()}>{busy ? 'Working…' : campaign ? 'Save changes' : 'Create Campaign'}</button></div>
    </form>
  </dialog>
}
