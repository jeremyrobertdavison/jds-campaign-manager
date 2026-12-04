// SPDX-License-Identifier: AGPL-3.0-only
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrate, migrations, openStorage } from '../../src/main/storage/database'

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'jdcm-vitest-'))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
})

const current = migrations.length

describe('Storage foundation', () => {
  it('initializes storage and applies the current schema', async () => {
    const { db, info } = await openStorage(root)
    try {
      expect(info.status).toBe('Ready')
      expect(info.schemaVersion).toBe(current)
      expect(info.installationId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
      expect(statSync(info.databasePath).isFile()).toBe(true)
      expect(db.prepare('PRAGMA foreign_keys').get()?.foreign_keys).toBe(1)
      expect(db.prepare('PRAGMA journal_mode').get()?.journal_mode).toBe('wal')
    } finally {
      db.close()
    }
  })

  it('retains the installation UUID and does not reapply migrations on reopen', async () => {
    const first = await openStorage(root)
    const id = first.info.installationId
    first.db.close()
    const second = await openStorage(root)
    try {
      expect(second.info.installationId).toBe(id)
      expect(second.db.prepare('SELECT count(*) AS n FROM schema_migrations').get()?.n).toBe(current)
    } finally {
      second.db.close()
    }
  })

  it('rolls back failed migrations without advancing the schema', async () => {
    const { db } = await openStorage(root)
    try {
      const plan = [...migrations, { version: current + 1, sql: 'CREATE TABLE vitest_rollback_probe (id INTEGER PRIMARY KEY); INVALID SQL;' }]
      await expect(migrate(db, join(root, 'backups'), plan)).rejects.toThrow()
      expect(db.prepare('PRAGMA user_version').get()?.user_version).toBe(current)
      expect(db.prepare("SELECT name FROM sqlite_schema WHERE name='vitest_rollback_probe'").get()).toBeUndefined()
      expect(db.prepare('SELECT count(*) AS n FROM schema_migrations').get()?.n).toBe(current)
    } finally {
      db.close()
    }
  })

  it('creates a verified previous-version snapshot before upgrading', async () => {
    const { db, info } = await openStorage(root)
    try {
      const plan = [...migrations, { version: current + 1, sql: 'CREATE TABLE vitest_upgrade_probe (id INTEGER PRIMARY KEY) STRICT;' }]
      const backups = join(root, 'backups')
      await migrate(db, backups, plan)
      expect(db.prepare('PRAGMA user_version').get()?.user_version).toBe(current + 1)
      const snapshots = readdirSync(backups).filter((name) => name.endsWith('.sqlite'))
      expect(snapshots).toHaveLength(1)
      const copy = new DatabaseSync(join(backups, snapshots[0]), { readOnly: true })
      try {
        expect(copy.prepare('PRAGMA integrity_check').get()?.integrity_check).toBe('ok')
        expect(copy.prepare('PRAGMA user_version').get()?.user_version).toBe(current)
        expect(copy.prepare('SELECT installation_id FROM installation').get()?.installation_id).toBe(info.installationId)
      } finally {
        copy.close()
      }
    } finally {
      db.close()
    }
  })

  it('refuses a database with altered migration history', async () => {
    const { db } = await openStorage(root)
    try {
      db.exec("UPDATE schema_migrations SET migration_hash='invalid' WHERE version=1")
    } finally {
      db.close()
    }
    await expect(openStorage(root)).rejects.toThrow(/migration history/)
  })
})
