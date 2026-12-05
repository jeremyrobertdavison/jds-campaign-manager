// SPDX-License-Identifier: AGPL-3.0-only
export interface CampaignInput {
  name: string
  description: string
}
export type CampaignStatus = 'active' | 'archived' | 'deleted'
export type CampaignAction = 'archive' | 'delete' | 'restore' | 'purge'
export interface CampaignPurgeResult { id: string; artworkCleanupPending: boolean }
export type CampaignSort = 'name' | 'created' | 'modified'

export interface CampaignSummary extends CampaignInput {
  id: string
  scopeId: string
  rulesProfile: 'dnd-2024'
  createdAt: string
  updatedAt: string
  status: CampaignStatus
  bannerAssetId: string | null
  hasRevisionConflict?: boolean
}

export interface CampaignSettingsInput extends CampaignInput {
  rulesProfile: 'dnd-2024'
}
export interface BannerDraft {
  originalName: string
  mediaType: 'image/png' | 'image/jpeg'
  base64: string
}
export type BannerChange = { kind: 'keep' } | { kind: 'remove' } | { kind: 'replace'; draft: BannerDraft }

export interface CampaignActivity {
  revisionId: string
  occurredAt: string
  kind: 'created' | 'updated'
  changes: ('name' | 'description' | 'banner-added' | 'banner-replaced' | 'banner-removed' | 'archived' | 'deleted' | 'restored')[]
}

// Shared pure library query; filtering never alters records or their order in storage.
export function filterCampaigns(campaigns: readonly CampaignSummary[], status: CampaignStatus, search: string, sort: CampaignSort): CampaignSummary[] {
  const query = search.trim().toLocaleLowerCase()
  return campaigns.filter(c => c.status === status && (!query || c.name.toLocaleLowerCase().includes(query) || c.description.toLocaleLowerCase().includes(query)))
    .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) : sort === 'created' ? b.createdAt.localeCompare(a.createdAt) : b.updatedAt.localeCompare(a.updatedAt)) || a.id.localeCompare(b.id))
}
