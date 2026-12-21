import type { CharacterInput, CharacterRecord, CharacterIdentity, CharacterAction } from '../shared/character'
import type { ArtworkDraft, ArtworkRole } from '../shared/creatureArtwork'
import type { PackageInput, PackageMetadata, PackagePreview } from '../shared/packages'
import type { RevisionRequest, RevisionHistory } from '../shared/revisions'
import type { ContentInput, ContentRecord, ContentIdentity, ContentAction } from '../shared/content'
import type { CampaignArchivePreview, BackupPreferences, BackupResult, BackupInspection, RestorePreview, RestoreResult, BackupSettings, BackupManagementStatus } from '../shared/backup'
import type { CampaignSettingsInput, CampaignSummary, CampaignActivity, BannerChange, BannerDraft, CampaignAction, CampaignStatus, CampaignPurgeResult } from '../shared/campaign'

export interface AppInfo {
  name: string
  version: string
  electron: string
}

export interface StorageInfo {
  status: 'Ready'
  dataDirectory: string
  databasePath: string
  installationId: string
  schemaVersion: number
  sqliteVersion: string
}

declare global {
  interface Window {
    jdcm: {
      exportFoundryNpc:(identity:ContentIdentity,options:import('../shared/foundryNpc').FoundryNpcExportOptions)=>Promise<{path:string;count:number;artworkCount:number;warnings:string[]}|null>
      exportFoundry: (keys:string[],profile:import('../shared/foundry').FoundryProfile,provenance:boolean) => Promise<{path:string;count:number}|null>
      previewFoundry: () => Promise<(import('../shared/foundry').FoundryPreview & {token:string})|null>
      importFoundry: (token:string) => Promise<ContentRecord>
      copyReference: (text:string) => Promise<void>
      exportCampaign: (id:string) => Promise<BackupResult | null>
      previewCampaignImport: () => Promise<CampaignArchivePreview | null>
      importCampaign: (token:string,prefs:BackupPreferences,mode:'merge'|'copy',name:string) => Promise<RestoreResult>
      listAuthoredPackages: () => Promise<PackageMetadata[]>
      exportContentPackage: (input:PackageInput,ids:string[]) => Promise<(BackupResult & {metadata:PackageMetadata}) | null>
      previewContentPackage: () => Promise<PackagePreview | null>
      importContentPackage: (token:string,prefs:BackupPreferences,ids:string[]) => Promise<RestoreResult>
      duplicateContent: (identity:ContentIdentity) => Promise<ContentRecord>
      administerContent: (identities:ContentIdentity[],action:ContentAction,confirmation:string) => Promise<ContentRecord[]>
      listRevisions: (id:string) => Promise<RevisionHistory>
      applyRevision: (id:string,request:RevisionRequest) => Promise<RevisionHistory>
      listContent: () => Promise<ContentRecord[]>
      saveCreatureArtwork:(input:ContentInput,existing:ContentIdentity|undefined,changes:Partial<Record<ArtworkRole,ArtworkDraft>>)=>Promise<ContentRecord>
      getCreatureArtwork:(id:string)=>Promise<string|null>
      saveContent: (input: ContentInput, existing?: {id:string;revisionId:string}) => Promise<ContentRecord>
      previewRestore: (historyId?: string) => Promise<RestorePreview | null>
      backupPreferences: (prefs: BackupPreferences) => Promise<void>
      backupManagement: () => Promise<BackupManagementStatus>
      saveBackupSettings: (settings: BackupSettings) => Promise<BackupManagementStatus>
      chooseBackupDirectory: () => Promise<string | null>
      backupNow: (prefs: BackupPreferences) => Promise<BackupResult>
      deleteManagedBackup: (id: string) => Promise<BackupManagementStatus>
      showManagedBackup: (id: string) => Promise<void>
      restoreBackup: (token: string, preferences: BackupPreferences, restorePrefs: boolean) => Promise<RestoreResult>
      inspectBackup: (historyId?: string) => Promise<BackupInspection | null>
      createBackup: (preferences: BackupPreferences) => Promise<BackupResult | null>
      getAppInfo: () => Promise<AppInfo>
      getStorageInfo: () => Promise<StorageInfo>
      listCharacters: (campaignId:string) => Promise<CharacterRecord[]>
      saveCharacter: (campaignId:string,input:CharacterInput,existing?:CharacterIdentity) => Promise<CharacterRecord>
      duplicateCharacter: (campaignId:string,identity:CharacterIdentity) => Promise<CharacterRecord>
      changeCharacterStatus: (campaignId:string,identity:CharacterIdentity,action:CharacterAction) => Promise<CharacterRecord>
      listCampaigns: () => Promise<CampaignSummary[]>
      changeCampaignStatus: (id: string, action: CampaignAction, expected: CampaignStatus) => Promise<CampaignSummary>
      purgeCampaign: (id: string, confirmation: string) => Promise<CampaignPurgeResult>
      listCampaignActivity: (id: string) => Promise<CampaignActivity[]>
      createCampaign: (input: CampaignSettingsInput, change: BannerChange) => Promise<CampaignSummary>
      updateCampaign: (id: string, input: CampaignSettingsInput, change: BannerChange) => Promise<CampaignSummary>
      chooseCampaignBanner: () => Promise<BannerDraft | null>
      getCampaignBanner: (id: string, assetId: string, revisionId?:string) => Promise<string | null>
    }
  }
}
