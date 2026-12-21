import type { CharacterInput, CharacterIdentity, CharacterAction } from '../shared/character'
import type { ArtworkDraft, ArtworkRole } from '../shared/creatureArtwork'
import type { PackageInput } from '../shared/packages'
import type { RevisionRequest } from '../shared/revisions'
import type { ContentInput, ContentIdentity, ContentAction } from '../shared/content'
import { contextBridge, ipcRenderer } from 'electron'
import type { CampaignSettingsInput, BannerChange, CampaignAction, CampaignStatus } from '../shared/campaign'

import type { BackupPreferences, BackupSettings } from '../shared/backup'

contextBridge.exposeInMainWorld('jdcm', {
  exportFoundryNpc:(identity:ContentIdentity,options:import('../shared/foundryNpc').FoundryNpcExportOptions)=>ipcRenderer.invoke('jdcm:export-foundry-npc',identity,options),
  exportFoundry: (keys:string[],profile:import('../shared/foundry').FoundryProfile,provenance:boolean) => ipcRenderer.invoke('jdcm:export-foundry',keys,profile,provenance),
  previewFoundry: () => ipcRenderer.invoke('jdcm:preview-foundry'),
  importFoundry: (token:string) => ipcRenderer.invoke('jdcm:import-foundry',token),
  copyReference: (text:string) => ipcRenderer.invoke('jdcm:copy-reference',text),
  exportCampaign: (id: string) => ipcRenderer.invoke('jdcm:export-campaign',id),
  previewCampaignImport: () => ipcRenderer.invoke('jdcm:preview-campaign-import'),
  importCampaign: (token: string, prefs: BackupPreferences, mode: 'merge'|'copy', name: string) => ipcRenderer.invoke('jdcm:import-campaign',token,prefs,mode,name),
  listAuthoredPackages: () => ipcRenderer.invoke('jdcm:list-authored-packages'),
  exportContentPackage: (input:PackageInput,ids:string[]) => ipcRenderer.invoke('jdcm:export-content-package',input,ids),
  previewContentPackage: () => ipcRenderer.invoke('jdcm:preview-content-package'),
  importContentPackage: (token:string,prefs:BackupPreferences,ids:string[]) => ipcRenderer.invoke('jdcm:import-content-package',token,prefs,ids),
  duplicateContent: (identity:ContentIdentity) => ipcRenderer.invoke('jdcm:duplicate-content',identity),
  administerContent: (identities:ContentIdentity[],action:ContentAction,confirmation:string) => ipcRenderer.invoke('jdcm:administer-content',identities,action,confirmation),
  listRevisions: (id:string) => ipcRenderer.invoke('jdcm:list-revisions',id),
  applyRevision: (id:string,request:RevisionRequest) => ipcRenderer.invoke('jdcm:apply-revision',id,request),
  listContent: () => ipcRenderer.invoke('jdcm:list-content'),
  saveCreatureArtwork:(input:ContentInput,existing:ContentIdentity|undefined,changes:Partial<Record<ArtworkRole,ArtworkDraft>>)=>ipcRenderer.invoke('jdcm:save-creature-artwork',input,existing,changes),
  getCreatureArtwork:(id:string)=>ipcRenderer.invoke('jdcm:get-creature-artwork',id),
  saveContent: (input: ContentInput, existing?: {id:string;revisionId:string}) => ipcRenderer.invoke('jdcm:save-content', input, existing),
  previewRestore: (historyId?: string) => ipcRenderer.invoke('jdcm:preview-restore', historyId),
  backupPreferences: (prefs: BackupPreferences) => ipcRenderer.invoke('jdcm:backup-preferences', prefs),
  backupManagement: () => ipcRenderer.invoke('jdcm:backup-management'),
  saveBackupSettings: (settings: BackupSettings) => ipcRenderer.invoke('jdcm:save-backup-settings', settings),
  chooseBackupDirectory: () => ipcRenderer.invoke('jdcm:choose-backup-directory'),
  backupNow: (prefs: BackupPreferences) => ipcRenderer.invoke('jdcm:backup-now', prefs),
  deleteManagedBackup: (id: string) => ipcRenderer.invoke('jdcm:delete-managed-backup', id),
  showManagedBackup: (id: string) => ipcRenderer.invoke('jdcm:show-managed-backup', id),
  restoreBackup: (token: string, preferences: BackupPreferences, restorePrefs: boolean) => ipcRenderer.invoke('jdcm:restore-backup', token, preferences, restorePrefs),
  inspectBackup: (historyId?: string) => ipcRenderer.invoke('jdcm:inspect-backup', historyId),
  createBackup: (preferences: BackupPreferences) => ipcRenderer.invoke('jdcm:create-backup', preferences),
  getAppInfo: () => ipcRenderer.invoke('jdcm:get-app-info'),
  getStorageInfo: () => ipcRenderer.invoke('jdcm:get-storage-info'),
  listCharacters: (campaignId:string) => ipcRenderer.invoke('jdcm:list-characters',campaignId),
  saveCharacter: (campaignId:string,input:CharacterInput,existing?:CharacterIdentity) => ipcRenderer.invoke('jdcm:save-character',campaignId,input,existing),
  duplicateCharacter: (campaignId:string,identity:CharacterIdentity) => ipcRenderer.invoke('jdcm:duplicate-character',campaignId,identity),
  changeCharacterStatus: (campaignId:string,identity:CharacterIdentity,action:CharacterAction) => ipcRenderer.invoke('jdcm:change-character-status',campaignId,identity,action),
  listCampaigns: () => ipcRenderer.invoke('jdcm:list-campaigns'),
  changeCampaignStatus: (id: string, action: CampaignAction, expected: CampaignStatus) => ipcRenderer.invoke('jdcm:change-campaign-status', id, action, expected),
  purgeCampaign: (id: string, confirmation: string) => ipcRenderer.invoke('jdcm:purge-campaign', id, confirmation),
  listCampaignActivity: (id: string) => ipcRenderer.invoke('jdcm:list-campaign-activity', id),
  createCampaign: (input: CampaignSettingsInput, change: BannerChange) => ipcRenderer.invoke('jdcm:create-campaign', input, change),
  updateCampaign: (id: string, input: CampaignSettingsInput, change: BannerChange) => ipcRenderer.invoke('jdcm:update-campaign', id, input, change),
  chooseCampaignBanner: () => ipcRenderer.invoke('jdcm:choose-campaign-banner'),
  getCampaignBanner: (id: string, assetId: string,revisionId?:string) => ipcRenderer.invoke('jdcm:get-campaign-banner', id, assetId,revisionId)
})
