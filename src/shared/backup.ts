// SPDX-License-Identifier: AGPL-3.0-only
export interface BackupPreferences {
  theme: 'dark' | 'light'
  activeCampaignId: string | null
}

export interface BackupResult {
  path: string
  archiveId: string
  createdAt: string
  byteCount: number
  campaignCount: number
  recordCount: number
  revisionCount: number
  blobCount: number
  sha256: string
}

export interface BackupInspection {
  path: string
  archiveId: string
  createdAt: string
  appVersion: string
  installationId: string
  schemaVersion: number
  byteCount: number
  recordCount: number
  revisionCount: number
  blobCount: number
  preferences: BackupPreferences
  campaigns: { id: string; name: string; status: 'active' | 'archived' | 'deleted' }[]
}
