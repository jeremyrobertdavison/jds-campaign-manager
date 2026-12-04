// SPDX-License-Identifier: AGPL-3.0-only
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync, backup } from 'node:sqlite'

export interface StorageInfo {
  status: 'Ready'
  dataDirectory: string
  databasePath: string
  installationId: string
  schemaVersion: number
  sqliteVersion: string
}
export interface Migration { version: number; sql: string }
// Never edit an applied migration. Add a new numbered entry instead.
export const migrations: readonly Migration[] = [{
  version: 1,
  sql: `CREATE TABLE installation (
    singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
    installation_id TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    schema_version INTEGER NOT NULL CHECK(schema_version > 0)
  ) STRICT;
  CREATE TABLE schema_migrations (
    version INTEGER PRIMARY KEY CHECK(version > 0),
    applied_at TEXT NOT NULL,
    migration_hash TEXT NOT NULL
  ) STRICT;`
}]

function hash(migration: Migration): string {
  return createHash('sha256').update(migration.sql.replace(/\r\n/g, '\n')).digest('hex')
}
function version(db: DatabaseSync): number {
  return Number(db.prepare('PRAGMA user_version').get()?.user_version)
}
function verify(db: DatabaseSync): void {
  const rows = db.prepare('PRAGMA integrity_check').all()
  if (rows.length !== 1 || rows[0].integrity_check !== 'ok' || db.prepare('PRAGMA foreign_key_check').all().length !== 0) {
    throw new Error('Database integrity verification failed.')
  }
}
function validateLedger(db: DatabaseSync, current: number, plan: readonly Migration[]): void {
  if (!Number.isSafeInteger(current) || current < 0 || current > plan.length) {
    throw new Error('Unsupported database schema version; use a compatible JDCM release.')
  }
  if (current === 0) {
    if (db.prepare("SELECT name FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'").all().length !== 0) {
      throw new Error('Unrecognized unversioned database. No migration was applied.')
    }
    return
  }
  const rows = db.prepare('SELECT version, migration_hash FROM schema_migrations ORDER BY version').all()
  if (rows.length !== current || rows.some((row, i) => row.version !== i + 1 || row.migration_hash !== hash(plan[i]))) {
    throw new Error('Database migration history does not match this application.')
  }
  const installation = db.prepare('SELECT installation_id, schema_version FROM installation WHERE singleton=1').get()
  if (!installation || installation.schema_version !== current || typeof installation.installation_id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(installation.installation_id)) {
    throw new Error('Installation metadata is invalid or inconsistent.')
  }
}

// Trusted, checked-in migration SQL only; no transaction controls inside migration SQL.
export async function migrate(db: DatabaseSync, backupDirectory: string, plan: readonly Migration[] = migrations): Promise<void> {
  if (plan.length === 0 || plan.some((m, i) => m.version !== i + 1)) throw new Error('Invalid migration sequence.')
  const current = version(db)
  validateLedger(db, current, plan)
  if (current === plan.length) return
  verify(db)
  if (current > 0) {
    mkdirSync(backupDirectory, { recursive: true })
    const snapshot = join(backupDirectory, `pre-migration-v${current}-${randomUUID()}.sqlite`)
    await backup(db, snapshot)
    const copy = new DatabaseSync(snapshot, { readOnly: true, allowExtension: false })
    try { verify(copy); validateLedger(copy, current, plan) } finally { copy.close() }
  }
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const migration of plan.slice(current)) {
      db.exec(migration.sql)
      const now = new Date().toISOString()
      if (migration.version === 1) {
        db.prepare('INSERT INTO installation VALUES (1, ?, ?, 1)').run(randomUUID(), now)
      } else {
        db.prepare('UPDATE installation SET schema_version=? WHERE singleton=1').run(migration.version)
      }
      db.prepare('INSERT INTO schema_migrations VALUES (?, ?, ?)').run(migration.version, now, hash(migration))
      db.exec(`PRAGMA user_version=${migration.version}`)
    }
    validateLedger(db, plan.length, plan)
    verify(db)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export async function openStorage(root: string): Promise<{ db: DatabaseSync; info: StorageInfo }> {
  for (const sub of ['database', 'assets/blobs', 'staging', 'backups', 'exports', 'cache', 'logs']) {
    mkdirSync(join(root, sub), { recursive: true })
  }
  const databasePath = join(root, 'database', 'jdcm.sqlite')
  const db = new DatabaseSync(databasePath, { allowExtension: false })
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF;')
    // Refuse unknown/newer schemas before changing persistent journal settings.
    validateLedger(db, version(db), migrations)
    if (db.prepare('PRAGMA journal_mode=WAL').get()?.journal_mode !== 'wal') throw new Error('Could not enable WAL.')
    db.exec('PRAGMA synchronous=FULL;')
    if (db.prepare('PRAGMA foreign_keys').get()?.foreign_keys !== 1) throw new Error('Foreign keys are not enabled.')
    await migrate(db, join(root, 'backups'))
    const installation = db.prepare('SELECT installation_id FROM installation WHERE singleton=1').get()
    return { db, info: { status: 'Ready', dataDirectory: root, databasePath,
      installationId: String(installation?.installation_id), schemaVersion: version(db),
      sqliteVersion: String(db.prepare('SELECT sqlite_version() AS v').get()?.v) } }
  } catch (error) { db.close(); throw error }
}
