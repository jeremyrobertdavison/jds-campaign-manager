// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { it } from 'vitest'
import { migrate, migrations, openStorage } from '../../src/main/storage/database'
import { createCampaign, listCampaigns } from '../../src/main/storage/campaigns'

async function withStorage(run: (db: DatabaseSync, root: string) => void | Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), 'jdcm-campaign-test-'))
  try {
    const { db } = await openStorage(root)
    try { await run(db, root) } finally { db.close() }
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }) }
}

it('creates a campaign with a stable identity, owned scope and immutable initial revision', async () => {
  await withStorage(db => {
    assert.deepEqual(listCampaigns(db), [])
    const input = { name: 'Call of the Red', description: 'A new adventure.\nIn Valorstell.' }
    const campaign = createCampaign(db, input)
    assert.deepEqual(listCampaigns(db), [campaign])
    assert.equal(campaign.name, input.name)
    assert.equal(campaign.description, input.description)
    assert.notEqual(campaign.id, campaign.scopeId)
    assert.equal(db.prepare('SELECT owner_record_id FROM scopes WHERE scope_id=?').get(campaign.scopeId)?.owner_record_id, campaign.id)
    const revision = db.prepare('SELECT * FROM revisions WHERE record_id=?').get(campaign.id)!
    const envelope = JSON.parse(String(revision.envelope_json))
    assert.equal(envelope.content.data.description, input.description)
    assert.equal(envelope.content_hash, revision.content_hash)
    assert.equal(envelope.revision_hash, revision.revision_hash)
    assert.equal(db.prepare('SELECT revision_id FROM record_heads WHERE record_id=?').get(campaign.id)?.revision_id, revision.revision_id)
    assert.throws(() => db.exec('UPDATE revisions SET sequence_hint=2'), /immutable revision/)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  })
})

it('creates distinct identities for campaigns with the same name', async () => {
  await withStorage(db => {
    const a = createCampaign(db, { name: 'Adventure', description: 'First' })
    const b = createCampaign(db, { name: 'Adventure', description: 'Second' })
    assert.notEqual(a.id, b.id); assert.notEqual(a.scopeId, b.scopeId)
    assert.equal(listCampaigns(db).length, 2)
    assert.equal(listCampaigns(db).find(c => c.id === a.id)?.description, 'First')
  })
})

it('rejects invalid campaign input and safely stores literal user text', async () => {
  await withStorage(db => {
    for (const bad of [null, { name: ' ', description: '' }, { name: 'a'.repeat(121), description: '' }, { name: 'a', description: 'a'.repeat(10001) }, { name: 'a', description: 42 }, { name: 'a', description: '', id: 'fake' }, {name:'\ud800',description:''}]) assert.throws(() => createCampaign(db, bad))
    assert.deepEqual(listCampaigns(db), [])
    const input = { name: "Alder's Adventure 🎲", description: '<script>not code</script>\nSELECT * FROM records;' }
    assert.equal(createCampaign(db, input).description, input.description)
    assert.equal(listCampaigns(db)[0].name, input.name)
  })
})

it('rolls back the entire campaign when a write fails', async () => {
  await withStorage(db => {
    db.exec("CREATE TRIGGER test_fail BEFORE INSERT ON record_index BEGIN SELECT RAISE(ABORT,'test failure'); END;")
    assert.throws(() => createCampaign(db, { name: 'Rollback', description: '' }), /test failure/)
    for (const table of ['records','revisions','record_heads','record_index']) assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n, 0)
    assert.equal(db.prepare('SELECT count(*) AS n FROM scopes').get()?.n, 1)
    db.exec('DROP TRIGGER test_fail')
    assert.equal(createCampaign(db, { name: 'Success', description: '' }).name, 'Success')
  })
})

it('upgrades a real schema 1 database, preserves installation identity, and reopens saved campaigns', async () => {
  const root = mkdtempSync(join(tmpdir(), 'jdcm-campaign-upgrade-'))
  try {
    mkdirSync(join(root, 'database'))
    const old = new DatabaseSync(join(root, 'database', 'jdcm.sqlite'))
    let identity: string
    try {
      old.exec('PRAGMA foreign_keys=ON;')
      await migrate(old, join(root, 'backups'), migrations.slice(0, 1))
      identity = String(old.prepare('SELECT installation_id FROM installation').get()?.installation_id)
    } finally { old.close() }
    const upgraded = await openStorage(root)
    let id: string
    try {
      assert.equal(upgraded.info.installationId, identity)
      assert.equal(upgraded.info.schemaVersion, 2)
      assert.equal(readdirSync(join(root, 'backups')).filter(f => f.endsWith('.sqlite')).length, 1)
      id = createCampaign(upgraded.db, { name: 'Valorstell', description: 'Persistent' }).id
      const expected = createHash('sha256').update(migrations[0].sql.replace(/\r\n/g, '\n')).digest('hex')
      assert.equal(upgraded.db.prepare('SELECT migration_hash FROM schema_migrations WHERE version=1').get()?.migration_hash, expected)
    } finally { upgraded.db.close() }
    const reopened = await openStorage(root)
    try { assert.equal(listCampaigns(reopened.db)[0].id, id); assert.equal(reopened.info.installationId, identity) }
    finally { reopened.db.close() }
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }) }
})
