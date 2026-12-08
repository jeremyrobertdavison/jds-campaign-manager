// SPDX-License-Identifier: AGPL-3.0-only
import { compendiumPages, formattedSrdText, metadata, type CompendiumPage } from './catalog'
import { workspaceLabel, type WorkspaceEntry } from './workspaces'
export * from '../quickReferencePreferences'
export const entryKey=(entry:WorkspaceEntry):string=>`${entry.source==='srd'?'srd':'local'}:${entry.id}`
export function pageForEntry(entry:WorkspaceEntry):CompendiumPage {
  if(entry.kind==='item')return 'Items & Equipment'
  const page=(Object.keys(compendiumPages) as CompendiumPage[]).find(p=>(compendiumPages[p] as readonly string[]).includes(entry.kind))
  if(!page)throw new Error('Unsupported compendium category.');return page
}
export function searchReference(entries:readonly WorkspaceEntry[],query:string,source:'all'|'srd'|'local'='all'):WorkspaceEntry[]{
  const q=query.trim().toLowerCase(),rank=(e:WorkspaceEntry)=>{const n=e.name.toLowerCase();return n===q?0:n.startsWith(q)?1:n.includes(q)?2:3}
  return entries.filter(e=>(source==='all'||(source==='srd')===(e.source==='srd'))&&(!q||e.searchText.includes(q))).sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name)||entryKey(a).localeCompare(entryKey(b)))
}
export function randomReference(entries:readonly WorkspaceEntry[],draw:()=>number=Math.random):WorkspaceEntry|undefined {
  if(!entries.length)return undefined
  const n=draw();if(!Number.isFinite(n)||n<0||n>=1)throw new Error('Invalid random selection.');return entries[Math.floor(n*entries.length)]
}
export function referenceClipboard(e:WorkspaceEntry):string {
  if(e.reference)return `${e.name}\n${workspaceLabel(e.kind)} · SRD ${metadata.version} · pages ${e.reference.pageStart}–${e.reference.pageEnd}\n\n${formattedSrdText(e.reference)}\n\n${metadata.attribution}`
  const fields=Object.entries(e.fields).filter(([,v])=>v).map(([k,v])=>`${k.replace(/([a-z])([A-Z])/g,'$1 $2')}: ${v}`).join('\n')
  const provenance=e.content?.packages?.map(p=>`${p.name} · ${p.version} · ${p.author} · ${p.license||'License not specified'}`).join('\n')??''
  return [e.name,workspaceLabel(e.kind),fields,e.content?.description,provenance].filter(Boolean).join('\n\n')
}
