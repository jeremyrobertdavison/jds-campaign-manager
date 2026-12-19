// SPDX-License-Identifier: AGPL-3.0-only
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { canonical, hash, validateInput } from './campaigns'
import { contentKinds, type ContentInput, type ContentKind, type ContentRecord, type ContentStatus, type ContentIdentity } from '../../shared/content'
import { artworkReferences } from '../../shared/creatureArtwork'
import { registerBanner, type ManagedBanner } from './bannerAssets'
import { cloneCreatureDesign } from '../../shared/creatureDesign'
import { validateMechanics, MAX_STRUCTURED_DESCRIPTION } from '../../shared/mechanics'
const catalog = '00000000-0000-4000-8000-000000000001'
export function isContentKind(kind: unknown): kind is ContentKind { return contentKinds.some(k => k === kind) }
export function validateContent(raw: unknown): ContentInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid content details.')
  const {kind,name,description,mechanics} = raw as Record<string,unknown>
  if (!isContentKind(kind) || Object.keys(raw).some(k => !['kind','name','description','mechanics'].includes(k))) throw new Error('Invalid content category or details.')
  const input = validateInput({name,description:mechanics===undefined?description:''})
  if(typeof description!=='string'||description.length>MAX_STRUCTURED_DESCRIPTION||/[\u0000\ud800-\udfff]/u.test(description))throw new Error('Invalid content description.')
  return {kind,name:input.name.trim(),description,...(mechanics===undefined?{}:{mechanics:validateMechanics(kind,mechanics)})}
}
export function contentBody(input: ContentInput, lifecycle:ContentStatus = 'active') {
  return {name:input.name,lifecycle,visibility:{mode:'dm_only'},source:{kind:'homebrew',license:null},tags:[],aliases:[],data:{format:input.mechanics?'structured-v1':'draft-v1',description:input.description,rules_profile:'dnd-2024',...(input.mechanics?{mechanics:input.mechanics}:{})},links:[],assets:input.kind==='creature'?artworkReferences(input.mechanics?.fields??{}):[]}
}
export function listContent(db: DatabaseSync): ContentRecord[] {
  return db.prepare(`SELECT r.record_id AS id,r.type_key AS kind,r.created_at AS createdAt,v.revision_id AS revisionId,v.created_at AS updatedAt,v.envelope_json AS envelope,
    (SELECT count(*) FROM revisions tip WHERE tip.record_id=r.record_id AND NOT EXISTS (SELECT 1 FROM revision_parents p WHERE p.parent_revision_id=tip.revision_id)) AS tips
    FROM records r JOIN record_heads h ON h.record_id=r.record_id JOIN revisions v ON v.revision_id=h.revision_id AND v.record_id=r.record_id
    WHERE r.scope_id=? AND r.type_key IN ('creature','spell','item','feat','class','species','background') ORDER BY r.record_id`).all(catalog).map(row => {
    const envelope=JSON.parse(String(row.envelope)), c=envelope.content
    const input=validateContent({kind:row.kind,name:c.name,description:c.data.description,mechanics:c.data.mechanics})
    const status=validateStatus(c.lifecycle)
    if (envelope.schema_version!==1 || canonical(c)!==canonical(contentBody(input,status))) throw new Error('Unsupported reusable content record.')
    return {...input,status,id:String(row.id),revisionId:String(row.revisionId),createdAt:String(row.createdAt),updatedAt:String(row.updatedAt),hasRevisionConflict:Number(row.tips)>1, ...(db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='package_membership'").get() ? {packages: db.prepare('SELECT metadata_json FROM package_membership WHERE record_id=? ORDER BY package_id,package_version').all(row.id as string).map(r=>JSON.parse(String(r.metadata_json)))} : {})}
  })
}
export function saveContent(db: DatabaseSync, raw: unknown, existing?: unknown, artwork:ManagedBanner[]=[]): ContentRecord {
  const input=validateContent(raw)
  let expected: {id:string;revisionId:string} | undefined
  if (existing!==undefined) {
    if (!existing || typeof existing!=='object' || Array.isArray(existing)) throw new Error('Invalid content identity.')
    const {id,revisionId}=existing as Record<string,unknown>
    if (typeof id!=='string' || typeof revisionId!=='string' || Object.keys(existing).some(k=>k!=='id'&&k!=='revisionId')) throw new Error('Invalid content identity.')
    expected={id,revisionId}
  }
  db.exec('BEGIN IMMEDIATE')
  try {
    const old=expected ? listContent(db).find(r=>r.id===expected!.id) : undefined
    if (expected && (!old || old.revisionId!==expected.revisionId || old.kind!==input.kind || old.status!=='active')) throw new Error('Content changed or is unavailable. Reload before editing.')
    if(old?.mechanics?.creatureDesign&&!input.mechanics?.creatureDesign)throw new Error('Creature components must be preserved when editing.')
    if(old?.mechanics&&!input.mechanics)throw new Error('Mechanical properties must be preserved when editing structured content.')
    if (old && old.name===input.name && old.description===input.description && canonical(old.mechanics??null)===canonical(input.mechanics??null)) { db.exec('COMMIT'); return old }
    const id=old?.id??randomUUID(), revisionId=randomUUID(), now=new Date().toISOString()
    const origin=db.prepare('SELECT installation_id FROM installation WHERE singleton=1').get()?.installation_id
    if(typeof origin!=='string') throw new Error('Installation metadata unavailable.')
    const sequence=old ? Number(db.prepare('SELECT sequence_hint FROM revisions WHERE revision_id=?').get(old.revisionId)?.sequence_hint)+1 : 1
    const identity={type:input.kind,scope_id:catalog,schema_version:1,content:contentBody(input)}
    for(const asset of artwork){if(!identity.content.assets.some(a=>a.asset_id===asset.assetId))throw new Error('Unassigned artwork.');registerBanner(db,asset,now)}
    for(const ref of identity.content.assets)if(!db.prepare("SELECT 1 FROM assets a WHERE a.asset_id=? AND (EXISTS(SELECT 1 FROM revision_assets ra JOIN revisions v ON v.revision_id=ra.revision_id JOIN records r ON r.record_id=v.record_id WHERE ra.asset_id=a.asset_id AND r.type_key='creature') OR a.asset_id IN (SELECT asset_id FROM assets WHERE asset_id=?))").get(ref.asset_id,artwork.find(a=>a.assetId===ref.asset_id)?.assetId??''))throw new Error('Creature artwork unavailable.')
    const contentHash=hash(identity), rev={...identity,record_id:id,revision_id:revisionId,parent_revision_ids:old?[old.revisionId]:[],hash_version:1,origin_installation_id:origin,created_at:now,sequence_hint:sequence,content_hash:contentHash}
    const revisionHash=hash(rev)
    if(!old) db.prepare('INSERT INTO records VALUES (?,?,?,?)').run(id,input.kind,catalog,now)
    db.prepare('INSERT INTO revisions(revision_id,record_id,record_schema_version,hash_version,content_hash,revision_hash,origin_installation_id,created_at,sequence_hint,envelope_json) VALUES (?,?,1,1,?,?,?,?,?,?)').run(revisionId,id,contentHash,revisionHash,origin,now,sequence,canonical({...rev,revision_hash:revisionHash}))
    for(const a of identity.content.assets)db.prepare('INSERT INTO revision_assets VALUES (?,?,?,?,?)').run(revisionId,a.reference_id,a.asset_id,a.role,a.visibility)
    if(old) db.prepare('INSERT INTO revision_parents VALUES (?,?,?)').run(id,revisionId,old.revisionId)
    db.prepare('INSERT INTO record_heads VALUES (?,?) ON CONFLICT(record_id) DO UPDATE SET revision_id=excluded.revision_id').run(id,revisionId)
    db.prepare(`INSERT INTO record_index(record_id,revision_id,name,sort_name,lifecycle,visibility) VALUES (?,?,?,?,'active','dm_only') ON CONFLICT(record_id) DO UPDATE SET revision_id=excluded.revision_id,name=excluded.name,sort_name=excluded.sort_name`).run(id,revisionId,input.name,input.name.toLowerCase())
    const saved=listContent(db).find(r=>r.id===id)!
    db.exec('COMMIT'); return saved
  } catch(e) { db.exec('ROLLBACK'); throw e }
}

export function validateStatus(value:unknown):ContentStatus {
  if(value!=='active'&&value!=='archived'&&value!=='deleted')throw new Error('Unsupported content lifecycle.')
  return value
}
export function parseContentIdentity(raw:unknown):ContentIdentity {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Invalid content identity.')
  const {id,revisionId}=raw as Record<string,unknown>
  if(typeof id!=='string'||typeof revisionId!=='string'||Object.keys(raw).some(k=>k!=='id'&&k!=='revisionId'))throw new Error('Invalid content identity.')
  return {id,revisionId}
}
export function duplicateContent(db:DatabaseSync,raw:unknown):ContentRecord {
  const expected=parseContentIdentity(raw), old=listContent(db).find(r=>r.id===expected.id)
  if(!old||old.revisionId!==expected.revisionId||old.status!=='active')throw new Error('Content changed or is unavailable.')
  return saveContent(db,{kind:old.kind,name:old.name.slice(0,112).replace(/[\uD800-\uDBFF]$/,'')+' (Copy)',description:old.description,mechanics:old.mechanics?.creatureDesign?{...old.mechanics,creatureDesign:cloneCreatureDesign(old.mechanics.creatureDesign,randomUUID)}:old.mechanics})
}
