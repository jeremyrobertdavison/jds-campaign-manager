// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {it} from 'vitest'
import {openStorage,migrate,migrations} from '../../src/main/storage/database'
import {saveContent,listContent} from '../../src/main/storage/content'
import {createCampaign,listCampaigns} from '../../src/main/storage/campaigns'
import {exportContentPackage} from '../../src/main/backup/contentPackage'
import {previewPackageImport,restoreBackup,previewRestore} from '../../src/main/backup/restoreBackup'
import {createBackup} from '../../src/main/backup/createBackup'
import {listAuthoredPackages} from '../../src/main/storage/packages'
const prefs={theme:'dark' as const,activeCampaignId:null}
const metadata={name:'Treasures',author:'Test author',version:'1.0.0',description:'Test package',license:'CC BY 4.0'}
const draft=(db:DatabaseSync,name:string)=>saveContent(db,{kind:'item',name,description:'Original'})
async function fixture(run:(a:DatabaseSync,ar:string,b:DatabaseSync,br:string,dir:string)=>Promise<void>):Promise<void>{
 const dir=mkdtempSync(join(tmpdir(),'jdcm-pack-')),ar=join(dir,'a'),br=join(dir,'b');const a=await openStorage(ar),b=await openStorage(br)
 try{await run(a.db,ar,b.db,br,dir)}finally{a.db.close();b.db.close();rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})}
}
const exportPack=(db:DatabaseSync,root:string,path:string,ids:string[],m:unknown=metadata)=>exportContentPackage(db,root,path,'0.3.0',m,ids)
async function merge(db:DatabaseSync,root:string,path:string,ids?:string[]){const p=await previewPackageImport(db,root,path);return restoreBackup(db,root,path,p.token,'0.3.0',prefs,false,undefined,'jdcpak',undefined,ids??p.content.map(r=>r.id))}
it('exports only selected records and revisions from a fresh snapshot',()=>fixture(async(a,ar,b,br,dir)=>{
 const x=draft(a,'Included'),y=draft(a,'PRIVATE-UNSELECTED-RECORD');createCampaign(a,{name:'PRIVATE-UNRELATED-CAMPAIGN',description:''});saveContent(a,{kind:x.kind,name:x.name,description:'Updated'},{id:x.id,revisionId:x.revisionId});const path=join(dir,'one.jdcpak');const r=await exportPack(a,ar,path,[x.id]);assert.equal(r.recordCount,1);assert.equal(r.revisionCount,2);const p=await previewPackageImport(b,br,path);assert.deepEqual(p.content.map(c=>c.id),[x.id]);assert.equal(p.metadata.author,metadata.author);assert.equal(p.inspection.campaigns.length,0);assert.equal(readFileSync(path).includes(Buffer.from(y.name)),false);assert.equal(readFileSync(path).includes(Buffer.from('PRIVATE-UNRELATED-CAMPAIGN')),false)
}))
it('imports selected records, preserves unrelated content, safety backup and author metadata',()=>fixture(async(a,ar,b,br,dir)=>{
 const x=draft(a,'A'),y=draft(a,'B'),local=draft(b,'Local');createCampaign(b,{name:'Local campaign',description:''});const path=join(dir,'one.jdcpak'),r=await exportPack(a,ar,path,[x.id,y.id]);const result=await merge(b,br,path,[y.id]);assert.ok(existsSync(result.safetyBackup.path));assert.deepEqual(listContent(b).map(c=>c.id).sort(),[y.id,local.id].sort());assert.deepEqual(listContent(b).find(c=>c.id===y.id)?.packages,[r.metadata]);assert.equal(listCampaigns(b).length,1);assert.equal(listAuthoredPackages(b).length,0)
}))
it('reuses an authored identity across package versions and imports descendant updates without duplicates',()=>fixture(async(a,ar,b,br,dir)=>{
 const x=draft(a,'A'),p1=join(dir,'1.jdcpak'),p2=join(dir,'2.jdcpak');const r=await exportPack(a,ar,p1,[x.id]);await merge(b,br,p1);saveContent(a,{kind:x.kind,name:'Updated',description:''},{id:x.id,revisionId:x.revisionId});const newer=await exportPack(a,ar,p2,[x.id],{...metadata,id:r.metadata.id,version:'2.0.0'});assert.equal(newer.metadata.id,r.metadata.id);assert.equal((await merge(b,br,p2)).content[0].disposition,'update');assert.equal((await merge(b,br,p2)).content[0].disposition,'unchanged');assert.equal((await merge(b,br,p1)).content[0].disposition,'keep-local');assert.equal(listContent(b).length,1);assert.equal(listContent(b)[0].packages?.length,2)
}))
it('preserves divergent revisions and local head',()=>fixture(async(a,ar,b,br,dir)=>{
 const x=draft(a,'A'),p1=join(dir,'1.jdcpak'),p2=join(dir,'2.jdcpak');const r=await exportPack(a,ar,p1,[x.id]);await merge(b,br,p1);saveContent(a,{kind:x.kind,name:'Remote',description:''},{id:x.id,revisionId:x.revisionId});saveContent(b,{kind:x.kind,name:'Local',description:''},{id:x.id,revisionId:x.revisionId});await exportPack(a,ar,p2,[x.id],{...metadata,id:r.metadata.id,version:'2.0.0'});assert.equal((await merge(b,br,p2)).content[0].disposition,'conflict');assert.equal(listContent(b)[0].name,'Local');assert.equal(listContent(b)[0].hasRevisionConflict,true)
}))
it('rejects corrupted, wrong-kind and stale previews',()=>fixture(async(a,ar,b,br,dir)=>{
 const x=draft(a,'A'),path=join(dir,'one.jdcpak');await exportPack(a,ar,path,[x.id]);const p=await previewPackageImport(b,br,path);draft(b,'Local changed');await assert.rejects(restoreBackup(b,br,path,p.token,'0.3.0',prefs,false,undefined,'jdcpak',undefined,[x.id]),/changed/);const bad=join(dir,'bad.jdcpak');writeFileSync(bad,'bad');await assert.rejects(previewPackageImport(b,br,bad));await assert.rejects(previewRestore(b,br,path),/jdcbak/)
}))
it('rejects empty, duplicate and unknown selections and leaves no provenance after failed export',()=>fixture(async(a,ar,_b,_br,dir)=>{
 const x=draft(a,'A'),path=join(dir,'one.jdcpak');for(const ids of [[],[x.id,x.id],['bad']])await assert.rejects(exportPack(a,ar,path,ids));writeFileSync(path,'existing');await assert.rejects(exportPack(a,ar,path,[x.id]),/exists/);assert.equal(listAuthoredPackages(a).length,0);assert.equal(readFileSync(path,'utf8'),'existing')
}))
it('rejects changed metadata under the same package version',()=>fixture(async(a,ar,_b,_br,dir)=>{
 const x=draft(a,'A'),r=await exportPack(a,ar,join(dir,'one.jdcpak'),[x.id]);await assert.rejects(exportPack(a,ar,join(dir,'two.jdcpak'),[x.id],{...metadata,id:r.metadata.id,author:'Changed'}),/version metadata changed/)
}))
it('retains provenance in complete backups and after reopening',()=>fixture(async(a,ar,b,br,dir)=>{
 const x=draft(a,'A'),r=await exportPack(a,ar,join(dir,'one.jdcpak'),[x.id]);const path=join(dir,'full.jdcbak');await createBackup(a,ar,path,'0.3.0',prefs);const p=await previewRestore(b,br,path);await restoreBackup(b,br,path,p.token,'0.3.0',prefs,false);const reopened=new DatabaseSync(join(br,'database','jdcm.sqlite'),{readOnly:true});try{assert.deepEqual(listContent(reopened)[0].packages,[r.metadata])}finally{reopened.close()}
}))
it('rolls back selected content and provenance if import fails',()=>fixture(async(a,ar,b,br,dir)=>{
 const x=draft(a,'A'),path=join(dir,'one.jdcpak');await exportPack(a,ar,path,[x.id]);b.exec("CREATE TEMP TRIGGER fail_pkg BEFORE INSERT ON package_membership BEGIN SELECT RAISE(ABORT,'forced package failure'); END");await assert.rejects(merge(b,br,path),/forced package failure/);assert.equal(listContent(b).length,0);assert.equal(b.prepare('SELECT count(*) n FROM package_membership').get()?.n,0);assert.ok(readdirSync(join(br,'backups')).some(s=>s.endsWith('.jdcbak')))
}))
it('migrates a schema 3 backup without modifying the archive',()=>fixture(async(_a,ar,b,br,dir)=>{
 // Produce a genuine old database and archive using the still-compatible snapshot writer.
 const old=new DatabaseSync(':memory:');try{old.exec('PRAGMA foreign_keys=ON');await migrate(old,join(ar,'backups'),migrations.slice(0,3));createCampaign(old,{name:'Old campaign',description:''});const path=join(dir,'old.jdcbak');await createBackup(old,ar,path,'0.2.0',prefs);const bytes=readFileSync(path);const p=await previewRestore(b,br,path);assert.equal(p.inspection.schemaVersion,3);await restoreBackup(b,br,path,p.token,'0.3.0',prefs,false);assert.equal(listCampaigns(b)[0].name,'Old campaign');assert.deepEqual(readFileSync(path),bytes)}finally{old.close()}
}))
