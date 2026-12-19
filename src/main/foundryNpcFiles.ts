// SPDX-License-Identifier: AGPL-3.0-only
import { randomUUID, createHash } from 'node:crypto'
import { link, unlink, realpath } from 'node:fs/promises'
import { dirname, join, basename, relative, isAbsolute } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { ZipWriter } from './backup/zipWriter'
import { readBoundedImage, detectBannerType } from './storage/bannerAssets'
import { listContent, parseContentIdentity } from './storage/content'
import { exportFoundryNpc, type FoundryNpcExportOptions, validateFoundryNpcOptions } from '../shared/foundryNpc'
import { foundryProfiles } from '../shared/foundry'
import { artworkIdKey, artworkRoles } from '../shared/creatureArtwork'

/** Only a saved, active creature revision can export its own managed artwork. */
export function resolveFoundryCreature(db:DatabaseSync,raw:unknown){
 const id=parseContentIdentity(raw),record=listContent(db).find(r=>r.id===id.id)
 if(!record||record.revisionId!==id.revisionId||record.status!=='active'||record.kind!=='creature'||!record.mechanics||record.mechanics.fields.abilityTemplate==='Yes')throw new Error('Save or reopen the creature before exporting.')
 return record
}
export async function writeFoundryNpcArchive(db:DatabaseSync,root:string,path:string,identity:unknown,rawOptions:FoundryNpcExportOptions){
 const options=validateFoundryNpcOptions(rawOptions),record=resolveFoundryCreature(db,identity),converted=exportFoundryNpc(record,options.profile,options.provenance)
 if(!path.toLowerCase().endsWith('.zip'))throw new Error('Choose a ZIP filename.')
 const parent=await realpath(dirname(path)),data=await realpath(root),exports=await realpath(join(root,'exports')),target=join(parent,basename(path))
 const inside=(p:string,r:string)=>{const rel=relative(r,p);return !rel||(!rel.startsWith('..')&&!isAbsolute(rel))}
 if(inside(parent,data)&&!inside(parent,exports))throw new Error('Choose the exports folder or a location outside JDCM data.')
 const files:{path:string;bytes:Buffer}[]=[],warnings=[...converted.warnings],credits:string[]=[]
 const fields=record.mechanics!.fields
 for(const role of artworkRoles){
  const id=fields[artworkIdKey(role)]
  if(!id||!options[role])continue
  const row=db.prepare(`SELECT b.sha256,b.media_type,b.byte_count FROM revision_assets ra JOIN assets a ON a.asset_id=ra.asset_id JOIN asset_blobs b ON b.sha256=a.blob_sha256 WHERE ra.revision_id=? AND ra.asset_id=? AND ra.role=?`).get(record.revisionId,id,role)
  if(!row)throw new Error('Creature '+role+' reference is missing. Restore the artwork or exclude it from export.')
  const hash=String(row.sha256)
  if(!/^[0-9a-f]{64}$/.test(hash))throw new Error('Invalid artwork hash.')
  const bytes=readBoundedImage(join(root,'assets','blobs',hash.slice(0,2),hash))
  if(bytes.length!==row.byte_count||createHash('sha256').update(bytes).digest('hex')!==hash||detectBannerType(bytes)!==row.media_type)throw new Error('Creature '+role+' failed artwork integrity verification.')
  const assetPath='jdcm-assets/'+id+(row.media_type==='image/png'?'.png':'.jpg')
  files.push({path:assetPath,bytes})
  if(role==='portrait')converted.actor.img=assetPath
  else converted.actor.prototypeToken={...converted.actor.prototypeToken,texture:{...(converted.actor.prototypeToken.texture as Record<string,unknown>),src:assetPath}}
  const prefix=role==='portrait'?'artPortrait':'artToken'
  credits.push(role+': '+assetPath,...['Artist','Source','License'].filter(k=>fields[prefix+k]).map(k=>k+': '+fields[prefix+k]))
 }
 const temp=join(parent,'.jdcm-npc-'+randomUUID()+'.tmp');let created=false
 try{
  const zip=await ZipWriter.create(temp);created=true
  try{
   await zip.addBytes('actor.json',Buffer.from(JSON.stringify(converted.actor,null,2)+'\n'))
   for(const file of files)await zip.addBytes(file.path,file.bytes)
   await zip.addBytes('README.txt',Buffer.from(['JDCM native NPC Actor export','Target: Foundry '+options.profile+' / D&D5e '+foundryProfiles[options.profile],'Extract this archive. If artwork is included, copy the jdcm-assets folder into your Foundry user data Data directory (or upload the files to matching relative paths using File Picker). Create a disposable NPC Actor, then right-click it and use Import Data to import actor.json. Review the actor before play. This ZIP is not a Foundry module or compendium.','Compatibility warnings:',...warnings,'Artwork attribution:',...credits].join('\n')))
   await zip.finish()
  }finally{await zip.close()}
  await link(temp,target)
  return {path:target,count:1,artworkCount:files.length,warnings}
 }finally{if(created)await unlink(temp).catch(()=>{})}
}
