// SPDX-License-Identifier: AGPL-3.0-only
import { randomUUID } from 'node:crypto'
import { open, link, unlink, realpath } from 'node:fs/promises'
import { dirname, join, basename, relative, isAbsolute } from 'node:path'
import { ZipWriter } from './backup/zipWriter'
import { importFoundry, exportFoundry, type FoundryPreview, type FoundryProfile } from '../shared/foundry'
import type { WorkspaceEntry } from '../shared/srd/workspaces'
import { validateContent } from './storage/content'
export async function readFoundryFile(path:string):Promise<FoundryPreview>{
 const file=await open(path,'r');try{const stat=await file.stat();if(!stat.isFile()||stat.size>2*1024*1024)throw new Error('Choose an Item JSON file no larger than 2 MiB.');const bytes=Buffer.alloc(stat.size);let offset=0;while(offset<bytes.length){const {bytesRead}=await file.read(bytes,offset,bytes.length-offset,null);if(!bytesRead)throw new Error('File changed while reading.');offset+=bytesRead}if((await file.read(Buffer.alloc(1),0,1,null)).bytesRead)throw new Error('File changed while reading.');const preview=importFoundry(JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,'')));return {...preview,input:validateContent(preview.input)}}finally{await file.close()}
}
export async function writeFoundryFiles(path:string,root:string,entries:WorkspaceEntry[],profile:FoundryProfile,provenance:boolean):Promise<number>{
 if(!entries.length||entries.length>500)throw new Error('Select 1–500 records.')
 const parent=await realpath(dirname(path)),target=join(parent,basename(path)),data=await realpath(root),exports=await realpath(join(root,'exports'));const inside=(p:string,r:string)=>{const rel=relative(r,p);return !rel||(!rel.startsWith('..')&&!isAbsolute(rel))};if(inside(parent,data)&&!inside(parent,exports))throw new Error('Choose the exports folder or a location outside JDCM data.')
 const converted=entries.map(e=>exportFoundry(e,profile,provenance)),temp=join(parent,`.jdcm-foundry-${randomUUID()}.tmp`);let created=false
 try{if(converted.length===1){const handle=await open(temp,'wx',0o600);created=true;try{await handle.writeFile(JSON.stringify(converted[0].item,null,2)+'\n');await handle.sync()}finally{await handle.close()}}else{const zip=await ZipWriter.create(temp);created=true;try{for(let i=0;i<converted.length;i++){const item=converted[i].item;const name=item.name.replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,80)||'item';await zip.addBytes(`${String(i+1).padStart(4,'0')}-${name}.json`,Buffer.from(JSON.stringify(item,null,2)+'\n'))}await zip.addBytes('README.txt',Buffer.from(`JDCM Foundry Item export. Extract the ZIP and import each JSON into Foundry.\nTarget: Foundry ${profile}.\n${[...new Set(converted.flatMap(c=>c.warnings))].join('\n')}`));await zip.finish()}finally{await zip.close()}}await link(temp,target);return converted.length}finally{if(created)await unlink(temp).catch(()=>{})}
}
