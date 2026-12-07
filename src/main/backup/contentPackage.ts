// SPDX-License-Identifier: AGPL-3.0-only
import type { DatabaseSync } from 'node:sqlite'
import { createBackup } from './createBackup'
import { packageMetadata, registerMembership, validateSelection } from '../storage/packages'
// Caller holds the exclusive write gate. Record package membership only if the archive was published.
export async function exportContentPackage(db:DatabaseSync,root:string,path:string,version:string,raw:unknown,selection:unknown) {
  const metadata=packageMetadata(db,raw), ids=validateSelection(db,selection)
  db.exec('BEGIN IMMEDIATE')
  try {
    registerMembership(db,metadata,ids)
    const result=await createBackup(db,root,path,version,null,undefined,{metadata,ids})
    db.exec('COMMIT');return {...result,metadata}
  } catch(e) {db.exec('ROLLBACK');throw e}
}
