// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState } from 'react'
import type { CampaignAction, CampaignSummary, CampaignPurgeResult } from '../../../shared/campaign'

const labels: Record<CampaignAction, string> = { archive: 'Archive', delete: 'Delete', restore: 'Restore', purge: 'Permanently delete' }
const explanations: Record<CampaignAction, string> = {
  archive: 'This campaign will move to Archived and cannot be opened until restored. All campaign data and artwork will be preserved.',
  delete: 'This campaign will move to Trash. You can restore it at any time. No campaign data or artwork will be permanently deleted.',
  restore: 'This campaign will return to the Active library with its existing data and artwork.',
  purge: 'This permanently removes the campaign and its revision history from the live library. It cannot be restored from Trash. Shared artwork and existing backups or exports are not deleted. Database-only snapshots may no longer have access to removed artwork.'
}
export default function CampaignActionDialog({ campaign, action, onCancel, onSaved, onPurged }: { campaign: CampaignSummary; action: CampaignAction; onCancel: () => void; onSaved: (campaign: CampaignSummary) => void; onPurged: (result: CampaignPurgeResult) => void }): React.JSX.Element {
  const modal = useRef<HTMLDialogElement>(null)
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  useEffect(() => { const dialog = modal.current; dialog?.showModal(); return () => { dialog?.close() } }, [])
  async function confirm(): Promise<void> {
    if (lock.current || (action === 'purge' && confirmation !== 'DELETE')) return
    lock.current = true; setBusy(true); setError('')
    try {
      if (action === 'purge') onPurged(await window.jdcm.purgeCampaign(campaign.id, confirmation))
      else onSaved(await window.jdcm.changeCampaignStatus(campaign.id, action, campaign.status))
    }
    catch { setError(action === 'purge' ? 'Campaign could not be permanently deleted. Cancel, refresh the library, and try again.' : 'Campaign status could not be changed. Cancel, refresh the library, and try again.') }
    finally { lock.current = false; setBusy(false) }
  }
  return <dialog ref={modal} className="campaign-dialog campaign-confirm" aria-labelledby="campaign-action-title" onCancel={event => { event.preventDefault(); if (!lock.current) onCancel() }}>
    <h2 id="campaign-action-title">{labels[action]} campaign?</h2><p className="campaign-confirm-name">{campaign.name}</p><p>{explanations[action]}</p>
    {action === 'purge' && <label className="purge-confirmation">Type DELETE to confirm<input value={confirmation} disabled={busy} onChange={event => setConfirmation(event.target.value)} autoComplete="off" /></label>}
    {error && <p role="alert" className="notice">{error}</p>}
    <div className="controls editor-actions"><button className="outline" autoFocus disabled={busy} onClick={onCancel}>Cancel</button><button className={action === 'delete' || action === 'purge' ? 'outline campaign-danger' : 'primary'} disabled={busy || (action === 'purge' && confirmation !== 'DELETE')} onClick={() => void confirm()}>{busy ? 'Working…' : action === 'delete' ? 'Move to Trash' : labels[action]}</button></div>
  </dialog>
}
