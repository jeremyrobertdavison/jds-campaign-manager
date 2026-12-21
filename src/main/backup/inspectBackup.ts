import { listContent } from '../storage/content'
import { characterInventory } from '../storage/characters'
import { isCharacterKind } from '../../shared/character'
// SPDX-License-Identifier: AGPL-3.0-only
import { createHash } from 'node:crypto'
import { mkdtemp, open, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { isDeepStrictEqual } from 'node:util'
import { migrate, migrations } from '../storage/database'
import { validateMetadata, validateMembership } from '../storage/packages'
import { listCampaigns } from '../storage/campaigns'
import { parseBackupPreferences } from './createBackup'
import { ZipReader } from './zipReader'
import { requireStandaloneCampaign, type ArchiveKind } from './campaignSnapshot'
import type { BackupInspection } from '../../shared/backup'
import type { EntryDigest } from './zipWriter'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const sha = /^[0-9a-f]{64}$/
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid backup metadata object.')
  return value as Record<string, unknown>
}
function equal(actual: unknown, expected: unknown, label: string): void {
  if (!isDeepStrictEqual(actual, expected)) throw new Error(`Backup ${label} does not match the database or archive.`)
}
function schema(db: DatabaseSync): unknown {
  return db.prepare('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name').all()
}
// Inspection uses a private temporary database, never the live database. Checksums are not signatures.
export async function withInspectedBackup<T>(root: string, path: string, action: (inspection: BackupInspection, copy: DatabaseSync, stage: string, fingerprint: string) => Promise<T>, stageArtwork = false, kind: ArchiveKind = 'jdcbak'): Promise<T> {
  if (!path.toLowerCase().endsWith(`.${kind}`)) throw new Error(`Select a .${kind} file.`)
  const reader = await ZipReader.create(path)
  let stage: string | undefined
  try {
    const manifestData = await reader.metadata('manifest.json'), checksumData = await reader.metadata('checksums.sha256'), preferenceData = await reader.metadata('preferences.json')
    const manifest = object(JSON.parse(manifestData.bytes.toString('utf8')))
    if (manifest.formatKind !== kind || manifest.formatVersion !== 1) throw new Error('Unsupported backup format version.')
    const archiveSchema = manifest.databaseSchemaVersion
    if (archiveSchema !== migrations.length && (archiveSchema !== 3 || kind === 'jdcpak')) throw new Error('Unsupported backup database schema version. Use a compatible JDCM release.')
    const source = object(manifest.source)
    if (source.application !== 'JDCM' || typeof source.appVersion !== 'string' || source.appVersion.length > 100 || typeof source.installationId !== 'string' || !uuid.test(source.installationId) || typeof manifest.archiveId !== 'string' || !uuid.test(manifest.archiveId) || typeof manifest.createdAt !== 'string' || !Number.isFinite(Date.parse(manifest.createdAt)) || manifest.rulesProfile !== 'dnd-2024') throw new Error('Invalid backup source metadata.')
    const preferences = parseBackupPreferences(JSON.parse(preferenceData.bytes.toString('utf8')))
    const checksums = new Map<string, string>()
    for (const line of checksumData.bytes.toString('utf8').split('\n')) {
      if (!line) continue
      const match = /^([0-9a-f]{64})  ([a-zA-Z0-9_./-]+)$/.exec(line)
      if (!match || checksums.has(match[2])) throw new Error('Invalid or duplicate backup checksum.')
      checksums.set(match[2], match[1])
    }
    const expected = reader.paths.filter(p => p !== 'checksums.sha256')
    equal([...checksums.keys()].sort(), [...expected].sort(), 'checksum inventory')
    const digests = new Map<string, EntryDigest>()
    for (const entry of [manifestData.digest, preferenceData.digest]) digests.set(entry.path, entry)
    stage = await mkdtemp(join(root, 'staging', 'inspect-'))
    const snapshot = join(stage, 'snapshot.sqlite'), output = await open(snapshot, 'wx', 0o600)
    try {
      const digest = await reader.verify('database/jdcm.sqlite', async bytes => {
        let done = 0
        while (done < bytes.length) { const { bytesWritten } = await output.write(bytes, done, bytes.length - done, null); if (!bytesWritten) throw new Error('Inspection snapshot write failed.'); done += bytesWritten }
      })
      digests.set(digest.path, digest)
    } finally { await output.close() }
    for (const p of expected) if (!digests.has(p)) {
      if (stageArtwork && p.startsWith('assets/')) {
        const file = await open(join(stage, p.split('/').pop()!), 'wx', 0o600)
        try { digests.set(p, await reader.verify(p, async bytes => { await file.writeFile(bytes) })); await file.sync() }
        finally { await file.close() }
      } else digests.set(p, await reader.verify(p))
    }
    for (const entry of digests.values()) if (checksums.get(entry.path) !== entry.sha256) throw new Error(`SHA-256 verification failed: ${entry.path}`)
    const payload = expected.filter(p => p !== 'manifest.json')
    if (!Array.isArray(manifest.entries)) throw new Error('Missing manifest payload inventory.')
    equal([...manifest.entries].sort((a, b) => String(object(a).path).localeCompare(String(object(b).path))), payload.map(p => digests.get(p)).sort((a, b) => a!.path.localeCompare(b!.path)), 'manifest payload inventory')
    await reader.unchanged()
    const reference = new DatabaseSync(':memory:', { allowExtension: false })
    try {
      for (const migration of migrations.slice(0,Number(archiveSchema))) reference.exec(migration.sql)
      const copy = new DatabaseSync(snapshot, { readOnly: true, allowExtension: false })
      try {
        copy.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON; PRAGMA foreign_keys=ON;')
        equal(schema(copy), schema(reference), 'schema definition')
        equal(copy.prepare('PRAGMA user_version').get()?.user_version, archiveSchema, 'schema version')
        equal(copy.prepare('SELECT version,migration_hash FROM schema_migrations ORDER BY version').all().map(r => [r.version, r.migration_hash]), migrations.slice(0,Number(archiveSchema)).map(m => [m.version, createHash('sha256').update(m.sql.replace(/\r\n/g, '\n')).digest('hex')]), 'migration ledger')
        const integrity = copy.prepare('PRAGMA integrity_check').all()
        if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok' || copy.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Backup database integrity verification failed.')
        const identity = copy.prepare('SELECT installation_id,schema_version FROM installation WHERE singleton=1').get()
        equal(identity?.installation_id, source.installationId, 'source identity'); equal(identity?.schema_version, archiveSchema, 'installation schema')
        const records = copy.prepare('SELECT r.record_id,r.type_key,r.scope_id,h.revision_id,i.lifecycle FROM records r LEFT JOIN record_heads h ON h.record_id=r.record_id LEFT JOIN record_index i ON i.record_id=r.record_id ORDER BY r.record_id').all().map(r => ({ id: String(r.record_id), type: String(r.type_key), scopeId: String(r.scope_id), revisionId: r.revision_id === null ? null : String(r.revision_id), lifecycle: r.lifecycle === null ? null : String(r.lifecycle) }))
        equal(manifest.recordIndex, records, 'record inventory')
        const assets = copy.prepare('SELECT sha256,byte_count,media_type FROM asset_blobs ORDER BY sha256').all().map(r => {
          const hash = String(r.sha256), size = Number(r.byte_count), path = `assets/blobs/${hash.slice(0,2)}/${hash}`
          if (!sha.test(hash)) throw new Error('Invalid asset hash in backup database.')
          equal(digests.get(path), { path, size, sha256: hash }, 'asset bytes')
          return { sha256: hash, size, mediaType: String(r.media_type), path }
        })
        equal(manifest.assetIndex, assets, 'asset inventory')
        equal(payload.filter(p => p.startsWith('assets/')).sort(), assets.map(a => a.path).sort(), 'asset paths')
        const campaigns = listCampaigns(copy).map(c => ({ id: c.id, name: c.name, status: c.status }))
        equal(campaigns.map(c => [c.id,c.status]).sort(), records.filter(r => r.type === 'campaign').map(r => [r.id,r.lifecycle]).sort(), 'campaign inventory')
        if (manifest.formatKind !== 'jdcbak' && preferences.quickReference !== undefined) throw new Error('Portable content cannot contain quick reference preferences.')
        if (preferences.activeCampaignId && !campaigns.some(c => c.id === preferences.activeCampaignId && c.status === 'active')) throw new Error('Invalid active campaign preference in backup.')
        if (kind === 'jdccmp') {
          if (campaigns.length !== 1 || preferences.activeCampaignId !== null) throw new Error('Campaign archive must contain exactly one campaign and no unrelated content.')
          const campaign = requireStandaloneCampaign(copy,campaigns[0].id)
          if (records.some(r => r.id !== campaign.id && (!isCharacterKind(r.type) || r.scopeId !== campaign.scopeId))) throw new Error('Campaign archive must contain exactly one campaign and no unrelated content.')
          if (copy.prepare('SELECT 1 FROM assets a WHERE a.derived_from_asset_id IS NOT NULL OR NOT EXISTS (SELECT 1 FROM revision_assets ra WHERE ra.asset_id=a.asset_id)').get() || copy.prepare('SELECT 1 FROM asset_blobs b WHERE NOT EXISTS (SELECT 1 FROM assets a WHERE a.blob_sha256=b.sha256)').get()) throw new Error('Campaign archive contains unrelated or unsupported artwork.')
        }
        const packageMetadata = kind==='jdcpak' ? validateMetadata(manifest.package) : undefined
        if (archiveSchema===migrations.length) validateMembership(copy)
        if (packageMetadata) {
          const contents=listContent(copy)
          if (!contents.length || records.length!==contents.length || campaigns.length || preferences.activeCampaignId!==null || packageMetadata.publisherInstallationId!==source.installationId) throw new Error('Package contains unrelated or unsupported data.')
          if(copy.prepare("SELECT 1 FROM assets a WHERE a.derived_from_asset_id IS NOT NULL OR NOT EXISTS (SELECT 1 FROM revision_assets ra WHERE ra.asset_id=a.asset_id AND ra.role IN ('portrait','token'))").get()||copy.prepare('SELECT 1 FROM asset_blobs b WHERE NOT EXISTS (SELECT 1 FROM assets a WHERE a.blob_sha256=b.sha256)').get())throw new Error('Package contains unrelated or unsupported artwork.')
          for(const c of contents) if(!c.packages?.some(p=>isDeepStrictEqual(p,packageMetadata))) throw new Error('Package provenance does not match manifest.')
        }
        const revisionCount = Number(copy.prepare('SELECT count(*) AS n FROM revisions').get()?.n)
        equal(manifest.counts, { campaigns: campaigns.length, records: records.length, revisions: revisionCount, blobs: assets.length }, 'counts')
        const inspection = { path, archiveId: manifest.archiveId, createdAt: manifest.createdAt, appVersion: source.appVersion, installationId: source.installationId, schemaVersion: Number(archiveSchema), byteCount: reader.byteCount, recordCount: records.length, revisionCount, blobCount: assets.length, preferences, campaigns, characters: characterInventory(copy), content: listContent(copy).map(({id,name,kind})=>({id,name,kind})), ...(packageMetadata ? {packageMetadata} : {}) }
        if (archiveSchema===3) {
          // Upgrade only the verified temporary snapshot; original archive remains untouched.
          const upgraded=new DatabaseSync(snapshot,{allowExtension:false})
          try { upgraded.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF;'); await migrate(upgraded,stage); return await action(inspection,upgraded,stage,checksumData.digest.sha256) }
          finally { upgraded.close() }
        }
        return await action(inspection, copy, stage, checksumData.digest.sha256)
      } finally { copy.close() }
    } finally { reference.close() }
  } finally { try { await reader.close() } finally { if (stage) await rm(stage, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => { /* Never report a committed merge as failed because staging cleanup was blocked. */ }) } }
}

export function inspectBackup(root: string, path: string): Promise<BackupInspection> {
  return withInspectedBackup(root, path, async inspection => inspection)
}
