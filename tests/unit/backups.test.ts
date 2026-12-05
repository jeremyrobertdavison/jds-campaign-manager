// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { crc32 } from 'node:zlib'
import { it } from 'vitest'
import { openStorage } from '../../src/main/storage/database'
import { createCampaign, updateCampaign, changeCampaignStatus, listCampaigns } from '../../src/main/storage/campaigns'
import { storeBanner } from '../../src/main/storage/bannerAssets'
import { createBackup, parseBackupPreferences } from '../../src/main/backup/createBackup'
import { inspectBackup } from '../../src/main/backup/inspectBackup'
import { ZipWriter } from '../../src/main/backup/zipWriter'

const sha = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex')
const prefs = { theme: 'dark', activeCampaignId: null } as const
// Independent reader for test fixtures only: checks local and central directory records.
function readZip(path: string): Map<string, Buffer> {
  const bytes = readFileSync(path), end = bytes.length - 22
  assert.equal(bytes.readUInt32LE(end), 0x06054b50)
  const count = bytes.readUInt16LE(end + 10), start = bytes.readUInt32LE(end + 16)
  assert.equal(start + bytes.readUInt32LE(end + 12), end)
  const result = new Map<string, Buffer>()
  let p = start
  for (let i = 0; i < count; i++) {
    assert.equal(bytes.readUInt32LE(p), 0x02014b50)
    const length = bytes.readUInt16LE(p + 28), name = bytes.subarray(p + 46, p + 46 + length).toString()
    const offset = bytes.readUInt32LE(p + 42), size = bytes.readUInt32LE(p + 24)
    assert.equal(bytes.readUInt32LE(offset), 0x04034b50)
    assert.equal(bytes.readUInt32LE(offset + 22), size)
    assert.equal(bytes.subarray(offset + 30, offset + 30 + length).toString(), name)
    const data = bytes.subarray(offset + 30 + length, offset + 30 + length + size)
    assert.equal(crc32(data), bytes.readUInt32LE(p + 16))
    assert.equal(crc32(data), bytes.readUInt32LE(offset + 14))
    assert.equal(result.has(name), false); result.set(name, data)
    p += 46 + length
  }
  assert.equal(p, end)
  return result
}
async function fixture(run: (db: DatabaseSync, root: string, output: string) => Promise<void>): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), 'jdcm-backup-test-'))
  try {
    const root = join(folder, 'data'), { db } = await openStorage(root)
    try { await run(db, root, join(folder, 'backup.jdcbak')) } finally { db.close() }
  } finally { rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }) }
}
const draft = { originalName: 'banner.png', mediaType: 'image/png', base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJ1sAAAAASUVORK5CYII=' } as const

it('creates a valid ZIP containing all campaign states, revisions, historical assets and preferences', async () => fixture(async (db, root, output) => {
  const banner = storeBanner(root, draft, 1, 1)
  const a = createCampaign(db, { name: 'A', description: 'first' }, banner)
  updateCampaign(db, a.id, { name: 'A updated', description: '' }, null)
  const b = createCampaign(db, { name: 'B', description: '' }, storeBanner(root, draft, 1, 1))
  changeCampaignStatus(db, b.id, 'archive', 'active')
  const c = createCampaign(db, { name: 'C', description: '' })
  changeCampaignStatus(db, c.id, 'delete', 'active')
  writeFileSync(join(root, 'backups', 'previous.jdcbak'), 'not included')
  writeFileSync(join(root, 'logs', 'private.log'), 'not included')
  const result = await createBackup(db, root, output, '0.2.0', { theme: 'light', activeCampaignId: a.id })
  assert.equal(result.campaignCount, 3); assert.equal(result.revisionCount, 6); assert.equal(result.blobCount, 1)
  assert.equal(result.sha256, sha(readFileSync(output)))
  const zip = readZip(output), manifest = JSON.parse(zip.get('manifest.json')!.toString())
  assert.equal(manifest.archiveId, result.archiveId); assert.equal(manifest.formatKind, 'jdcbak'); assert.equal(manifest.databaseSchemaVersion, 3)
  assert.deepEqual(manifest.recordIndex.map((r: { lifecycle: string }) => r.lifecycle).sort(), ['active','archived','deleted'])
  assert.deepEqual(JSON.parse(zip.get('preferences.json')!.toString()), { theme: 'light', activeCampaignId: a.id })
  assert.equal(zip.size, 5)
  assert.equal(sha(zip.get(`assets/blobs/${banner.sha256.slice(0,2)}/${banner.sha256}`)!), banner.sha256)
  for (const line of zip.get('checksums.sha256')!.toString().trim().split('\n')) {
    const [hash, path] = line.split('  '); assert.equal(sha(zip.get(path)!), hash)
  }
  const extracted = join(root, 'staging', 'extracted.sqlite'); writeFileSync(extracted, zip.get('database/jdcm.sqlite')!)
  const snapshot = new DatabaseSync(extracted, { readOnly: true })
  try { assert.deepEqual(listCampaigns(snapshot), listCampaigns(db)); assert.equal(snapshot.prepare('PRAGMA integrity_check').get()?.integrity_check, 'ok'); assert.deepEqual(snapshot.prepare('PRAGMA foreign_key_check').all(), []) } finally { snapshot.close() }
}))

it('backs up an empty installation and clears a stale active campaign preference', async () => fixture(async (db, root, output) => {
  const result = await createBackup(db, root, output, '0.2.0', { theme: 'dark', activeCampaignId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' })
  assert.equal(result.campaignCount, 0); assert.equal(result.blobCount, 0)
  assert.deepEqual(JSON.parse(readZip(output).get('preferences.json')!.toString()), prefs)
  assert.deepEqual(readdirSync(join(root, 'staging')), [])
}))

it('refuses to overwrite an existing backup or use internal live data folders', async () => fixture(async (db, root, output) => {
  writeFileSync(output, 'keep me')
  await assert.rejects(createBackup(db, root, output, '0.2.0', prefs), /already exists/)
  assert.equal(readFileSync(output, 'utf8'), 'keep me')
  await assert.rejects(createBackup(db, root, join(root,'database','other.jdcbak'), '0.2.0', prefs), /outside JDCM/)
  const result = await createBackup(db, root, join(root,'backups','new.jdcbak'), '0.2.0', prefs)
  assert.equal(existsSync(result.path), true)
}))

it('fails without publishing a backup when registered artwork is missing', async () => fixture(async (db, root, output) => {
  const banner = storeBanner(root,draft,1,1)
  createCampaign(db,{name:'A',description:''},banner)
  rmSync(join(root,'assets','blobs',banner.sha256.slice(0,2),banner.sha256))
  await assert.rejects(createBackup(db,root,output,'0.2.0',prefs), /missing/)
  assert.equal(existsSync(output), false); assert.deepEqual(readdirSync(join(root,'staging')), [])
  assert.equal(listCampaigns(db).length, 1)
  assert.deepEqual(readdirSync(join(root,'..')).sort(), ['data'])
}))

it('rejects same-length modified artwork and cleans temporary output', async () => fixture(async (db, root, output) => {
  const banner = storeBanner(root,draft,1,1)
  createCampaign(db,{name:'A',description:''},banner)
  const file = join(root,'assets','blobs',banner.sha256.slice(0,2),banner.sha256)
  const bytes = readFileSync(file); bytes[bytes.length-1] ^= 1; writeFileSync(file, bytes)
  await assert.rejects(createBackup(db,root,output,'0.2.0',prefs), /SHA-256/)
  assert.equal(existsSync(output), false); assert.deepEqual(readdirSync(join(root,'..')).sort(), ['data'])
  assert.deepEqual(readdirSync(join(root,'staging')), [])
}))

it('rejects invalid portable preferences and unsupported destination extensions', async () => fixture(async (db, root, output) => {
  for (const input of [null, [], {theme:'blue',activeCampaignId:null}, {theme:'dark',activeCampaignId:'bad'}]) assert.throws(() => parseBackupPreferences(input))
  await assert.rejects(createBackup(db,root,output+'.zip','0.2.0',prefs), /filename/)
  assert.equal(existsSync(output),false)
}))

async function rewriteZip(path: string, entries: Map<string, Buffer>): Promise<void> {
  const writer = await ZipWriter.create(path)
  try { for (const [name, data] of entries) await writer.addBytes(name, data); await writer.finish() } finally { await writer.close() }
}
function regenerateChecksums(entries: Map<string, Buffer>): void {
  entries.set('checksums.sha256', Buffer.from([...entries].filter(([name]) => name !== 'checksums.sha256').map(([name,data]) => `${sha(data)}  ${name}\n`).join('')))
}
it('inspects a valid backup without changing live campaigns or leaving staged files', async () => fixture(async (db, root, output) => {
  const a = createCampaign(db,{name:'A',description:''},storeBanner(root,draft,1,1))
  const b = createCampaign(db,{name:'B',description:''}); changeCampaignStatus(db,b.id,'archive','active')
  const c = createCampaign(db,{name:'C',description:''}); changeCampaignStatus(db,c.id,'delete','active')
  const before = listCampaigns(db)
  const result = await createBackup(db,root,output,'0.2.0',{theme:'light',activeCampaignId:a.id})
  const inspected = await inspectBackup(root,output)
  assert.equal(inspected.archiveId,result.archiveId); assert.equal(inspected.blobCount,1)
  assert.deepEqual(inspected.campaigns.map(c => `${c.name}:${c.status}`).sort(),['A:active','B:archived','C:deleted'])
  assert.deepEqual(inspected.preferences,{theme:'light',activeCampaignId:a.id}); assert.deepEqual(listCampaigns(db),before)
  assert.deepEqual(readdirSync(join(root,'staging')),[])
}))
it('inspects an empty installation', async () => fixture(async (db,root,output) => {
  await createBackup(db,root,output,'0.2.0',prefs)
  assert.deepEqual((await inspectBackup(root,output)).campaigns,[])
}))
it('rejects truncated archives and damaged payload CRCs', async () => fixture(async (db,root,output) => {
  await createBackup(db,root,output,'0.2.0',prefs)
  const bytes = readFileSync(output)
  const truncated = output+'.truncated.jdcbak'; writeFileSync(truncated,bytes.subarray(0,bytes.length-1))
  await assert.rejects(inspectBackup(root,truncated), /ZIP/)
  bytes[100] ^= 1; writeFileSync(output,bytes)
  await assert.rejects(inspectBackup(root,output), /CRC/)
  assert.deepEqual(readdirSync(join(root,'staging')),[])
}))
it('rejects recalculated ZIP CRCs when payload SHA-256 does not match', async () => fixture(async (db,root,output) => {
  await createBackup(db,root,output,'0.2.0',prefs)
  const entries = readZip(output); entries.set('preferences.json',Buffer.from(JSON.stringify({theme:'light',activeCampaignId:null})))
  const altered = output+'.altered.jdcbak'; await rewriteZip(altered,entries)
  await assert.rejects(inspectBackup(root,altered), /SHA-256/)
}))
it('rejects unsupported schema and forged inventory even when checksums are recalculated', async () => fixture(async (db,root,output) => {
  await createBackup(db,root,output,'0.2.0',prefs)
  const entries = readZip(output), manifest = JSON.parse(entries.get('manifest.json')!.toString())
  manifest.databaseSchemaVersion = 999; entries.set('manifest.json',Buffer.from(JSON.stringify(manifest))); regenerateChecksums(entries)
  const newer = output+'.newer.jdcbak'; await rewriteZip(newer,entries); await assert.rejects(inspectBackup(root,newer),/schema version/)
  manifest.databaseSchemaVersion = 3; manifest.counts.campaigns = 5; entries.set('manifest.json',Buffer.from(JSON.stringify(manifest))); regenerateChecksums(entries)
  const forged = output+'.forged.jdcbak'; await rewriteZip(forged,entries); await assert.rejects(inspectBackup(root,forged),/counts/)
}))
it('rejects unexpected archive paths before extracting anything', async () => fixture(async (db,root,output) => {
  await createBackup(db,root,output,'0.2.0',prefs)
  const entries = readZip(output); entries.set('unexpected.exe',Buffer.from('not permitted'))
  const altered = output+'.unexpected.jdcbak'; await rewriteZip(altered,entries)
  await assert.rejects(inspectBackup(root,altered),/backup path/)
  assert.deepEqual(readdirSync(join(root,'staging')),[])
}))
it('accepts the trusted schema after a permanent campaign purge', async () => fixture(async (db,root,output) => {
  const { purgeCampaign } = await import('../../src/main/storage/campaigns')
  const c = createCampaign(db,{name:'purge',description:''}); changeCampaignStatus(db,c.id,'delete','active'); purgeCampaign(db,root,c.id,'DELETE')
  await createBackup(db,root,output,'0.2.0',prefs)
  assert.deepEqual((await inspectBackup(root,output)).campaigns,[])
}))
