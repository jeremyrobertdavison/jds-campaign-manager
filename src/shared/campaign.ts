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
}
