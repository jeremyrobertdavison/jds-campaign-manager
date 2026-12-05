import { app, BrowserWindow, ipcMain, session, dialog } from 'electron'
import { join } from 'node:path'
import type { IpcMainInvokeEvent } from 'electron'
import { openStorage } from './storage/database'
import { createCampaign, listCampaigns } from './storage/campaigns'
import { pathToFileURL } from 'node:url'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'

const appName = "JD's Campaign Manager"
const rendererPath = join(__dirname, '../renderer/index.html')
const rendererUrl = is.dev && process.env.ELECTRON_RENDERER_URL
  ? new URL(process.env.ELECTRON_RENDERER_URL).href
  : pathToFileURL(rendererPath).href

app.setName(appName)

function createWindow(): void {
  const window = new BrowserWindow({
    title: appName,
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 768,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#15171c',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false
    }
  })

  window.once('ready-to-show', () => window.show())
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.webContents.on('will-redirect', (event) => event.preventDefault())
  window.webContents.on('will-attach-webview', (event) => event.preventDefault())
  if (is.dev && process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(rendererUrl)
  } else {
    void window.loadFile(rendererPath)
  }
}

let storage: Awaited<ReturnType<typeof openStorage>> | undefined
const dataRoot = join(
  process.platform === 'win32' ? (process.env.LOCALAPPDATA || app.getPath('appData')) : app.getPath('appData'),
  is.dev ? 'JDCM-dev' : 'JDCM'
)
function validateSender(event: IpcMainInvokeEvent): void {
  const frame = event.senderFrame
  if (!frame || frame !== event.sender.mainFrame || frame.url !== rendererUrl || !BrowserWindow.fromWebContents(event.sender)) {
    throw new Error('Unauthorized IPC sender')
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
app.on('second-instance', () => {
  const window = BrowserWindow.getAllWindows()[0]
  if (window) { if (window.isMinimized()) window.restore(); window.focus() }
})
void app.whenReady().then(async () => {
  storage = await openStorage(dataRoot)
  electronApp.setAppUserModelId('com.jdavison.jdcm')
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  session.defaultSession.setPermissionCheckHandler(() => false)

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  ipcMain.handle('jdcm:get-app-info', (event) => {
    validateSender(event)
    return { name: app.getName(), version: app.getVersion(), electron: process.versions.electron ?? 'Unknown' }
  })

  ipcMain.handle('jdcm:get-storage-info', (event) => {
    validateSender(event)
    if (!storage) throw new Error('Storage unavailable')
    return storage.info
  })

  ipcMain.handle('jdcm:list-campaigns', (event) => {
    validateSender(event)
    if (!storage) throw new Error('Storage unavailable')
    return listCampaigns(storage.db)
  })
  ipcMain.handle('jdcm:create-campaign', (event, input: unknown) => {
    validateSender(event)
    if (!storage) throw new Error('Storage unavailable')
    return createCampaign(storage.db, input)
  })

  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}).catch((error: unknown) => {
  dialog.showErrorBox('JDCM storage initialization failed', `${String(error)}\n\nData folder: ${dataRoot}\nNo reset was attempted. Keep your database and contact support.`)
  app.quit()
})
app.on('before-quit', () => {
  if (storage) { storage.db.close(); storage = undefined }
})
app.on('window-all-closed', () => app.quit())
}
