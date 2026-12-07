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
}, {
  version: 2,
  sql: `CREATE TABLE record_types (
  type_key TEXT PRIMARY KEY
) STRICT;
INSERT INTO record_types VALUES
 ('library'),('campaign'),('world'),('calendar'),('character'),('npc'),('creature'),
 ('spell'),('item'),('feat'),('feature'),('class'),('subclass'),('species'),('background'),
 ('condition'),('rule'),('creature_type_art'),('encounter'),('encounter_result'),
 ('timeline_event'),('location'),('faction'),('quest'),('plot'),('campaign_note'),
 ('quick_note'),('session_plan'),('session_record'),('mind_map'),('map'),('note_folder');
-- Catalog is a well-known reserved scope; other scopes have a typed owner record.
CREATE TABLE scopes (
  scope_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('catalog','library','campaign','world')),
  owner_record_id TEXT UNIQUE REFERENCES records(record_id) DEFERRABLE INITIALLY DEFERRED,
  CHECK((kind='catalog' AND owner_record_id IS NULL) OR (kind<>'catalog' AND owner_record_id IS NOT NULL))
) STRICT;
CREATE UNIQUE INDEX one_catalog ON scopes(kind) WHERE kind='catalog';
CREATE TABLE records (
  record_id TEXT PRIMARY KEY,
  type_key TEXT NOT NULL REFERENCES record_types(type_key),
  scope_id TEXT NOT NULL REFERENCES scopes(scope_id) DEFERRABLE INITIALLY DEFERRED,
  created_at TEXT NOT NULL
) STRICT;
CREATE INDEX records_scope_type ON records(scope_id,type_key);
CREATE TABLE revisions (
  revision_id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL REFERENCES records(record_id) DEFERRABLE INITIALLY DEFERRED,
  record_schema_version INTEGER NOT NULL CHECK(record_schema_version>0),
  hash_version INTEGER NOT NULL CHECK(hash_version>0),
  content_hash TEXT NOT NULL CHECK(length(content_hash)=64 AND content_hash NOT GLOB '*[^0-9a-f]*'),
  revision_hash TEXT NOT NULL CHECK(length(revision_hash)=64 AND revision_hash NOT GLOB '*[^0-9a-f]*'),
  origin_installation_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sequence_hint INTEGER NOT NULL CHECK(sequence_hint>=1),
  envelope_json TEXT NOT NULL CHECK(json_valid(envelope_json) AND json_type(envelope_json)='object'),
  UNIQUE(record_id,revision_id)
) STRICT;
CREATE INDEX revisions_by_record ON revisions(record_id,created_at);
CREATE INDEX revisions_by_content ON revisions(record_id,hash_version,content_hash);
CREATE TABLE revision_parents (
  record_id TEXT NOT NULL,
  child_revision_id TEXT NOT NULL,
  parent_revision_id TEXT NOT NULL,
  PRIMARY KEY(child_revision_id,parent_revision_id),
  CHECK(child_revision_id<>parent_revision_id),
  FOREIGN KEY(record_id,child_revision_id) REFERENCES revisions(record_id,revision_id) DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY(record_id,parent_revision_id) REFERENCES revisions(record_id,revision_id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX revision_children ON revision_parents(parent_revision_id);
CREATE TABLE record_heads (
  record_id TEXT PRIMARY KEY REFERENCES records(record_id),
  revision_id TEXT NOT NULL,
  FOREIGN KEY(record_id,revision_id) REFERENCES revisions(record_id,revision_id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
-- Rebuildable indexes of the active revision. No authoritative mechanics here.
CREATE TABLE record_index (
  record_id TEXT PRIMARY KEY REFERENCES records(record_id),
  revision_id TEXT NOT NULL,
  name TEXT NOT NULL,
  sort_name TEXT NOT NULL,
  lifecycle TEXT NOT NULL CHECK(lifecycle IN ('active','archived','deleted')),
  visibility TEXT NOT NULL CHECK(visibility IN ('dm_only','party_known','character_specific','public','undiscovered')),
  cr_eighths INTEGER CHECK(cr_eighths IS NULL OR cr_eighths>=0),
  spell_level INTEGER CHECK(spell_level BETWEEN 0 AND 9),
  creature_type TEXT,
  item_kind TEXT,
  rarity TEXT,
  timeline_ordinal INTEGER,
  FOREIGN KEY(record_id,revision_id) REFERENCES revisions(record_id,revision_id)
) STRICT;
CREATE INDEX record_index_name ON record_index(sort_name);
CREATE INDEX record_index_cr ON record_index(cr_eighths,creature_type);
CREATE INDEX record_index_spell ON record_index(spell_level);
CREATE INDEX record_index_timeline ON record_index(timeline_ordinal);

INSERT INTO scopes(scope_id,kind,owner_record_id) VALUES ('00000000-0000-4000-8000-000000000001','catalog',NULL);
CREATE TRIGGER revisions_no_update BEFORE UPDATE ON revisions BEGIN SELECT RAISE(ABORT,'immutable revision'); END;
CREATE TRIGGER revisions_no_delete BEFORE DELETE ON revisions BEGIN SELECT RAISE(ABORT,'immutable revision'); END;`
}, {
  version: 3,
  sql: `CREATE TABLE asset_blobs (
  sha256 TEXT PRIMARY KEY CHECK(length(sha256)=64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
  byte_count INTEGER NOT NULL CHECK(byte_count>=0),
  media_type TEXT NOT NULL,
  width INTEGER CHECK(width>0),
  height INTEGER CHECK(height>0)
) STRICT;
CREATE TABLE assets (
  asset_id TEXT PRIMARY KEY,
  blob_sha256 TEXT NOT NULL REFERENCES asset_blobs(sha256),
  original_name TEXT NOT NULL,
  provenance_json TEXT NOT NULL CHECK(json_valid(provenance_json) AND json_type(provenance_json)='object'),
  derived_from_asset_id TEXT REFERENCES assets(asset_id) DEFERRABLE INITIALLY DEFERRED,
  created_at TEXT NOT NULL,
  CHECK(derived_from_asset_id IS NULL OR derived_from_asset_id<>asset_id)
) STRICT;
CREATE INDEX asset_blob_lookup ON assets(blob_sha256);
CREATE TABLE revision_assets (
  revision_id TEXT NOT NULL REFERENCES revisions(revision_id),
  reference_id TEXT NOT NULL,
  asset_id TEXT NOT NULL REFERENCES assets(asset_id),
  role TEXT NOT NULL,
  visibility TEXT NOT NULL CHECK(visibility IN ('dm_only','party_known','character_specific','public','undiscovered')),
  PRIMARY KEY(revision_id,reference_id)
) STRICT;
CREATE INDEX revision_assets_reverse ON revision_assets(asset_id);
-- Presence is local, mutable, and excluded from portable identity/hash.
CREATE TABLE blob_presence (
  sha256 TEXT PRIMARY KEY REFERENCES asset_blobs(sha256),
  status TEXT NOT NULL CHECK(status IN ('available','missing','quarantined')),
  verified_at TEXT
) STRICT;`
}, {
  version: 4,
  sql: `CREATE TABLE package_membership (
  record_id TEXT NOT NULL REFERENCES records(record_id),
  package_id TEXT NOT NULL,
  package_version TEXT NOT NULL,
  metadata_json TEXT NOT NULL CHECK(json_valid(metadata_json) AND json_type(metadata_json)='object'),
  PRIMARY KEY(record_id,package_id,package_version)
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
