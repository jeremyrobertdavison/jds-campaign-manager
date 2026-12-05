import { app, BrowserWindow, ipcMain, session, dialog } from 'electron'
import { join } from 'node:path'
import type { IpcMainInvokeEvent } from 'electron'
import { openStorage } from './storage/database'
import { createBackup, parseBackupPreferences } from './backup/createBackup'
import { inspectBackup } from './backup/inspectBackup'
import { previewRestore, restoreBackup } from './backup/restoreBackup'
import type { RestorePreview } from '../shared/backup'
import { chooseBanner, prepareBanner, settingsInput } from './bannerPicker'
import { loadCampaignBanner } from './storage/bannerAssets'
import { createCampaign, listCampaigns, updateCampaign, listCampaignActivity, changeCampaignStatus, purgeCampaign } from './storage/campaigns'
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

  window.on('close', (event) => { if (backupInProgress || inspectionInProgress) event.preventDefault() })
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
let backupInProgress = false
let inspectionInProgress = false
let selectedRestore: RestorePreview | null = null
function requireWritableStorage(): void {
  if (backupInProgress) throw new Error('A backup or restoration is in progress. Try again when it completes.')
}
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

  ipcMain.handle('jdcm:create-backup', async (event, rawPreferences: unknown) => {
    validateSender(event)
    if (!storage) throw new Error('Storage unavailable')
    if (backupInProgress || inspectionInProgress) throw new Error('A backup operation is already in progress.')
    const preferences = parseBackupPreferences(rawPreferences)
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) throw new Error('Window unavailable')
    backupInProgress = true
    try {
      const date = new Date().toISOString().replace(/[:.]/g, '-')
      const result = await dialog.showSaveDialog(window, {
        title: 'Create complete JDCM backup',
        defaultPath: join(dataRoot, 'backups', `JDCM-Backup-${date}.jdcbak`),
        filters: [{ name: 'JDCM backup', extensions: ['jdcbak'] }]
      })
      if (result.canceled || !result.filePath) return null
      const target = /\.jdcbak$/i.test(result.filePath) ? result.filePath : `${result.filePath}.jdcbak`
      return await createBackup(storage.db, dataRoot, target, app.getVersion(), preferences)
    } finally { backupInProgress = false }
  })

  ipcMain.handle('jdcm:inspect-backup', async (event) => {
    validateSender(event)
    if (!storage) throw new Error('Storage unavailable')
    if (backupInProgress || inspectionInProgress) throw new Error('A backup operation is already in progress.')
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) throw new Error('Window unavailable')
    inspectionInProgress = true
    try {
      const result = await dialog.showOpenDialog(window, { title: 'Inspect JDCM backup', defaultPath: join(dataRoot, 'backups'), properties: ['openFile'], filters: [{ name: 'JDCM backup', extensions: ['jdcbak'] }] })
      if (result.canceled || !result.filePaths[0]) return null
      return await inspectBackup(dataRoot, result.filePaths[0])
    } finally { inspectionInProgress = false }
  })

  ipcMain.handle('jdcm:preview-restore', async (event) => {
    validateSender(event)
    if (!storage) throw new Error('Storage unavailable')
    if (backupInProgress || inspectionInProgress) throw new Error('A backup operation is already in progress.')
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) throw new Error('Window unavailable')
    selectedRestore = null
    inspectionInProgress = true
    try {
      const result = await dialog.showOpenDialog(window, { title: 'Choose JDCM backup to restore', defaultPath: join(dataRoot, 'backups'), properties: ['openFile'], filters: [{ name: 'JDCM backup', extensions: ['jdcbak'] }] })
      if (result.canceled || !result.filePaths[0]) return null
      selectedRestore = await previewRestore(storage.db, dataRoot, result.filePaths[0])
      return selectedRestore
    } finally { inspectionInProgress = false }
  })

  ipcMain.handle('jdcm:restore-backup', async (event, token: unknown, rawPreferences: unknown, restorePrefs: unknown) => {
    validateSender(event)
    if (!storage) throw new Error('Storage unavailable')
    if (backupInProgress || inspectionInProgress) throw new Error('A backup operation is already in progress.')
    if (!selectedRestore || token !== selectedRestore.token || typeof restorePrefs !== 'boolean') throw new Error('Preview the backup before restoring.')
    const preferences = parseBackupPreferences(rawPreferences)
    const selected = selectedRestore
    selectedRestore = null
    backupInProgress = true
    try { return await restoreBackup(storage.db, dataRoot, selected.inspection.path, selected.token, app.getVersion(), preferences, restorePrefs) }
    finally { backupInProgress = false }
  })

  ipcMain.handle('jdcm:list-campaigns', (event) => {
    validateSender(event)
    if (!storage) throw new Error('Storage unavailable')
    return listCampaigns(storage.db)
  })
  ipcMain.handle('jdcm:change-campaign-status', (event, id: unknown, action: unknown, expected: unknown) => {
    validateSender(event)
    requireWritableStorage()
    if (!storage) throw new Error('Storage unavailable')
    return changeCampaignStatus(storage.db, id, action, expected)
  })
  ipcMain.handle('jdcm:purge-campaign', (event, id: unknown, confirmation: unknown) => {
    validateSender(event)
    requireWritableStorage()
    if (!storage) throw new Error('Storage unavailable')
    return purgeCampaign(storage.db, dataRoot, id, confirmation)
  })
  ipcMain.handle('jdcm:list-campaign-activity', (event, id: unknown) => {
    validateSender(event)
    if (!storage) throw new Error('Storage unavailable')
    return listCampaignActivity(storage.db, id)
  })
  ipcMain.handle('jdcm:create-campaign', (event, input: unknown, change: unknown) => {
    validateSender(event)
    requireWritableStorage()
    if (!storage) throw new Error('Storage unavailable')
    return createCampaign(storage.db, settingsInput(input), prepareBanner(dataRoot, change) ?? undefined)
  })
  ipcMain.handle('jdcm:update-campaign', (event, id: unknown, input: unknown, change: unknown) => {
    validateSender(event)
    requireWritableStorage()
    if (!storage) throw new Error('Storage unavailable')
    return updateCampaign(storage.db, id, settingsInput(input), prepareBanner(dataRoot, change))
  })
  ipcMain.handle('jdcm:choose-campaign-banner', (event) => {
    validateSender(event)
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) throw new Error('Window unavailable')
    return chooseBanner(window)
  })
  ipcMain.handle('jdcm:get-campaign-banner', (event, id: unknown, assetId: unknown) => {
    validateSender(event)
    if (!storage) throw new Error('Storage unavailable')
    return loadCampaignBanner(storage.db, dataRoot, id, assetId)
  })

  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}).catch((error: unknown) => {
  dialog.showErrorBox('JDCM storage initialization failed', `${String(error)}\n\nData folder: ${dataRoot}\nNo reset was attempted. Keep your database and contact support.`)
  app.quit()
})
app.on('before-quit', (event) => {
  if (backupInProgress || inspectionInProgress) { event.preventDefault(); return }
  if (storage) { storage.db.close(); storage = undefined }
})
app.on('window-all-closed', () => app.quit())
}
