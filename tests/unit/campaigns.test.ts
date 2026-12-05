// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { it } from 'vitest'
import { migrate, migrations, openStorage } from '../../src/main/storage/database'
import { createCampaign, listCampaigns, updateCampaign, listCampaignActivity, changeCampaignStatus, purgeCampaign } from '../../src/main/storage/campaigns'
import { filterCampaigns } from '../../src/shared/campaign'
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
    assert.deepEqual(updated, { ...campaign, name: 'Updated', description: 'Second', updatedAt: String(db.prepare('SELECT created_at FROM revisions WHERE record_id=? ORDER BY sequence_hint DESC LIMIT 1').get(campaign.id)?.created_at) })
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

it('searches campaign names and descriptions within the selected lifecycle and sorts without mutating input', async () => {
  await withStorage(db => {
    const a = createCampaign(db, { name: 'Zebra', description: 'Ocean adventure' })
    const b = createCampaign(db, { name: 'Alpha', description: 'Forest adventure' })
    const c = createCampaign(db, { name: 'Ocean archive', description: '' })
    changeCampaignStatus(db, c.id, 'archive', 'active')
    // Fixed timestamps make date-sort tests deterministic even in a fast test run.
    const data = listCampaigns(db).map(row => row.id === a.id ? { ...row, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-03-01T00:00:00.000Z' } : row.id === b.id ? { ...row, createdAt: '2026-02-01T00:00:00.000Z', updatedAt: '2026-02-01T00:00:00.000Z' } : row)
    const original = data.map(row => row.id)
    assert.deepEqual(filterCampaigns(data, 'active', ' OCEAN ', 'name').map(row => row.id), [a.id])
    assert.deepEqual(filterCampaigns(data, 'active', 'ALPHA', 'name').map(row => row.id), [b.id])
    assert.deepEqual(filterCampaigns(data, 'archived', 'ocean', 'name').map(row => row.id), [c.id])
    assert.deepEqual(filterCampaigns(data, 'deleted', '', 'name'), [])
    assert.deepEqual(filterCampaigns(data, 'active', '', 'name').map(row => row.id), [b.id,a.id])
    assert.deepEqual(filterCampaigns(data, 'active', '', 'created').map(row => row.id), [b.id,a.id])
    assert.deepEqual(filterCampaigns(data, 'active', '', 'modified').map(row => row.id), [a.id,b.id])
    assert.deepEqual(data.map(row => row.id), original)
  })
})

it('archives and restores campaigns with intact identity, scope, revision ancestry and artwork', async () => {
  await withStorage((db, root) => {
    const a = createCampaign(db, { name: 'Keep', description: 'History' }, storeBanner(root, redBanner, 2, 2))
    const b = createCampaign(db, { name: 'Other', description: '' })
    const initial = db.prepare('SELECT revision_id,envelope_json FROM revisions WHERE record_id=?').get(a.id)!
    const archived = changeCampaignStatus(db, a.id, 'archive', 'active')
    assert.equal(archived.status, 'archived')
    assert.equal(archived.scopeId, a.scopeId)
    assert.equal(archived.bannerAssetId, a.bannerAssetId)
    assert.deepEqual(filterCampaigns(listCampaigns(db), 'active', '', 'name'), [b])
    assert.equal(loadCampaignBanner(db, root, a.id, a.bannerAssetId), `data:image/png;base64,${redBanner.base64}`)
    const restored = changeCampaignStatus(db, a.id, 'restore', 'archived')
    assert.deepEqual(restored, { ...a, updatedAt: restored.updatedAt })
    assert.equal(db.prepare('SELECT envelope_json FROM revisions WHERE revision_id=?').get(String(initial.revision_id))?.envelope_json, initial.envelope_json)
    assert.equal(db.prepare('SELECT count(*) AS n FROM revision_assets').get()?.n, 3)
    assert.equal(db.prepare('SELECT count(*) AS n FROM revision_parents WHERE record_id=?').get(a.id)?.n, 2)
    assert.equal(db.prepare('SELECT lifecycle FROM record_index WHERE record_id=?').get(a.id)?.lifecycle, 'active')
    assert.deepEqual(listCampaignActivity(db, a.id).map(event => event.changes), [['restored'], ['archived'], []])
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  })
})

it('moves active and archived campaigns to recoverable trash without deleting records or assets', async () => {
  await withStorage((db, root) => {
    const a = createCampaign(db, { name: 'Active', description: 'Keep this' }, storeBanner(root, blueBanner, 2, 2))
    const b = createCampaign(db, { name: 'Archive', description: '' })
    changeCampaignStatus(db, b.id, 'archive', 'active')
    changeCampaignStatus(db, a.id, 'delete', 'active')
    changeCampaignStatus(db, b.id, 'delete', 'archived')
    assert.equal(filterCampaigns(listCampaigns(db), 'active', '', 'name').length, 0)
    assert.equal(filterCampaigns(listCampaigns(db), 'deleted', '', 'name').length, 2)
    assert.equal(db.prepare('SELECT count(*) AS n FROM records').get()?.n, 2)
    assert.equal(db.prepare('SELECT count(*) AS n FROM scopes').get()?.n, 3)
    assert.equal(db.prepare('SELECT count(*) AS n FROM assets').get()?.n, 1)
    const restored = changeCampaignStatus(db, a.id, 'restore', 'deleted')
    assert.deepEqual(restored, { ...a, updatedAt: restored.updatedAt })
    assert.equal(loadCampaignBanner(db, root, a.id, a.bannerAssetId), `data:image/png;base64,${blueBanner.base64}`)
    assert.equal(changeCampaignStatus(db, b.id, 'restore', 'deleted').status, 'active')
    assert.deepEqual(listCampaignActivity(db, a.id).map(event => event.changes), [['restored'], ['deleted'], []])
  })
})

it('rejects invalid or stale transitions and editing or opening activity for inactive campaigns', async () => {
  await withStorage(db => {
    const a = createCampaign(db, { name: 'Locked', description: '' })
    for (const [id, action, expected] of [[a.scopeId,'archive','active'], [a.id,'restore','active'], [a.id,'purge','active'], [a.id,'archive','bogus'], [null,'archive','active']]) assert.throws(() => changeCampaignStatus(db,id,action,expected))
    changeCampaignStatus(db,a.id,'archive','active')
    assert.throws(() => changeCampaignStatus(db,a.id,'delete','active'), /status changed/)
    assert.throws(() => updateCampaign(db,a.id,{name:'Invalid',description:''}), /unavailable/)
    assert.throws(() => listCampaignActivity(db,a.id), /unavailable/)
    assert.equal(db.prepare('SELECT count(*) AS n FROM revisions').get()?.n,2)
    changeCampaignStatus(db,a.id,'delete','archived')
    assert.throws(() => changeCampaignStatus(db,a.id,'delete','deleted'))
    assert.throws(() => updateCampaign(db,a.id,{name:'Invalid',description:''}), /unavailable/)
  })
})

it('persists lifecycle and real head modification dates after reopening', async () => {
  await withStorage(async (db,root) => {
    const a = createCampaign(db,{name:'Archive',description:''})
    const b = createCampaign(db,{name:'Trash',description:''})
    const archived = changeCampaignStatus(db,a.id,'archive','active')
    const deleted = changeCampaignStatus(db,b.id,'delete','active')
    const reopened = await openStorage(root)
    try {
      assert.equal(reopened.info.schemaVersion,3)
      assert.deepEqual(filterCampaigns(listCampaigns(reopened.db),'archived','','name'),[archived])
      assert.deepEqual(filterCampaigns(listCampaigns(reopened.db),'deleted','','name'),[deleted])
      const head = reopened.db.prepare('SELECT v.created_at,v.envelope_json FROM record_heads h JOIN revisions v ON v.revision_id=h.revision_id WHERE h.record_id=?').get(b.id)!
      assert.equal(deleted.updatedAt,head.created_at)
      assert.equal(JSON.parse(String(head.envelope_json)).content.data.status,'deleted')
    } finally { reopened.db.close() }
  })
})

it('rolls back a failed lifecycle revision and retains the previous head and artwork', async () => {
  await withStorage((db,root) => {
    const a = createCampaign(db,{name:'Safe',description:''},storeBanner(root, redBanner,2,2))
    const head = db.prepare('SELECT revision_id FROM record_heads WHERE record_id=?').get(a.id)?.revision_id
    db.exec("CREATE TRIGGER fail_status BEFORE UPDATE ON record_index BEGIN SELECT RAISE(ABORT,'status failure'); END;")
    assert.throws(() => changeCampaignStatus(db,a.id,'delete','active'), /status failure/)
    assert.deepEqual(listCampaigns(db),[a])
    assert.equal(db.prepare('SELECT revision_id FROM record_heads WHERE record_id=?').get(a.id)?.revision_id,head)
    assert.equal(db.prepare('SELECT count(*) AS n FROM revisions').get()?.n,1)
    assert.equal(db.prepare('SELECT count(*) AS n FROM revision_assets').get()?.n,1)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
  })
})


it('permanently deletes only trashed campaigns with explicit confirmation', async () => {
  await withStorage((db, root) => {
    const a = createCampaign(db, {name:'A',description:''})
    const b = createCampaign(db, {name:'B',description:''})
    assert.throws(() => purgeCampaign(db, root, a.id, 'DELETE'), /Only campaigns in Trash/)
    changeCampaignStatus(db,a.id,'archive','active')
    assert.throws(() => purgeCampaign(db,root,a.id,'DELETE'), /Only campaigns in Trash/)
    changeCampaignStatus(db,a.id,'delete','archived')
    assert.throws(() => purgeCampaign(db,root,a.id,'delete'), /confirmation/)
    assert.throws(() => purgeCampaign(db,root,'invalid','DELETE'), /identity/)
    assert.equal(listCampaigns(db).length,2)
    assert.deepEqual(purgeCampaign(db,root,a.id,'DELETE'), {id:a.id,artworkCleanupPending:false})
    assert.deepEqual(listCampaigns(db),[b])
    for (const table of ['records','revisions','record_index','record_heads','revision_parents']) assert.equal(db.prepare(`SELECT count(*) AS n FROM ${table} WHERE record_id=?`).get(a.id)?.n,0)
    assert.equal(db.prepare('SELECT 1 FROM scopes WHERE scope_id=?').get(a.scopeId),undefined)
    assert.throws(() => changeCampaignStatus(db,a.id,'restore','deleted'), /unavailable/)
    assert.throws(() => db.prepare('DELETE FROM revisions WHERE record_id=?').run(b.id), /immutable revision/)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
  })
})

it('purges exclusive historical artwork but preserves shared bytes and original files', async () => {
  await withStorage((db,root) => {
    const red = storeBanner(root,redBanner,2,2), blue = storeBanner(root,blueBanner,2,2)
    const shared = storeBanner(root,redBanner,2,2)
    const a = createCampaign(db,{name:'A',description:''},red)
    updateCampaign(db,a.id,{name:'A',description:'updated'},blue)
    const b = createCampaign(db,{name:'B',description:''},shared)
    const original = join(root,'original.png'); writeFileSync(original,Buffer.from(blueBanner.base64,'base64'))
    const snapshot = join(root,'backups','old.txt'); writeFileSync(snapshot,'existing backup')
    changeCampaignStatus(db,a.id,'delete','active')
    assert.equal(purgeCampaign(db,root,a.id,'DELETE').artworkCleanupPending,false)
    const blob = (hash: string): string => join(root,'assets','blobs',hash.slice(0,2),hash)
    assert.equal(existsSync(blob(blue.sha256)),false)
    assert.equal(existsSync(blob(red.sha256)),true)
    assert.equal(existsSync(original),true); assert.equal(existsSync(snapshot),true)
    assert.equal(loadCampaignBanner(db,root,b.id,shared.assetId),`data:image/png;base64,${redBanner.base64}`)
    assert.equal(db.prepare('SELECT count(*) AS n FROM assets').get()?.n,1)
    assert.equal(db.prepare('SELECT count(*) AS n FROM asset_blobs').get()?.n,1)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
  })
})

it('rolls back purge, including the immutable revision guard, on failure', async () => {
  await withStorage((db,root) => {
    const banner = storeBanner(root,redBanner,2,2)
    const a = createCampaign(db,{name:'A',description:''},banner)
    changeCampaignStatus(db,a.id,'delete','active')
    const before = listCampaigns(db)
    db.exec("CREATE TRIGGER test_purge_failure BEFORE DELETE ON records BEGIN SELECT RAISE(ABORT,'purge failed'); END;")
    assert.throws(() => purgeCampaign(db,root,a.id,'DELETE'), /purge failed/)
    assert.deepEqual(listCampaigns(db),before)
    assert.equal(db.prepare('SELECT count(*) AS n FROM revisions WHERE record_id=?').get(a.id)?.n,2)
    assert.equal(loadCampaignBanner(db,root,a.id,banner.assetId),`data:image/png;base64,${redBanner.base64}`)
    assert.throws(() => db.prepare('DELETE FROM revisions WHERE record_id=?').run(a.id),/immutable revision/)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
  })
})

it('refuses purge of a scope containing future campaign records', async () => {
  await withStorage((db,root) => {
    const a = createCampaign(db,{name:'A',description:''})
    changeCampaignStatus(db,a.id,'delete','active')
    db.prepare('INSERT INTO records(record_id,type_key,scope_id,created_at) VALUES (?,?,?,?)').run('future-child','npc',a.scopeId,a.createdAt)
    assert.throws(() => purgeCampaign(db,root,a.id,'DELETE'), /contains records/)
    assert.equal(listCampaigns(db)[0].status,'deleted')
    assert.equal(db.prepare('SELECT count(*) AS n FROM records').get()?.n,2)
  })
})

it('persists permanent deletion across reopening the database', async () => {
  const root = mkdtempSync(join(tmpdir(),'jdcm-purge-test-'))
  try {
    const {db} = await openStorage(root)
    let keep: string
    try {
      const a = createCampaign(db,{name:'A',description:''})
      keep = createCampaign(db,{name:'B',description:''}).id
      changeCampaignStatus(db,a.id,'delete','active')
      purgeCampaign(db,root,a.id,'DELETE')
    } finally {db.close()}
    const reopened = await openStorage(root)
    try {assert.deepEqual(listCampaigns(reopened.db).map(c=>c.id),[keep]); assert.deepEqual(reopened.db.prepare('PRAGMA foreign_key_check').all(),[])} finally {reopened.db.close()}
  } finally {rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:100})}
})


it('reports failed orphan file cleanup without breaking surviving campaign data', async () => {
  await withStorage((db,root) => {
    const banner = storeBanner(root,redBanner,2,2)
    const a = createCampaign(db,{name:'A',description:''},banner)
    const b = createCampaign(db,{name:'B',description:''})
    const blob = join(root,'assets','blobs',banner.sha256.slice(0,2),banner.sha256)
    rmSync(blob); mkdirSync(blob); writeFileSync(join(blob,'locked-placeholder'),'do not recursively delete')
    changeCampaignStatus(db,a.id,'delete','active')
    assert.deepEqual(purgeCampaign(db,root,a.id,'DELETE'),{id:a.id,artworkCleanupPending:true})
    assert.deepEqual(listCampaigns(db),[b])
    assert.equal(existsSync(join(blob,'locked-placeholder')),true)
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
  })
})
