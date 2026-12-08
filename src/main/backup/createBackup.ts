// SPDX-License-Identifier: AGPL-3.0-only
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { link, lstat, mkdtemp, realpath, rm, stat } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import { parseQuickReference } from '../../shared/quickReferencePreferences'
import type { BackupPreferences, BackupResult } from '../../shared/backup'
import { ZipWriter, type EntryDigest } from './zipWriter'
import { createContentSnapshot, writeCampaignSnapshot } from './campaignSnapshot'

import type { PackageMetadata } from '../../shared/packages'
function within(parent: string, child: string): boolean {
  const path = relative(parent, child)
  return path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`))
}
export function parseBackupPreferences(raw: unknown): BackupPreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid backup preferences.')
  const { theme, activeCampaignId, quickReference } = raw as Record<string, unknown>
  if ((theme !== 'dark' && theme !== 'light') || (activeCampaignId !== null && (typeof activeCampaignId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(activeCampaignId)))) throw new Error('Invalid backup preferences.')
  return { theme, activeCampaignId, ...(quickReference === undefined ? {} : {quickReference:parseQuickReference(quickReference)}) }
}
async function absent(path: string): Promise<void> {
  try { await lstat(path) } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error }
  throw new Error('Backup destination already exists. Choose a new filename.')
}
async function fileHash(path: string): Promise<string> {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

// Caller must exclude all live database and artwork mutations until completion.
export async function createBackup(db: DatabaseSync, root: string, destination: string, appVersion: string, rawPreferences: unknown, campaignId?: string, pack?: {metadata:PackageMetadata; ids:string[]}): Promise<BackupResult> {
  const kind = pack ? 'jdcpak' : campaignId === undefined ? 'jdcbak' : 'jdccmp'
  const preferences = parseBackupPreferences(kind === 'jdcbak' ? rawPreferences : {theme:'dark',activeCampaignId:null})
  if (!destination.toLowerCase().endsWith(`.${kind}`)) throw new Error(`Choose a .${kind} filename.`)
  const rootPath = await realpath(root), parent = await realpath(dirname(resolve(destination)))
  const backupRoot = await realpath(join(rootPath, 'backups'))
  if (within(rootPath, parent) && !within(backupRoot, parent) && !(kind !== 'jdcbak' && within(await realpath(join(rootPath,'exports')), parent))) throw new Error(kind !== 'jdcbak' ? 'Choose the exports folder, backups folder or a location outside JDCM’s data directory.' : 'Choose the backups folder or a location outside JDCM’s data directory.')
  const target = join(parent, basename(destination))
  await absent(target)
  const archiveId = randomUUID(), createdAt = new Date().toISOString()
  const stage = await mkdtemp(join(rootPath, 'staging', 'backup-'))
  const temporary = join(parent, `.jdcm-${archiveId}.partial`)
  let zip: ZipWriter | undefined
  let ownsTemporary = false
  try {
    const snapshot = join(stage, 'jdcm.sqlite')
    if (pack) createContentSnapshot(db,pack.ids,snapshot).close()
    else if (campaignId === undefined) await backup(db, snapshot)
    else writeCampaignSnapshot(db, snapshot, campaignId)
    const copy = new DatabaseSync(snapshot, { readOnly: true, allowExtension: false })
    let metadata: { installationId: string; schemaVersion: number; records: { id: string; type: string; scopeId: string; revisionId: string | null; lifecycle: string | null }[]; revisions: number; assets: { sha256: string; size: number; mediaType: string }[] }
    try {
      copy.exec('PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON;')
      const integrity = copy.prepare('PRAGMA integrity_check').all()
      if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok' || copy.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Backup database failed integrity verification.')
      const identity = copy.prepare('SELECT installation_id,schema_version FROM installation WHERE singleton=1').get()
      if (!identity || identity.schema_version !== copy.prepare('PRAGMA user_version').get()?.user_version) throw new Error('Backup schema metadata is inconsistent.')
      metadata = {
        installationId: String(identity.installation_id), schemaVersion: Number(identity.schema_version),
        records: copy.prepare('SELECT r.record_id,r.type_key,r.scope_id,h.revision_id,i.lifecycle FROM records r LEFT JOIN record_heads h ON h.record_id=r.record_id LEFT JOIN record_index i ON i.record_id=r.record_id ORDER BY r.record_id').all().map(r => ({ id: String(r.record_id), type: String(r.type_key), scopeId: String(r.scope_id), revisionId: r.revision_id === null ? null : String(r.revision_id), lifecycle: r.lifecycle === null ? null : String(r.lifecycle) })),
        revisions: Number(copy.prepare('SELECT count(*) AS n FROM revisions').get()?.n),
        assets: copy.prepare('SELECT sha256,byte_count,media_type FROM asset_blobs ORDER BY sha256').all().map(r => ({ sha256: String(r.sha256), size: Number(r.byte_count), mediaType: String(r.media_type) }))
      }
    } finally { copy.close() }
    if (!metadata.records.some(r => r.id === preferences.activeCampaignId && r.type === 'campaign' && r.lifecycle === 'active')) preferences.activeCampaignId = null
    zip = await ZipWriter.create(temporary); ownsTemporary = true
    const entries: EntryDigest[] = []
    entries.push(await zip.addFile('database/jdcm.sqlite', snapshot))
    const blobsRoot = await realpath(join(rootPath, 'assets', 'blobs'))
    const assets: (typeof metadata.assets[number] & { path: string })[] = []
    for (const asset of metadata.assets) {
      if (!/^[0-9a-f]{64}$/.test(asset.sha256) || !Number.isSafeInteger(asset.size) || asset.size < 0) throw new Error('Invalid managed asset metadata.')
      const source = join(blobsRoot, asset.sha256.slice(0, 2), asset.sha256)
      const actual = await realpath(source).catch(() => { throw new Error(`Managed artwork is missing: ${asset.sha256}`) })
      if (!within(blobsRoot, actual) || !(await lstat(source)).isFile()) throw new Error('Invalid managed asset location.')
      const entry = await zip.addFile(`assets/blobs/${asset.sha256.slice(0, 2)}/${asset.sha256}`, actual, asset.size, asset.sha256)
      entries.push(entry); assets.push({ ...asset, path: entry.path })
    }
    entries.push(await zip.addBytes('preferences.json', Buffer.from(JSON.stringify(preferences, null, 2) + '\n')))
    const campaignCount = metadata.records.filter(r => r.type === 'campaign').length
    const manifest = {
      formatKind: kind, formatVersion: 1, archiveId, createdAt,
      ...(pack ? {package:pack.metadata} : {}),
      source: { application: 'JDCM', appVersion, installationId: metadata.installationId },
      databaseSchemaVersion: metadata.schemaVersion, rulesProfile: 'dnd-2024',
      recordSchemaCompatibility: 'See record_schema_version in database revisions',
      dependencyIndex: [], recordIndex: metadata.records, assetIndex: assets,
      counts: { campaigns: campaignCount, records: metadata.records.length, revisions: metadata.revisions, blobs: assets.length },
      attribution: 'Original record envelopes and asset provenance are preserved in the database; no rights are granted by this archive.',
      recovery: { database: 'database/jdcm.sqlite', preferences: 'preferences.json', assets: 'assets/blobs/', mode: pack ? 'content-snapshot' : campaignId === undefined ? 'portable-snapshot' : 'campaign-snapshot' },
      entries
    }
    entries.push(await zip.addBytes('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2) + '\n')))
    await zip.addBytes('checksums.sha256', Buffer.from(entries.map(e => `${e.sha256}  ${e.path}\n`).join('')))
    await zip.finish()
    const byteCount = (await stat(temporary)).size, sha256 = await fileHash(temporary)
    // Atomic no-clobber publication on hard-link-capable filesystems. Never overwrite an existing backup.
    await link(temporary, target)
    return { path: target, archiveId, createdAt, byteCount, campaignCount, recordCount: metadata.records.length, revisionCount: metadata.revisions, blobCount: assets.length, sha256 }
  } finally {
    try { await zip?.close() } finally {
      if (ownsTemporary) await rm(temporary, { force: true }).catch(() => {})
      await rm(stage, { recursive: true, force: true }).catch(() => {})
    }
  }
}
