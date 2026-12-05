import { contextBridge, ipcRenderer } from 'electron'
import type { CampaignSettingsInput, BannerChange, CampaignAction, CampaignStatus } from '../shared/campaign'

contextBridge.exposeInMainWorld('jdcm', {
  getAppInfo: () => ipcRenderer.invoke('jdcm:get-app-info'),
  getStorageInfo: () => ipcRenderer.invoke('jdcm:get-storage-info'),
  listCampaigns: () => ipcRenderer.invoke('jdcm:list-campaigns'),
  changeCampaignStatus: (id: string, action: CampaignAction, expected: CampaignStatus) => ipcRenderer.invoke('jdcm:change-campaign-status', id, action, expected),
  purgeCampaign: (id: string, confirmation: string) => ipcRenderer.invoke('jdcm:purge-campaign', id, confirmation),
  listCampaignActivity: (id: string) => ipcRenderer.invoke('jdcm:list-campaign-activity', id),
  createCampaign: (input: CampaignSettingsInput, change: BannerChange) => ipcRenderer.invoke('jdcm:create-campaign', input, change),
  updateCampaign: (id: string, input: CampaignSettingsInput, change: BannerChange) => ipcRenderer.invoke('jdcm:update-campaign', id, input, change),
  chooseCampaignBanner: () => ipcRenderer.invoke('jdcm:choose-campaign-banner'),
  getCampaignBanner: (id: string, assetId: string) => ipcRenderer.invoke('jdcm:get-campaign-banner', id, assetId)
})
