// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { it } from 'vitest'
import { openStorage } from '../../src/main/storage/database'
import { listContent, saveContent, duplicateContent } from '../../src/main/storage/content'
import { administerContent } from '../../src/main/storage/contentAdmin'
import { listRevisions, applyRevision } from '../../src/main/storage/revisions'
import { createCampaign, updateCampaign, listCampaigns } from '../../src/main/storage/campaigns'
import { createBackup } from '../../src/main/backup/createBackup'
import { previewRestore, restoreBackup, previewPackageImport } from '../../src/main/backup/restoreBackup'
import { exportContentPackage } from '../../src/main/backup/contentPackage'
import { listAuthoredPackages } from '../../src/main/storage/packages'
const prefs={theme:'dark',activeCampaignId:null} as const
const draft={kind:'item',name:'Silver Ring',description:'A silver ring.'} as const
const key=(r:{id:string;revisionId:string})=>({id:r.id,revisionId:r.revisionId})
async function fixture(run:(a:DatabaseSync,ar:string,b:DatabaseSync,br:string,dir:string)=>Promise<void>|void):Promise<void>{
  const dir=mkdtempSync(join(tmpdir(),'jdcm-admin-')),ar=join(dir,'a'),br=join(dir,'b'),a=await openStorage(ar),b=await openStorage(br)
  try{await run(a.db,ar,b.db,br,dir)}finally{a.db.close();b.db.close();rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})}
}
async function transfer(a:DatabaseSync,ar:string,b:DatabaseSync,br:string,path:string){await createBackup(a,ar,path,'0.3.0',prefs);const p=await previewRestore(b,br,path);return restoreBackup(b,br,path,p.token,'0.3.0',prefs,false)}
it('duplicates active records with independent identity and history',()=>fixture(a=>{
  const r=saveContent(a,draft),copy=duplicateContent(a,key(r));assert.notEqual(copy.id,r.id);assert.equal(copy.name,'Silver Ring (Copy)');assert.equal(copy.description,r.description);assert.equal(listRevisions(a,copy.id).revisions.length,1);assert.equal(listContent(a).length,2)
}))
it('archives, restores, trashes and restores content with immutable revisions',()=>fixture(a=>{
  let r=saveContent(a,draft)
  for(const [action,status] of [['archive','archived'],['restore','active'],['delete','deleted'],['restore','active']] as const){r=administerContent(a,[key(r)],action)[0];assert.equal(r.status,status)}
  assert.equal(listRevisions(a,r.id).revisions.length,5)
}))
it('rejects stale identities and edits to inactive records',()=>fixture(a=>{
  const r=saveContent(a,draft),archived=administerContent(a,[key(r)],'archive')[0];assert.throws(()=>administerContent(a,[key(r)],'restore'),/changed/);assert.throws(()=>saveContent(a,draft,key(archived)));assert.throws(()=>duplicateContent(a,key(archived)));assert.throws(()=>administerContent(a,[key(archived)],'archive'));assert.equal(listContent(a)[0].status,'archived')
}))
it('bulk operations are atomic and reject an invalid or stale selection',()=>fixture(a=>{
  const r=saveContent(a,draft),s=saveContent(a,{...draft,name:'Second'});assert.throws(()=>administerContent(a,[key(r),{id:s.id,revisionId:'stale'}],'archive'));assert.ok(listContent(a).every(v=>v.status==='active'));assert.ok(administerContent(a,[key(r),key(s)],'archive').every(v=>v.status==='archived'))
}))
it('permanent deletion is Trash-only, confirmed, and removes provenance without touching other records',()=>fixture(async(a,ar,_b,_br,dir)=>{
  const r=saveContent(a,draft),s=saveContent(a,{...draft,name:'Other'});await exportContentPackage(a,ar,join(dir,'one.jdcpak'),'0.3.0',{name:'P',author:'A',version:'1',description:'',license:''},[r.id,s.id]);assert.throws(()=>administerContent(a,[key(r)],'purge','DELETE'))
  const trashed=administerContent(a,[key(r)],'delete').find(v=>v.id===r.id)!;assert.throws(()=>administerContent(a,[key(trashed)],'purge','delete'));const result=administerContent(a,[key(trashed)],'purge','DELETE');assert.deepEqual(result.map(v=>v.id),[s.id]);assert.equal(a.prepare('SELECT count(*) AS n FROM revisions WHERE record_id=?').get(r.id)?.n,0);assert.equal(listAuthoredPackages(a).length,1);assert.throws(()=>a.prepare('DELETE FROM revisions WHERE record_id=?').run(s.id),/immutable/)
}))
it('blocks permanent deletion if unsupported dependencies exist',()=>fixture(a=>{
  const r=saveContent(a,draft),c=createCampaign(a,{name:'Campaign',description:''});const t=administerContent(a,[key(r)],'delete')[0];a.prepare('INSERT INTO records VALUES (?,?,?,?)').run('future-record','npc',c.scopeId,new Date().toISOString());assert.throws(()=>administerContent(a,[key(t)],'purge','DELETE'),/dependencies/);assert.equal(listContent(a)[0].status,'deleted')
}))
it('rolls back an entire purge and reinstates immutable deletion guard on failure',()=>fixture(a=>{
  const r=saveContent(a,draft),t=administerContent(a,[key(r)],'delete')[0];a.exec("CREATE TRIGGER fail_purge BEFORE DELETE ON records BEGIN SELECT RAISE(ABORT,'forced failure'); END;");assert.throws(()=>administerContent(a,[key(t)],'purge','DELETE'),/forced failure/);assert.equal(listContent(a)[0].id,r.id);assert.equal(listRevisions(a,r.id).revisions.length,2);assert.throws(()=>a.prepare('DELETE FROM revisions WHERE record_id=?').run(r.id),/immutable/)
}))
it('restores an earlier revision as a new revision without changing lifecycle',()=>fixture(a=>{
  const r=saveContent(a,draft),s=saveContent(a,{...draft,name:'Changed'},key(r));administerContent(a,[key(s)],'archive');const h=listRevisions(a,r.id);applyRevision(a,r.id,{token:h.token,selectedId:r.revisionId,mode:'restore'});const current=listContent(a)[0];assert.equal(current.name,draft.name);assert.equal(current.status,'archived');assert.equal(listRevisions(a,r.id).revisions.length,4);assert.throws(()=>applyRevision(a,r.id,{token:h.token,selectedId:r.revisionId,mode:'restore'}),/changed/)
}))
it('merges divergent content revisions into a single tip and survives reimport',()=>fixture(async(a,ar,b,br,dir)=>{
  const r=saveContent(a,draft);await transfer(a,ar,b,br,join(dir,'one.jdcbak'));const local=saveContent(b,{...draft,name:'Local'},key(r));const incoming=saveContent(a,{...draft,name:'Incoming'},key(r));await transfer(a,ar,b,br,join(dir,'two.jdcbak'));const h=listRevisions(b,r.id);assert.equal(h.revisions.filter(v=>v.tip).length,2);applyRevision(b,r.id,{token:h.token,selectedId:incoming.revisionId,mode:'resolve'});const resolved=listRevisions(b,r.id);assert.equal(resolved.revisions.filter(v=>v.tip).length,1);assert.deepEqual(new Set(resolved.revisions.find(v=>v.active)!.parents),new Set([local.revisionId,incoming.revisionId]));assert.equal(listContent(b)[0].name,'Incoming');assert.equal(listContent(b)[0].hasRevisionConflict,false);await transfer(b,br,a,ar,join(dir,'three.jdcbak'));assert.equal(listContent(a)[0].hasRevisionConflict,false);assert.equal(listRevisions(a,r.id).revisions.length,4)
}))
it('resolves campaign conflicts with a manual combination through the same service',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Campaign',description:'Original'});await transfer(a,ar,b,br,join(dir,'one.jdcbak'));updateCampaign(a,c.id,{name:'Incoming',description:'A'});updateCampaign(b,c.id,{name:'Local',description:'B'});await transfer(a,ar,b,br,join(dir,'two.jdcbak'));const h=listRevisions(b,c.id);applyRevision(b,c.id,{token:h.token,selectedId:h.revisions.find(v=>v.active)!.id,mode:'resolve',manual:{name:'Merged',description:'A and B'}});assert.equal(listCampaigns(b)[0].name,'Merged');assert.equal(listCampaigns(b)[0].hasRevisionConflict,undefined);assert.equal(listRevisions(b,c.id).revisions.length,4);await transfer(b,br,a,ar,join(dir,'three.jdcbak'));assert.equal(listCampaigns(a)[0].description,'A and B')
}))
it('preserves archive and Trash state through backup and package imports',()=>fixture(async(a,ar,b,br,dir)=>{
  const r=saveContent(a,draft),s=saveContent(a,{...draft,name:'Other'});administerContent(a,[key(r)],'archive');administerContent(a,[key(s)],'delete');const path=join(dir,'states.jdcpak');await exportContentPackage(a,ar,path,'0.3.0',{name:'P',author:'A',version:'1',description:'',license:''},[r.id,s.id]);const p=await previewPackageImport(b,br,path);await restoreBackup(b,br,path,p.token,'0.3.0',prefs,false,undefined,'jdcpak',undefined,[r.id,s.id]);assert.equal(listContent(b).find(v=>v.id===r.id)?.status,'archived');assert.equal(listContent(b).find(v=>v.id===s.id)?.status,'deleted');await transfer(a,ar,b,br,join(dir,'states.jdcbak'));assert.equal(listContent(b).find(v=>v.id===r.id)?.status,'archived');assert.equal(listContent(b).length,2)
}))
it('rolls back bulk lifecycle changes if a later index update fails',()=>fixture(a=>{
  const r=saveContent(a,draft),s=saveContent(a,{...draft,name:'Second'});a.exec(`CREATE TRIGGER fail_second BEFORE UPDATE ON record_index WHEN OLD.record_id='${s.id}' BEGIN SELECT RAISE(ABORT,'forced failure'); END;`);assert.throws(()=>administerContent(a,[key(r),key(s)],'archive'),/forced failure/);assert.ok(listContent(a).every(v=>v.status==='active'));assert.equal(a.prepare('SELECT count(*) AS n FROM revisions').get()?.n,2)
}))
it('restores historical campaign artwork and restricts revision artwork to the owning campaign',()=>fixture(async(a,ar,b,br,dir)=>{
  const {storeBanner,loadCampaignBanner}=await import('../../src/main/storage/bannerAssets')
  const red={originalName:'red.png',mediaType:'image/png',base64:'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg=='} as const
  const blue={originalName:'blue.png',mediaType:'image/png',base64:'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNkYPjPwMDAxMDAwMDAAAALHwEDmIWXfgAAAABJRU5ErkJggg=='} as const
  const c=createCampaign(a,{name:'Campaign',description:''},storeBanner(ar,red,2,2)),first=listRevisions(a,c.id).revisions[0],other=createCampaign(a,{name:'Other',description:''});updateCampaign(a,c.id,{name:'Changed',description:''},storeBanner(ar,blue,2,2));assert.equal(loadCampaignBanner(a,ar,c.id,c.bannerAssetId),null);assert.equal(loadCampaignBanner(a,ar,c.id,c.bannerAssetId,first.id),`data:image/png;base64,${red.base64}`);assert.equal(loadCampaignBanner(a,ar,other.id,c.bannerAssetId,first.id),null)
  const h=listRevisions(a,c.id);applyRevision(a,c.id,{token:h.token,selectedId:first.id,mode:'restore'});assert.equal(listCampaigns(a).find(v=>v.id===c.id)?.bannerAssetId,c.bannerAssetId);await transfer(a,ar,b,br,join(dir,'artwork.jdcbak'));assert.equal(loadCampaignBanner(b,br,c.id,c.bannerAssetId),`data:image/png;base64,${red.base64}`)
}))

it('edits a duplicated feat independently without modifying its original',()=>fixture(a=>{
  const original=saveContent(a,{kind:'feat',name:'Flight of Fancy',description:'Fly you fools'})
  const copy=duplicateContent(a,key(original))
  const edited=saveContent(a,{kind:'feat',name:'Flight of Fancy (Copy)',description:'Updated flight rules'},key(copy))
  assert.equal(edited.id,copy.id);assert.equal(edited.kind,'feat');assert.equal(edited.description,'Updated flight rules')
  assert.equal(listContent(a).find(r=>r.id===original.id)?.description,original.description)
  assert.equal(listRevisions(a,original.id).revisions.length,1);assert.equal(listRevisions(a,copy.id).revisions.length,2)
}))
