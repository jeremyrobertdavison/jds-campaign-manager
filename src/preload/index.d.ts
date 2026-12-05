import type { CampaignInput, CampaignSummary } from '../shared/campaign'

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
      getAppInfo: () => Promise<AppInfo>
      getStorageInfo: () => Promise<StorageInfo>
      listCampaigns: () => Promise<CampaignSummary[]>
      createCampaign: (input: CampaignInput) => Promise<CampaignSummary>
    }
  }
}
