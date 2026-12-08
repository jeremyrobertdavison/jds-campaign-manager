// SPDX-License-Identifier: AGPL-3.0-only
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { canonical,hash,validateInput } from './campaigns'
import { isContentKind, validateStatus, contentBody, validateContent } from './content'
import type { RevisionHistory } from '../../shared/revisions'
const catalog='00000000-0000-4000-8000-000000000001'
interface AssetReference {reference_id:string;asset_id:string;role:string;visibility:string}
interface Body {name:string;lifecycle:'active'|'archived'|'deleted';visibility:{mode:string};source:{kind:string};data:{description:string;status?:string;rules_profile:string;mechanics?:import('../../shared/mechanics').Mechanics};assets:AssetReference[];links:unknown[]}
function record(db:DatabaseSync,id:unknown) {
  if(typeof id!=='string')throw new Error('Invalid record identity.')
  const r=db.prepare('SELECT r.record_id,r.type_key,r.scope_id,h.revision_id FROM records r JOIN record_heads h ON h.record_id=r.record_id WHERE r.record_id=?').get(id)
  if(!r||r.scope_id!==catalog||(r.type_key!=='campaign'&&!isContentKind(r.type_key)))throw new Error('Record unavailable or unsupported.')
  return {id,kind:String(r.type_key),head:String(r.revision_id)}
}
function body(db:DatabaseSync,id:string,revisionId:string):Body {
  const row=db.prepare('SELECT envelope_json FROM revisions WHERE record_id=? AND revision_id=?').get(id,revisionId)
  if(!row)throw new Error('Revision unavailable.')
  const c=JSON.parse(String(row.envelope_json)).content as Body
  validateStatus(c.lifecycle);const r=record(db,id);if(r.kind==='campaign')validateInput({name:c.name,description:c.data.description});else validateContent({kind:r.kind,name:c.name,description:c.data.description,mechanics:c.data.mechanics})
  // Only supported draft/campaign payloads may be rewritten. Future official sources are read-only here.
  if(c.source.kind!=='homebrew'||!Array.isArray(c.links)||c.links.length||!Array.isArray(c.assets))throw new Error('This record has a protected source or unsupported dependencies.')
  return c
}
export function listRevisions(db:DatabaseSync,id:unknown):RevisionHistory {
  const r=record(db,id)
  const rows=db.prepare(`SELECT v.revision_id,v.envelope_json,v.created_at,v.sequence_hint,
    NOT EXISTS(SELECT 1 FROM revision_parents p WHERE p.parent_revision_id=v.revision_id) AS tip
    FROM revisions v WHERE v.record_id=? ORDER BY v.sequence_hint DESC,v.revision_id`).all(r.id)
  const revisions=rows.map(row=>{
    const revisionId=String(row.revision_id), e=JSON.parse(String(row.envelope_json)), c=e.content
    return {id:revisionId,parents:e.parent_revision_ids as string[],date:String(row.created_at),sequence:Number(row.sequence_hint),name:String(c.name),description:String(c.data.description),status:validateStatus(c.lifecycle),bannerAssetId:(c.assets as AssetReference[]).find(a=>a.role==='cover')?.asset_id??null,active:revisionId===r.head,tip:!!row.tip,...(c.data.mechanics?{mechanics:c.data.mechanics}:{})}
  })
  return {recordId:r.id,kind:r.kind,token:hash({head:r.head,ids:revisions.map(v=>v.id)}),revisions}
}
// Caller owns a synchronous transaction. Append an immutable revision and rebuild the head/index.
export function appendRevision(db:DatabaseSync,id:string,c:Body,parents:string[]):void {
  const r=record(db,id)
  if(!parents.length||!parents.includes(r.head)||new Set(parents).size!==parents.length)throw new Error('Invalid revision parents.')
  const seq=1+Math.max(...parents.map(p=>{const row=db.prepare('SELECT sequence_hint FROM revisions WHERE record_id=? AND revision_id=?').get(id,p);if(!row)throw new Error('Invalid parent.');return Number(row.sequence_hint)}))
  const origin=db.prepare('SELECT installation_id FROM installation WHERE singleton=1').get()?.installation_id
  if(typeof origin!=='string')throw new Error('Installation identity unavailable.')
  if(r.kind!=='campaign'&&canonical(c)!==canonical(contentBody(validateContent({kind:r.kind,name:c.name,description:c.data.description,mechanics:c.data.mechanics}),c.lifecycle)))throw new Error('Unsupported reusable content.')
  const revisionId=randomUUID(),now=new Date().toISOString(),identity={type:r.kind,scope_id:catalog,schema_version:1,content:c}
  const rev={...identity,record_id:id,revision_id:revisionId,parent_revision_ids:parents,hash_version:1,origin_installation_id:origin,created_at:now,sequence_hint:seq,content_hash:hash(identity)},revisionHash=hash(rev)
  db.prepare('INSERT INTO revisions VALUES (?,?,1,1,?,?,?,?,?,?)').run(revisionId,id,rev.content_hash,revisionHash,origin,now,seq,canonical({...rev,revision_hash:revisionHash}))
  for(const p of parents)db.prepare('INSERT INTO revision_parents VALUES (?,?,?)').run(id,revisionId,p)
  for(const a of c.assets)db.prepare('INSERT INTO revision_assets VALUES (?,?,?,?,?)').run(revisionId,a.reference_id,a.asset_id,a.role,a.visibility)
  db.prepare('UPDATE record_heads SET revision_id=? WHERE record_id=?').run(revisionId,id)
  db.prepare('UPDATE record_index SET revision_id=?,name=?,sort_name=?,lifecycle=? WHERE record_id=?').run(revisionId,c.name,c.name.toLowerCase(),c.lifecycle,id)
}
export function currentBody(db:DatabaseSync,id:string):Body {const r=record(db,id);return body(db,id,r.head)}
export function applyRevision(db:DatabaseSync,id:unknown,raw:unknown):RevisionHistory {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Invalid revision request.')
  const {token,selectedId,mode,manual}=raw as Record<string,unknown>
  if(typeof token!=='string'||typeof selectedId!=='string'||(mode!=='restore'&&mode!=='resolve')||(manual!==undefined&&mode!=='resolve'))throw new Error('Invalid revision request.')
  db.exec('BEGIN IMMEDIATE')
  try {
    const h=listRevisions(db,id),active=h.revisions.find(v=>v.active)!,selected=h.revisions.find(v=>v.id===selectedId),tips=h.revisions.filter(v=>v.tip)
    if(token!==h.token||!selected)throw new Error('Revision history changed. Reload before continuing.')
    if(mode==='restore'&&(tips.length!==1||selected.active))throw new Error('Choose a historical revision with no unresolved conflict.')
    if(mode==='resolve'&&(tips.length<2||(!selected.tip&&!selected.active)))throw new Error('Choose a current branch or the active revision to resolve the conflict.')
    const current=body(db,h.recordId,active.id), chosen=body(db,h.recordId,selected.id)
    const fields=manual===undefined?{name:chosen.name,description:chosen.data.description}:h.kind==='campaign'?validateInput(manual):validateContent({kind:h.kind,...(manual as object),mechanics:chosen.data.mechanics})
    // History restoration never bypasses lifecycle controls. For manual merge, the selected branch supplies artwork.
    const c:Body={...chosen,name:h.kind==='campaign'?fields.name:fields.name.trim(),lifecycle:current.lifecycle,data:{...chosen.data,description:fields.description,...(h.kind==='campaign'?{status:current.lifecycle}:{})}}
    if(h.kind==='campaign') c.assets=c.assets.map(a=>({...a,reference_id:randomUUID()}))
    appendRevision(db,h.recordId,c,[active.id,...(mode==='resolve'?tips.map(v=>v.id).filter(v=>v!==active.id):[])])
    const result=listRevisions(db,h.recordId);db.exec('COMMIT');return result
  }catch(e){db.exec('ROLLBACK');throw e}
}
