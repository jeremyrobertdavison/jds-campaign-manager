import { contextBridge, ipcRenderer } from 'electron'
import type { CampaignInput } from '../shared/campaign'

contextBridge.exposeInMainWorld('jdcm', {
  getAppInfo: () => ipcRenderer.invoke('jdcm:get-app-info'),
  getStorageInfo: () => ipcRenderer.invoke('jdcm:get-storage-info'),
  listCampaigns: () => ipcRenderer.invoke('jdcm:list-campaigns'),
  createCampaign: (input: CampaignInput) => ipcRenderer.invoke('jdcm:create-campaign', input)
})
