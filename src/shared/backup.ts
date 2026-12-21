// SPDX-License-Identifier: AGPL-3.0-only
export interface BackupPreferences {
  theme: 'dark' | 'light'
  activeCampaignId: string | null
  quickReference?: import('./quickReferencePreferences').QuickReferencePreferences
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

export interface CharacterArchiveEntry {
  id: string
  name: string
  kind: import('./character').CharacterKind
  status: import('./campaign').CampaignStatus
  campaignId: string
  campaignName: string
}

export interface BackupInspection {
  packageMetadata?: import('./packages').PackageMetadata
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
  characters: CharacterArchiveEntry[]
  content: { id: string; name: string; kind: import('./content').ContentKind }[]
  campaigns: { id: string; name: string; status: 'active' | 'archived' | 'deleted' }[]
}

export type RestoreDisposition = 'import' | 'update' | 'unchanged' | 'keep-local' | 'conflict'
export interface RestorePreview {
  inspection: BackupInspection
  token: string
  characters: (CharacterArchiveEntry & { disposition: RestoreDisposition; hasConflict: boolean })[]
  campaigns: { id: string; name: string; disposition: RestoreDisposition; hasConflict: boolean }[]
  content: { id: string; name: string; disposition: RestoreDisposition; hasConflict: boolean }[]
}
export interface RestoreResult {
  campaigns: RestorePreview['campaigns']
  content: RestorePreview['content']
  characters: RestorePreview['characters']
  safetyBackup: BackupResult
  preferences: BackupPreferences | null
  library: import('./campaign').CampaignSummary[]
}

export type BackupKind = 'manual' | 'safety' | 'daily' | 'weekly' | 'exit'
export interface BackupSettings {
  daily: boolean
  weekly: boolean
  onExit: boolean
  retention: number
  directory: string
}
export interface ManagedBackup extends BackupResult {
  kind: BackupKind
  available: boolean
}
export interface BackupManagementStatus {
  settings: BackupSettings
  defaultDirectory: string
  history: ManagedBackup[]
  busy: boolean
  error: string
  dailyComplete: boolean
  weeklyComplete: boolean
}

export interface CampaignArchivePreview extends RestorePreview { campaign: import('./campaign').CampaignSummary; bannerDataUrl: string | null }
