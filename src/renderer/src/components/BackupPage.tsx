// SPDX-License-Identifier: AGPL-3.0-only
import type { BackupResult, BackupInspection } from '../../../shared/backup'

interface Props { busy: boolean; result: BackupResult | null; error: string; onCreate: () => void; inspectionBusy: boolean; inspection: BackupInspection | null; inspectionError: string; onInspect: () => void }
export default function BackupPage({ busy, result, error, onCreate, inspectionBusy, inspection, inspectionError, onInspect }: Props): React.JSX.Element {
  return <>
    <p className="eyebrow">LOCAL DATA PROTECTION</p>
    <h1>Backup &amp; Restore</h1>
    <p className="subtitle">Protect your campaigns, artwork and revision history.</p>
    <section className="panel">
      <h2>Create a complete backup</h2>
      <p>Export a consistent SQLite snapshot, all registered artwork (including historical banners), and portable preferences into a single .jdcbak file. Active, archived and trashed campaigns are included.</p>
      <p className="muted">Choose a new filename on a local NTFS drive or another filesystem that supports hard links. Backups are not encrypted; keep copies in a safe location. Previous backups, logs and caches are not included.</p>
      <button type="button" className="primary" disabled={busy || inspectionBusy} onClick={onCreate}>{busy ? 'Creating backup…' : 'Create Backup'}</button>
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
    <section className="panel">
      <h2>Inspect a backup</h2>
      <p>Choose an existing .jdcbak file to verify its checksums, database integrity, schema compatibility and contents. Inspection does not change your current campaigns.</p>
      <button className="primary" disabled={busy || inspectionBusy} onClick={onInspect}>{inspectionBusy ? 'Inspecting backup…' : 'Inspect Backup'}</button>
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
        <p className="muted">Checksums detect corruption, not authenticity. Only inspect backups from trusted sources. No data has been restored.</p>
      </div>}
    </section>
    <section className="panel"><h2>Restore a backup</h2><p className="muted">Restoration will be available in Stage 3. Keep your original data until a restore has been verified.</p><button className="outline" disabled>Restore Backup</button></section>
  </>
}
