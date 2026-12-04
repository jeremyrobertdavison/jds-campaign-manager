import { app, BrowserWindow, ipcMain, session } from 'electron'
import { join } from 'node:path'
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

void app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.jdavison.jdcm')
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  session.defaultSession.setPermissionCheckHandler(() => false)

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  ipcMain.handle('jdcm:get-app-info', (event) => {
    const frame = event.senderFrame
    if (!frame || frame !== event.sender.mainFrame || frame.url !== rendererUrl || !BrowserWindow.fromWebContents(event.sender)) {
      throw new Error('Unauthorized IPC sender')
    }
    return { name: app.getName(), version: app.getVersion(), electron: process.versions.electron ?? 'Unknown' }
  })

  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => app.quit())
