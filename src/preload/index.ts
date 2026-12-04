import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('jdcm', {
  getAppInfo: () => ipcRenderer.invoke('jdcm:get-app-info')
})
