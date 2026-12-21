// SPDX-License-Identifier: AGPL-3.0-only
import { randomUUID } from 'node:crypto'
import { DatabaseSync, type SQLOutputValue, type SQLInputValue } from 'node:sqlite'
import { migrations } from '../storage/database'
import { canonical, hash, listCampaigns, validateInput } from '../storage/campaigns'
import { isCharacterKind } from '../../shared/character'
import { validateCharacterBody } from '../storage/characters'

const catalog = '00000000-0000-4000-8000-000000000001'
export type ArchiveKind = 'jdcbak' | 'jdccmp' | 'jdcpak'
type Row = Record<string, SQLOutputValue>
function insert(db: DatabaseSync, table: string, row: Row): void {
  const columns = Object.keys(row)
  db.prepare(`INSERT INTO ${table} (${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`).run(...Object.values(row) as SQLInputValue[])
}
function copyRows(source: DatabaseSync, target: DatabaseSync, table: string, predicate = '', ...args: SQLInputValue[]): void {
  for (const row of source.prepare(`SELECT * FROM ${table} ${predicate}`).all(...args)) insert(target, table, row)
}
function initialize(source: DatabaseSync, target: DatabaseSync): void {
  target.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF;')
  for (const migration of migrations) target.exec(migration.sql)
  target.exec(`PRAGMA user_version=${migrations.length}`)
  copyRows(source,target,'installation')
  copyRows(source,target,'schema_migrations')
}
function verify(target: DatabaseSync): void {
  if (target.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok' || target.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Campaign archive database failed integrity verification.')
}
// Refuse unsupported dependency links instead of silently dropping future campaign data.
export function requireStandaloneCampaign(source: DatabaseSync, id: unknown) {
  if (typeof id !== 'string') throw new Error('Invalid campaign identity.')
  const campaign = listCampaigns(source).find(c => c.id === id)
  if (!campaign) throw new Error('Campaign is unavailable.')
  const children = source.prepare('SELECT record_id,type_key FROM records WHERE scope_id=?').all(campaign.scopeId)
  for (const child of children) {
    if (!isCharacterKind(child.type_key) ||
        !source.prepare('SELECT 1 FROM record_heads WHERE record_id=?').get(child.record_id) ||
        !source.prepare('SELECT 1 FROM record_index WHERE record_id=?').get(child.record_id) ||
        source.prepare('SELECT 1 FROM package_membership WHERE record_id=?').get(child.record_id)) {
      throw new Error('This campaign contains records not yet supported by campaign archives.')
    }
    for (const row of source.prepare('SELECT envelope_json FROM revisions WHERE record_id=?').all(child.record_id)) {
      validateCharacterBody(child.type_key, JSON.parse(String(row.envelope_json)).content)
    }
    if (source.prepare('SELECT 1 FROM revision_assets a JOIN revisions v ON a.revision_id=v.revision_id WHERE v.record_id=?').get(child.record_id)) {
      throw new Error('Character artwork dependencies are not yet supported by campaign archives.')
    }
  }
  for (const row of source.prepare('SELECT envelope_json FROM revisions WHERE record_id=?').all(id)) {
    const c = JSON.parse(String(row.envelope_json)).content
    if (!Array.isArray(c.links) || c.links.length) throw new Error('Campaign dependencies are not yet supported by campaign archives.')
  }
  return campaign
}
function copyAssets(source: DatabaseSync, target: DatabaseSync, recordId: string, revisionId?: string): void {
  const where = revisionId ? 'v.revision_id=?' : 'v.record_id=?'
  const refs = `SELECT DISTINCT a.asset_id FROM assets a JOIN revision_assets ra ON ra.asset_id=a.asset_id JOIN revisions v ON v.revision_id=ra.revision_id WHERE ${where}`
  const arg = revisionId ?? recordId
  if (source.prepare(`SELECT 1 FROM assets WHERE asset_id IN (${refs}) AND derived_from_asset_id IS NOT NULL`).get(arg)) throw new Error('Derived artwork is not yet supported by campaign archives.')
  const blobs = `SELECT DISTINCT blob_sha256 FROM assets WHERE asset_id IN (${refs})`
  copyRows(source,target,'asset_blobs',`WHERE sha256 IN (${blobs})`,arg)
  copyRows(source,target,'assets',`WHERE asset_id IN (${refs})`,arg)
  copyRows(source,target,'blob_presence',`WHERE sha256 IN (${blobs})`,arg)
}
// Build a fresh SQLite file, not a pruned full backup: no free pages can expose unrelated data.
export function writeCampaignSnapshot(source: DatabaseSync, destination: string, id: string): void {
  const campaign = requireStandaloneCampaign(source,id)
  const target = new DatabaseSync(destination,{allowExtension:false})
  try {
    initialize(source,target)
    target.exec('BEGIN IMMEDIATE')
    try {
      copyRows(source,target,'records','WHERE record_id=?',id)
      copyRows(source,target,'scopes','WHERE owner_record_id=?',id)
      copyAssets(source,target,id)
      copyRows(source,target,'revisions','WHERE record_id=?',id)
      copyRows(source,target,'revision_parents','WHERE record_id=?',id)
      copyRows(source,target,'revision_assets','WHERE revision_id IN (SELECT revision_id FROM revisions WHERE record_id=?)',id)
      copyRows(source,target,'record_heads','WHERE record_id=?',id)
      copyRows(source,target,'record_index','WHERE record_id=?',id)
      // Character/NPC revisions have no assets or external links in character-v1.
      for (const child of source.prepare('SELECT record_id FROM records WHERE scope_id=?').all(campaign.scopeId)) {
        for (const table of ['records','revisions','revision_parents','record_heads','record_index']) copyRows(source,target,table,'WHERE record_id=?',child.record_id)
      }
      verify(target); target.exec('COMMIT')
    } catch (error) { target.exec('ROLLBACK'); throw error }
  } finally { target.close() }
}
// A copy is a new active adventure with the selected head's content and current banner.
// Original history remains in the archive; it is never imported into the copy's lineage.
export function createCampaignCopy(source: DatabaseSync, local: DatabaseSync, id: string, name: unknown): DatabaseSync {
  const original = requireStandaloneCampaign(source,id)
  const input = validateInput({name,description:original.description})
  const target = new DatabaseSync(':memory:',{allowExtension:false})
  try {
    initialize(local,target)
    const row = source.prepare('SELECT v.envelope_json,v.revision_id FROM record_heads h JOIN revisions v ON v.revision_id=h.revision_id WHERE h.record_id=?').get(id)!
    const previous = JSON.parse(String(row.envelope_json)).content
    const content = {...previous,name:input.name,lifecycle:'active',data:{...previous.data,status:'active'},assets:previous.assets.map((a: Record<string,unknown>)=>({...a,reference_id:randomUUID()}))}
    const recordId=randomUUID(), scopeId=randomUUID(), revisionId=randomUUID(), now=new Date().toISOString()
    const origin=String(local.prepare('SELECT installation_id FROM installation WHERE singleton=1').get()?.installation_id)
    const identity={type:'campaign',scope_id:catalog,schema_version:1,content}
    const rev={...identity,record_id:recordId,revision_id:revisionId,parent_revision_ids:[],hash_version:1,origin_installation_id:origin,created_at:now,sequence_hint:1,content_hash:hash(identity)}
    const revisionHash=hash(rev)
    target.exec('BEGIN IMMEDIATE')
    try {
      copyAssets(source,target,id,String(row.revision_id))
      target.prepare('INSERT INTO records VALUES (?,?,?,?)').run(recordId,'campaign',catalog,now)
      target.prepare('INSERT INTO scopes VALUES (?,?,?)').run(scopeId,'campaign',recordId)
      target.prepare('INSERT INTO revisions VALUES (?,?,1,1,?,?,?,?,1,?)').run(revisionId,recordId,rev.content_hash,revisionHash,origin,now,canonical({...rev,revision_hash:revisionHash}))
      for (const a of content.assets) target.prepare('INSERT INTO revision_assets VALUES (?,?,?,?,?)').run(revisionId,a.reference_id,a.asset_id,a.role,a.visibility)
      target.prepare('INSERT INTO record_heads VALUES (?,?)').run(recordId,revisionId)
      target.prepare("INSERT INTO record_index(record_id,revision_id,name,sort_name,lifecycle,visibility) VALUES (?,?,?,?,'active','dm_only')").run(recordId,revisionId,input.name,input.name.toLowerCase())
      // Independent copy retains only each selected character head, with new identity and scope.
      for (const child of source.prepare(`SELECT r.type_key,v.envelope_json FROM records r
        JOIN record_heads h ON h.record_id=r.record_id JOIN revisions v ON v.revision_id=h.revision_id
        WHERE r.scope_id=? ORDER BY r.record_id`).all(original.scopeId)) {
        const body = JSON.parse(String(child.envelope_json)).content
        const validated = validateCharacterBody(child.type_key, body)
        const childId=randomUUID(), childRevision=randomUUID()
        const identity={type:validated.kind,scope_id:scopeId,schema_version:1,content:body}
        const rev={...identity,record_id:childId,revision_id:childRevision,parent_revision_ids:[],hash_version:1,
          origin_installation_id:origin,created_at:now,sequence_hint:1,content_hash:hash(identity)}
        const revisionHash=hash(rev)
        target.prepare('INSERT INTO records VALUES (?,?,?,?)').run(childId,validated.kind,scopeId,now)
        target.prepare('INSERT INTO revisions VALUES (?,?,1,1,?,?,?,?,1,?)').run(childRevision,childId,rev.content_hash,revisionHash,origin,now,canonical({...rev,revision_hash:revisionHash}))
        target.prepare('INSERT INTO record_heads VALUES (?,?)').run(childId,childRevision)
        target.prepare("INSERT INTO record_index(record_id,revision_id,name,sort_name,lifecycle,visibility) VALUES (?,?,?,?,?,'dm_only')").run(childId,childRevision,validated.name,validated.name.toLowerCase(),validated.status)
      }
      verify(target); target.exec('COMMIT')
    } catch(error) { target.exec('ROLLBACK'); throw error }
    return target
  } catch(error) { target.close(); throw error }
}

// Only selected reusable drafts and their revisions/provenance enter this fresh database.
export function createContentSnapshot(source: DatabaseSync, ids: string[], destination = ':memory:'): DatabaseSync {
  const target = new DatabaseSync(destination,{allowExtension:false})
  try {
    initialize(source,target)
    target.exec('BEGIN IMMEDIATE')
    try {
      for (const id of ids) {
        // Copy selected history first, then its exact asset closure below.
        for (const table of ['records','revisions','revision_parents','record_heads','record_index','package_membership']) copyRows(source,target,table,'WHERE record_id=?',id)
      }
      const assetIds=new Set<string>(),blobIds=new Set<string>()
      for(const id of ids){
        for(const a of source.prepare('SELECT DISTINCT a.* FROM assets a JOIN revision_assets ra ON ra.asset_id=a.asset_id JOIN revisions v ON v.revision_id=ra.revision_id WHERE v.record_id=?').all(id)){
          if(a.derived_from_asset_id!==null)throw new Error('Unsupported derived artwork dependency.')
          const aid=String(a.asset_id),sha=String(a.blob_sha256)
          if(!blobIds.has(sha)){copyRows(source,target,'asset_blobs','WHERE sha256=?',sha);copyRows(source,target,'blob_presence','WHERE sha256=?',sha);blobIds.add(sha)}
          if(!assetIds.has(aid)){insert(target,'assets',a);assetIds.add(aid)}
        }
        copyRows(source,target,'revision_assets','WHERE revision_id IN (SELECT revision_id FROM revisions WHERE record_id=?)',id)
      }
      verify(target); target.exec('COMMIT')
    } catch(e) {target.exec('ROLLBACK');throw e}
    return target
  } catch(e) {target.close();throw e}
}
