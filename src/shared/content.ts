// SPDX-License-Identifier: AGPL-3.0-only
export const contentKinds = ['creature', 'spell', 'item', 'feat'] as const
export type ContentKind = typeof contentKinds[number]
export const contentLabels: Record<ContentKind, string> = { creature: 'Creature', spell: 'Spell', item: 'Item', feat: 'Feat' }
export interface ContentInput { kind: ContentKind; name: string; description: string }
export interface ContentRecord extends ContentInput { id: string; revisionId: string; createdAt: string; updatedAt: string; hasRevisionConflict: boolean; packages?: import('./packages').PackageMetadata[] }
export function filterContent(records: readonly ContentRecord[], kind: ContentKind | 'all', search: string): ContentRecord[] {
  const query = search.trim().toLocaleLowerCase()
  return records.filter(r => (kind === 'all' || r.kind === kind) && (!query || `${r.name}\n${r.description}`.toLocaleLowerCase().includes(query)))
    .sort((a,b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id))
}
