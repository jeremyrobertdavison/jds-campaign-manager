// SPDX-License-Identifier: AGPL-3.0-only
import { nativeImage } from 'electron'
import type { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { artworkRoles, artworkIdKey, artworkUuid, normalizedPngDimensions } from '../shared/creatureArtwork'
import { validateContent, saveContent } from './storage/content'
import { decodeBannerDraft, detectBannerType, readBoundedImage, storeBanner, type ManagedBanner } from './storage/bannerAssets'

/** Only normalized raster PNG data crosses IPC. No caller-supplied paths or URLs. */
export function saveCreatureArtwork(db:DatabaseSync,root:string,raw:unknown,existing:unknown,changes:unknown){
 const input=validateContent(raw)
 if(input.kind!=='creature'||!input.mechanics||!changes||typeof changes!=='object'||Array.isArray(changes)||Object.keys(changes).some(k=>!artworkRoles.some(r=>r===k)))throw new Error('Invalid creature artwork changes.')
 const fields={...input.mechanics.fields},assets:ManagedBanner[]=[]
 for(const role of artworkRoles){
  const draft=(changes as Record<string,unknown>)[role]
  if(draft===undefined)continue
  const {bytes,draft:validated}=decodeBannerDraft(draft)
  if(validated.mediaType!=='image/png')throw new Error('Creature artwork must be normalized to PNG.')
  const expected=normalizedPngDimensions(bytes)
  const img=nativeImage.createFromBuffer(bytes)
  if(img.isEmpty())throw new Error('Invalid artwork image.')
  const {width,height}=img.getSize()
  if(width!==expected.width||height!==expected.height)throw new Error('Normalized artwork must be at most 2048 pixels per side.')
  const asset=storeBanner(root,validated,width,height)
  fields[artworkIdKey(role)]=asset.assetId;assets.push(asset)
 }
 return saveContent(db,{...input,mechanics:{...input.mechanics,fields}},existing,assets)
}
/** Read only images already referenced by a creature revision, including historical copies. */
export function loadCreatureArtwork(db:DatabaseSync,root:string,id:unknown):string|null{
 if(typeof id!=='string'||!artworkUuid.test(id))throw new Error('Invalid artwork identity.')
 const row=db.prepare(`SELECT b.sha256,b.media_type,b.byte_count FROM assets a JOIN asset_blobs b ON b.sha256=a.blob_sha256
 WHERE a.asset_id=? AND EXISTS(SELECT 1 FROM revision_assets ra JOIN revisions v ON v.revision_id=ra.revision_id JOIN records r ON r.record_id=v.record_id WHERE ra.asset_id=a.asset_id AND r.type_key='creature' AND ra.role IN ('portrait','token'))`).get(id)
 if(!row)return null
 try{
  const hash=String(row.sha256)
  if(!/^[0-9a-f]{64}$/.test(hash))return null
  const bytes=readBoundedImage(join(root,'assets','blobs',hash.slice(0,2),hash))
  if(bytes.length!==row.byte_count||createHash('sha256').update(bytes).digest('hex')!==hash||detectBannerType(bytes)!==row.media_type)return null
  return `data:${row.media_type};base64,${bytes.toString('base64')}`
 }catch{return null}
}
