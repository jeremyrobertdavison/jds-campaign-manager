// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { openStorage } from '../../src/main/storage/database'
import { createCampaign, updateCampaign, listCampaigns, changeCampaignStatus, purgeCampaign } from '../../src/main/storage/campaigns'
import { saveContent, listContent } from '../../src/main/storage/content'
import { storeBanner, loadCampaignBanner } from '../../src/main/storage/bannerAssets'
import { createBackup } from '../../src/main/backup/createBackup'
import { inspectBackup, withInspectedBackup } from '../../src/main/backup/inspectBackup'
import { previewCampaignImport, restoreBackup, previewRestore } from '../../src/main/backup/restoreBackup'
const prefs={theme:'dark',activeCampaignId:null} as const
const draft={originalName:'banner.png',mediaType:'image/png',base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJ1sAAAAASUVORK5CYII='} as const
async function fixture(run:(a:DatabaseSync,ar:string,b:DatabaseSync,br:string,dir:string)=>Promise<void>):Promise<void>{
  const dir=mkdtempSync(join(tmpdir(),'jdcm-campaign-archive-')),ar=join(dir,'a'),br=join(dir,'b')
  const a=await openStorage(ar),b=await openStorage(br)
  try { await run(a.db,ar,b.db,br,dir) } finally { a.db.close();b.db.close();rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100}) }
}
const archive=(db:DatabaseSync,root:string,path:string,id:string)=>createBackup(db,root,path,'0.3.0',prefs,id)
async function merge(db:DatabaseSync,root:string,path:string,name?:string){
  const p=await previewCampaignImport(db,root,path)
  return restoreBackup(db,root,path,p.token,'0.3.0',prefs,false,undefined,'jdccmp',name)
}
it('exports only selected campaign and complete revision and asset closure without residual unrelated bytes',()=>fixture(async(a,ar,b,br,dir)=>{
  const selected=createCampaign(a,{name:'Selected',description:'First'},storeBanner(ar,draft,1,1))
  updateCampaign(a,selected.id,{name:'Selected',description:'Second'},null)
  createCampaign(a,{name:'PRIVATE-OTHER-CAMPAIGN-1234',description:'private'},storeBanner(ar,draft,1,1))
  saveContent(a,{kind:'spell',name:'PRIVATE-OTHER-CONTENT-1234',description:'private'})
  const path=join(ar,'exports','selected.jdccmp'), result=await archive(a,ar,path,selected.id)
  assert.equal(result.recordCount,1);assert.equal(result.revisionCount,2);assert.equal(result.blobCount,1)
  const bytes=readFileSync(path);assert.ok(!bytes.includes(Buffer.from('PRIVATE-OTHER-CAMPAIGN-1234')));assert.ok(!bytes.includes(Buffer.from('PRIVATE-OTHER-CONTENT-1234')))
  await withInspectedBackup(br,path,async(i,db)=>{assert.deepEqual(i.content,[]);assert.equal(i.campaigns[0].id,selected.id);assert.equal(db.prepare('SELECT count(*) AS n FROM assets').get()?.n,1);assert.equal(db.prepare('SELECT count(*) AS n FROM scopes').get()?.n,2)},false,'jdccmp')
  assert.equal(listCampaigns(a).length,2);assert.equal(listContent(a).length,1);assert.equal(listCampaigns(b).length,0)
  await assert.rejects(archive(a,ar,path,selected.id),/already exists/)
}))
it('previews campaign and current banner and merges with safety backup without changing unrelated records',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Selected',description:'First'},storeBanner(ar,draft,1,1));const other=createCampaign(b,{name:'Local',description:''});const content=saveContent(b,{kind:'item',name:'Local item',description:''})
  const path=join(dir,'one.jdccmp');await archive(a,ar,path,c.id)
  const preview=await previewCampaignImport(b,br,path);assert.equal(preview.campaign.description,'First');assert.equal(preview.campaign.id,c.id);assert.equal(preview.bannerDataUrl,`data:image/png;base64,${draft.base64}`);assert.equal(preview.campaigns[0].disposition,'import');assert.equal(listCampaigns(b).length,1)
  const result=await merge(b,br,path);assert.ok(existsSync(result.safetyBackup.path));assert.equal((await inspectBackup(br,result.safetyBackup.path)).recordCount,2)
  assert.equal(loadCampaignBanner(b,br,c.id,c.bannerAssetId),`data:image/png;base64,${draft.base64}`);assert.deepEqual(listContent(b),[content]);assert.ok(listCampaigns(b).some(x=>x.id===other.id))
  assert.equal((await merge(b,br,path)).campaigns[0].disposition,'unchanged');assert.equal(listCampaigns(b).length,2);assert.equal(b.prepare('SELECT count(*) AS n FROM revisions WHERE record_id=?').get(c.id)?.n,1)
}))
it('merges newer descendants, retains newer local heads and flags divergent histories',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Original',description:''});const p1=join(dir,'1.jdccmp');await archive(a,ar,p1,c.id);await merge(b,br,p1)
  updateCampaign(a,c.id,{name:'Newer',description:''});const p2=join(dir,'2.jdccmp');await archive(a,ar,p2,c.id);assert.equal((await merge(b,br,p2)).campaigns[0].disposition,'update');assert.equal((await merge(b,br,p1)).campaigns[0].disposition,'keep-local')
  updateCampaign(b,c.id,{name:'Local fork',description:''});updateCampaign(a,c.id,{name:'Incoming fork',description:''});const p3=join(dir,'3.jdccmp');await archive(a,ar,p3,c.id);assert.equal((await merge(b,br,p3)).campaigns[0].disposition,'conflict');assert.equal(listCampaigns(b)[0].name,'Local fork');assert.equal(listCampaigns(b)[0].hasRevisionConflict,true);assert.equal(b.prepare('SELECT count(*) AS n FROM revisions').get()?.n,4)
}))
it('imports independent active copy with current artwork and fresh identity and revision root',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Original',description:'First'});const updated=updateCampaign(a,c.id,{name:'Original',description:'Current'},storeBanner(ar,draft,1,1));changeCampaignStatus(a,c.id,'archive','active')
  const path=join(dir,'archive.jdccmp');await archive(a,ar,path,c.id);await merge(b,br,path);const copy=await merge(b,br,path,'Independent copy');const saved=copy.library.find(x=>x.name==='Independent copy')!
  assert.ok(saved);assert.notEqual(saved.id,c.id);assert.notEqual(saved.scopeId,c.scopeId);assert.equal(saved.status,'active');assert.equal(saved.description,'Current');assert.equal(saved.bannerAssetId,updated.bannerAssetId);assert.equal(b.prepare('SELECT count(*) AS n FROM revisions WHERE record_id=?').get(saved.id)?.n,1);assert.equal(listCampaigns(b).find(x=>x.id===c.id)?.status,'archived')
  updateCampaign(b,saved.id,{name:'Edited copy',description:''});assert.equal(listCampaigns(b).find(x=>x.id===c.id)?.name,'Original')
  await merge(b,br,path,'Another copy');assert.equal(listCampaigns(b).length,3)
}))
it('rejects wrong archive kinds, corrupted archives and stale previews before any merge',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Original',description:''});const path=join(dir,'one.jdccmp'), full=join(dir,'full.jdcbak');await archive(a,ar,path,c.id);await createBackup(a,ar,full,'0.3.0',prefs)
  await assert.rejects(previewRestore(b,br,path),/jdcbak/);await assert.rejects(previewCampaignImport(b,br,full),/jdccmp/)
  const renamed=join(dir,'renamed.jdccmp');writeFileSync(renamed,readFileSync(full));await assert.rejects(previewCampaignImport(b,br,renamed),/format/)
  const bad=join(dir,'bad.jdccmp');writeFileSync(bad,Buffer.from('invalid'));await assert.rejects(previewCampaignImport(b,br,bad))
  const p=await previewCampaignImport(b,br,path);createCampaign(b,{name:'Local changed',description:''});await assert.rejects(restoreBackup(b,br,path,p.token,'0.3.0',prefs,false,undefined,'jdccmp'),/changed/);assert.equal(listCampaigns(b).length,1)
}))
it('restores purged campaigns and persists import after reopening',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Original',description:''},storeBanner(ar,draft,1,1));const path=join(dir,'one.jdccmp');await archive(a,ar,path,c.id);changeCampaignStatus(a,c.id,'delete','active');purgeCampaign(a,ar,c.id,'DELETE');assert.equal(listCampaigns(a).length,0);await merge(a,ar,path);assert.equal(listCampaigns(a)[0].id,c.id)
  const reopened=new DatabaseSync(join(ar,'database','jdcm.sqlite'),{readOnly:true});try{assert.equal(listCampaigns(reopened)[0].id,c.id);assert.ok(loadCampaignBanner(reopened,ar,c.id,c.bannerAssetId))}finally{reopened.close()};assert.equal(listCampaigns(b).length,0)
}))
it('rejects unsupported campaign scoped records instead of exporting an incomplete adventure',()=>fixture(async(a,ar,_b,_br,dir)=>{
  const c=createCampaign(a,{name:'Original',description:''});a.prepare('INSERT INTO records VALUES (?,?,?,?)').run('00000000-0000-4000-8000-000000000099','npc',c.scopeId,new Date().toISOString());const path=join(dir,'one.jdccmp');await assert.rejects(archive(a,ar,path,c.id),/not yet supported/);assert.equal(existsSync(path),false)
}))
it('rolls back campaign import after forced database failure and leaves safety archive intact',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Original',description:''},storeBanner(ar,draft,1,1));const path=join(dir,'one.jdccmp');await archive(a,ar,path,c.id);const preview=await previewCampaignImport(b,br,path);let safety='';b.exec("CREATE TEMP TRIGGER fail_archive BEFORE INSERT ON record_index BEGIN SELECT RAISE(ABORT,'forced archive failure'); END")
  await assert.rejects(restoreBackup(b,br,path,preview.token,'0.3.0',prefs,false,result=>{safety=result.path},'jdccmp'),/forced archive failure/);assert.ok(existsSync(safety));assert.equal(listCampaigns(b).length,0);const blob=String(a.prepare('SELECT sha256 FROM asset_blobs').get()?.sha256);assert.equal(existsSync(join(br,'assets','blobs',blob.slice(0,2),blob)),false)
}))

it('rejects a damaged campaign payload even when its filename and ZIP directory remain intact',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Payload',description:'Private payload'});const path=join(dir,'one.jdccmp');await archive(a,ar,path,c.id)
  const bytes=readFileSync(path), offset=bytes.indexOf(Buffer.from('Private payload'));assert.ok(offset>0);bytes[offset]^=1;writeFileSync(path,bytes)
  await assert.rejects(previewCampaignImport(b,br,path),/CRC|SHA-256/);assert.equal(listCampaigns(b).length,0)
}))
it('does not import anything if the mandatory safety backup cannot be created',()=>fixture(async(a,ar,b,br,dir)=>{
  const c=createCampaign(a,{name:'Incoming',description:''});const path=join(dir,'one.jdccmp');await archive(a,ar,path,c.id);const p=await previewCampaignImport(b,br,path)
  renameSync(join(br,'backups'),join(br,'backups-offline'))
  await assert.rejects(restoreBackup(b,br,path,p.token,'0.3.0',prefs,false,undefined,'jdccmp'));assert.equal(listCampaigns(b).length,0)
}))
