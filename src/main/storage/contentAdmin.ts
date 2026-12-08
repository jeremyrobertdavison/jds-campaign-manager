// SPDX-License-Identifier: AGPL-3.0-only
import type { DatabaseSync } from 'node:sqlite'
import { listContent,parseContentIdentity } from './content'
import { appendRevision,currentBody } from './revisions'
import type { ContentRecord } from '../../shared/content'
export function administerContent(db:DatabaseSync,raw:unknown,action:unknown,confirmation?:unknown):ContentRecord[] {
  if(!Array.isArray(raw)||!raw.length||raw.length>10000||typeof action!=='string'||!['archive','delete','restore','purge'].includes(action))throw new Error('Invalid content action.')
  const selected=raw.map(parseContentIdentity)
  if(new Set(selected.map(r=>r.id)).size!==selected.length)throw new Error('Duplicate selection.')
  if(action==='purge'&&confirmation!=='DELETE')throw new Error('Explicit deletion confirmation is required.')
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
      for(const r of records)if(db.prepare('SELECT 1 FROM revision_assets a JOIN revisions v ON v.revision_id=a.revision_id WHERE v.record_id=?').get(r.id))throw new Error('Content artwork is not supported by permanent deletion.')
      db.exec('DROP TRIGGER revisions_no_delete')
      for(const r of records)for(const table of ['package_membership','record_index','record_heads','revision_parents','revisions','records'])db.prepare(`DELETE FROM ${table} WHERE record_id=?`).run(r.id)
      db.exec("CREATE TRIGGER revisions_no_delete BEFORE DELETE ON revisions BEGIN SELECT RAISE(ABORT,'immutable revision'); END;")
    }else{
      const lifecycle=action==='archive'?'archived':action==='delete'?'deleted':'active'
      for(const r of records)appendRevision(db,r.id,{...currentBody(db,r.id),lifecycle},[r.revisionId])
    }
    if(db.prepare('PRAGMA foreign_key_check').all().length)throw new Error('Content action would break references.')
    const result=listContent(db);db.exec('COMMIT');return result
  }catch(e){db.exec('ROLLBACK');throw e}
}
