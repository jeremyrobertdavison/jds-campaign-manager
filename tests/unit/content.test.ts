// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it } from 'vitest'
import { openStorage } from '../../src/main/storage/database'
import { listContent, saveContent } from '../../src/main/storage/content'
import { createCampaign, listCampaigns } from '../../src/main/storage/campaigns'
import { filterContent, contentKinds } from '../../src/shared/content'
import { createBackup } from '../../src/main/backup/createBackup'
import { inspectBackup } from '../../src/main/backup/inspectBackup'
import { previewRestore, restoreBackup } from '../../src/main/backup/restoreBackup'
import type { DatabaseSync } from 'node:sqlite'
const prefs={theme:'dark',activeCampaignId:null} as const
const draft={kind:'spell',name:'Moonlight',description:'A silver glow.'} as const
async function fixture(run:(a:DatabaseSync,ar:string,b:DatabaseSync,br:string,dir:string)=>Promise<void>|void):Promise<void>{
  const dir=mkdtempSync(join(tmpdir(),'jdcm-content-')), ar=join(dir,'a'),br=join(dir,'b')
  const a=await openStorage(ar),b=await openStorage(br)
  try{await run(a.db,ar,b.db,br,dir)}finally{a.db.close();b.db.close();rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})}
}
const edit=(r:{id:string;revisionId:string})=>({id:r.id,revisionId:r.revisionId})
it('creates reusable records of all supported categories without campaign scope',()=>fixture(a=>{
  const c=createCampaign(a,{name:'A',description:''})
  for(const kind of contentKinds) saveContent(a,{...draft,kind})
  assert.equal(listContent(a).length,contentKinds.length);assert.deepEqual(listCampaigns(a),[c]);assert.equal(a.prepare('SELECT count(*) AS n FROM scopes').get()?.n,2)
}))
it('edits content with immutable history, rejects stale edits and skips unchanged saves',()=>fixture(a=>{
  const r=saveContent(a,draft), changed=saveContent(a,{...draft,name:'New name'},edit(r))
  assert.equal(changed.id,r.id);assert.notEqual(changed.revisionId,r.revisionId)
  assert.deepEqual(saveContent(a,{...draft,name:'New name'},edit(changed)),changed)
  assert.throws(()=>saveContent(a,draft,edit(r)),/changed/);assert.equal(a.prepare('SELECT count(*) AS n FROM revisions').get()?.n,2)
}))
it('rejects unsupported input, category change and campaign IDs',()=>fixture(a=>{
  const r=saveContent(a,draft), c=createCampaign(a,{name:'A',description:''})
  assert.throws(()=>saveContent(a,{...draft,kind:'campaign'}));assert.throws(()=>saveContent(a,{...draft,name:'   '}));assert.throws(()=>saveContent(a,{...draft,kind:'item'},edit(r)));assert.throws(()=>saveContent(a,draft,{id:c.id,revisionId:r.revisionId}));assert.equal(listContent(a).length,1)
}))
it('searches name and description and filters categories',()=>fixture(a=>{
  const r=saveContent(a,draft);saveContent(a,{kind:'item',name:'Silver key',description:'Metal'})
  assert.equal(filterContent(listContent(a),'all','SILVER').length,2);assert.deepEqual(filterContent(listContent(a),'spell','silver'),[r]);assert.equal(filterContent(listContent(a),'feat','').length,0)
}))
it('restores content and campaign records additively, without duplication',()=>fixture(async(a,ar,b,br,dir)=>{
  const r=saveContent(a,draft), c=createCampaign(a,{name:'A',description:''}), unrelated=saveContent(b,{...draft,name:'Local'})
  const path=join(dir,'one.jdcbak');await createBackup(a,ar,path,'0.3.0',prefs)
  const inspection=await inspectBackup(br,path);assert.deepEqual(inspection.content,[{id:r.id,name:r.name,kind:r.kind}]);assert.equal(inspection.recordCount,2)
  for(let i=0;i<2;i++){const p=await previewRestore(b,br,path);assert.equal(p.content[0].disposition,i?'unchanged':'import');await restoreBackup(b,br,path,p.token,'0.3.0',prefs,false)}
  assert.equal(listContent(b).length,2);assert.ok(listContent(b).some(x=>x.id===unrelated.id));assert.equal(listCampaigns(b)[0].id,c.id)
}))
it('updates descendant content and retains divergent histories across restores',()=>fixture(async(a,ar,b,br,dir)=>{
  const r=saveContent(a,draft)
  async function transfer(n:number){const path=join(dir,`${n}.jdcbak`);await createBackup(a,ar,path,'0.3.0',prefs);const p=await previewRestore(b,br,path);await restoreBackup(b,br,path,p.token,'0.3.0',prefs,false);return p.content[0]}
  await transfer(1);const updated=saveContent(a,{...draft,name:'Updated'},edit(r));assert.equal((await transfer(2)).disposition,'update')
  const local=saveContent(b,{...draft,name:'Local fork'},edit(updated));saveContent(a,{...draft,name:'Incoming fork'},edit(updated));assert.equal((await transfer(3)).disposition,'conflict');assert.equal(listContent(b)[0].revisionId,local.revisionId);assert.equal(listContent(b)[0].hasRevisionConflict,true);assert.equal(b.prepare('SELECT count(*) AS n FROM revisions').get()?.n,4)
}))
it('rolls back content edits after a forced index update failure',()=>fixture(a=>{
  const r=saveContent(a,draft);a.exec("CREATE TRIGGER fail_content_update BEFORE UPDATE ON record_index BEGIN SELECT RAISE(ABORT,'forced failure'); END;")
  assert.throws(()=>saveContent(a,{...draft,name:'Failed'},edit(r)),/forced failure/);assert.deepEqual(listContent(a),[r]);assert.equal(a.prepare('SELECT count(*) AS n FROM revisions').get()?.n,1)
}))
