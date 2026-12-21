import { isContentKind, validateContent, contentBody, listContent, validateStatus } from '../storage/content'
import { characterInventory, validateCharacterBody } from '../storage/characters'
import { isCharacterKind } from '../../shared/character'
// SPDX-License-Identifier: AGPL-3.0-only
import { createHash, randomUUID } from 'node:crypto'
import { link, lstat, mkdir, realpath, rm } from 'node:fs/promises'
import { detectBannerType, readBoundedImage } from '../storage/bannerAssets'
import { join } from 'node:path'
import type { DatabaseSync, SQLInputValue, SQLOutputValue } from 'node:sqlite'
import { isDeepStrictEqual } from 'node:util'
import { hash, canonical, validateInput, listCampaigns } from '../storage/campaigns'
import { createBackup } from './createBackup'
import { withInspectedBackup } from './inspectBackup'
import { createCampaignCopy, createContentSnapshot, type ArchiveKind } from './campaignSnapshot'
import type { CampaignArchivePreview } from '../../shared/backup'
import type { BackupPreferences, BackupResult, RestorePreview, RestoreResult, RestoreDisposition } from '../../shared/backup'

import { validateMembership, validateSelection } from '../storage/packages'
import type { PackagePreview } from '../../shared/packages'
type Row = Record<string, SQLOutputValue>
const catalog = '00000000-0000-4000-8000-000000000001'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const tables = ['records','scopes','asset_blobs','assets','revisions','revision_parents','revision_assets','package_membership'] as const
const keys = { records:['record_id'], scopes:['scope_id'], asset_blobs:['sha256'], assets:['asset_id'], revisions:['revision_id'], revision_parents:['child_revision_id','parent_revision_id'], revision_assets:['revision_id','reference_id'], package_membership:['record_id','package_id','package_version'] } as const
const rows = (db: DatabaseSync, table: string): Row[] => db.prepare(`SELECT * FROM ${table}`).all()
const key = (row: Row, columns: readonly string[]): string => JSON.stringify(columns.map(c => row[c]))
function same(a: unknown,b: unknown,message: string): void { if (!isDeepStrictEqual(a,b)) throw new Error(message) }
function requireId(value: unknown): void { if (typeof value !== 'string' || !uuid.test(value)) throw new Error('Invalid backup record identity.') }
function graph(db: DatabaseSync) {
  const revisions = rows(db,'revisions'), parents = rows(db,'revision_parents')
  const byId = new Map(revisions.map(r => [String(r.revision_id),r]))
  const ancestry = new Map<string,string[]>()
  for (const p of parents) {
    const child = byId.get(String(p.child_revision_id)), parent = byId.get(String(p.parent_revision_id))
    if (!child || !parent || child.record_id !== parent.record_id || child.record_id !== p.record_id || Number(child.sequence_hint) <= Number(parent.sequence_hint)) throw new Error('Invalid backup revision ancestry.')
    const id = String(p.child_revision_id); ancestry.set(id,[...(ancestry.get(id) ?? []),String(p.parent_revision_id)])
  }
  return { revisions, ancestry }
}
function isAncestor(ancestor: string, head: string, parents: Map<string,string[]>): boolean {
  const seen = new Set<string>(), todo = [head]
  while (todo.length) { const id = todo.pop()!; if (id === ancestor) return true; if (seen.has(id)) continue; seen.add(id); for (const p of parents.get(id) ?? []) todo.push(p) }
  return false
}
// Schema 4 supports campaigns, reusable homebrew drafts and package provenance. Reject unknown future data.
function validateSource(db: DatabaseSync): void {
  validateMembership(db)
  const records = rows(db,'records'), scopes = rows(db,'scopes'), heads = rows(db,'record_heads'), indexes = rows(db,'record_index')
  const { revisions, ancestry } = graph(db)
  const projections = rows(db,'revision_assets'), assets = rows(db,'assets')
  const campaignIds = new Set(records.filter(r=>r.type_key==='campaign').map(r => r.record_id))
  const campaignScopes = new Set(scopes.filter(s => s.kind==='campaign' && campaignIds.has(s.owner_record_id)).map(s => s.scope_id))
  if (records.some(r => isCharacterKind(r.type_key) ? !campaignScopes.has(r.scope_id) : ((r.type_key !== 'campaign' && !isContentKind(r.type_key)) || r.scope_id !== catalog)) || scopes.length !== campaignIds.size + 1 || !scopes.some(s => s.scope_id === catalog && s.kind === 'catalog' && s.owner_record_id === null) || scopes.some(s => s.scope_id !== catalog && (s.kind !== 'campaign' || !campaignIds.has(s.owner_record_id))) || heads.length !== records.length || indexes.length !== records.length) throw new Error('Backup contains unsupported records or scopes.')
  for (const r of records) requireId(r.record_id)
  for (const s of scopes) requireId(s.scope_id)
  for (const a of assets) requireId(a.asset_id)
  for (const b of rows(db,'asset_blobs')) if (!['image/png','image/jpeg'].includes(String(b.media_type)) || Number(b.byte_count) < 1 || Number(b.byte_count) > 10*1024*1024 || !Number.isSafeInteger(Number(b.width)) || !Number.isSafeInteger(Number(b.height)) || Number(b.width) < 1 || Number(b.height) < 1 || Number(b.width) > 8192 || Number(b.height) > 8192 || Number(b.width)*Number(b.height)>32_000_000) throw new Error('Unsupported backup artwork metadata.')
  for (const r of revisions) {
    requireId(r.revision_id); requireId(r.origin_installation_id)
    const envelope = JSON.parse(String(r.envelope_json)), c = envelope.content
    const record=records.find(record=>record.record_id===r.record_id)
    if (!record) throw new Error('Backup revision has no record.')
    if (record.type_key==='campaign') {
    validateInput({name:c.name,description:c.data.description})
    if (c.data.rules_profile !== 'dnd-2024' || !['active','archived','deleted'].includes(c.lifecycle) || c.data.status !== c.lifecycle || c.visibility.mode !== 'dm_only' || !Array.isArray(c.assets) || c.assets.length>1 || c.assets.some((a: {role:string;visibility:string;asset_id:string;reference_id:string}) => a.role !== 'cover' || a.visibility !== 'dm_only' || !uuid.test(a.asset_id) || !uuid.test(a.reference_id))) throw new Error('Unsupported backup campaign revision.')
    } else if (isCharacterKind(record.type_key)) {
      validateCharacterBody(record.type_key,c)
    } else {
      const input=validateContent({kind:record.type_key,name:c.name,description:c.data.description,mechanics:c.data.mechanics})
      same(c,contentBody(input,validateStatus(c.lifecycle)),'Unsupported reusable content revision.')
    }
    const contentIdentity = {type:record.type_key,scope_id:record.scope_id,schema_version:1,content:c}
    const parentIds = ancestry.get(String(r.revision_id)) ?? []
    if (!Array.isArray(envelope.parent_revision_ids)) throw new Error('Invalid backup revision parents.')
    same([...envelope.parent_revision_ids].sort(),[...parentIds].sort(),'Backup revision parents mismatch.')
    const identity = {...contentIdentity,record_id:r.record_id,revision_id:r.revision_id,parent_revision_ids:envelope.parent_revision_ids,hash_version:1,origin_installation_id:r.origin_installation_id,created_at:r.created_at,sequence_hint:r.sequence_hint,content_hash:hash(contentIdentity)}
    const revisionHash = hash(identity)
    if (r.record_schema_version !== 1 || r.hash_version !== 1 || r.content_hash !== identity.content_hash || r.revision_hash !== revisionHash || canonical({...identity,revision_hash:revisionHash}) !== r.envelope_json || !Number.isFinite(Date.parse(String(r.created_at))) || (!parentIds.length && r.sequence_hint !== 1)) throw new Error('Backup revision hash or metadata mismatch.')
    const actual = projections.filter(p=>p.revision_id===r.revision_id).map(({reference_id,asset_id,role,visibility})=>({reference_id,asset_id,role,visibility}))
    const byReference=(a:{reference_id:string},b:{reference_id:string})=>a.reference_id.localeCompare(b.reference_id)
    same([...actual].sort((a,b)=>String(a.reference_id).localeCompare(String(b.reference_id))),[...c.assets].sort(byReference),'Backup artwork projection mismatch.')
  }
  for (const h of heads) {
    const r = revisions.find(r=>r.revision_id===h.revision_id && r.record_id===h.record_id), i = indexes.find(i=>i.record_id===h.record_id)
    if (!r || !i) throw new Error('Invalid backup campaign head.')
    const c = JSON.parse(String(r.envelope_json)).content
    if (i.revision_id!==h.revision_id || i.name!==c.name || i.sort_name!==c.name.toLowerCase() || i.lifecycle!==c.lifecycle || i.visibility!=='dm_only') throw new Error('Backup campaign index mismatch.')
  }
}
function plan(local: DatabaseSync, source: DatabaseSync, inspection: RestorePreview['inspection'], fingerprint: string): RestorePreview {
  validateSource(source)
  validateSource(local)
  // Same immutable UUID must mean exactly the same row. Never silently overwrite it.
  for (const table of tables) {
    const existing = new Map(rows(local,table).map(r=>[key(r,keys[table]),r]))
    for (const row of rows(source,table)) { const old = existing.get(key(row,keys[table])); if (old) same(old,row,`Backup identity collision in ${table}.`) }
  }
  const packageVersions=new Map<string,string>(), publishers=new Map<string,string>()
  for(const row of [...rows(local,'package_membership'),...rows(source,'package_membership')]) {
    const k=JSON.stringify([row.package_id,row.package_version]), encoded=String(row.metadata_json), publisher=JSON.parse(encoded).publisherInstallationId
    if ((packageVersions.has(k)&&packageVersions.get(k)!==encoded)||(publishers.has(String(row.package_id))&&publishers.get(String(row.package_id))!==publisher)) throw new Error('Package provenance collision.')
    packageVersions.set(k,encoded);publishers.set(String(row.package_id),publisher)
  }
  const localCampaigns = new Map(listCampaigns(local).map(c=>[c.id,c]))
  const localHeads = new Map(rows(local,'record_heads').map(r=>[String(r.record_id),String(r.revision_id)]))
  const sourceHeads = new Map(rows(source,'record_heads').map(r=>[String(r.record_id),String(r.revision_id)]))
  const parents = graph(local).ancestry
  for (const [id,p] of graph(source).ancestry) parents.set(id,[...new Set([...(parents.get(id) ?? []),...p])])
  const allRevisions = [...rows(local,'revisions'),...rows(source,'revisions')]
  const nonTips = new Set([...parents.values()].flat())
  function dispositionFor(c: {id:string;name:string}) {
    const lh = localHeads.get(c.id), sh = sourceHeads.get(c.id)!
    const disposition: RestoreDisposition = !lh ? 'import' : lh===sh ? 'unchanged' : isAncestor(lh,sh,parents) ? 'update' : isAncestor(sh,lh,parents) ? 'keep-local' : 'conflict'
    // Even an identical/older incoming head may carry additional divergent history.
    const tips = [...new Set(allRevisions.filter(r=>r.record_id===c.id).map(r=>String(r.revision_id)))].filter(id=>!nonTips.has(id))
    return {id:c.id,name:c.name,disposition,hasConflict:tips.length>1}
  }
  const campaigns=listCampaigns(source).map(c=>{
    const old=localCampaigns.get(c.id)
    if (old && old.scopeId!==c.scopeId) throw new Error('Backup campaign scope collision.')
    return dispositionFor(c)
  })
  const content=listContent(source).map(dispositionFor)
  const characters=characterInventory(source).map(c=>({...c,...dispositionFor(c)}))
  // Fingerprint source checksums plus all local authoritative state, not timestamps alone.
  const state = [...tables,'record_heads','record_index'].map(t=>[t,rows(local,t).map(r=>JSON.stringify(r)).sort()])
  const token = createHash('sha256').update(JSON.stringify([fingerprint,state,campaigns,content,characters])).digest('hex')
  return {inspection,token,campaigns,content,characters}
}
export function previewRestore(db: DatabaseSync, root: string, path: string): Promise<RestorePreview> {
  return withInspectedBackup(root,path,async (inspection,source,_stage,fingerprint)=>plan(db,source,inspection,fingerprint))
}
export function previewCampaignImport(db: DatabaseSync, root: string, path: string): Promise<CampaignArchivePreview> {
  return withInspectedBackup(root,path,async (inspection,source,stage,fingerprint)=>{
    const preview=plan(db,source,inspection,fingerprint), campaign=listCampaigns(source)[0]
    let bannerDataUrl: string | null = null
    if (campaign.bannerAssetId) {
      const asset=source.prepare('SELECT b.sha256,b.media_type,b.byte_count FROM assets a JOIN asset_blobs b ON b.sha256=a.blob_sha256 WHERE a.asset_id=?').get(campaign.bannerAssetId)!
      const bytes=readBoundedImage(join(stage,String(asset.sha256)))
      if (bytes.length!==asset.byte_count || detectBannerType(bytes)!==asset.media_type) throw new Error('Invalid campaign banner.')
      bannerDataUrl=`data:${asset.media_type};base64,${bytes.toString('base64')}`
    }
    return {...preview,campaign,bannerDataUrl}
  },true,'jdccmp')
}
export function previewPackageImport(db:DatabaseSync,root:string,path:string):Promise<PackagePreview> {
  return withInspectedBackup(root,path,async(inspection,source,_stage,fingerprint)=>({...plan(db,source,inspection,fingerprint),metadata:inspection.packageMetadata!}),false,'jdcpak')
}
function insertRows(db: DatabaseSync, source: DatabaseSync, table: typeof tables[number]): void {
  const present = new Set(rows(db,table).map(r=>key(r,keys[table])))
  for (const row of rows(source,table)) {
    if (present.has(key(row,keys[table]))) continue
    const columns = Object.keys(row), values = Object.values(row) as SQLInputValue[]
    db.prepare(`INSERT INTO ${table} (${columns.join(',')}) VALUES (${columns.map(()=>'?').join(',')})`).run(...values)
  }
}
async function ensureBlob(root: string, stage: string, row: Row, published: string[]): Promise<void> {
  const hash = String(row.sha256), base = await realpath(join(root,'assets','blobs')), dir = join(base,hash.slice(0,2)), file = join(dir,hash)
  await mkdir(dir,{recursive:true})
  if (await realpath(dir)!==dir || !(await lstat(dir)).isDirectory()) throw new Error('Invalid artwork directory.')
  try { await link(join(stage,hash),file); published.push(file) }
  catch (e) { if ((e as NodeJS.ErrnoException).code!=='EEXIST') throw e }
  const info = await lstat(file)
  if (!info.isFile() || info.size!==row.byte_count) throw new Error('Local artwork failed integrity verification.')
  const bytes = readBoundedImage(file)
  if (createHash('sha256').update(bytes).digest('hex')!==hash || detectBannerType(bytes)!==row.media_type) throw new Error('Local artwork failed SHA-256 or media type verification.')
}
// Caller holds the exclusive write gate throughout preview revalidation, safety backup and merge.
export function restoreBackup(db: DatabaseSync, root: string, path: string, token: string, version: string, preferences: BackupPreferences, restorePreferences: boolean, onSafetyBackup?: (result: BackupResult) => void, kind: ArchiveKind = 'jdcbak', copyName?: string, selectedIds?: unknown): Promise<RestoreResult> {
  return withInspectedBackup(root,path,async (inspection,source,stage,fingerprint)=>{
    const original = plan(db,source,inspection,fingerprint)
    if (original.token!==token) throw new Error('Backup or local campaigns changed. Preview the restoration again.')
    if (copyName !== undefined && kind !== 'jdccmp') throw new Error('Copy is only available for campaign archives.')
    const copied = kind==='jdcpak' ? createContentSnapshot(source,validateSelection(source,selectedIds)) : copyName === undefined ? undefined : createCampaignCopy(source,db,original.campaigns[0].id,copyName)
    try {
      if (copied) source = copied
      const preview = copied ? plan(db,source,inspection,fingerprint) : original
      const safetyBackup = await createBackup(db,root,join(root,'backups',`JDCM-Pre-Restore-${randomUUID()}.jdcbak`),version,preferences)
      onSafetyBackup?.(safetyBackup)
      const published: string[] = []
      let committed = false
      try {
        for (const row of rows(source,'asset_blobs')) await ensureBlob(root,stage,row,published)
        db.exec('BEGIN IMMEDIATE')
        try {
          for (const table of tables) insertRows(db,source,table)
          for (const c of [...preview.campaigns,...preview.content,...preview.characters]) if (c.disposition==='import' || c.disposition==='update') {
            const head = source.prepare('SELECT revision_id FROM record_heads WHERE record_id=?').get(c.id)!
            db.prepare('INSERT INTO record_heads VALUES (?,?) ON CONFLICT(record_id) DO UPDATE SET revision_id=excluded.revision_id').run(c.id,head.revision_id as string)
            const index = source.prepare('SELECT * FROM record_index WHERE record_id=?').get(c.id)!
            const columns=Object.keys(index)
            db.prepare(`INSERT INTO record_index (${columns.join(',')}) VALUES (${columns.map(()=>'?').join(',')}) ON CONFLICT(record_id) DO UPDATE SET ${columns.filter(c=>c!=='record_id').map(c=>`${c}=excluded.${c}`).join(',')}`).run(...Object.values(index) as SQLInputValue[])
          }
          for (const row of rows(source,'asset_blobs')) db.prepare("INSERT INTO blob_presence VALUES (?,'available',?) ON CONFLICT(sha256) DO UPDATE SET status='available',verified_at=excluded.verified_at").run(row.sha256 as string,new Date().toISOString())
          if (db.prepare('PRAGMA foreign_key_check').all().length || db.prepare('PRAGMA integrity_check').get()?.integrity_check!=='ok') throw new Error('Restored database failed integrity verification.')
          const library = listCampaigns(db)
          db.exec('COMMIT'); committed=true
          const restoredPrefs = restorePreferences ? {...inspection.preferences,activeCampaignId: library.some(c=>c.id===inspection.preferences.activeCampaignId && c.status==='active') ? inspection.preferences.activeCampaignId : null} : null
          return {campaigns:preview.campaigns,content:preview.content,characters:preview.characters,safetyBackup,preferences:restoredPrefs,library}
        } catch (e) { db.exec('ROLLBACK'); throw e }
      } finally {
        if (!committed) for (const file of published) await rm(file,{force:true}).catch(()=>{})
      }
    } finally { copied?.close() }
  },true,kind)
}
