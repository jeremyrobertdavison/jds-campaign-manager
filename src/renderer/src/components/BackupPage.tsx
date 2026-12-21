// SPDX-License-Identifier: AGPL-3.0-only
import ActionModal from './ActionModal'
import BackupManagement from './BackupManagement'
import { useState } from 'react'
import type { BackupResult, BackupInspection, RestorePreview, RestoreResult, RestoreDisposition, BackupManagementStatus } from '../../../shared/backup'

interface Props { management: BackupManagementStatus | null; managementError: string; onManagement: (status: BackupManagementStatus) => void; onBackupNow: () => void; busy: boolean; result: BackupResult | null; error: string; onCreate: () => void; inspectionBusy: boolean; inspection: BackupInspection | null; inspectionError: string; onInspect: (id?: string) => void; restoreBusy: boolean; restorePreview: RestorePreview | null; restoreResult: RestoreResult | null; restoreError: string; onChooseRestore: (id?: string) => void; onRestore: (prefs: boolean) => void; onCancelRestore: () => void }
export default function BackupPage({ management, managementError, onManagement, onBackupNow, busy, result, error, onCreate, inspectionBusy, inspection, inspectionError, onInspect, restoreBusy, restorePreview, restoreResult, restoreError, onChooseRestore, onRestore, onCancelRestore }: Props): React.JSX.Element {
  const [restorePrefs, setRestorePrefs] = useState(false)
  const labels: Record<RestoreDisposition,string> = {import:'Import',update:'Update',unchanged:'Unchanged','keep-local':'Keep local',conflict:'Conflict — keep local'}
  const disabled = busy || inspectionBusy || restoreBusy || !!management?.busy
  return <>
    <p className="eyebrow">LOCAL DATA PROTECTION</p>
    <h1>Backup &amp; Restore</h1>
    <p className="subtitle">Protect your campaigns, artwork and revision history.</p>
    <BackupManagement status={management} error={managementError} disabled={disabled} onStatus={onManagement} onBackupNow={onBackupNow} onInspect={id=>{onInspect(id);document.getElementById('inspect-backup-panel')?.scrollIntoView()}} onRestore={id=>{setRestorePrefs(false);onChooseRestore(id);document.getElementById('restore-backup-panel')?.scrollIntoView()}} />
    <section className="panel">
      <h2>Create a complete backup</h2>
      <p>Export a consistent SQLite snapshot, all registered artwork (including historical banners), and portable preferences into a single .jdcbak file. Active, archived and trashed campaigns are included.</p>
      <p className="muted">Choose a new filename on a local NTFS drive or another filesystem that supports hard links. Backups are not encrypted; keep copies in a safe location. Previous backups, logs and caches are not included.</p>
      <button type="button" className="primary" disabled={disabled} onClick={onCreate}>{busy ? 'Creating backup…' : 'Create Backup'}</button>
      {busy && <p role="status">Choose a destination and allow the backup to complete. Campaign changes and application exit are temporarily blocked.</p>}
      {error && <p role="alert" className="notice" style={{ overflowWrap: 'anywhere' }}>{error}</p>}
    </section>
    {result && <section className="panel" aria-live="polite">
      <h2>Last successful backup</h2>
      <dl className="details" style={{ overflowWrap: 'anywhere' }}>
        <dt>File</dt><dd>{result.path}</dd>
        <dt>Created</dt><dd>{new Date(result.createdAt).toLocaleString()}</dd>
        <dt>Size</dt><dd>{(result.byteCount / 1024 / 1024).toFixed(2)} MiB</dd>
        <dt>Campaigns</dt><dd>{result.campaignCount}</dd>
        <dt>Records</dt><dd>{result.recordCount}</dd>
        <dt>Revisions</dt><dd>{result.revisionCount}</dd>
        <dt>Artwork blobs</dt><dd>{result.blobCount}</dd>
        <dt>SHA-256</dt><dd>{result.sha256}</dd>
      </dl>
      <p className="muted">The source snapshot and managed artwork were checked during creation. Use Inspect Backup to verify the completed archive independently.</p>
    </section>}
    <section className="panel" id="inspect-backup-panel">
      <h2>Inspect a backup</h2>
      <p>Choose an existing .jdcbak file to verify its checksums, database integrity, schema compatibility and contents. Inspection does not change your current campaigns.</p>
      <button className="primary" disabled={disabled} onClick={()=>onInspect()}>{inspectionBusy ? 'Inspecting backup…' : 'Inspect Backup'}</button>
      {inspectionBusy && <p role="status">Validating archive and database. Please keep the application open.</p>}
      {inspectionError && <p role="alert" className="notice" style={{ overflowWrap: 'anywhere' }}>Inspection failed: {inspectionError}</p>}
      {inspection && <div aria-live="polite">
        <h3>Integrity and compatibility checks passed</h3>
        <dl className="details" style={{ overflowWrap: 'anywhere' }}>
          <dt>File</dt><dd>{inspection.path}</dd><dt>Created</dt><dd>{new Date(inspection.createdAt).toLocaleString()}</dd>
          <dt>Archive ID</dt><dd>{inspection.archiveId}</dd><dt>Source version</dt><dd>{inspection.appVersion}</dd>
          <dt>Schema</dt><dd>{inspection.schemaVersion}</dd><dt>Source installation</dt><dd>{inspection.installationId}</dd>
          <dt>Size</dt><dd>{(inspection.byteCount / 1024 / 1024).toFixed(2)} MiB</dd>
          <dt>Campaigns</dt><dd>{inspection.campaigns.length}</dd><dt>Records</dt><dd>{inspection.recordCount}</dd>
          <dt>Revisions</dt><dd>{inspection.revisionCount}</dd><dt>Artwork blobs</dt><dd>{inspection.blobCount}</dd>
        </dl>
        <h3>Campaign inventory</h3>
        {inspection.campaigns.length ? <ul>{inspection.campaigns.map(c => <li key={c.id}>{c.name} — {c.status === 'deleted' ? 'Trash' : c.status === 'archived' ? 'Archived' : 'Active'}</li>)}</ul> : <p>No campaigns in this backup.</p>}
        <h3>Reusable content inventory</h3>{inspection.content.length ? <ul>{inspection.content.map(c=><li key={c.id}>{c.name} — {c.kind}</li>)}</ul> : <p>No reusable content in this backup.</p>}
        <h3>Character and NPC inventory</h3>{inspection.characters.length ? <ul>{inspection.characters.map(c=><li key={c.id}>{c.name} — {c.kind==='character'?'PC':'NPC'} · {c.campaignName} · {c.status}</li>)}</ul> : <p>No character or NPC records in this backup.</p>}
        <p className="muted">Checksums detect corruption, not authenticity. Only inspect backups from trusted sources. No data has been restored.</p>
      </div>}
    </section>
    <section className="panel" id="restore-backup-panel">
      <h2>Restore a backup</h2><p>Merge campaigns, characters, NPCs, reusable content and artwork from a trusted .jdcbak backup. Unrelated local records are preserved.</p>
      <button className="primary" disabled={disabled} onClick={() => { setRestorePrefs(false); onChooseRestore() }}>Choose Backup to Restore</button>
      {restoreBusy && <p role="status">Validating backup or restoring data. Please keep JDCM open.</p>}
      {restoreError && !restorePreview && <p role="alert" className="notice" style={{overflowWrap:'anywhere'}}>{restoreError}</p>}
      {restorePreview && <ActionModal titleId="backup-restore-title" wide busy={restoreBusy} blocked={disabled} initialFocus="#backup-restore-title" onCancel={onCancelRestore}><div className="campaign-form">
        <h2 id="backup-restore-title" tabIndex={-1}>Restoration preview — validation passed</h2><p style={{overflowWrap:'anywhere'}}>{restorePreview.inspection.path}</p>
        <div className="dashboard-stats">{(['import','update','unchanged','keep-local','conflict'] as const).map(d => <div className="panel dashboard-stat" key={d}><strong>{restorePreview.campaigns.filter(c=>c.disposition===d).length}</strong><p>{labels[d]}</p></div>)}</div>
        <h3>Campaign restoration details</h3>
        {restorePreview.campaigns.length ? <ul>{restorePreview.campaigns.map(c=><li key={c.id}>{c.name} — {labels[c.disposition]}{c.hasConflict ? ' · divergent history preserved' : ''}</li>)}</ul> : <p>No campaigns to import.</p>}
        <h3>Reusable content restoration details</h3>{restorePreview.content.length ? <ul>{restorePreview.content.map(c=><li key={c.id}>{c.name} — {labels[c.disposition]}{c.hasConflict ? ' · divergent history preserved' : ''}</li>)}</ul> : <p>No reusable content to import.</p>}
        <h3>Character and NPC restoration details</h3>{restorePreview.characters.length ? <ul>{restorePreview.characters.map(c=><li key={c.id}>{c.name} · {c.campaignName} — {labels[c.disposition]}{c.hasConflict ? ' · divergent history preserved' : ''}</li>)}</ul> : <p>No character or NPC records to import.</p>}
        <p className="muted">Conflicting branches are preserved without replacing the local active revision. Campaign and reusable content conflicts can be resolved in their Revision History. Character conflict resolution is not yet available.</p>
        <p><label><input type="checkbox" checked={restorePrefs} disabled={disabled} onChange={e=>setRestorePrefs(e.target.checked)} /> Restore application theme, active campaign and saved quick references (when included)</label></p>
        <p><label><input type="checkbox" checked disabled readOnly /> Create a safety backup before restoring (required)</label></p>
        {restoreError&&<p className="notice" role="alert">{restoreError} Close and choose the backup again before retrying.</p>}
        {restoreBusy&&<p role="status">Restoring data. Please keep JDCM open.</p>}
        <div className="controls wrap-controls editor-actions"><button className="outline" disabled={restoreBusy} onClick={onCancelRestore}>{restoreError?'Close':'Cancel'}</button><button className="primary" disabled={disabled||!!restoreError} onClick={()=>onRestore(restorePrefs)}>{restoreBusy?'Restoring…':'Restore Backup'}</button></div>
      </div></ActionModal>}
      {restoreResult && <div role="status"><h3>Restoration complete</h3><ul>{(['import','update','unchanged','keep-local','conflict'] as const).map(d=><li key={d}>{labels[d]}: {restoreResult.campaigns.filter(c=>c.disposition===d).length}</li>)}</ul><h4>Reusable content</h4><ul>{(['import','update','unchanged','keep-local','conflict'] as const).map(d=><li key={d}>{labels[d]}: {restoreResult.content.filter(c=>c.disposition===d).length}</li>)}</ul><h4>Characters and NPCs</h4><ul>{(['import','update','unchanged','keep-local','conflict'] as const).map(d=><li key={d}>{labels[d]}: {restoreResult.characters.filter(c=>c.disposition===d).length}</li>)}</ul><p>Safety backup saved to:</p><p style={{overflowWrap:'anywhere'}}>{restoreResult.safetyBackup.path}</p>{[...restoreResult.campaigns,...restoreResult.content,...restoreResult.characters].some(c=>c.hasConflict) && <p className="notice">Divergent revision histories were preserved. Character conflicts remain preserved until a resolution interface is available.</p>}</div>}
    </section>
  </>
}
