// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { it } from 'vitest'
import { migrate, migrations, openStorage } from '../../src/main/storage/database'
import { createCampaign, listCampaigns, updateCampaign, listCampaignActivity } from '../../src/main/storage/campaigns'
import { storeBanner, loadCampaignBanner, decodeBannerDraft, readBoundedImage } from '../../src/main/storage/bannerAssets'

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
      assert.equal(upgraded.info.schemaVersion, migrations.length)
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

const redBanner = { originalName: 'red.png', mediaType: 'image/png', base64: 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==' } as const
const blueBanner = { originalName: 'blue.png', mediaType: 'image/png', base64: 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNkYPjPwMDAxMDAwMDAAAALHwEDmIWXfgAAAABJRU5ErkJggg==' } as const

it('edits campaign details with stable identity, immutable ancestry and no-op saves', async () => {
  await withStorage(db => {
    const campaign = createCampaign(db, { name: 'Original', description: 'First' })
    const initial = db.prepare('SELECT revision_id,envelope_json FROM revisions').get()!
    const updated = updateCampaign(db, campaign.id, { name: 'Updated', description: 'Second' })
    assert.deepEqual(updated, { ...campaign, name: 'Updated', description: 'Second' })
    assert.equal(db.prepare('SELECT envelope_json FROM revisions WHERE revision_id=?').get(String(initial.revision_id))?.envelope_json, initial.envelope_json)
    const head = db.prepare('SELECT revision_id FROM record_heads WHERE record_id=?').get(campaign.id)!
    assert.equal(db.prepare('SELECT parent_revision_id FROM revision_parents WHERE child_revision_id=?').get(String(head.revision_id))?.parent_revision_id, initial.revision_id)
    assert.equal(db.prepare('SELECT name FROM record_index WHERE record_id=?').get(campaign.id)?.name, 'Updated')
    updateCampaign(db, campaign.id, { name: 'Updated', description: 'Second' })
    assert.equal(db.prepare('SELECT count(*) AS n FROM revisions').get()?.n, 2)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  })
})

it('copies banner bytes into managed storage, deduplicates bytes and persists after reopening', async () => {
  await withStorage(async (db, root) => {
    const source = join(root, 'original.png')
    writeFileSync(source, Buffer.from(redBanner.base64, 'base64'))
    const draft = { ...redBanner, base64: readBoundedImage(source).toString('base64') }
    const banner = storeBanner(root, draft, 2, 2)
    const a = createCampaign(db, { name: 'A', description: '' }, banner)
    const b = createCampaign(db, { name: 'B', description: '' }, storeBanner(root, draft, 2, 2))
    assert.notEqual(a.bannerAssetId, b.bannerAssetId)
    assert.equal(db.prepare('SELECT count(*) AS n FROM asset_blobs').get()?.n, 1)
    rmSync(source)
    const expected = `data:image/png;base64,${redBanner.base64}`
    assert.equal(loadCampaignBanner(db, root, a.id, a.bannerAssetId), expected)
    assert.equal(loadCampaignBanner(db, root, b.id, a.bannerAssetId), null)
    const reopened = await openStorage(root)
    try { assert.equal(loadCampaignBanner(reopened.db, root, a.id, a.bannerAssetId), expected); assert.equal(listCampaigns(reopened.db).find(c => c.id === a.id)?.bannerAssetId, banner.assetId) }
    finally { reopened.db.close() }
  })
})

it('keeps, replaces and removes banner references without erasing historical assets', async () => {
  await withStorage((db, root) => {
    const first = storeBanner(root, redBanner, 2, 2)
    const campaign = createCampaign(db, { name: 'A', description: '' }, first)
    assert.equal(updateCampaign(db, campaign.id, { name: 'B', description: '' }).bannerAssetId, first.assetId)
    const second = storeBanner(root, blueBanner, 2, 2)
    assert.equal(updateCampaign(db, campaign.id, { name: 'B', description: '' }, second).bannerAssetId, second.assetId)
    assert.equal(loadCampaignBanner(db, root, campaign.id, first.assetId), null)
    assert.equal(loadCampaignBanner(db, root, campaign.id, second.assetId), `data:image/png;base64,${blueBanner.base64}`)
    assert.equal(updateCampaign(db, campaign.id, { name: 'B', description: '' }, null).bannerAssetId, null)
    assert.equal(db.prepare('SELECT count(*) AS n FROM revision_assets').get()?.n, 3)
    assert.equal(db.prepare('SELECT count(*) AS n FROM assets').get()?.n, 2)
    assert.equal(readFileSync(join(root, 'assets', 'blobs', first.sha256.slice(0, 2), first.sha256)).toString('base64'), redBanner.base64)
  })
})

it('rejects invalid image input and safely falls back for a missing or damaged managed blob', async () => {
  await withStorage((db, root) => {
    for (const invalid of [null, { ...redBanner, originalName: '../bad.png' }, { ...redBanner, mediaType: 'image/jpeg' }, { ...redBanner, base64: 'YWJj' }, { ...redBanner, base64: 'A'.repeat(14_000_000) }]) assert.throws(() => decodeBannerDraft(invalid))
    assert.throws(() => storeBanner(root, redBanner, 9000, 2))
    const banner = storeBanner(root, redBanner, 2, 2)
    const campaign = createCampaign(db, { name: 'A', description: '' }, banner)
    const path = join(root, 'assets', 'blobs', banner.sha256.slice(0, 2), banner.sha256)
    writeFileSync(path, 'damaged')
    assert.equal(loadCampaignBanner(db, root, campaign.id, banner.assetId), null)
    rmSync(path)
    assert.equal(loadCampaignBanner(db, root, campaign.id, banner.assetId), null)
    assert.equal(listCampaigns(db)[0].bannerAssetId, banner.assetId)
  })
})

it('rolls back revision and asset metadata when a campaign edit fails', async () => {
  await withStorage((db, root) => {
    const campaign = createCampaign(db, { name: 'Original', description: '' })
    const banner = storeBanner(root, redBanner, 2, 2)
    db.exec("CREATE TRIGGER fail_edit BEFORE UPDATE ON record_index BEGIN SELECT RAISE(ABORT,'edit failure'); END;")
    assert.throws(() => updateCampaign(db, campaign.id, { name: 'New', description: '' }, banner), /edit failure/)
    assert.deepEqual(listCampaigns(db), [campaign])
    assert.equal(db.prepare('SELECT count(*) AS n FROM revisions').get()?.n, 1)
    for (const table of ['assets', 'asset_blobs', 'revision_assets', 'blob_presence', 'revision_parents']) assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n, 0)
  })
})

it('upgrades schema 2 without altering existing campaign identities or revision envelopes', async () => {
  const root = mkdtempSync(join(tmpdir(), 'jdcm-banner-upgrade-'))
  try {
    mkdirSync(join(root, 'database'))
    const old = new DatabaseSync(join(root, 'database', 'jdcm.sqlite'))
    let original: string, id: string
    try {
      old.exec('PRAGMA foreign_keys=ON;')
      await migrate(old, join(root, 'backups'), migrations.slice(0, 2))
      id = createCampaign(old, { name: 'Existing', description: 'Keep me' }).id
      original = String(old.prepare('SELECT envelope_json FROM revisions').get()?.envelope_json)
    } finally { old.close() }
    const { db, info } = await openStorage(root)
    try {
      assert.equal(info.schemaVersion, 3)
      assert.equal(listCampaigns(db)[0].id, id)
      assert.equal(listCampaigns(db)[0].bannerAssetId, null)
      assert.equal(db.prepare('SELECT envelope_json FROM revisions').get()?.envelope_json, original)
      assert.equal(readdirSync(join(root, 'backups')).filter(f => f.endsWith('.sqlite')).length, 1)
    } finally { db.close() }
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }) }
})

it('reports actual creation and edits in revision order, ignoring no-op saves', async () => {
  await withStorage(db => {
    const campaign = createCampaign(db, { name: 'Original', description: '' })
    updateCampaign(db, campaign.id, { name: 'Renamed', description: 'New description' })
    updateCampaign(db, campaign.id, { name: 'Renamed', description: 'New description' })
    const activity = listCampaignActivity(db, campaign.id)
    assert.deepEqual(activity.map(a => [a.kind, a.changes]), [['updated', ['name', 'description']], ['created', []]])
    assert.equal(activity[1].occurredAt, campaign.createdAt)
    assert.equal(activity[0].revisionId, db.prepare('SELECT revision_id FROM record_heads WHERE record_id=?').get(campaign.id)?.revision_id)
  })
})

it('reports banner changes from immutable history, including after reopening', async () => {
  await withStorage(async (db, root) => {
    const campaign = createCampaign(db, { name: 'Art', description: '' })
    const input = { name: 'Art', description: '' }
    updateCampaign(db, campaign.id, input, storeBanner(root, redBanner, 2, 2))
    updateCampaign(db, campaign.id, input, storeBanner(root, blueBanner, 2, 2))
    updateCampaign(db, campaign.id, input, null)
    const expected = [['banner-removed'], ['banner-replaced'], ['banner-added'], []]
    assert.deepEqual(listCampaignActivity(db, campaign.id).map(a => a.changes), expected)
    const reopened = await openStorage(root)
    try { assert.deepEqual(listCampaignActivity(reopened.db, campaign.id).map(a => a.changes), expected) }
    finally { reopened.db.close() }
  })
})

it('isolates activity by campaign identity and rejects unavailable or invalid identities', async () => {
  await withStorage(db => {
    const a = createCampaign(db, { name: 'Same name', description: '' })
    const b = createCampaign(db, { name: 'Same name', description: '' })
    updateCampaign(db, a.id, { name: 'A only', description: '' })
    assert.equal(listCampaignActivity(db, a.id).length, 2)
    assert.equal(listCampaignActivity(db, b.id).length, 1)
    assert.throws(() => listCampaignActivity(db, b.scopeId), /unavailable/)
    for (const invalid of [null, {}, "' OR 1=1", '00000000-0000-4000-8000-000000000099']) assert.throws(() => listCampaignActivity(db, invalid))
  })
})

it('limits recent activity to the latest ten revisions without modifying history', async () => {
  await withStorage(db => {
    const campaign = createCampaign(db, { name: 'History', description: '' })
    for (let n = 1; n <= 12; n++) updateCampaign(db, campaign.id, { name: 'History', description: String(n) })
    const activity = listCampaignActivity(db, campaign.id)
    const expected = db.prepare('SELECT revision_id FROM revisions WHERE record_id=? ORDER BY sequence_hint DESC LIMIT 10').all(campaign.id).map(row => row.revision_id)
    assert.deepEqual(activity.map(a => a.revisionId), expected)
    assert.equal(db.prepare('SELECT count(*) AS n FROM revisions WHERE record_id=?').get(campaign.id)?.n, 13)
  })
})
