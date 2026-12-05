// SPDX-License-Identifier: AGPL-3.0-only
// Tests the production storage module in an isolated temporary directory.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const ts = require('typescript')
const { DatabaseSync } = require('node:sqlite')

async function run() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'jdcm-storage-'))
  let db
  let passed = 0
  const pass = (text) => { passed++; console.log(`PASS: ${text}`) }
  try {
    const input = fs.readFileSync(path.join(__dirname, '../src/main/storage/database.ts'), 'utf8')
    const file = path.join(temp, 'database.cjs')
    fs.writeFileSync(file, ts.transpileModule(input, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText)
    const { openStorage, migrate, migrations } = require(file)
    const current = migrations.length
    const root = path.join(temp, 'data')
    let storage = await openStorage(root); db = storage.db
    const id = storage.info.installationId
    assert.equal(storage.info.schemaVersion, current)
    assert.equal(storage.info.status, 'Ready')
    assert.match(id, /^[0-9a-f-]{36}$/)
    assert.ok(fs.existsSync(storage.info.databasePath))
    pass('ST-01 - New storage and installation UUID created')
    for (const folder of ['database', 'assets/blobs', 'staging', 'backups', 'exports', 'cache', 'logs']) assert.ok(fs.statSync(path.join(root, folder)).isDirectory())
    assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1)
    assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode, 'wal')
    assert.equal(db.prepare('PRAGMA synchronous').get().synchronous, 2)
    pass('ST-02 - Storage layout and safe connection settings')
    db.close(); db = undefined
    storage = await openStorage(root); db = storage.db
    assert.equal(storage.info.installationId, id)
    assert.equal(db.prepare('SELECT count(*) AS n FROM schema_migrations').get().n, current)
    pass('ST-03 - Reopen preserves identity and migration is idempotent')
    const backups = path.join(root, 'backups')
    const failed = [...migrations, {version: current + 1, sql: 'CREATE TABLE rollback_probe (id INTEGER PRIMARY KEY); INVALID SQL;'}]
    await assert.rejects(migrate(db, backups, failed))
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, current)
    assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name='rollback_probe'").get().n, 0)
    assert.equal(db.prepare('SELECT count(*) AS n FROM schema_migrations').get().n, current)
    pass('ST-04 - Failed migration rolls back schema and ledger')
    const next = [...migrations, {version: current + 1, sql: 'CREATE TABLE upgrade_probe (id INTEGER PRIMARY KEY) STRICT;'}]
    await migrate(db, backups, next)
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, current + 1)
    assert.equal(db.prepare('SELECT schema_version FROM installation').get().schema_version, current + 1)
    assert.equal(db.prepare('SELECT count(*) AS n FROM schema_migrations').get().n, current + 1)
    pass('ST-05 - Valid upgrade updates schema and ledger together')
    const snapshots = fs.readdirSync(backups).filter(n => n.endsWith('.sqlite'))
    assert.equal(snapshots.length, 2)
    for (const name of snapshots) {
      const copy = new DatabaseSync(path.join(backups, name), {readOnly:true})
      try {
        assert.equal(copy.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
        assert.equal(copy.prepare('PRAGMA user_version').get().user_version, current)
        assert.equal(copy.prepare('SELECT installation_id FROM installation').get().installation_id, id)
      } finally { copy.close() }
    }
    pass('ST-06 - Pre-upgrade backups contain valid previous schema and identity')
    db.close(); db = undefined
    await assert.rejects(openStorage(root), /Unsupported database schema/)
    pass('ST-07 - Older application refuses newer schema')
    const other = path.join(temp, 'other')
    const another = await openStorage(other); db = another.db
    assert.notEqual(another.info.installationId, id)
    db.exec("UPDATE schema_migrations SET migration_hash='invalid'")
    db.close(); db = undefined
    await assert.rejects(openStorage(other), /migration history/)
    pass('ST-08 - Independent installation ID and tampered ledger refusal')
    const unknown = path.join(temp, 'unknown', 'database'); fs.mkdirSync(unknown, {recursive:true})
    db = new DatabaseSync(path.join(unknown, 'jdcm.sqlite')); db.exec('CREATE TABLE unrelated (x TEXT); INSERT INTO unrelated VALUES (\'keep\')'); db.close(); db = undefined
    await assert.rejects(openStorage(path.dirname(unknown)), /Unrecognized unversioned/)
    db = new DatabaseSync(path.join(unknown, 'jdcm.sqlite')); assert.equal(db.prepare('SELECT x FROM unrelated').get().x, 'keep'); db.close(); db = undefined
    pass('ST-09 - Unknown database refused without erasing records')
    console.log(`RESULT: ${passed}/9 passed (${process.versions.electron ? 'Electron runtime' : 'Node-only check'})`)
  } finally { if (db) db.close(); fs.rmSync(temp, {recursive:true, force:true, maxRetries:5, retryDelay:100}) }
}
if (process.versions.electron && process.type === 'browser') {
  const { app } = require('electron')
  app.whenReady().then(run).then(() => app.exit(0), error => {console.error(error); app.exit(1)})
} else { run().catch(error => {console.error(error); process.exitCode = 1}) }
