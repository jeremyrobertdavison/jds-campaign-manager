// SPDX-License-Identifier: AGPL-3.0-only
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, existsSync, lstatSync, readFileSync, writeFileSync, renameSync, rmSync, realpathSync } from 'node:fs'
import { join, relative, isAbsolute, sep, dirname, basename } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { BackupSettings, BackupKind, BackupResult, BackupPreferences, BackupManagementStatus } from '../../shared/backup'
import { createBackup } from './createBackup'
import { inspectBackup } from './inspectBackup'

type HistoryEntry = BackupResult & {kind: BackupKind}
type State = {settings: BackupSettings; history: HistoryEntry[]; daily: string; weekly: string}
const automatic = (kind: BackupKind): boolean => kind === 'daily' || kind === 'weekly' || kind === 'exit'
const within = (parent: string, child: string): boolean => { const r = relative(parent, child); return r === '' || (!isAbsolute(r) && r !== '..' && !r.startsWith(`..${sep}`)) }
export function dayKey(date: Date): string { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}` }
export function weekKey(date: Date): string { const monday = new Date(date.getFullYear(),date.getMonth(),date.getDate()); monday.setDate(monday.getDate() - (monday.getDay()+6)%7); return dayKey(monday) }
export function dueBackups(settings: BackupSettings, last: {daily: string; weekly: string}, now: Date): ('daily'|'weekly')[] {
  const due: ('daily'|'weekly')[] = []
  if (settings.daily && last.daily < dayKey(now)) due.push('daily')
  if (settings.weekly && last.weekly < weekKey(now)) due.push('weekly')
  return due
}
export function parseSettings(raw: unknown): BackupSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid backup settings.')
  const s = raw as Record<string,unknown>
  if (typeof s.daily !== 'boolean' || typeof s.weekly !== 'boolean' || typeof s.onExit !== 'boolean' || typeof s.retention !== 'number' || !Number.isInteger(s.retention) || s.retention < 1 || s.retention > 10 || typeof s.directory !== 'string' || !isAbsolute(s.directory)) throw new Error('Choose a backup directory and a retention count from 1 to 10.')
  return {daily:s.daily,weekly:s.weekly,onExit:s.onExit,retention:s.retention,directory:s.directory}
}
function validEntry(raw: unknown): raw is HistoryEntry {
  if (!raw || typeof raw !== 'object') return false
  const e=raw as HistoryEntry
  return typeof e.path==='string' && isAbsolute(e.path) && /\.jdcbak$/i.test(e.path) && typeof e.archiveId==='string' && /^[a-f0-9-]{36}$/i.test(e.archiveId) && typeof e.sha256==='string' && /^[a-f0-9]{64}$/.test(e.sha256) && typeof e.createdAt==='string' && Number.isFinite(Date.parse(e.createdAt)) && ['manual','safety','daily','weekly','exit'].includes(e.kind) && [e.byteCount,e.campaignCount,e.recordCount,e.revisionCount,e.blobCount].every(n=>Number.isSafeInteger(n)&&n>=0)
}
export class BackupManager {
  private state: State
  private readonly file: string
  readonly defaultDirectory: string
  error = ''
  constructor(private readonly root: string) {
    this.defaultDirectory = join(root,'backups'); this.file=join(root,'backup-management.json')
    this.state={settings:{daily:true,weekly:false,onExit:false,retention:3,directory:this.defaultDirectory},history:[],daily:'',weekly:''}
    if (existsSync(this.file)) {
      const s = JSON.parse(readFileSync(this.file,'utf8')) as State
      if (!Array.isArray(s.history) || !s.history.every(validEntry) || new Set(s.history.map(e=>e.archiveId)).size!==s.history.length || ![s.daily,s.weekly].every(v=>typeof v==='string' && /^(?:\d{4}-\d{2}-\d{2})?$/.test(v))) throw new Error('Backup management history is invalid. Existing backup files have not been changed.')
      this.state={...s,settings:parseSettings(s.settings)}
    }
  }
  private commit(next: State): void {
    const temp=`${this.file}.${randomUUID()}.tmp`
    try { writeFileSync(temp,JSON.stringify(next,null,2)+'\n',{flag:'wx',mode:0o600}); renameSync(temp,this.file); this.state=next }
    finally { rmSync(temp,{force:true}) }
  }
  get settings(): BackupSettings { return {...this.state.settings} }
  saveSettings(raw: unknown): void {
    const s=parseSettings(raw), directory=realpathSync(s.directory), root=realpathSync(this.root), backupRoot=realpathSync(this.defaultDirectory)
    if (!lstatSync(directory).isDirectory() || (within(root,directory) && !within(backupRoot,directory))) throw new Error('Choose the backups directory or a directory outside JDCM’s data folder.')
    this.commit({...this.state,settings:{...s,directory}})
  }
  due(now=new Date()): ('daily'|'weekly')[] { return dueBackups(this.state.settings,this.state,now) }
  status(busy: boolean, now=new Date()): BackupManagementStatus {
    return {settings:this.settings,defaultDirectory:this.defaultDirectory,history:this.state.history.map(e=>({...e,available:this.available(e)})),busy,error:this.error,dailyComplete:this.state.daily===dayKey(now),weeklyComplete:this.state.weekly===weekKey(now)}
  }
  private available(e: HistoryEntry): boolean { try { const s=lstatSync(e.path); return s.isFile() && s.size===e.byteCount } catch { return false } }
  get(id: unknown): HistoryEntry { const e=this.state.history.find(x=>x.archiveId===id); if (!e) throw new Error('Backup not found in history.'); return e }
  record(result: BackupResult, kind: BackupKind, now=new Date()): void {
    const entry={...result,kind}; if (!validEntry(entry)) throw new Error('Invalid backup history entry.')
    this.commit({...this.state,history:[entry,...this.state.history.filter(e=>e.archiveId!==entry.archiveId)],daily:kind==='daily'?dayKey(now):this.state.daily,weekly:kind==='weekly'?weekKey(now):this.state.weekly})
  }
  async remove(id: unknown): Promise<void> {
    const e=this.get(id)
    // Never delete a replaced file, symlink, or arbitrary path submitted by the renderer.
    if (!existsSync(e.path)) { this.commit({...this.state,history:this.state.history.filter(x=>x.archiveId!==e.archiveId)}); return }
    if (!this.available(e) || join(realpathSync(dirname(e.path)),basename(e.path))!==e.path) throw new Error('Backup location or size changed. Remove it manually if desired.')
    const hash=createHash('sha256'); for await (const chunk of createReadStream(e.path)) hash.update(chunk)
    if (hash.digest('hex')!==e.sha256) throw new Error('Backup file changed. It was not deleted.')
    rmSync(e.path); this.commit({...this.state,history:this.state.history.filter(x=>x.archiveId!==e.archiveId)})
  }
  async create(db: DatabaseSync, version: string, preferences: BackupPreferences, kind: Exclude<BackupKind,'safety'>, now=new Date()): Promise<BackupResult> {
    const name=`JDCM-${kind}-${randomUUID()}.jdcbak`
    const result=await createBackup(db,this.root,join(this.settings.directory,name),version,preferences)
    // Retention is allowed only after independent verification and durable history registration.
    const verified=await inspectBackup(this.root,result.path)
    if (verified.archiveId!==result.archiveId) throw new Error('New backup failed archive identity verification.')
    this.record(result,kind,now)
    this.error=''
    if (automatic(kind)) {
      const old=this.state.history.filter(e=>automatic(e.kind)).slice(this.settings.retention)
      for (const entry of old) { try { await this.remove(entry.archiveId) } catch (err) { this.error=`Backup succeeded; retention could not remove ${entry.path}: ${String(err)}` } }
    }
    return result
  }
}
