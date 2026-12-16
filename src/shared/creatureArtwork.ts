// SPDX-License-Identifier: AGPL-3.0-only
export const artworkRoles=['portrait','token'] as const
export type ArtworkRole=typeof artworkRoles[number]
export const artworkIdKey=(role:ArtworkRole)=>role==='portrait'?'artPortraitId':'artTokenId'
export const artworkUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export interface ArtworkReference {reference_id:string;asset_id:string;role:ArtworkRole;visibility:'dm_only'}
export interface ArtworkDraft {originalName:string;mediaType:'image/png';base64:string}
export const maxArtworkBytes=10*1024*1024
export function artworkReferences(fields:Readonly<Record<string,string>>):ArtworkReference[]{
 const refs:ArtworkReference[]=[]
 for(const role of artworkRoles){const id=fields[artworkIdKey(role)];if(!id)continue;if(!artworkUuid.test(id))throw new Error('Invalid creature artwork identity.');refs.push({reference_id:id,asset_id:id,role,visibility:'dm_only'})}
 if(new Set(refs.map(r=>r.asset_id)).size!==refs.length)throw new Error('Portrait and token require separate asset identities.')
 return refs.sort((a,b)=>a.reference_id.localeCompare(b.reference_id))
}
export function tokenSettings(fields:Readonly<Record<string,string>>){
 const size=fields.size==='Large'?2:fields.size==='Huge'?3:fields.size==='Gargantuan'?4:1
 const num=(k:string,fallback:number)=>fields[k]?Number(fields[k]):fallback
 return {width:num('artTokenWidth',size),height:num('artTokenHeight',size),scale:num('artTokenScale',100)/100}
}
/** Square crop in source-pixel coordinates. 0–100 positions pan within available margins. */
export function squareCrop(width:number,height:number,zoom:number,x:number,y:number){
 if(![width,height,zoom,x,y].every(Number.isFinite)||width<1||height<1||zoom<1||zoom>4||x<0||x>100||y<0||y>100)throw new Error('Invalid artwork crop.')
 const side=Math.min(width,height)/zoom
 return {x:(width-side)*x/100,y:(height-side)*y/100,side}
}

/** Reject malformed or oversized PNG headers before invoking a native decoder. */
export function normalizedPngDimensions(bytes:Uint8Array):{width:number;height:number}{
 if(bytes.length<33||bytes.length>maxArtworkBytes||![137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82].every((v,i)=>bytes[i]===v))throw new Error('Invalid normalized PNG header.')
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),width=view.getUint32(16),height=view.getUint32(20)
 if(width<1||height<1||width>2048||height>2048)throw new Error('Normalized artwork must be at most 2048 pixels per side.')
 return {width,height}
}
