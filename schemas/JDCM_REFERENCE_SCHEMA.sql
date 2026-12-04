-- JD's Campaign Manager: design reference, NOT a production migration.
-- SQLite >= 3.37 with JSON support. Run against an empty database only.
-- The application must enforce service-layer invariants in DATABASE_DESIGN_SPECIFICATION.md.
PRAGMA foreign_keys = ON;
BEGIN;
CREATE TABLE installation (
  singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
  installation_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  schema_version INTEGER NOT NULL CHECK(schema_version > 0)
) STRICT;
CREATE TABLE schema_migrations (
  version INTEGER PRIMARY KEY CHECK(version > 0),
  applied_at TEXT NOT NULL,
  migration_hash TEXT NOT NULL
) STRICT;
CREATE TABLE record_types (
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
CREATE TABLE record_terms (
  record_id TEXT NOT NULL REFERENCES record_index(record_id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('alias','tag','habitat','school','item_category')),
  normalized_value TEXT NOT NULL,
  PRIMARY KEY(record_id,kind,normalized_value)
) STRICT;
CREATE INDEX terms_lookup ON record_terms(kind,normalized_value,record_id);
-- Each link is an immutable projection of one source revision's canonical envelope.
CREATE TABLE revision_links (
  source_revision_id TEXT NOT NULL REFERENCES revisions(revision_id),
  link_id TEXT NOT NULL,
  target_record_id TEXT NOT NULL REFERENCES records(record_id) DEFERRABLE INITIALLY DEFERRED,
  target_revision_id TEXT,
  mode TEXT NOT NULL CHECK(mode IN ('live','pinned')),
  relation TEXT NOT NULL,
  visibility TEXT NOT NULL CHECK(visibility IN ('dm_only','party_known','character_specific','public','undiscovered')),
  required_dependency INTEGER NOT NULL CHECK(required_dependency IN (0,1)),
  PRIMARY KEY(source_revision_id,link_id),
  CHECK((mode='live' AND target_revision_id IS NULL) OR (mode='pinned' AND target_revision_id IS NOT NULL)),
  FOREIGN KEY(target_record_id,target_revision_id) REFERENCES revisions(record_id,revision_id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX revision_links_target ON revision_links(target_record_id,target_revision_id);
-- Assets distinguish licensed logical identities from deduplicated file bytes.
CREATE TABLE asset_blobs (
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
) STRICT;
CREATE TABLE package_sources (
  package_id TEXT NOT NULL,
  package_version TEXT NOT NULL,
  manifest_hash TEXT NOT NULL,
  manifest_json TEXT NOT NULL CHECK(json_valid(manifest_json) AND json_type(manifest_json)='object'),
  library_record_id TEXT NOT NULL REFERENCES records(record_id),
  PRIMARY KEY(package_id,package_version,manifest_hash)
) STRICT;
-- Current package selection is local installation state; campaign enablement is versioned in campaign payload.
CREATE TABLE package_installs (
  package_id TEXT PRIMARY KEY,
  package_version TEXT NOT NULL,
  manifest_hash TEXT NOT NULL,
  enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
  FOREIGN KEY(package_id,package_version,manifest_hash) REFERENCES package_sources(package_id,package_version,manifest_hash)
) STRICT;
CREATE TABLE settings (
  setting_key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL CHECK(json_valid(value_json)),
  portability TEXT NOT NULL CHECK(portability IN ('portable','local'))
) STRICT;
CREATE TABLE operations (
  operation_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('staging','ready','committed','failed','cancelled')),
  started_at TEXT NOT NULL,
  finished_at TEXT,
  source_fingerprint TEXT,
  report_json TEXT CHECK(report_json IS NULL OR json_valid(report_json))
) STRICT;
CREATE TABLE merge_conflicts (
  conflict_id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL REFERENCES operations(operation_id),
  record_id TEXT NOT NULL REFERENCES records(record_id),
  local_revision_id TEXT NOT NULL,
  incoming_revision_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','resolved','dismissed')),
  resolution_revision_id TEXT,
  CHECK(local_revision_id<>incoming_revision_id),
  FOREIGN KEY(record_id,local_revision_id) REFERENCES revisions(record_id,revision_id),
  FOREIGN KEY(record_id,incoming_revision_id) REFERENCES revisions(record_id,revision_id),
  FOREIGN KEY(record_id,resolution_revision_id) REFERENCES revisions(record_id,revision_id)
) STRICT;
CREATE UNIQUE INDEX conflict_pending_pair ON merge_conflicts(record_id,local_revision_id,incoming_revision_id) WHERE status='pending';
CREATE TABLE backups (
  backup_id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  format_version INTEGER NOT NULL CHECK(format_version>0),
  local_path TEXT NOT NULL,
  manifest_hash TEXT,
  status TEXT NOT NULL CHECK(status IN ('writing','verified','failed','missing')),
  byte_count INTEGER CHECK(byte_count>=0),
  verified_at TEXT
) STRICT;
-- External identity must be scoped by world, collection and document ID; no name matching.
CREATE TABLE foundry_connections (
  connection_id TEXT PRIMARY KEY,
  campaign_record_id TEXT NOT NULL REFERENCES records(record_id),
  endpoint TEXT NOT NULL,
  remote_world_id TEXT NOT NULL,
  core_version TEXT,
  system_version TEXT,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  credential_locator TEXT,
  policy_json TEXT NOT NULL CHECK(json_valid(policy_json)),
  UNIQUE(campaign_record_id,endpoint,remote_world_id)
) STRICT;
CREATE TABLE foundry_mappings (
  mapping_id TEXT PRIMARY KEY,
  connection_id TEXT NOT NULL REFERENCES foundry_connections(connection_id),
  record_id TEXT NOT NULL REFERENCES records(record_id),
  remote_document_uuid TEXT NOT NULL,
  last_revision_id TEXT,
  remote_fingerprint TEXT,
  last_sync_at TEXT,
  UNIQUE(connection_id,remote_document_uuid),
  UNIQUE(connection_id,record_id),
  FOREIGN KEY(record_id,last_revision_id) REFERENCES revisions(record_id,revision_id)
) STRICT;
CREATE TABLE foundry_sources (
  source_id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL REFERENCES records(record_id),
  revision_id TEXT NOT NULL,
  original_asset_id TEXT NOT NULL REFERENCES assets(asset_id),
  source_metadata_json TEXT NOT NULL CHECK(json_valid(source_metadata_json)),
  FOREIGN KEY(record_id,revision_id) REFERENCES revisions(record_id,revision_id)
) STRICT;
CREATE TABLE sync_jobs (
  job_id TEXT PRIMARY KEY,
  connection_id TEXT NOT NULL REFERENCES foundry_connections(connection_id),
  record_id TEXT NOT NULL REFERENCES records(record_id),
  requested_revision_id TEXT,
  direction TEXT NOT NULL CHECK(direction IN ('push','pull')),
  status TEXT NOT NULL CHECK(status IN ('pending','sent','acknowledged','failed','unknown','cancelled')),
  idempotency_key TEXT NOT NULL UNIQUE,
  expected_remote_fingerprint TEXT,
  created_at TEXT NOT NULL,
  result_json TEXT CHECK(result_json IS NULL OR json_valid(result_json)),
  FOREIGN KEY(record_id,requested_revision_id) REFERENCES revisions(record_id,revision_id)
) STRICT;
CREATE TABLE analysis_cache (
  record_id TEXT NOT NULL,
  revision_id TEXT NOT NULL,
  engine_key TEXT NOT NULL,
  engine_version TEXT NOT NULL,
  input_hash TEXT NOT NULL,
  result_json TEXT NOT NULL CHECK(json_valid(result_json)),
  PRIMARY KEY(revision_id,engine_key,engine_version,input_hash),
  FOREIGN KEY(record_id,revision_id) REFERENCES revisions(record_id,revision_id)
) STRICT;
CREATE VIEW active_links AS SELECT l.* FROM revision_links l JOIN record_heads h ON h.revision_id=l.source_revision_id;
CREATE VIEW active_records AS SELECT r.record_id,r.type_key,r.scope_id,h.revision_id,v.envelope_json FROM records r JOIN record_heads h ON h.record_id=r.record_id JOIN revisions v ON v.revision_id=h.revision_id;
CREATE TRIGGER revisions_no_update BEFORE UPDATE ON revisions BEGIN SELECT RAISE(ABORT,'immutable revision'); END;
CREATE TRIGGER revisions_no_delete BEFORE DELETE ON revisions BEGIN SELECT RAISE(ABORT,'immutable revision'); END;
COMMIT;
