import { contextBridge, ipcRenderer } from 'electron'
import type { CampaignSettingsInput, BannerChange } from '../shared/campaign'

contextBridge.exposeInMainWorld('jdcm', {
  getAppInfo: () => ipcRenderer.invoke('jdcm:get-app-info'),
  getStorageInfo: () => ipcRenderer.invoke('jdcm:get-storage-info'),
  listCampaigns: () => ipcRenderer.invoke('jdcm:list-campaigns'),
  listCampaignActivity: (id: string) => ipcRenderer.invoke('jdcm:list-campaign-activity', id),
  createCampaign: (input: CampaignSettingsInput, change: BannerChange) => ipcRenderer.invoke('jdcm:create-campaign', input, change),
  updateCampaign: (id: string, input: CampaignSettingsInput, change: BannerChange) => ipcRenderer.invoke('jdcm:update-campaign', id, input, change),
  chooseCampaignBanner: () => ipcRenderer.invoke('jdcm:choose-campaign-banner'),
  getCampaignBanner: (id: string, assetId: string) => ipcRenderer.invoke('jdcm:get-campaign-banner', id, assetId)
})
