// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  titleId: string
  children: ReactNode
  onCancel: () => void
  busy?: boolean
  blocked?: boolean
  compact?: boolean
  wide?: boolean
  initialFocus?: string
  canCancel?: () => boolean
}

/** Mount only while open. Native modal top layer keeps the workspace inert. */
export default function ActionModal({titleId,children,onCancel,busy=false,blocked=false,compact=false,wide=false,initialFocus,canCancel}:Props):React.JSX.Element {
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=ref.current
    if(!dialog)return
    if(!dialog.open)dialog.showModal()
    if(initialFocus)dialog.querySelector<HTMLElement>(initialFocus)?.focus({preventScroll:true})
    dialog.scrollTop=0
    return()=>{if(dialog.open)dialog.close()}
  },[initialFocus])
  return <dialog ref={ref} className={`campaign-dialog${compact?' campaign-confirm':wide?' action-dialog-wide':''}`} aria-labelledby={titleId} aria-busy={busy} onCancel={event=>{if(event.target!==event.currentTarget)return;event.preventDefault();if(!busy&&(!canCancel||canCancel()))onCancel()}}>{blocked&&!busy&&<p role="status" className="notice action-blocked">Another operation is in progress. Changes are temporarily unavailable; you can still cancel this dialog.</p>}{children}</dialog>
}
