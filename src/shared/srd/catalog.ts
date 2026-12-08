// SPDX-License-Identifier: AGPL-3.0-only
import { catalog, metadata } from './catalog.generated'
import type { SrdKind, SrdRecord } from './types'
import type { ContentInput, ContentKind } from '../content'
export { catalog, metadata }
export const srdLabels: Record<SrdKind,string> = {
  creature:'Creatures',spell:'Spells','magic-item':'Magic Items',weapon:'Weapons',armor:'Armor',gear:'Adventuring Gear','equipment-reference':'Equipment Reference',feat:'Feats',class:'Classes',species:'Species',background:'Backgrounds',condition:'Conditions',rule:'Rules Reference'
}
export const compendiumPages = {
  Bestiary:['creature'], Spells:['spell'], 'Items & Equipment':['magic-item','weapon','armor','gear','equipment-reference'], Feats:['feat'], Classes:['class'], Species:['species'], Backgrounds:['background'], 'Rules Reference':['condition','rule']
} as const satisfies Record<string,readonly SrdKind[]>
export type CompendiumPage = keyof typeof compendiumPages
export function isCompendiumPage(page:string):page is CompendiumPage { return Object.prototype.hasOwnProperty.call(compendiumPages,page) }
export function searchSrd(kinds:readonly SrdKind[],query:string,records:readonly SrdRecord[]=catalog):SrdRecord[] {
  const q=query.trim().toLowerCase()
  return records.filter(r=>kinds.includes(r.kind)&&(!q||`${r.name}\n${r.text}\n${formattedSrdText(r)}\n${Object.values(r.fields).join(' ')}`.toLowerCase().includes(q))).sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
}
export function formattedSrdText(record:SrdRecord):string {
  return record.layout.map(b=>b.type==='table'?[b.caption||'',...b.rows.map(row=>row.join(' | '))].filter(Boolean).join('\n'):b.text).join('\n\n')
}
export function draftFromSrd(record:SrdRecord):ContentInput|null {
  const kind:ContentKind|undefined = record.kind==='creature'||record.kind==='spell'||record.kind==='feat'?record.kind:['magic-item','weapon','armor','gear'].includes(record.kind)?'item':undefined
  if(!kind)return null
  const name=record.name.length<=113?`${record.name} (Copy)`:record.name
  const description=`${formattedSrdText(record)}\n\nSource: SRD ${metadata.version}, page${record.pageStart===record.pageEnd?'':'s'} ${record.pageStart}${record.pageStart===record.pageEnd?'':`–${record.pageEnd}`}. Adapted into a homebrew draft.\n${metadata.attribution}`
  // Never silently truncate a source record.
  if(name.length>120||description.length>10000)return null
  return {kind,name,description}
}
