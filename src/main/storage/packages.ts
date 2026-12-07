// SPDX-License-Identifier: AGPL-3.0-only
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { canonical } from './campaigns'
import { listContent } from './content'
import type { PackageMetadata } from '../../shared/packages'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function obj(raw:unknown):Record<string,unknown>{if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Invalid package metadata.');return raw as Record<string,unknown>}
function text(raw:unknown,max:number,required=false):string {if(typeof raw!=='string'||raw.length>max||(required&&!raw.trim()))throw new Error('Invalid package metadata field.');return raw.trim()}
export function validateMetadata(raw:unknown):PackageMetadata {
  const r=obj(raw)
  if(typeof r.id!=='string'||!uuid.test(r.id)||typeof r.publisherInstallationId!=='string'||!uuid.test(r.publisherInstallationId))throw new Error('Invalid package identity.')
  const metadata={id:r.id,name:text(r.name,120,true),author:text(r.author,120,true),version:text(r.version,64,true),description:text(r.description,10000),license:text(r.license,2000),publisherInstallationId:r.publisherInstallationId}
  if(canonical(metadata)!==canonical(raw))throw new Error('Invalid package metadata fields.')
  return metadata
}
export function validateSelection(db:DatabaseSync,raw:unknown):string[]{
  if(!Array.isArray(raw)||!raw.length||raw.length>10000||raw.some(id=>typeof id!=='string')||new Set(raw).size!==raw.length)throw new Error('Select at least one valid content record.')
  const ids=new Set(listContent(db).map(r=>r.id)); if(raw.some(id=>!ids.has(id)))throw new Error('Selected content is unavailable.')
  return [...raw]
}
export function packageMetadata(db:DatabaseSync,raw:unknown):PackageMetadata {
  const r=obj(raw),publisherInstallationId=String(db.prepare('SELECT installation_id FROM installation WHERE singleton=1').get()?.installation_id)
  if(Object.keys(r).some(k=>!['id','name','author','version','description','license'].includes(k)))throw new Error('Invalid package details.')
  if(r.id!==undefined&&!listAuthoredPackages(db).some(p=>p.id===r.id))throw new Error('Choose a package authored on this installation.')
  const metadata=validateMetadata({id:r.id??randomUUID(),name:text(r.name,120,true),author:text(r.author,120,true),version:text(r.version,64,true),description:text(r.description,10000),license:text(r.license,2000),publisherInstallationId})
  for(const row of db.prepare('SELECT metadata_json FROM package_membership WHERE package_id=? AND package_version=?').all(metadata.id,metadata.version))if(row.metadata_json!==canonical(metadata))throw new Error('Package version metadata changed. Choose a new version.')
  return metadata
}
export function listAuthoredPackages(db:DatabaseSync):PackageMetadata[]{
  const origin=db.prepare('SELECT installation_id FROM installation WHERE singleton=1').get()?.installation_id
  return db.prepare('SELECT DISTINCT metadata_json FROM package_membership ORDER BY package_id,package_version').all().map(r=>validateMetadata(JSON.parse(String(r.metadata_json)))).filter(m=>m.publisherInstallationId===origin)
}
export function validateMembership(db:DatabaseSync):void {
  const known=new Map<string,string>(), publishers=new Map<string,string>(), ids=new Set(listContent(db).map(r=>r.id))
  for(const r of db.prepare('SELECT * FROM package_membership').all()){
    const m=validateMetadata(JSON.parse(String(r.metadata_json))), k=JSON.stringify([m.id,m.version]), encoded=canonical(m)
    if(!ids.has(String(r.record_id))||m.id!==r.package_id||m.version!==r.package_version||r.metadata_json!==encoded||(known.has(k)&&known.get(k)!==encoded)||(publishers.has(m.id)&&publishers.get(m.id)!==m.publisherInstallationId))throw new Error('Invalid or conflicting package provenance.')
    known.set(k,encoded);publishers.set(m.id,m.publisherInstallationId)
  }
}
export function registerMembership(db:DatabaseSync,m:PackageMetadata,ids:string[]):void {
  const stmt=db.prepare('INSERT INTO package_membership VALUES (?,?,?,?) ON CONFLICT DO NOTHING')
  for(const id of ids)stmt.run(id,m.id,m.version,canonical(m))
  validateMembership(db)
}
export function provenanceFor(db:DatabaseSync,id:string):PackageMetadata[]{return db.prepare('SELECT metadata_json FROM package_membership WHERE record_id=? ORDER BY package_id,package_version').all(id).map(r=>validateMetadata(JSON.parse(String(r.metadata_json))))}
