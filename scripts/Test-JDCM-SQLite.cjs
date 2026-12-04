// SPDX-License-Identifier: AGPL-3.0-only
// Development-only SQLite compatibility test. Never opens JDCM user data.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

async function run() {
  console.log(`Runtime: Electron ${process.versions.electron || 'not running (Node-only check)'}, Node ${process.versions.node}`)
  const { DatabaseSync, backup } = require('node:sqlite')
  const schema = fs.readFileSync(path.join(__dirname, '..', 'schemas', 'JDCM_REFERENCE_SCHEMA.sql'), 'utf8')
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'jdcm-sqlite-test-'))
  const source = path.join(temp, 'source.sqlite')
  const snapshot = path.join(temp, 'backup.sqlite')
  let db, copy
  let passed = 0
  const pass = (name) => { passed++; console.log(`PASS: ${name}`) }
  try {
    db = new DatabaseSync(source, { allowExtension: false })
    const version = db.prepare('SELECT sqlite_version() AS version').get().version
    console.log(`SQLite: ${version}`)
    pass('DB-01 - Built-in SQLite opens a temporary database')
    db.exec('PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;')
    assert.equal(db.prepare('PRAGMA journal_mode=WAL').get().journal_mode, 'wal')
    assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1)
    assert.equal(db.prepare('PRAGMA synchronous').get().synchronous, 2)
    pass('DB-02 - WAL, foreign keys and full synchronous mode')
    db.exec(schema)
    assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name='revisions'").get().n, 1)
    assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0)
    pass('DB-03 - Repository reference schema loads')
    db.exec('CREATE TABLE smoke_parent(id INTEGER PRIMARY KEY, payload TEXT NOT NULL CHECK(json_valid(payload))) STRICT; CREATE TABLE smoke_child(id INTEGER PRIMARY KEY, parent_id INTEGER NOT NULL REFERENCES smoke_parent(id)) STRICT;')
    db.prepare('INSERT INTO smoke_parent VALUES(?, ?)').run(1, JSON.stringify({ name: 'Example creature' }))
    assert.equal(db.prepare("SELECT json_extract(payload, '$.name') AS name FROM smoke_parent WHERE id=?").get(1).name, 'Example creature')
    assert.throws(() => db.prepare('INSERT INTO smoke_parent VALUES(?, ?)').run(2, 'not json'), /constraint/i)
    assert.throws(() => db.prepare('INSERT INTO smoke_child VALUES(?, ?)').run(1, 999), /foreign key/i)
    assert.throws(() => db.prepare('INSERT INTO smoke_child VALUES(?, ?)').run('not integer', 1), /datatype|integer|constraint/i)
    pass('DB-04 - JSON, parameter binding, STRICT and foreign key constraints')
    db.exec('CREATE VIRTUAL TABLE smoke_search USING fts5(body);')
    db.prepare('INSERT INTO smoke_search(body) VALUES(?)').run('spectral revenant')
    assert.equal(db.prepare('SELECT count(*) AS n FROM smoke_search WHERE smoke_search MATCH ?').get('revenant').n, 1)
    pass('DB-05 - FTS5 full-text search')
    db.exec('PRAGMA user_version=1; BEGIN IMMEDIATE; CREATE TABLE smoke_migration(id INTEGER PRIMARY KEY); PRAGMA user_version=2; ROLLBACK;')
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 1)
    assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name='smoke_migration'").get().n, 0)
    pass('DB-06 - Transactional DDL and schema version rollback')
    db.exec('BEGIN IMMEDIATE; INSERT INTO smoke_parent VALUES(3,\'{}\'); ROLLBACK;')
    assert.equal(db.prepare('SELECT count(*) AS n FROM smoke_parent').get().n, 1)
    pass('DB-07 - Data transaction rollback')
    await backup(db, snapshot)
    copy = new DatabaseSync(snapshot, { readOnly: true, allowExtension: false })
    assert.equal(copy.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
    assert.equal(copy.prepare('PRAGMA foreign_key_check').all().length, 0)
    assert.equal(copy.prepare('SELECT count(*) AS n FROM smoke_parent').get().n, 1)
    assert.equal(copy.prepare('PRAGMA user_version').get().user_version, 1)
    pass('DB-08 - Online SQLite backup and snapshot verification')
    copy.close(); copy = undefined
    db.close(); db = undefined
    db = new DatabaseSync(source, { allowExtension: false })
    assert.equal(db.prepare('SELECT count(*) AS n FROM smoke_parent').get().n, 1)
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
    pass('DB-09 - Database reopens with persistent data and valid integrity')
    console.log(`RESULT: ${passed}/9 passed (${process.versions.electron ? 'Electron runtime' : 'Node-only; Electron still unverified'})`)
  } finally {
    try { if (copy) copy.close() } finally {
      try { if (db) db.close() } finally { fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }) }
    }
  }
}
function failed(error) { console.error('FAIL:', error); return 1 }
if (process.versions.electron && process.type === 'browser') {
  const { app } = require('electron')
  app.whenReady().then(run).then(() => app.exit(0), error => app.exit(failed(error)))
} else {
  run().catch(error => { process.exitCode = failed(error) })
}
