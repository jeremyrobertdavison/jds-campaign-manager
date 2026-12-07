// SPDX-License-Identifier: AGPL-3.0-only
import ActionModal from './ActionModal'
import { useState } from 'react'
import type { BackupManagementStatus, BackupSettings, BackupKind } from '../../../shared/backup'
interface Props {
  status: BackupManagementStatus | null
  error: string
  disabled: boolean
  onStatus: (status: BackupManagementStatus) => void
  onBackupNow: () => void
  onInspect: (id: string) => void
  onRestore: (id: string) => void
}
const labels: Record<BackupKind,string> = {daily:'Daily backup',weekly:'Weekly backup',exit:'On-exit backup',manual:'Manual backup',safety:'Pre-restoration safety backup'}
export default function BackupManagement({status,error,disabled,onStatus,onBackupNow,onInspect,onRestore}: Props): React.JSX.Element {
  const [draft,setDraft]=useState<BackupSettings|null>(null)
  const [working,setWorking]=useState(false)
  const [message,setMessage]=useState('')
  const settings=draft??status?.settings
  const blocked=disabled||working
  async function perform(action:()=>Promise<void>): Promise<void> {
    setWorking(true);setMessage('')
    try {await action()} catch(e){setMessage(e instanceof Error?e.message:String(e))} finally {setWorking(false)}
  }
  if (!status || !settings) return <section className="panel"><h2>Backup management</h2><p role={error?'alert':'status'}>{error||'Loading backup settings…'}</p></section>
  const last=status.history.find(e=>e.available)
  const update=(change:Partial<BackupSettings>):void=>setDraft(old=>({...(old??settings),...change}))
  const cancelSettings=():void=>{setDraft(null);setMessage('')}
  return <>
    <section className="panel">
      <h2>Backup status</h2>
      {last ? <p>Last available backup: {new Date(last.createdAt).toLocaleString()} — {labels[last.kind]}</p> : <p>No available backups recorded in history.</p>}
      <p className="muted">Daily: {status.settings.daily?(status.dailyComplete?'Complete today':'Due'):'Disabled'} · Weekly: {status.settings.weekly?(status.weeklyComplete?'Complete this week':'Due'):'Disabled'} · On exit: {status.settings.onExit?'Enabled':'Disabled'}</p>
      {status.busy && <p role="status">A backup operation is in progress.</p>}
      {(error||status.error) && <p role="alert" className="notice">{error||status.error}</p>}
      <button className="primary" disabled={blocked} onClick={onBackupNow}>Backup Now</button>
    </section>
    <section className="panel">
      <h2>Backup settings</h2>
      <p>Daily: {status.settings.daily?'Enabled':'Disabled'} · Weekly: {status.settings.weekly?'Enabled':'Disabled'} · On exit: {status.settings.onExit?'Enabled':'Disabled'}</p>
      <p>Keep last {status.settings.retention} automatic backups.</p><p style={{overflowWrap:'anywhere'}}>{status.settings.directory}</p>
      <button className="outline" disabled={blocked} onClick={()=>{setMessage('');setDraft({...status.settings})}}>Edit Backup Settings</button>
      {message&&!draft&&<p role="status" className="notice">{message}</p>}
    </section>
    {draft&&<ActionModal titleId="backup-settings-title" busy={working} blocked={disabled} initialFocus="#backup-settings-title" onCancel={cancelSettings}><div className="campaign-form"><h2 id="backup-settings-title" tabIndex={-1}>Backup settings</h2>
      <p>Choose any combination. Daily and weekly backups use local calendar days and Monday–Sunday weeks. Missed backups run when JDCM next opens; no backlog is created.</p>
      <p><label><input type="checkbox" checked={settings.daily} disabled={blocked} onChange={e=>update({daily:e.target.checked})}/> Daily</label></p>
      <p><label><input type="checkbox" checked={settings.weekly} disabled={blocked} onChange={e=>update({weekly:e.target.checked})}/> Weekly</label></p>
      <p><label><input type="checkbox" checked={settings.onExit} disabled={blocked} onChange={e=>update({onExit:e.target.checked})}/> On closing JDCM</label></p>
      <p className="muted">Each selected option creates its own backup. No service or Windows scheduled task is installed.</p>
      <h3>Backup destination</h3><p style={{overflowWrap:'anywhere'}}>{settings.directory}</p>
      <div className="controls wrap-controls"><button className="outline" disabled={blocked} onClick={()=>void perform(async()=>{const directory=await window.jdcm.chooseBackupDirectory();if(directory)update({directory})})}>Choose folder</button><button className="outline" disabled={blocked} onClick={()=>update({directory:status.defaultDirectory})}>Reset to default</button></div>
      <h3>Retention</h3>
      <label>Keep last <select value={settings.retention} disabled={blocked} onChange={e=>update({retention:Number(e.target.value)})}>{Array.from({length:10},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select> automatic backups</label>
      <p className="muted">Retention is shared across daily, weekly and on-exit backups. Manual and pre-restoration backups are never automatically deleted. Rotation occurs only after a new verified automatic backup.</p>
      {message && <p role="alert" className="notice">{message}</p>}
      <div className="controls wrap-controls editor-actions"><button className="outline" disabled={working} onClick={cancelSettings}>Cancel changes</button><button className="primary" disabled={blocked} onClick={()=>void perform(async()=>{onStatus(await window.jdcm.saveBackupSettings(settings));setDraft(null);setMessage('Backup settings saved.')})}>{working?'Working…':'Save Settings'}</button></div>
    </div></ActionModal>}
    <section className="panel">
      <h2>Backup history</h2>
      <p className="muted">Backups created after this update appear here. Earlier files can still be inspected and restored using the file picker.</p>
      {!status.history.length && <p>No recorded backups yet.</p>}
      {status.history.map(e=><div className="panel" key={e.archiveId}>
        <h3>{labels[e.kind]}</h3><p>{new Date(e.createdAt).toLocaleString()} · {(e.byteCount/1048576).toFixed(2)} MiB · {e.campaignCount} campaigns</p><p style={{overflowWrap:'anywhere'}}>{e.path}</p>
        {!e.available && <p className="notice">File missing or size changed. Locate the original backup using the file picker.</p>}
        <div className="controls wrap-controls"><button className="outline" disabled={blocked||!e.available} onClick={()=>onInspect(e.archiveId)}>Inspect</button><button className="outline" disabled={blocked||!e.available} onClick={()=>onRestore(e.archiveId)}>Restore</button><button className="outline" disabled={blocked||!e.available} onClick={()=>void perform(()=>window.jdcm.showManagedBackup(e.archiveId))}>Show in folder</button><button className="outline danger" disabled={blocked} onClick={()=>void perform(async()=>{onStatus(await window.jdcm.deleteManagedBackup(e.archiveId))})}>Delete</button></div>
      </div>)}
    </section>
  </>
}
