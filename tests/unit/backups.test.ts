// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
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
  assert.equal(manifest.archiveId, result.archiveId); assert.equal(manifest.formatKind, 'jdcbak'); assert.equal(manifest.databaseSchemaVersion, 4)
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
  manifest.databaseSchemaVersion = 4; manifest.counts.campaigns = 5; entries.set('manifest.json',Buffer.from(JSON.stringify(manifest))); regenerateChecksums(entries)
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

// Restoration tests use two independent installations and actual portable archives.
import { previewRestore, restoreBackup } from '../../src/main/backup/restoreBackup'
import { purgeCampaign } from '../../src/main/storage/campaigns'
import { loadCampaignBanner } from '../../src/main/storage/bannerAssets'
async function pair(run: (a: DatabaseSync, ar: string, b: DatabaseSync, br: string, dir: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(),'jdcm-restore-test-'))
  try {
    const ar=join(dir,'a'), br=join(dir,'b'), a=await openStorage(ar)
    try { const b=await openStorage(br); try { await run(a.db,ar,b.db,br,dir) } finally { b.db.close() } } finally { a.db.close() }
  } finally { rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100}) }
}
async function merge(db: DatabaseSync, root: string, file: string, restorePrefs=false) {
  const p=await previewRestore(db,root,file)
  return restoreBackup(db,root,file,p.token,'0.2.0',prefs,restorePrefs)
}
it('imports missing campaigns, preserves unrelated local campaigns and installation identity, and creates an inspectable safety backup', async()=>pair(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Incoming',description:'data'},storeBanner(ar,draft,1,1))
  const archived=createCampaign(a,{name:'Archived',description:''}); changeCampaignStatus(a,archived.id,'archive','active')
  const deleted=createCampaign(a,{name:'Trash',description:''}); changeCampaignStatus(a,deleted.id,'delete','active')
  const local=createCampaign(b,{name:'Local',description:'keep'})
  const identity=b.prepare('SELECT * FROM installation').get(), file=join(dir,'one.jdcbak')
  await createBackup(a,ar,file,'0.2.0',{theme:'light',activeCampaignId:c.id})
  const preview=await previewRestore(b,br,file); assert.equal(preview.campaigns.length,3); assert.ok(preview.campaigns.every(c=>c.disposition==='import')); assert.deepEqual(listCampaigns(b),[local])
  const result=await restoreBackup(b,br,file,preview.token,'0.2.0',prefs,true)
  assert.equal(result.library.length,4); assert.deepEqual(b.prepare('SELECT * FROM installation').get(),identity)
  assert.deepEqual(result.preferences,{theme:'light',activeCampaignId:c.id}); assert.equal(loadCampaignBanner(b,br,c.id,c.bannerAssetId),loadCampaignBanner(a,ar,c.id,c.bannerAssetId))
  assert.deepEqual((await inspectBackup(br,result.safetyBackup.path)).campaigns.map(c=>c.id),[local.id])
  assert.equal(listCampaigns(b).find(c=>c.id===archived.id)?.status,'archived'); assert.equal(listCampaigns(b).find(c=>c.id===deleted.id)?.status,'deleted')
  const repeated=await merge(b,br,file); assert.ok(repeated.campaigns.every(c=>c.disposition==='unchanged')); assert.equal(repeated.preferences,null); assert.equal(listCampaigns(b).length,4)
  assert.deepEqual(readdirSync(join(br,'staging')),[])
}))
it('fast-forwards descendant revisions and preserves newer local revisions when restoring an older backup',async()=>pair(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Original',description:''}), first=join(dir,'first.jdcbak'), next=join(dir,'next.jdcbak')
  await createBackup(a,ar,first,'0.2.0',prefs); await merge(b,br,first)
  updateCampaign(a,c.id,{name:'Updated',description:'new'},storeBanner(ar,draft,1,1)); await createBackup(a,ar,next,'0.2.0',prefs)
  assert.equal((await merge(b,br,next)).campaigns[0].disposition,'update'); assert.equal(listCampaigns(b)[0].name,'Updated')
  assert.equal((await merge(b,br,first)).campaigns[0].disposition,'keep-local'); assert.equal(listCampaigns(b)[0].name,'Updated')
  assert.equal(b.prepare('SELECT count(*) AS n FROM revisions').get()?.n,2)
}))
it('preserves both divergent histories, retains local head and persists a conflict flag',async()=>pair(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Original',description:''}), first=join(dir,'first.jdcbak'), next=join(dir,'next.jdcbak')
  await createBackup(a,ar,first,'0.2.0',prefs); await merge(b,br,first)
  updateCampaign(a,c.id,{name:'Incoming branch',description:''}); updateCampaign(b,c.id,{name:'Local branch',description:''})
  await createBackup(a,ar,next,'0.2.0',prefs)
  const result=await merge(b,br,next); assert.equal(result.campaigns[0].disposition,'conflict'); assert.equal(result.campaigns[0].hasConflict,true)
  assert.equal(listCampaigns(b)[0].name,'Local branch'); assert.equal(listCampaigns(b)[0].hasRevisionConflict,true); assert.equal(b.prepare('SELECT count(*) AS n FROM revisions').get()?.n,3)
  const count=b.prepare('SELECT count(*) AS n FROM revisions').get()?.n; await merge(b,br,next); assert.equal(b.prepare('SELECT count(*) AS n FROM revisions').get()?.n,count)
  const fresh=new DatabaseSync(join(br,'database','jdcm.sqlite'),{readOnly:true}); try { assert.equal(listCampaigns(fresh)[0].hasRevisionConflict,true) } finally { fresh.close() }
  const portable=join(dir,'both.jdcbak'); await createBackup(b,br,portable,'0.2.0',prefs); assert.equal((await inspectBackup(br,portable)).revisionCount,3)
}))
it('recovers a permanently purged campaign and historical artwork from an older backup',async()=>fixture(async(db,root,output)=>{
  const c=createCampaign(db,{name:'Recover',description:''},storeBanner(root,draft,1,1)); updateCampaign(db,c.id,{name:'Recover',description:'updated'},null)
  await createBackup(db,root,output,'0.2.0',prefs); changeCampaignStatus(db,c.id,'delete','active'); purgeCampaign(db,root,c.id,'DELETE'); assert.equal(listCampaigns(db).length,0)
  await merge(db,root,output); assert.equal(listCampaigns(db)[0].id,c.id); assert.equal(db.prepare('SELECT count(*) AS n FROM asset_blobs').get()?.n,1); assert.equal(db.prepare('SELECT count(*) AS n FROM revisions').get()?.n,2)
}))
it('rejects stale preview without changing records or creating a safety backup',async()=>pair(async(a,ar,b,br,dir)=>{
  createCampaign(a,{name:'Incoming',description:''}); const file=join(dir,'one.jdcbak'); await createBackup(a,ar,file,'0.2.0',prefs)
  const preview=await previewRestore(b,br,file); const local=createCampaign(b,{name:'New local',description:''})
  const before=readdirSync(join(br,'backups')); await assert.rejects(restoreBackup(b,br,file,preview.token,'0.2.0',prefs,false),/changed/)
  assert.deepEqual(listCampaigns(b),[local]); assert.deepEqual(readdirSync(join(br,'backups')),before)
}))
it('rejects a corrupt preexisting orphan artwork file and retains safety backup',async()=>pair(async(a,ar,b,br,dir)=>{
  createCampaign(a,{name:'Incoming',description:''},storeBanner(ar,draft,1,1)); const file=join(dir,'one.jdcbak'); await createBackup(a,ar,file,'0.2.0',prefs)
  const preview=await previewRestore(b,br,file)
  // An unregistered preexisting file must not be silently overwritten.
  const asset=a.prepare('SELECT sha256 FROM asset_blobs').get()!, hash=String(asset.sha256)
  const { mkdirSync }=await import('node:fs'); const dirPath=join(br,'assets','blobs',hash.slice(0,2)); mkdirSync(dirPath,{recursive:true}); writeFileSync(join(dirPath,hash),'wrong')
  await assert.rejects(restoreBackup(b,br,file,preview.token,'0.2.0',prefs,false),/artwork failed/)
  assert.deepEqual(listCampaigns(b),[]); assert.equal(readFileSync(join(dirPath,hash),'utf8'),'wrong'); assert.equal(readdirSync(join(br,'backups')).filter(f=>f.startsWith('JDCM-Pre-Restore')).length,1)
}))
it('rejects corrupted source after preview and leaves local data unchanged',async()=>pair(async(a,ar,b,br,dir)=>{
  createCampaign(a,{name:'Incoming',description:''}); const file=join(dir,'one.jdcbak'); await createBackup(a,ar,file,'0.2.0',prefs)
  const preview=await previewRestore(b,br,file); const bytes=readFileSync(file); bytes[100]^=1; writeFileSync(file,bytes)
  await assert.rejects(restoreBackup(b,br,file,preview.token,'0.2.0',prefs,false),/CRC/); assert.deepEqual(listCampaigns(b),[])
}))
it('aborts restore when required safety backup fails',async()=>pair(async(a,ar,b,br,dir)=>{
  createCampaign(a,{name:'Incoming',description:''}); const file=join(dir,'one.jdcbak'); await createBackup(a,ar,file,'0.2.0',prefs)
  const banner=storeBanner(br,draft,1,1); const local=createCampaign(b,{name:'Local',description:''},banner)
  rmSync(join(br,'assets','blobs',banner.sha256.slice(0,2),banner.sha256))
  const preview=await previewRestore(b,br,file); await assert.rejects(restoreBackup(b,br,file,preview.token,'0.2.0',prefs,false),/missing/); assert.deepEqual(listCampaigns(b),[local])
}))

it('rolls back all database changes and newly published blobs on a forced insert failure',async()=>pair(async(a,ar,b,br,dir)=>{
  const banner=storeBanner(ar,draft,1,1); createCampaign(a,{name:'Incoming',description:''},banner)
  const file=join(dir,'one.jdcbak'); await createBackup(a,ar,file,'0.2.0',prefs)
  const preview=await previewRestore(b,br,file)
  b.exec("CREATE TEMP TRIGGER test_fail BEFORE INSERT ON main.record_heads BEGIN SELECT RAISE(ABORT,'forced merge failure'); END;")
  await assert.rejects(restoreBackup(b,br,file,preview.token,'0.2.0',prefs,false),/forced merge failure/)
  assert.deepEqual(listCampaigns(b),[]); assert.equal(b.prepare('SELECT count(*) AS n FROM revisions').get()?.n,0)
  assert.equal(b.prepare('SELECT count(*) AS n FROM asset_blobs').get()?.n,0)
  assert.equal(existsSync(join(br,'assets','blobs',banner.sha256.slice(0,2),banner.sha256)),false)
  assert.deepEqual(b.prepare('PRAGMA foreign_key_check').all(),[]); assert.deepEqual(readdirSync(join(br,'staging')),[])
  const safety=readdirSync(join(br,'backups')).find(f=>f.startsWith('JDCM-Pre-Restore'))!; assert.equal((await inspectBackup(br,join(br,'backups',safety))).campaigns.length,0)
  b.exec('DROP TRIGGER temp.test_fail'); assert.equal((await merge(b,br,file)).library.length,1)
}))

import { BackupManager, dueBackups, dayKey, weekKey, parseSettings } from '../../src/main/backup/backupManager'

it('backup settings default to daily and three, and reject counts outside 1–10', async () => {
  await fixture(async (_db,root)=>{
    const m=new BackupManager(root)
    assert.equal(m.settings.retention,3); assert.equal(m.settings.daily,true)
    assert.equal(m.settings.weekly,false); assert.equal(m.settings.onExit,false)
    for(const n of [0,11,2.5]) assert.throws(()=>parseSettings({...m.settings,retention:n}))
    for(const n of [1,2,10]) assert.equal(parseSettings({...m.settings,retention:n}).retention,n)
  })
})
it('daily and weekly are independent local calendar periods, including missed periods', async () => {
  await fixture(async (_db,root)=>{
    const m=new BackupManager(root), settings={...m.settings,daily:true,weekly:true,onExit:true}
    const sun=new Date(2026,11,6,23,59), mon=new Date(2026,11,7,0,1), tue=new Date(2026,11,8,0,1)
    assert.deepEqual(dueBackups(settings,{daily:'',weekly:''},sun),['daily','weekly'])
    assert.deepEqual(dueBackups(settings,{daily:dayKey(sun),weekly:weekKey(sun)},sun),[])
    assert.deepEqual(dueBackups(settings,{daily:dayKey(sun),weekly:weekKey(sun)},mon),['daily','weekly'])
    assert.deepEqual(dueBackups(settings,{daily:dayKey(mon),weekly:weekKey(mon)},tue),['daily'])
    assert.deepEqual(dueBackups({...settings,daily:false,weekly:false},{daily:'',weekly:''},mon),[])
    assert.deepEqual(dueBackups(settings,{daily:'2020-01-01',weekly:'2020-01-01'},mon),['daily','weekly'])
  })
})
it('persists all independent settings and period completion across manager restarts', async () => {
  await fixture(async (db,root,output)=>{
    const m=new BackupManager(root), now=new Date(2026,11,7,10)
    m.saveSettings({...m.settings,weekly:true,onExit:true,retention:2,directory:dirname(output)})
    await m.create(db,'0.2.0',prefs,'daily',now)
    const reopened=new BackupManager(root)
    assert.equal(reopened.settings.retention,2); assert.equal(reopened.settings.weekly,true); assert.equal(reopened.settings.onExit,true)
    assert.deepEqual(reopened.due(now),['weekly']); assert.equal(reopened.status(false).history.length,1)
  })
})
it('combined automatic retention preserves manual and safety backups and retains newest files', async () => {
  await fixture(async (db,root)=>{
    const m=new BackupManager(root);m.saveSettings({...m.settings,retention:2,weekly:true,onExit:true})
    const manual=await m.create(db,'0.2.0',prefs,'manual')
    const safety=await createBackup(db,root,join(root,'backups','Safety.jdcbak'),'0.2.0',prefs);m.record(safety,'safety')
    const daily=await m.create(db,'0.2.0',prefs,'daily')
    const weekly=await m.create(db,'0.2.0',prefs,'weekly')
    const exit=await m.create(db,'0.2.0',prefs,'exit')
    assert.equal(existsSync(daily.path),false)
    for(const b of [manual,safety,weekly,exit]) assert.equal(existsSync(b.path),true)
    assert.equal(m.status(false).history.length,4)
  })
})
it('failed automatic backup preserves previous files and does not advance period completion', async () => {
  await fixture(async (db,root,output)=>{
    const m=new BackupManager(root);m.saveSettings({...m.settings,retention:1})
    const old=await m.create(db,'0.2.0',prefs,'daily',new Date(2026,11,6))
    const external=join(dirname(output),'external');mkdirSync(external);m.saveSettings({...m.settings,directory:external});rmSync(external,{recursive:true})
    await assert.rejects(m.create(db,'0.2.0',prefs,'daily',new Date(2026,11,7)))
    assert.equal(existsSync(old.path),true);assert.deepEqual(m.due(new Date(2026,11,7)),['daily'])
  })
})
it('managed deletion refuses replaced content and supports explicit deletion of the original', async () => {
  await fixture(async (db,root)=>{
    const m=new BackupManager(root), b=await m.create(db,'0.2.0',prefs,'manual')
    const original=readFileSync(b.path), changed=Buffer.from(original);changed[0]^=1;writeFileSync(b.path,changed)
    await assert.rejects(m.remove(b.archiveId),/changed/);assert.equal(existsSync(b.path),true)
    writeFileSync(b.path,original);await m.remove(b.archiveId);assert.equal(existsSync(b.path),false);assert.equal(m.status(false).history.length,0)
  })
})
it('history identifies externally missing files without deleting other files', async () => {
  await fixture(async (db,root)=>{
    const m=new BackupManager(root), b=await m.create(db,'0.2.0',prefs,'manual');rmSync(b.path)
    assert.equal(new BackupManager(root).status(false).history[0].available,false)
    await m.remove(b.archiveId);assert.equal(m.status(false).history.length,0)
  })
})

it('round-trips quick reference preferences and preserves them in the safety backup',async()=>pair(async(a,ar,b,br,dir)=>{
  const key='srd:aaaa1111-2222-4333-8444-555555555555',local='local:bbbb1111-2222-4333-8444-555555555555'
  const incoming={theme:'dark',activeCampaignId:null,quickReference:{favorites:[key],recent:[key]}} as const
  const current={theme:'light',activeCampaignId:null,quickReference:{favorites:[local],recent:[]}} as const
  const file=join(dir,'quick.jdcbak');await createBackup(a,ar,file,'0.4.0',incoming)
  assert.deepEqual((await inspectBackup(ar,file)).preferences,incoming)
  const p=await previewRestore(b,br,file)
  const restored=await restoreBackup(b,br,file,p.token,'0.4.0',{...current,quickReference:{favorites:[local],recent:[]}},true)
  assert.deepEqual(restored.preferences,incoming);assert.deepEqual((await inspectBackup(br,restored.safetyBackup.path)).preferences,current)
  const repeat=await previewRestore(b,br,file);assert.equal((await restoreBackup(b,br,file,repeat.token,'0.4.0',prefs,false)).preferences,null)
}))
