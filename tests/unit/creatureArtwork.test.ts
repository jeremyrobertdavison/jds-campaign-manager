// SPDX-License-Identifier: AGPL-3.0-only
import { it, expect } from 'vitest'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openStorage } from '../../src/main/storage/database'
import { storeBanner } from '../../src/main/storage/bannerAssets'
import { saveContent, listContent, duplicateContent } from '../../src/main/storage/content'
import { administerContent } from '../../src/main/storage/contentAdmin'
import { applyRevision, listRevisions } from '../../src/main/storage/revisions'
import { createContentSnapshot } from '../../src/main/backup/campaignSnapshot'
import { createBackup } from '../../src/main/backup/createBackup'
import { exportContentPackage } from '../../src/main/backup/contentPackage'
import { previewRestore, previewPackageImport, restoreBackup } from '../../src/main/backup/restoreBackup'
import { artworkReferences, squareCrop, tokenSettings, normalizedPngDimensions } from '../../src/shared/creatureArtwork'
import { validateMechanics } from '../../src/shared/mechanics'
import { newCreatureDraft } from '../../src/shared/creatureWorkspace'
const png={originalName:'pixel.png',mediaType:'image/png' as const,base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jS8sAAAAASUVORK5CYII='}
const prefs={theme:'dark' as const,activeCampaignId:null}
const identity=(r:{id:string;revisionId:string})=>({id:r.id,revisionId:r.revisionId})
it('validates artwork IDs and token dimensions and computes square crops',()=>{
 expect(tokenSettings({size:'Huge'})).toEqual({width:3,height:3,scale:1})
 expect(squareCrop(800,400,2,100,0)).toEqual({x:600,y:0,side:200})
 expect(()=>squareCrop(800,400,0,0,0)).toThrow()
 expect(()=>artworkReferences({artPortraitId:'../x'})).toThrow()
 expect(()=>validateMechanics('creature',{fields:{artTokenWidth:'21'}})).toThrow()
})
it('preserves shared artwork, history, and selected package closure during purge',async()=>{
 const root=mkdtempSync(join(tmpdir(),'jdcm-art-'));const {db}=await openStorage(root)
 try{
  const p=storeBanner(root,png,1,1),t=storeBanner(root,png,1,1),d=newCreatureDraft()
  d.mechanics.fields={artPortraitId:p.assetId,artTokenId:t.assetId,artPortraitArtist:'Artist'}
  const first=saveContent(db,d,undefined,[p,t]),copy=duplicateContent(db,identity(first))
  expect(db.prepare('SELECT count(*) AS n FROM asset_blobs').get()?.n).toBe(1)
  expect(db.prepare('SELECT count(*) AS n FROM revision_assets').get()?.n).toBe(4)
  const removed=saveContent(db,{...d,mechanics:{...d.mechanics,fields:{}}},identity(first))
  const h=listRevisions(db,first.id)
  applyRevision(db,first.id,{token:h.token,selectedId:first.revisionId,mode:'restore'})
  const restored=listContent(db).find(r=>r.id===first.id)!
  expect(restored.mechanics?.fields.artPortraitId).toBe(p.assetId)
  expect(restored.revisionId).not.toBe(removed.revisionId)
  const snapshot=createContentSnapshot(db,[first.id,copy.id])
  try{expect(snapshot.prepare('SELECT count(*) AS n FROM assets').get()?.n).toBe(2);expect(snapshot.prepare('PRAGMA foreign_key_check').all()).toEqual([])}finally{snapshot.close()}
  const del=administerContent(db,[identity(restored)],'delete').find(r=>r.id===first.id)!
  administerContent(db,[identity(del)],'purge','DELETE',root)
  const path=join(root,'assets','blobs',p.sha256.slice(0,2),p.sha256)
  expect(existsSync(path)).toBe(true)
  const last=administerContent(db,[identity(copy)],'delete').find(r=>r.id===copy.id)!
  administerContent(db,[identity(last)],'purge','DELETE',root)
  expect(existsSync(path)).toBe(false)
  expect(db.prepare('SELECT count(*) AS n FROM assets').get()?.n).toBe(0)
 }finally{db.close();rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:100})}
})
it('round trips creature artwork through backup and selected content package',async()=>{
 const root=mkdtempSync(join(tmpdir(),'jdcm-art-src-')),dest=mkdtempSync(join(tmpdir(),'jdcm-art-dst-'))
 const {db}=await openStorage(root),{db:target}=await openStorage(dest)
 try{
  const p=storeBanner(root,png,1,1),t=storeBanner(root,png,1,1),d=newCreatureDraft()
  d.mechanics.fields={artPortraitId:p.assetId,artTokenId:t.assetId,artTokenWidth:'2',artPortraitLicense:'CC0'}
  const saved=saveContent(db,d,undefined,[p,t])
  const backup=join(root,'backups','art.jdcbak')
  await createBackup(db,root,backup,'0.5.0',prefs)
  const preview=await previewRestore(target,dest,backup)
  await restoreBackup(target,dest,backup,preview.token,'0.5.0',prefs,false)
  expect(listContent(target).find(r=>r.id===saved.id)?.mechanics).toEqual(saved.mechanics)
  expect(existsSync(join(dest,'assets','blobs',p.sha256.slice(0,2),p.sha256))).toBe(true)
  const pack=join(root,'exports','art.jdcpak')
  await exportContentPackage(db,root,pack,'0.5.0',{name:'Art',author:'Test',version:'1',description:'',license:'CC0'},[saved.id])
  const packagePreview=await previewPackageImport(target,dest,pack)
  await restoreBackup(target,dest,pack,packagePreview.token,'0.5.0',prefs,false,undefined,'jdcpak',undefined,[saved.id])
  expect(listContent(target).find(r=>r.id===saved.id)?.packages?.length).toBe(1)
  expect(target.prepare('PRAGMA foreign_key_check').all()).toEqual([])
 }finally{db.close();target.close();for(const p of [root,dest])rmSync(p,{recursive:true,force:true,maxRetries:5,retryDelay:100})}
},30000)

it('rejects oversized PNG dimensions before decoding',()=>{
 const bytes=Buffer.from(png.base64,'base64');expect(normalizedPngDimensions(bytes)).toEqual({width:1,height:1})
 const oversized=Buffer.from(bytes);oversized.writeUInt32BE(50000,16);expect(()=>normalizedPngDimensions(oversized)).toThrow()
 expect(()=>normalizedPngDimensions(bytes.subarray(0,20))).toThrow()
})
