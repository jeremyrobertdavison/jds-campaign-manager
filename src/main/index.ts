import { listCharacters, saveCharacter, duplicateCharacter, changeCharacterStatus } from './storage/characters'
import { resolveFoundryCreature, writeFoundryNpcArchive } from './foundryNpcFiles'
import { validateFoundryNpcOptions } from '../shared/foundryNpc'
import { readFoundryFile, writeFoundryFiles } from './foundryFiles'
import { foundryProfiles, supportedFoundry, type FoundryProfile, type FoundryPreview } from '../shared/foundry'
import { referenceEntries, homebrewEntries } from '../shared/srd/workspaces'
import { entryKey } from '../shared/srd/quickReference'
import { randomUUID } from 'node:crypto'
import { exportContentPackage } from './backup/contentPackage'
import { packageMetadata, listAuthoredPackages, validateSelection } from './storage/packages'
import { previewPackageImport } from './backup/restoreBackup'
import type { PackagePreview } from '../shared/packages'
import { administerContent } from './storage/contentAdmin'
import { listRevisions, applyRevision } from './storage/revisions'
import { listContent, saveContent, duplicateContent } from './storage/content'
import { app, BrowserWindow, ipcMain, session, dialog, shell, clipboard } from 'electron'
import { join } from 'node:path'
import type { IpcMainInvokeEvent } from 'electron'
import { openStorage } from './storage/database'
import { createBackup, parseBackupPreferences } from './backup/createBackup'
import { BackupManager } from './backup/backupManager'
import { inspectBackup } from './backup/inspectBackup'
import { previewRestore, restoreBackup, previewCampaignImport } from './backup/restoreBackup'
import type { CampaignArchivePreview, RestorePreview, BackupPreferences, BackupKind, BackupResult } from '../shared/backup'
import { chooseBanner, prepareBanner, settingsInput } from './bannerPicker'
import { saveCreatureArtwork, loadCreatureArtwork } from './creatureArtwork'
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

  window.on('close', (event) => {
    if (backupInProgress || inspectionInProgress) { event.preventDefault(); return }
    if (manager?.settings.onExit && !exitFinished) { event.preventDefault(); app.quit() }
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
let backupInProgress = false
let inspectionInProgress = false
let manager: BackupManager | undefined
let managerError = ''
let preferences: BackupPreferences | undefined
let scheduleTimer: ReturnType<typeof setInterval> | undefined
let exitFinished = false
let retryAfter = 0
function requireManager(): BackupManager {
  if (!manager) throw new Error(managerError || 'Backup management unavailable.')
  return manager
}
function requireIdle(): void {
  if (backupInProgress || inspectionInProgress) throw new Error('A backup operation is already in progress.')
}
function recordBackup(result: BackupResult, kind: BackupKind): void {
  try { manager?.record(result, kind) } catch (error) { if (manager) manager.error = `Backup saved, but history could not be recorded: ${String(error)}` }
}
async function scheduledBackups(): Promise<void> {
  if (!manager || !storage || !preferences || backupInProgress || inspectionInProgress || exitFinished || Date.now()<retryAfter) return
  const now = new Date(), due = manager.due(now)
  if (!due.length) return
  backupInProgress = true
  try {
    for (const kind of due) await manager.create(storage.db, app.getVersion(), preferences, kind, now)
  } catch (error) { manager.error = `Automatic backup failed: ${String(error)}`; retryAfter = Date.now()+5*60*1000 }
  finally { backupInProgress = false }
}
let foundryPreview: {token:string;preview:FoundryPreview}|null=null
let selectedRestore: RestorePreview | null = null
let selectedPackage: PackagePreview | null = null
let selectedCampaignArchive: CampaignArchivePreview | null = null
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
  try { manager = new BackupManager(dataRoot) } catch (error) { managerError = String(error) }
  electronApp.setAppUserModelId('com.jdavison.jdcm')
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  session.defaultSession.setPermissionCheckHandler(() => false)

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  ipcMain.handle('jdcm:copy-reference', (event, value:unknown) => {
    validateSender(event)
    if(typeof value!=='string'||!value.trim()||value.length>250000)throw new Error('Invalid clipboard text.')
    clipboard.writeText(value)
  })

  ipcMain.handle('jdcm:export-foundry-npc',async(event,identity:unknown,raw:unknown)=>{
    validateSender(event);if(!storage||backupInProgress||inspectionInProgress)throw new Error('Storage unavailable or busy.')
    const options=validateFoundryNpcOptions(raw);resolveFoundryCreature(storage.db,identity)
    const window=BrowserWindow.fromWebContents(event.sender);if(!window)throw new Error('Window unavailable.')
    inspectionInProgress=true
    try{const result=await dialog.showSaveDialog(window,{title:'Export Foundry NPC',defaultPath:join(dataRoot,'exports','Foundry-NPC.zip'),filters:[{name:'Foundry NPC archive',extensions:['zip']}]});if(result.canceled||!result.filePath)return null;const path=result.filePath.toLowerCase().endsWith('.zip')?result.filePath:result.filePath+'.zip';return await writeFoundryNpcArchive(storage.db,dataRoot,path,identity,options)}finally{inspectionInProgress=false}
  })
  ipcMain.handle('jdcm:export-foundry',async(event,keys:unknown,profile:unknown,provenance:unknown)=>{
    validateSender(event);if(!storage||backupInProgress||inspectionInProgress)throw new Error('Storage unavailable or busy.')
    if(!Array.isArray(keys)||keys.length<1||keys.length>500||keys.some(k=>typeof k!=='string')||new Set(keys).size!==keys.length||typeof profile!=='string'||!Object.prototype.hasOwnProperty.call(foundryProfiles,profile)||typeof provenance!=='boolean')throw new Error('Invalid Foundry export selection.')
    const entries=[...referenceEntries,...homebrewEntries(listContent(storage.db))],byKey=new Map(entries.map(e=>[entryKey(e),e])),selected=keys.map(k=>byKey.get(k));if(selected.some(e=>!e||!supportedFoundry(e)))throw new Error('A selected record is unavailable or unsupported.')
    const window=BrowserWindow.fromWebContents(event.sender);if(!window)throw new Error('Window unavailable.')
    inspectionInProgress=true;try{const extension=selected.length===1?'json':'zip';const result=await dialog.showSaveDialog(window,{title:'Export Foundry Items',defaultPath:join(dataRoot,'exports',`Foundry-Items.${extension}`),filters:[{name:'Foundry Item export',extensions:[extension]}]});if(result.canceled||!result.filePath)return null;const path=result.filePath.toLowerCase().endsWith('.'+extension)?result.filePath:result.filePath+'.'+extension;const count=await writeFoundryFiles(path,dataRoot,selected.map(e=>e!),profile as FoundryProfile,provenance);return {path,count}}finally{inspectionInProgress=false}
  })
  ipcMain.handle('jdcm:preview-foundry',async(event)=>{
    validateSender(event);if(backupInProgress||inspectionInProgress)throw new Error('Another operation is in progress.');const window=BrowserWindow.fromWebContents(event.sender);if(!window)throw new Error('Window unavailable.')
    foundryPreview=null;inspectionInProgress=true;try{const r=await dialog.showOpenDialog(window,{title:'Import Foundry Item JSON',properties:['openFile'],filters:[{name:'Foundry Item JSON',extensions:['json']}]});if(r.canceled||!r.filePaths[0])return null;const preview=await readFoundryFile(r.filePaths[0]),token=randomUUID();foundryPreview={token,preview};return {token,...preview}}finally{inspectionInProgress=false}
  })
  ipcMain.handle('jdcm:import-foundry',(event,token:unknown)=>{validateSender(event);requireWritableStorage();if(!storage||inspectionInProgress||!foundryPreview||foundryPreview.token!==token)throw new Error('Import preview expired or storage busy.');const saved=saveContent(storage.db,foundryPreview.preview.input);foundryPreview=null;return saved})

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
      const backup = await createBackup(storage.db, dataRoot, target, app.getVersion(), preferences)
      recordBackup(backup, 'manual'); return backup
    } finally { backupInProgress = false }
  })

  ipcMain.handle('jdcm:inspect-backup', async (event, historyId?: unknown) => {
    validateSender(event)
    if (!storage) throw new Error('Storage unavailable')
    if (backupInProgress || inspectionInProgress) throw new Error('A backup operation is already in progress.')
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) throw new Error('Window unavailable')
    inspectionInProgress = true
    try {
      if (historyId !== undefined) {
        const entry=requireManager().get(historyId), inspected=await inspectBackup(dataRoot,entry.path)
        if (inspected.archiveId!==entry.archiveId || inspected.byteCount!==entry.byteCount) throw new Error('The history file was replaced. Select it explicitly if you trust the replacement.')
        return inspected
      }
      const result = await dialog.showOpenDialog(window, { title: 'Inspect JDCM backup', defaultPath: join(dataRoot, 'backups'), properties: ['openFile'], filters: [{ name: 'JDCM backup', extensions: ['jdcbak'] }] })
      if (result.canceled || !result.filePaths[0]) return null
      return await inspectBackup(dataRoot, result.filePaths[0])
    } finally { inspectionInProgress = false }
  })

  ipcMain.handle('jdcm:preview-restore', async (event, historyId?: unknown) => {
    validateSender(event)
    if (!storage) throw new Error('Storage unavailable')
    if (backupInProgress || inspectionInProgress) throw new Error('A backup operation is already in progress.')
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) throw new Error('Window unavailable')
    selectedRestore = null
    inspectionInProgress = true
    try {
      if (historyId !== undefined) {
        const entry=requireManager().get(historyId), preview=await previewRestore(storage.db,dataRoot,entry.path)
        if (preview.inspection.archiveId!==entry.archiveId || preview.inspection.byteCount!==entry.byteCount) throw new Error('The history file was replaced. Select it explicitly if you trust the replacement.')
        selectedRestore=preview; return preview
      }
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
    try { return await restoreBackup(storage.db, dataRoot, selected.inspection.path, selected.token, app.getVersion(), preferences, restorePrefs, result => recordBackup(result, 'safety')) }
    finally { backupInProgress = false }
  })

  ipcMain.handle('jdcm:backup-preferences', (event, raw: unknown) => {
    validateSender(event); preferences = parseBackupPreferences(raw)
  })
  ipcMain.handle('jdcm:backup-management', event => { validateSender(event); return requireManager().status(backupInProgress || inspectionInProgress) })
  ipcMain.handle('jdcm:save-backup-settings', (event, raw: unknown) => {
    validateSender(event); requireIdle(); const m=requireManager(); m.saveSettings(raw); retryAfter=0; return m.status(false)
  })
  ipcMain.handle('jdcm:choose-backup-directory', async event => {
    validateSender(event); requireIdle(); const window=BrowserWindow.fromWebContents(event.sender)
    if (!window) throw new Error('Window unavailable')
    inspectionInProgress=true
    try { const result=await dialog.showOpenDialog(window,{title:'Choose backup directory',defaultPath:requireManager().settings.directory,properties:['openDirectory','createDirectory']}); return result.canceled?null:result.filePaths[0]??null }
    finally { inspectionInProgress=false }
  })
  ipcMain.handle('jdcm:backup-now', async (event, raw: unknown) => {
    validateSender(event); requireIdle(); if (!storage) throw new Error('Storage unavailable')
    const m=requireManager(), prefs=parseBackupPreferences(raw); backupInProgress=true
    try { return await m.create(storage.db,app.getVersion(),prefs,'manual') }
    finally { backupInProgress=false }
  })
  ipcMain.handle('jdcm:delete-managed-backup', async (event,id:unknown) => {
    validateSender(event); requireIdle(); const m=requireManager(), entry=m.get(id), window=BrowserWindow.fromWebContents(event.sender)
    if (!window) throw new Error('Window unavailable')
    inspectionInProgress=true
    try {
      const answer=await dialog.showMessageBox(window,{type:'warning',title:'Delete backup?',message:'Permanently remove this backup file?',detail:entry.path,buttons:['Cancel','Delete Backup'],defaultId:0,cancelId:0,noLink:true})
      if (answer.response===1) await m.remove(id)
      return m.status(false)
    } finally { inspectionInProgress=false }
  })
  ipcMain.handle('jdcm:show-managed-backup', (event,id:unknown) => { validateSender(event); const m=requireManager(); shell.showItemInFolder(m.get(id).path) })

  ipcMain.handle('jdcm:export-campaign', async (event, id: unknown) => {
    validateSender(event); requireIdle()
    if (!storage) throw new Error('Storage unavailable')
    const campaign = listCampaigns(storage.db).find(c => c.id === id)
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!campaign || !window) throw new Error('Campaign or window unavailable.')
    backupInProgress = true
    try {
      const result = await dialog.showSaveDialog(window, {title:'Export campaign', defaultPath:join(dataRoot,'exports',`Campaign-${campaign.name.replace(/[^a-zA-Z0-9 _-]/g,'_').trim().slice(0,80) || campaign.id}.jdccmp`), filters:[{name:'JDCM campaign archive',extensions:['jdccmp']}]})
      if (result.canceled || !result.filePath) return null
      const path = /\.jdccmp$/i.test(result.filePath) ? result.filePath : `${result.filePath}.jdccmp`
      return await createBackup(storage.db,dataRoot,path,app.getVersion(),null,campaign.id)
    } finally { backupInProgress=false }
  })
  ipcMain.handle('jdcm:preview-campaign-import', async event => {
    validateSender(event); requireIdle()
    if (!storage) throw new Error('Storage unavailable')
    const window=BrowserWindow.fromWebContents(event.sender)
    if (!window) throw new Error('Window unavailable')
    selectedCampaignArchive=null; inspectionInProgress=true
    try {
      const result=await dialog.showOpenDialog(window,{title:'Import campaign',properties:['openFile'],filters:[{name:'JDCM campaign archive',extensions:['jdccmp']}]})
      if (result.canceled || !result.filePaths[0]) return null
      selectedCampaignArchive=await previewCampaignImport(storage.db,dataRoot,result.filePaths[0]); return selectedCampaignArchive
    } finally { inspectionInProgress=false }
  })
  ipcMain.handle('jdcm:import-campaign', async (event, token: unknown, rawPreferences: unknown, mode: unknown, name: unknown) => {
    validateSender(event); requireIdle()
    if (!storage || !selectedCampaignArchive || token!==selectedCampaignArchive.token || (mode!=='merge' && mode!=='copy') || (mode==='copy' && typeof name!=='string')) throw new Error('Preview the campaign archive before importing.')
    const selected=selectedCampaignArchive, prefs=parseBackupPreferences(rawPreferences)
    selectedCampaignArchive=null; backupInProgress=true
    try { return await restoreBackup(storage.db,dataRoot,selected.inspection.path,selected.token,app.getVersion(),prefs,false,result=>recordBackup(result,'safety'),'jdccmp',mode==='copy' ? name as string : undefined) }
    finally { backupInProgress=false }
  })

  ipcMain.handle('jdcm:list-authored-packages', event => {validateSender(event);if(!storage)throw new Error('Storage unavailable');return listAuthoredPackages(storage.db)})
  ipcMain.handle('jdcm:export-content-package',async(event,raw:unknown,ids:unknown)=>{
    validateSender(event);requireIdle();if(!storage)throw new Error('Storage unavailable')
    const window=BrowserWindow.fromWebContents(event.sender);if(!window)throw new Error('Window unavailable')
    const m=packageMetadata(storage.db,raw);validateSelection(storage.db,ids)
    backupInProgress=true
    try {
      const result=await dialog.showSaveDialog(window,{title:'Export content package',defaultPath:join(dataRoot,'exports',`Package-${m.name.replace(/[^a-zA-Z0-9 _-]/g,'_').slice(0,80)}.jdcpak`),filters:[{name:'JDCM content package',extensions:['jdcpak']}]})
      if(result.canceled||!result.filePath)return null
      const path=/\.jdcpak$/i.test(result.filePath)?result.filePath:`${result.filePath}.jdcpak`
      return await exportContentPackage(storage.db,dataRoot,path,app.getVersion(),raw,ids)
    } finally {backupInProgress=false}
  })
  ipcMain.handle('jdcm:preview-content-package',async event=>{
    validateSender(event);requireIdle();if(!storage)throw new Error('Storage unavailable')
    const window=BrowserWindow.fromWebContents(event.sender);if(!window)throw new Error('Window unavailable')
    selectedPackage=null;inspectionInProgress=true
    try {
      const result=await dialog.showOpenDialog(window,{title:'Import content package',properties:['openFile'],filters:[{name:'JDCM content package',extensions:['jdcpak']}]})
      if(result.canceled||!result.filePaths[0])return null
      selectedPackage=await previewPackageImport(storage.db,dataRoot,result.filePaths[0]);return selectedPackage
    } finally {inspectionInProgress=false}
  })
  ipcMain.handle('jdcm:import-content-package',async(event,token:unknown,raw:unknown,ids:unknown)=>{
    validateSender(event);requireIdle();if(!storage||!selectedPackage||token!==selectedPackage.token)throw new Error('Preview the package before importing.')
    const selected=selectedPackage,prefs=parseBackupPreferences(raw)
    selectedPackage=null;backupInProgress=true
    try{return await restoreBackup(storage.db,dataRoot,selected.inspection.path,selected.token,app.getVersion(),prefs,false,result=>recordBackup(result,'safety'),'jdcpak',undefined,ids)}
    finally{backupInProgress=false}
  })

  ipcMain.handle('jdcm:duplicate-content',(event,raw:unknown)=>{validateSender(event);requireWritableStorage();if(!storage)throw new Error('Storage unavailable');return duplicateContent(storage.db,raw)})
  ipcMain.handle('jdcm:administer-content',(event,raw:unknown,action:unknown,confirmation:unknown)=>{validateSender(event);requireWritableStorage();if(!storage)throw new Error('Storage unavailable');return administerContent(storage.db,raw,action,confirmation,dataRoot)})
  ipcMain.handle('jdcm:list-revisions',(event,id:unknown)=>{validateSender(event);if(!storage)throw new Error('Storage unavailable');return listRevisions(storage.db,id)})
  ipcMain.handle('jdcm:apply-revision',(event,id:unknown,raw:unknown)=>{validateSender(event);requireWritableStorage();if(!storage)throw new Error('Storage unavailable');return applyRevision(storage.db,id,raw)})
  ipcMain.handle('jdcm:list-content', event => { validateSender(event); if (!storage) throw new Error('Storage unavailable'); return listContent(storage.db) })
  ipcMain.handle('jdcm:save-creature-artwork',(event,raw:unknown,existing:unknown,changes:unknown)=>{validateSender(event);requireWritableStorage();if(!storage)throw new Error('Storage unavailable');return saveCreatureArtwork(storage.db,dataRoot,raw,existing,changes)})
  ipcMain.handle('jdcm:get-creature-artwork',(event,id:unknown)=>{validateSender(event);if(!storage)throw new Error('Storage unavailable');return loadCreatureArtwork(storage.db,dataRoot,id)})
  ipcMain.handle('jdcm:save-content', (event, raw: unknown, existing?: unknown) => { validateSender(event); requireWritableStorage(); if (!storage) throw new Error('Storage unavailable'); return saveContent(storage.db,raw,existing) })

  ipcMain.handle('jdcm:list-characters', (event,campaignId:unknown) => {
    validateSender(event); if(!storage)throw new Error('Storage unavailable')
    return listCharacters(storage.db,campaignId)
  })
  ipcMain.handle('jdcm:save-character', (event,campaignId:unknown,input:unknown,existing?:unknown) => {
    validateSender(event);requireWritableStorage();if(!storage||inspectionInProgress)throw new Error('Storage unavailable or busy')
    return saveCharacter(storage.db,campaignId,input,existing)
  })
  ipcMain.handle('jdcm:duplicate-character', (event,campaignId:unknown,identity:unknown) => {
    validateSender(event);requireWritableStorage();if(!storage||inspectionInProgress)throw new Error('Storage unavailable or busy')
    return duplicateCharacter(storage.db,campaignId,identity)
  })
  ipcMain.handle('jdcm:change-character-status', (event,campaignId:unknown,identity:unknown,action:unknown) => {
    validateSender(event);requireWritableStorage();if(!storage||inspectionInProgress)throw new Error('Storage unavailable or busy')
    return changeCharacterStatus(storage.db,campaignId,identity,action)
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
  ipcMain.handle('jdcm:get-campaign-banner', (event, id: unknown, assetId: unknown, revisionId?:unknown) => {
    validateSender(event)
    if (!storage) throw new Error('Storage unavailable')
    return loadCampaignBanner(storage.db, dataRoot, id, assetId,revisionId)
  })

  createWindow()
  scheduleTimer=setInterval(() => void scheduledBackups(), 15_000)
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}).catch((error: unknown) => {
  dialog.showErrorBox('JDCM storage initialization failed', `${String(error)}\n\nData folder: ${dataRoot}\nNo reset was attempted. Keep your database and contact support.`)
  app.quit()
})
app.on('before-quit', (event) => {
  if (backupInProgress || inspectionInProgress) { event.preventDefault(); return }
  if (manager?.settings.onExit && storage && !exitFinished) {
    event.preventDefault(); backupInProgress=true; exitFinished=true
    const m=manager, db=storage.db
    const prefs: BackupPreferences=preferences??{theme:'dark',activeCampaignId:null}
    void m.create(db,app.getVersion(),prefs,'exit').catch(error=>{
      dialog.showErrorBox('Exit backup failed', `${String(error)}\nExisting successful backups have not been rotated by this failed backup.`)
    }).finally(()=>{ backupInProgress=false; app.quit() })
    return
  }
  if (scheduleTimer) clearInterval(scheduleTimer)
  if (storage) { storage.db.close(); storage = undefined }
})
app.on('window-all-closed', () => app.quit())
}
