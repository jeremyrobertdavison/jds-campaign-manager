// SPDX-License-Identifier: AGPL-3.0-only
export interface CampaignInput {
  name: string
  description: string
}
export interface CampaignSummary extends CampaignInput {
  id: string
  scopeId: string
  rulesProfile: 'dnd-2024'
  createdAt: string
  bannerAssetId: string | null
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
  changes: ('name' | 'description' | 'banner-added' | 'banner-replaced' | 'banner-removed')[]
}
