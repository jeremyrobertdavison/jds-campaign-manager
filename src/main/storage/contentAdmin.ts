// SPDX-License-Identifier: AGPL-3.0-only
import type { DatabaseSync } from 'node:sqlite'
import { removeUnreferencedBannerBlob } from './bannerAssets'
import { listContent,parseContentIdentity } from './content'
import { appendRevision,currentBody } from './revisions'
import type { ContentRecord } from '../../shared/content'
export function administerContent(db:DatabaseSync,raw:unknown,action:unknown,confirmation?:unknown,root?:string):ContentRecord[] {
  if(!Array.isArray(raw)||!raw.length||raw.length>10000||typeof action!=='string'||!['archive','delete','restore','purge'].includes(action))throw new Error('Invalid content action.')
  const selected=raw.map(parseContentIdentity)
  if(new Set(selected.map(r=>r.id)).size!==selected.length)throw new Error('Duplicate selection.')
  if(action==='purge'&&confirmation!=='DELETE')throw new Error('Explicit deletion confirmation is required.')
  const removedBlobs=new Set<string>()
  db.exec('BEGIN IMMEDIATE')
  try {
    const library=new Map(listContent(db).map(r=>[r.id,r]))
    const records=selected.map(e=>{const r=library.get(e.id);if(!r||r.revisionId!==e.revisionId)throw new Error('Content changed or is unavailable. Reload the library.');return r})
    for(const r of records){
      currentBody(db,r.id)
      if(!(action==='archive'?r.status==='active':action==='delete'?r.status!=='deleted':action==='restore'?r.status!=='active':r.status==='deleted'))throw new Error('Invalid content lifecycle transition.')
    }
    if(action==='purge'){
      if(db.prepare('PRAGMA user_version').get()?.user_version!==4)throw new Error('Unsupported purge schema.')
      // Fail closed if future scoped records or links are present; dependency discovery is not implemented yet.
      if(db.prepare("SELECT 1 FROM records WHERE scope_id<>'00000000-0000-4000-8000-000000000001' OR type_key NOT IN ('campaign','creature','spell','item','feat','class','species','background')").get()||db.prepare("SELECT 1 FROM revisions WHERE json_type(envelope_json,'$.content.links') IS NOT 'array' OR json_array_length(envelope_json,'$.content.links')<>0").get())throw new Error('Records have unsupported dependencies. Permanent deletion is blocked.')
      const candidates=new Set<string>()
      for(const r of records){for(const a of db.prepare('SELECT DISTINCT ra.asset_id FROM revision_assets ra JOIN revisions v ON v.revision_id=ra.revision_id WHERE v.record_id=?').all(r.id))candidates.add(String(a.asset_id));db.prepare('DELETE FROM revision_assets WHERE revision_id IN (SELECT revision_id FROM revisions WHERE record_id=?)').run(r.id)}
      db.exec('DROP TRIGGER revisions_no_delete')
      for(const r of records)for(const table of ['package_membership','record_index','record_heads','revision_parents','revisions','records'])db.prepare(`DELETE FROM ${table} WHERE record_id=?`).run(r.id)
      for(const id of candidates){const a=db.prepare('SELECT blob_sha256 FROM assets WHERE asset_id=?').get(id);if(!a)continue;const deleted=db.prepare('DELETE FROM assets WHERE asset_id=? AND NOT EXISTS(SELECT 1 FROM revision_assets WHERE asset_id=?) AND NOT EXISTS(SELECT 1 FROM assets WHERE derived_from_asset_id=?)').run(id,id,id);if(!deleted.changes)continue;const sha=String(a.blob_sha256);if(!db.prepare('SELECT 1 FROM assets WHERE blob_sha256=?').get(sha)){db.prepare('DELETE FROM blob_presence WHERE sha256=?').run(sha);db.prepare('DELETE FROM asset_blobs WHERE sha256=?').run(sha);removedBlobs.add(sha)}}
      db.exec("CREATE TRIGGER revisions_no_delete BEFORE DELETE ON revisions BEGIN SELECT RAISE(ABORT,'immutable revision'); END;")
    }else{
      const lifecycle=action==='archive'?'archived':action==='delete'?'deleted':'active'
      for(const r of records)appendRevision(db,r.id,{...currentBody(db,r.id),lifecycle},[r.revisionId])
    }
    if(db.prepare('PRAGMA foreign_key_check').all().length)throw new Error('Content action would break references.')
    const result=listContent(db);db.exec('COMMIT');if(root)for(const sha of removedBlobs){try{removeUnreferencedBannerBlob(db,root,sha)}catch(e){console.warn('Unreferenced artwork cleanup failed:',e)}}return result
  }catch(e){db.exec('ROLLBACK');throw e}
}
