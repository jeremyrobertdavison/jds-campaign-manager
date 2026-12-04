# JD's Campaign Manager
## Database Design Specification v1.0

**Create. Prepare. Play. Remember.**

| Document control | Value |
|---|---|
| Specification version | 1.0 |
| Date | December 4, 2026 |
| Status | Engineering baseline for maintainer review |
| Parent specification | `MASTER_PROJECT_SPECIFICATION.md` v1.0 |
| Application version | 0.0.0 — design stage |
| Target platform | Electron / TypeScript / Node.js / embedded SQLite |
| Companion artifact | `JDCM_REFERENCE_SCHEMA.sql` — executable design reference, not a production migration |
| Validation companion | `validate_reference_schema.py` — standalone SQLite design checks |
| Target delivery | Foundations in 0.1.0; protection and migration in 0.2.0; domain schemas phased thereafter |

## 1. Purpose and boundaries

This specification turns the approved Master Project Specification into a persistence architecture. It covers record identity, scope, typed domain data, reference integrity, revision history, additive migration, assets, backup and optional Foundry interoperability. It is a living engineering document; the public archive schema, precise TypeScript validators, rules tables, production migrations and tested Foundry mappings will be versioned separately.

The founder's approved behavior takes precedence over implementation details: no account or server requirement; local/offline operation; simple installation; default SRD; editable homebrew; complete portable backups; non-destructive imports that preserve newer versions; linkable notes, plans and encounters; and optional Foundry transfer. This design does not silently promote aspirational creative tools, unattended synchronization or previously proposed world-management enhancements into mandatory 1.0 functionality.

**Design decision:** use a relational identity and integrity layer with immutable, typed JSON domain snapshots and relational projections for queryable fields. This is not an unstructured entity-attribute-value store. Each record type has a separately versioned, validated TypeScript/Zod contract. The complete portable record is the source of truth; projections and caches are derived, not independent editable copies. This choice simplifies historical references and merges at the cost of full-snapshot storage and explicit validation code. Revisit it through an ADR if measured workloads justify a different representation.

The reference SQL implements shared infrastructure, not every feature. It can be executed on an empty SQLite database to demonstrate constraints and relationships. No application, installers, populated SRD dataset, Foundry connection or production migration has been created by this document.

## 2. Persistence and application boundary

```mermaid
flowchart TD
    UI[React renderer] --> IPC[Restricted typed preload IPC]
    IPC --> S[Application service layer]
    S --> V[Zod validation and canonical domain model]
    V --> R[Revision and relationship repository]
    R --> DB[(SQLite)]
    S --> A[Managed asset service]
    A --> F[Immutable local blob files]
    S --> M[Backup and merge service]
    M --> DB
    M --> F
    S --> X[Optional Foundry adapters]
    X -. authorized transfer .-> W[Foundry world]
```

Only the trusted application service may access SQLite or managed files. No general-purpose SQL, path or shell IPC is exposed. Serialize writes in a single trusted owner process per data directory; long-running read/analysis work may use separate read-only connections or workers. Bind no incoming network service for ordinary use. Future server deployment is deferred and must receive separate authentication and authorization design.

### 2.1 SQLite operational baseline

| Setting | Design |
|---|---|
| Runtime | SQLite 3.37+ syntax minimum; choose and pin a maintained runtime with JSON functions and FTS5 capability at packaging spike |
| Driver | Evaluate `better-sqlite3` with Drizzle first; alternative built-in Node SQLite support only after Electron/runtime compatibility check |
| Connection initialization | `foreign_keys=ON` on every connection, check value; disable extension loading and enable available defensive settings |
| Journal | WAL on local storage, subject to crash/backup tests; never host live DB on SMB/NFS or cloud-synced working folder |
| Durability | `synchronous=FULL` for writers initially; change only by measured ADR |
| Busy timeout | Initial 5 seconds; report contention rather than indefinite retries |
| Writes | Short `BEGIN IMMEDIATE` transactions for record commits/imports; no network calls or user prompts inside |
| Backups | SQLite online backup API or verified equivalent snapshot, not a raw copy of the open `.sqlite` file |
| Integrity | `foreign_key_check`, `integrity_check` for staging/recovery; application graph checks as well |
| Schema migration | Ordered, checked-in migrations; schema ledger and matching `user_version`; no silent downgrade |

The reference DDL deliberately does not set persistent journaling or runtime connection settings except foreign keys; production connection initialization must do so. SQLite supports STRICT tables, foreign keys and deferred constraints [1–3]. Runtime feature availability and native driver ABI compatibility must be checked in the actual packaged Electron app.

## 3. Storage layout

Use OS-appropriate application data paths, e.g. Windows `%APPDATA%/JDCM/`, configurable local data root through a controlled migration operation. Application binaries, installation data and backup destinations are separate.

```text
JDCM/
  database/jdcm.sqlite
  assets/blobs/ab/abcdef...    # SHA-256 hex, no user-controlled paths
  staging/<operation-uuid>/
  backups/                   # configurable external destination
  exports/
  cache/                     # thumbnails/search temporary output
  logs/                      # sanitized diagnostics
```

Live WAL/SHM files are managed by SQLite; never move them independently. The asset file path is derived from a verified hash, not its original filename. Keep settings machine-local where appropriate and avoid roaming/syncing a live database folder. Uninstall must preserve user data by default. A change of data root copies into a new directory, verifies, then switches an atomic configuration pointer; the previous directory remains recoverable.

## 4. Identity, scope and ownership

All portable records, revisions, scope owners, assets and embedded subrecords receive stable UUIDs. Use UUIDv4 generated by trusted runtime for new user-created identities. Bundled SRD and package-defined canonical IDs are reproducible from a documented namespace and stable upstream identity (UUIDv5 or a checked-in mapping); never derive them solely from names or release versions. Same name is not same identity. Installation UUID is generated locally and not restored onto another machine.

Record type and scope are immutable for an identity. Moving content across scopes is a deliberate copy/fork with new UUID and provenance; preserve the original and allow explicit link retargeting. This avoids an import silently changing who can see a record. A library/campaign/world owner is itself a versioned record in the reserved catalog scope; its owned scope has a stable ID. Define one well-known catalog UUID shared across installations. The service validates that a scope owner has the corresponding type, belongs to the catalog, and is not another scope's member. The catalog contains owner metadata only, not all user records.

| Scope | Examples | Resolution policy |
|---|---|---|
| Catalog | Campaign/library/world identities | List appropriate owner metadata; not automatic access to all contained records |
| Library | SRD, global homebrew, imported packages | Available to campaigns that enable library; bundled SRD enabled by default |
| Campaign | PCs, NPCs, notes, sessions, encounters, timeline | Active campaign only, except explicitly authorized transfer |
| World (proposed) | Shared world lore, geography, calendars | Only campaigns explicitly linked to that world |

Library enablement and world association live in the campaign's revision as typed links. Do not replicate them as independent authoritative state. The renderer's record picker and search service use active campaign scope, selected world, enabled libraries and appropriate owner metadata. Cross-campaign link insertion fails unless a supported explicit copy/transfer operation resolves it. Archived/disabled libraries keep pinned historical dependencies available for DM review; ordinary search excludes disabled libraries. No user table, password table, account permissions or hosted identity provider exists in the desktop design.

## 5. Logical entity relationship model

```mermaid
erDiagram
    SCOPES ||--o{ RECORDS : contains
    RECORDS ||--o{ REVISIONS : has
    RECORDS ||--|| RECORD_HEADS : selects
    REVISIONS ||--o{ REVISION_PARENTS : child
    REVISIONS ||--o{ REVISION_PARENTS : parent
    REVISIONS ||--o{ REVISION_LINKS : sources
    RECORDS ||--o{ REVISION_LINKS : targets
    REVISIONS ||--o{ REVISION_ASSETS : uses
    ASSETS ||--o{ REVISION_ASSETS : attached
    ASSET_BLOBS ||--o{ ASSETS : stores_bytes
    RECORDS ||--o{ FOUNDRY_MAPPINGS : maps
    FOUNDRY_CONNECTIONS ||--o{ FOUNDRY_MAPPINGS : scopes
    OPERATIONS ||--o{ MERGE_CONFLICTS : reports
```

A record has exactly one active head after a committed domain operation; an unresolved incoming revision can be stored without becoming the head. During staging, records and their dependencies may temporarily be incomplete within a transaction. The service verifies totality at commit. Parent edges belong to a single record and form a directed acyclic graph (DAG), not just a counter. Multiple parents represent conflict resolution. A head may refer only to a revision of that same record.

### 5.1 Physical table dictionary

Exact reference column types, primary keys, foreign keys, checks and indexes are in the companion SQL. `STRICT` tables and parameterized statements are the default. Nullable values distinguish unknown/absent from zero; validated enums are extended via migrations. Columns ending `_json` are valid JSON text, with semantic validation in application code.

| Table | Grain / primary identity | Contents and responsibility |
|---|---|---|
| `installation` | Singleton | Local UUID, creation date, schema version |
| `schema_migrations` | Migration version | Applied date and migration checksum |
| `record_types` | Type key | Supported registry types |
| `scopes` | Scope UUID | Catalog/library/campaign/world, owner reference |
| `records` | Record UUID | Stable type, scope and creation metadata |
| `revisions` | Revision UUID | Immutable canonical envelope, schema/hash versions, content and revision hashes, origin/time/sequence |
| `revision_parents` | Child + parent revision | Same-record ancestry, potentially multiple parents |
| `record_heads` | Record UUID | Selected active revision |
| `record_index` | Record UUID | Rebuildable active name, visibility, lifecycle, CR, spell level, rarity, date fields |
| `record_terms` | Record + kind + normalized value | Indexed tags, aliases, habitats, schools and categories |
| `revision_links` | Source revision + link UUID | Target identity, optional pinned revision, relationship, visibility, dependency flag |
| `asset_blobs` | SHA-256 | Immutable byte identity, size, detected MIME and dimensions |
| `assets` | Asset UUID | Logical image/file identity, original name, provenance, derivation reference |
| `revision_assets` | Revision + reference UUID | Asset associations and role/visibility |
| `blob_presence` | SHA-256 | Local availability/verification state; not part of portable content hash |
| `package_sources` | Package ID + version + manifest hash | Immutable imported manifest and library provenance |
| `package_installs` | Package ID | Local selected version and enabled state |
| `settings` | Setting key | Validated value and portability classification |
| `operations` | Operation UUID | Import/restore/export/migration audit and recovery state |
| `merge_conflicts` | Conflict UUID | Local and incoming revision pair, operation and resolution |
| `backups` | Backup UUID | Local backup catalog/path, manifest hash, size and verification state |
| `foundry_connections` | Connection UUID | Campaign/world binding, endpoint, version profile, policy, disabled by default, local credential locator |
| `foundry_mappings` | Mapping UUID | JDCM-to-remote document identity and last acknowledged revision/fingerprint |
| `foundry_sources` | Source UUID | Original imported JSON as restricted asset, linked to imported revision |
| `sync_jobs` | Job UUID | Durable request state, idempotency key, expected remote fingerprint and result |
| `analysis_cache` | Revision + engine + version + input hash | Rebuildable CR/encounter/derived-analysis results |

Views `active_records` and `active_links` expose selected heads and their link projections. They are internal query conveniences, not visibility-filtered public APIs. Full-text search tables, optional lookup projections, detailed package conflict history and feature-specific indexes may be added through migrations. No independent mutable feature table should compete with the canonical revision envelope.

### 5.2 Integrity rules: SQL versus application

| Invariant | Enforcement |
|---|---|
| One primary identity, typed scope, valid foreign references | SQL PK, UNIQUE, FK and CHECK; valid UUID syntax and owner type in service |
| Head and pinned target belong to correct record | Composite SQL foreign keys |
| Valid JSON syntax, basic types and enum constraints | SQL; semantic schemas and bounds via Zod |
| Same-record ancestry, no self-parent | SQL composite keys and check |
| No transitive cycles; no unproven ancestry | Service graph validation, topological ordering and bounds |
| Revision rows never updated/deleted by normal DML | Reference triggers; repository enforces append-only parent/link/asset metadata too |
| Exactly one head per committed record and matching projection | Transactional repository checks; SQL prevents multiple heads |
| Link/asset projections equal canonical envelope | Regenerate on write; compare during validation and recovery |
| Scope and disclosure correctness | Service filtering and export serializer; no reliance on UI hiding |
| Referenced blob bytes exist and match hashes, or explicit missing state | Managed asset service, operation journal and validation |
| SRD protected, local forks separate | Domain repository; no ordinary edits to protected source records |
| Session history pinned transitively | Session finalization service and regression fixtures |

The SQL is not a security boundary against direct file editing. The local OS user can access their database. Renderer sandboxing, signed/verified distributions, safe archive handling and trusted service operations are necessary. The reference immutable triggers do not by themselves guarantee complete graph immutability; production code must prohibit generic mutation of revision-associated tables.

## 6. Canonical record and revision contract

Each revision stores a complete logical snapshot: domain payload, visible name, lifecycle, visibility policy, source provenance, tags, aliases, typed link declarations, and asset references. Store parent edges separately but hash them into the revision identity envelope. The same data shape is used for export and import, independent of SQLite and Foundry. Exact external JSON schema remains a separate content-format deliverable.

Illustrative structure (IDs abbreviated for readability only):

```json
{
  "record_id": "creature-uuid",
  "type": "creature",
  "scope_id": "library-scope-uuid",
  "revision_id": "revision-uuid",
  "parent_revision_ids": ["previous-revision-uuid"],
  "schema_version": 1,
  "hash_version": 1,
  "origin_installation_id": "installation-uuid",
  "created_at": "2026-12-04T15:00:00.000Z",
  "sequence_hint": 5,
  "content": {
    "name": "War Machine",
    "lifecycle": "active",
    "visibility": {"mode": "dm_only"},
    "source": {"kind": "homebrew", "license": null},
    "tags": ["construct"],
    "aliases": [],
    "data": {"rules_profile": "dnd-2024", "hp_max": 150, "ac": 18, "assigned_cr": {"numerator": 14, "denominator": 1}},
    "links": [],
    "assets": []
  },
  "content_hash": "64-lowercase-hex-characters",
  "revision_hash": "64-lowercase-hex-characters"
}
```

Hash v1 proposal: canonicalize via an audited RFC 8785 JSON canonicalization implementation [7], then SHA-256 UTF-8 bytes. Reject duplicate JSON keys, non-finite numbers, unsafe integers and nonconforming strings at ingestion. Use stable field order only where arrays are semantically ordered; sort unordered sets and parent IDs under documented rules. Preserve user-entered text exactly, rather than applying normalization that alters prose. `content_hash` includes type/scope/record schema and all portable content (including links, visibility, license and asset IDs); it excludes installation-local state and caches. `revision_hash` additionally includes record/revision identity, sorted parent IDs, origin, audit timestamp, sequence and content hash. Neither hash provides authenticity or publisher identity. For an existing revision UUID, compare full immutable identity and revision hash before deduplication. An apparent collision is invalid data, not a conflict eligible for overwrite.

Revision numbers are display hints, not a global clock. UTC ISO timestamps serve audit, not ordering of competing edits. Saving a changed record creates a new revision based on the expected head. If the head has changed, refresh or resolve instead of overwriting. Unchanged canonical content does not create a new revision. Autosave coalesces a typing burst; never compact away an exported, pinned or necessary ancestor. All normal edits, archive, delete and restore use new revisions; no physical delete propagation. Mark lifecycle deleted while retaining history. A restore creates a new active revision descended from the current head, using selected prior content. No automatic historical pruning in 1.0; measure growth first.

Use separate version counters for DB migration, per-type domain schema, hash algorithm, archive format, rules profile and integration protocol. Old immutable revision bytes remain intact after schema upgrades. Read with versioned decoders/upcasters; create a new revision on substantive change. Never rewrite old bytes under their original revision ID. An incompatible newer envelope may be quarantined outside active data and reported; no partial guessed conversion.

## 7. Domain record contracts

These logical contracts establish required storage fields and substructure; concrete Zod schemas, enums, SRD mappings and field limits are implemented with each feature. Every contract inherits the common envelope. Use UUID references through the link declarations; inside data, a `link_id` refers to that declared link. Embedded entries (inventory lines, actions, scenes, nodes) have stable UUIDs within the record and are addressable by the parent record plus sub-ID. If a feature must be independently linked/shared (e.g., a creature ability), promote it to a `feature` record or store a typed subrecord anchor with a validated parent link and pinned source revision as needed. No opaque Foundry IDs as native record IDs.

### 7.1 Foundation, campaigns and libraries

| Type | Payload fields and constraints |
|---|---|
| `library` | Title/name, kind (`srd`, `homebrew`, `community`, `imported`), source/package identity, upstream release, author, license/attribution, protected flag. Version-selection metadata local; source identity portable. |
| `campaign` | Title, description, rules profile/version, status, cover asset, enabled library links, optional world/calendar links, current in-world date, party membership references. Session numbering is scoped by campaign; duplicate user-visible numbers allowed with warning if necessary. |
| `world` (P) | Setting name, description, world-specific rules/lore and shared calendar references. Campaign chronology remains separate. |
| `calendar` | Era definitions, ordered months, lengths, leap/extra-day rule (bounded deterministic schema), week names, epoch and optional celestial metadata. Version pinned by each date-bearing record. |

### 7.2 Creatures, spells, items and features

| Type | Payload fields and constraints |
|---|---|
| `creature` | Size/type/subtype, alignment, six ability scores, max HP and optional hit-dice formula, AC and optional derivation, movement modes, initiative, saves, skills, senses, languages, immunities/resistances/vulnerabilities, condition immunities, habitats, tags, assigned CR, override policy, optional XP/proficiency overrides, action/trait components, loot references, tactics and art. |
| `feature` | Name and narrative independent from mechanics, activation/action category, trigger, targets, attack/save/effects, resource usage, recharge, conditions, duration, scaling, original prose, source provenance, coverage flag. Can represent feat/class/creature feature or reusable action. |
| `spell` | Level 0–9, school, casting time, range, area, V/S/M components and cost/consumption, duration/concentration/ritual, targeting, attack/save/effect definitions, upcasting and class access references, descriptive text. |
| `item` | Category/subtype, rarity, price in integer copper units or custom denomination definition, weight in documented units, quantity defaults, attunement conditions, magic flag, weapon damage/properties, armor formula, charges, embedded effect references, descriptive text. Equipment and magic items are views of this type, not unrelated databases. |
| `feat` | Category, prerequisite expressions and text, grants/benefits, ability adjustments, action/feature references. |
| `class`, `subclass` | Hit die, prerequisites, proficiency and feature progression by level, spellcasting profile; subclass references parent class. |
| `species`, `background` | Traits, size/speed, granted features, proficiencies, ability options, narrative and source. |
| `condition`, `rule` | Named rules reference, descriptive text, source section, optional structured effects. |
| `creature_type_art` | Creature type taxonomy key, default portrait/token asset association scoped to library/campaign. Explicit creature art wins; otherwise configured campaign default, library default, then neutral placeholder. |

Creature CR uses a rational value (numerator/denominator), normalized. Standard values 0, 1/8, 1/4, 1/2 and 1–30 have an exact integer `cr_eighths` search projection; custom fractions not representable as eighths use exact rational filtering and null projection. Custom CR outside the standard table is flagged, not assigned invented standard XP. CR 0 XP variant explicit; assigned CR governs standard XP/proficiency unless an explicit override is supported. Never conflate estimated and assigned CR. Recommended CR is a cache keyed by canonical mechanical inputs, estimator version and assumptions; when accepting an estimate the DM commits an assigned CR. Manual override stays until reset. Recompute current draft estimates in memory; do not write a revision for each keystroke. Persist confirmed calculation summaries only where historical context is needed.

**Component copy semantics:** dragging a feature from a creature or weapon produces an independent component instance in the destination payload with source record/sub-ID and pinned revision provenance. A copy can be edited or promoted into an independent reusable feature. A true shared reference (e.g. a spell known by the creature) must be explicitly represented as a link. Source copy changes never propagate back. Mechanical effect fields and narrative text separate; only modeled mechanics affect the heuristic. Freeform mechanics set an `unmodeled` coverage flag and may include manual assessment. Every structured effect has versioned kind/parameters; no executable expressions, JS, eval or arbitrary macros.

Example component shape:

```json
{
  "component_id": "component-uuid",
  "name": "Superheated Vapor Exhaust",
  "narrative": "Pressure valves release superheated vapor.",
  "activation": {"kind": "action"},
  "recharge": {"kind": "die_threshold", "die_sides": 6, "minimum": 5},
  "target": {"shape": "cone", "distance_feet": 30},
  "effects": [{"kind": "damage_on_save", "ability": "dex", "dc": 17,
    "dice": {"count": 12, "sides": 6, "bonus": 0}, "damage_type": "fire", "success": "half"}],
  "source_link_id": "pinned-source-link-uuid",
  "coverage": "modeled"
}
```

This example is illustrative homebrew, not an assertion about a particular SRD dragon. Dice are a validated AST/data structure; allow additional terms, ability/proficiency references and custom text through documented kinds. Bounded parsing and no code execution. Changing narrative alone preserves the mechanical-input hash.

### 7.3 Player characters and NPCs

| Type | Payload fields |
|---|---|
| `character` | Name, biography and portrait; level/class entries with pinned or explicit live definition links; subclass/species/background; base abilities; proficiency and skills/saves; movement; HP max/current/temp; AC, initiative; resource pools and spell slots; spell/feat/feature entries; inventory instances; conditions; advancement log, currency and manual override map. |
| `npc` | Profile, biography, motivations, status, disposition, factions/location and relationship links; optional template creature link and independent local statistics/overrides; inventory, current HP/resources, secret sections and portrait. |

Character-owned instances never mutate source definitions. Each inventory line has `instance_id`, item link, count, equipped/attuned state, charge state and optional instance-level customization; preserve copy of custom item mechanics if independent. Character spell entries distinguish known/prepared, slot usage, spellcasting ability and feature-granted casts. Resource pools have stable IDs, max/current, recharge policy and source. `derived` computations run from base values plus modifiers and manual overrides; caches are not authoritative. A current-state change (HP, spell slots) makes a domain revision on save, not a change to max/base stats. Revisit splitting high-frequency runtime state into a separate revisioned record if performance warrants; preserve historical semantics. No per-PC account is required.

### 7.4 Encounters, rewards and session history

| Type | Payload fields |
|---|---|
| `encounter` | Name, party level inputs or character links, terrain, ordered deck entries (creature link, quantity, variant overrides), rules profile, encounter objectives, editable rewards, optional waves/hazards and notes. |
| `encounter_result` | Actual participants, pinned design revision and resolved creature versions, outcomes, XP/gold/items actually awarded, round/state summaries if implemented. |
| `session_plan` | Campaign, display number, title, planned real-world date, intended in-world date, preparation status, ordered sections/scenes, objectives/checklists, links to creatures/spells/items/characters/notes/encounters, proposed rewards and possible outcomes. |
| `session_record` | Actual play timestamp/date, actual in-world date interval, source plan reference, completed/omitted scene outcomes, attendance, encounter-result links, confirmed events and rewards, recap text and pinned references. |

Encounter deck line holds a stable line ID, quantity >=1 and source link. Total XP and 2024 budgets are computed against selected rules profile and actual resolved revisions; warnings and reward suggestions are derived, with user-approved rewards persisted. Mixed-level parties are individual level entries, not a forced average. Session finalization is one local transaction: create/update actual session record, pin all referenced mechanics needed for history (including nested spells/features/items), persist outcomes, and create only DM-confirmed timeline events. Keep planned and actual data separate. A historical report must use the pinned dependency closure or explicit frozen resolved snapshot, not follow a live nested link. Validate closure for missing revisions. Reopening a completed session for correction creates a revision, never mutates history in place.

### 7.5 Timeline, notes, world and mind maps

| Type | Payload fields |
|---|---|
| `timeline_event` | Title, start/end date or partial date, calendar revision, certainty, confirmed/planned classification, visibility, linked records and source session. |
| `campaign_note` | Title, versioned rich document JSON, optional Markdown export rendering, folder/parent link, tags, link/asset nodes, per-section visibility. |
| `quick_note` | Plain text, created/modified audit, optional pinned flag and campaign/global library scope, optional promotion link. No required folder, template or title; display label derived if absent. |
| `note_folder` (P) | Name, optional parent link, order; cycle prevention. |
| `mind_map` | Canvas title, stable node IDs, node kind (`freeform`, `record_link`), text, color, positions/dimensions, optional image and link IDs; edges with stable IDs, source/target node, direction, label/style; optional viewport. |
| `location`, `faction`, `quest`, `plot` (P) | Typed profile/status, nested objectives or clues where appropriate, explicit relationship links, private sections. |
| `map` (P/F) | Original image asset, scale/grid metadata, linked markers; advanced editable layers only when separately designed. |

Mind-map edges refer only to nodes in their own map, validated on save; a hypothesis edge does not become a factual campaign relationship. Persist graph in one revision for coherent undo/merge; positions are finite bounded numbers and node/edge IDs stable. Notes rich JSON uses an allowlisted Tiptap node/mark schema; unsupported imported data becomes sanitized text or inert attachment. Quick Notes autosave in short debounced transactions and flush pending changes on controlled close. Capture failures visibly; do not claim saved before commit.

Calendar dates are not JavaScript Date values. Store original era/year/month/day/time fields, precision, pinned calendar definition and computed ordinal relative to its epoch. Use signed safe integer day ordinals, deterministic integer arithmetic, documented era ordering and validated leap rules. Dates from different calendar definitions are not compared unless a known epoch mapping exists. Editing calendar definition never silently reinterprets earlier dates; explicit conversion creates revisions and preserves originals. Actual real-world timestamps use UTC plus optional originating timezone/local date. Unknown/approximate dates retain precision rather than fabricated exactness.

## 8. Universal links and search

Each declared link has `link_id`, target record UUID, optional target revision UUID, `mode` (`live` or `pinned`), semantic relation, optional target subrecord anchor, visibility, and dependency-required flag. The canonical envelope owns these declarations; `revision_links` projects resolvable links, and the editor stores references by link ID. Unresolved nonrequired targets are explicitly encoded as unresolved in the envelope with safe fallback label; do not create invalid FK rows or reveal a private target. Missing required dependencies block the affected import. Retired targets retain identity and show archived/missing warnings. Renames change display labels of live references, not IDs; pinned references use historic display data.

Backlinks query active link projections by target record ID and optionally historical references by revision. Respect scope, visibility and lifecycle in every query. Links in manually authored mind maps are not automatically plot facts; relation types distinguish `references`, `uses`, `member_of`, `occurs_at`, `inspired_by`, etc. Pinning an encounter includes all required nested definitions for history.

Search indexes active name, aliases, tags and type-specific filters via B-tree/terms; evaluate FTS5 for narrative and rules text [5]. Use Unicode-aware normalization/case-folding in service; FTS tokenization and language behavior documented. FTS is rebuildable and excluded from portable logical exports. Query parameters are bound; escape FTS syntax or build controlled token queries. Search scopes and visibility before results/snippets; no player report generation from unfiltered FTS. Index update in same write transaction as head switch. Rebuild indexes from validated heads after migration or detected inconsistency.

## 9. Revision merge algorithm

Normal content import, campaign import, database import and full backup migration share a single merge engine. Foundry imports normalize through an adapter and use explicit remote identity/mapping rules; remote files without trusted JDCM lineage cannot assert a native newer revision just because they have a later modified date.

```mermaid
flowchart TD
    A[Validate and stage incoming graph] --> B{Existing record UUID?}
    B -- No --> C[Add record and dependencies]
    B -- Yes --> D{Identity / hashes valid?}
    D -- No --> E[Reject collision; report]
    D -- Yes --> F{Deletion or archived state?}
    F -- Yes --> G[Do not hide or delete local record automatically]
    F -- No --> H{Incoming descends from local?}
    H -- Yes --> I[Activate incoming; retain history]
    H -- No --> J{Local descends from incoming?}
    J -- Yes --> K[Keep local head]
    J -- No --> L{Equivalent canonical content?}
    L -- Yes --> M[Retain both ancestries; no duplicate]
    L -- No --> N[Stage divergent branch; review]
```

Decision ordering matters: verify same-record identity/revision metadata first, then apply deletion safety before descendant activation. New incoming tombstones are retained as historical/inactive identity if needed by dependencies, never displayed as new active content. A deleted local head must not be automatically resurrected on an ordinary import; prompt on an incoming active revision, preserving both. For proven linear active descendants, newer wins, even if timestamps disagree or content happens to be equal; store parent history. If local is a descendant, keep it. If unrelated branches have equivalent content, preserve both DAG branches and current head; optionally record an explicit two-parent reconciliation revision, never fabricate ancestry. If history is missing, default to conflict unless identity/equivalence can be safely established. Require complete parent chains for normal portable archives (or previously verified parent already at destination). Unsupported/incomplete ancestry is quarantined for review, not inserted as a broken SQL FK. Do not automatically resolve by timestamps or numeric revision count.

Divergent edits retain both immutable branches; active head remains local pending review. Resolve using local, incoming or manually combined content by making a new revision with both parents; optional duplicate creates a new record UUID with provenance and rewrites only selected imported references. A resolved merge remains idempotent because ancestry proves both old heads are represented. Conflict records deduplicate by record and branch pair; imports never create duplicate copies unless explicitly requested. Same name/different UUID remains two records. Missing destination records from incoming archive do not imply deletion. Older SRD library manifests cannot supersede a verified newer installed version. Local modifications of protected SRD source records are disallowed; user clones remain independent.

### 9.1 Transaction and recovery sequence

1. Read incoming files in an isolated staging location; validate magic, manifest, size/count/depth limits, checksums, schema, rights metadata and graph. No imported code, SQL, triggers or macros are executed. Raw SQLite import reads only known tables through a defensive read-only connection with trusted schema disabled where supported; reject unexpected formats, use explicit queries, never ATTACH untrusted DB to live database. Convert to canonical logical records before merging.
2. Compute plan against current heads, package state and dependencies. Preview additions, updates, identical/older records, conflicts, missing art and rejected data. Missing required record dependency prevents commit for affected unit; initial implementation uses all-or-nothing logical batch.
3. After approval, acquire mutation lock, check heads/plan still match; otherwise recalculate preview. Create and verify a pre-import backup of current state. Failure blocks merge. Validate incoming graph again as needed.
4. Record durable operation `staging`/`ready` and publish verified immutable blobs via same-volume temp file + atomic rename with appropriate file/directory flush semantics; do not overwrite existing blob bytes. Unreferenced published blobs after crash are recoverable garbage, not live broken references.
5. Begin write transaction; insert scopes/records, revisions, ancestry, link/asset projections and package metadata in validated dependency order; select permitted heads, update indexes, create conflict records and commit operation status with data. Validate FKs, hashes, DAG, head totality and file existence before commit. Roll back all logical mutations if any check fails.
6. On restart, reconcile operation states and stage files against committed database; never blindly replay a partially applied operation. If commit acknowledged but UI crashed, show committed result. Remove only verified unreferenced staging/orphan data after retention/inspection; never delete a historical referenced blob.

## 10. Asset design and archive portability

A blob hash identifies bytes; an asset UUID identifies a particular logical use and provenance/license, allowing identical bytes from different sources without conflating rights. Blob file is immutable; crop/token/resize outputs receive new asset identities and blob hashes with derivation reference. Asset metadata is immutable in ordinary operations; license corrections create a new logical asset identity and update record revision references, while preserving historical attribution. Validate actual MIME/size/dimensions, strip active content on display/export as appropriate, and avoid exposing arbitrary original paths. Original bytes remain available to the DM for export; unsafe originals require explicit handling. Historical reference retains original image association.

`blob_presence` tracks availability locally, so database-only import may preserve logical image references without including bytes. Missing art appears as a placeholder with repair options, not an erased asset link. A full backup intended for disaster recovery must include all expected available portable bytes; if missing/quarantined, explicitly flag incomplete recovery coverage and never label it a complete verified backup. Blob hashes detect corruption, not license validity. Do not use a hash as permission to redistribute.

| Format | Data closure |
|---|---|
| `.jdcpak` | Selected eligible records, permitted required dependencies or explicit external requirements, selected assets, source/license metadata, needed revision ancestry; never private historical payloads inadvertently |
| `.jdccmp` | Selected campaign, its records/history, necessary libraries/revisions/assets and world dependencies selected by DM |
| `.jdcbak` | Entire portable logical state and verified SQLite snapshot, assets, revisions, package and mapping metadata; excludes credentials/local-only caches and paths |
| Database-only | Consistent database snapshot (sanitized portable copy) or logical database export; explicit missing-file warning; credentials excluded |

A shareable package cannot leak secret historical ancestry simply to satisfy merge requirements. Export only eligible complete histories, or deliberately fork into new sharing identities with sanitized revision roots and remapped internal dependencies; document that fork is a distinct record and not an update to the original. Never redact immutable payload bytes while retaining original revision IDs/hashes. For player-facing reports generate an audience-specific projection, not a full database archive. Full backup is private by default and should be stored securely; optional encryption remains proposed. Checksums are integrity controls, not signatures or encryption. The exact archive manifest/limits and schema will be specified separately at 0.3.0.

## 11. Backup, restore and migrations

Use serialized writes during snapshot creation, capture a consistent DB snapshot via supported SQLite backup API [4] and pin the referenced immutable blob set until archive verification finishes. Maintain a portable data export as recovery/interchange layer independent of physical SQLite schema. If snapshot contains local-only fields, generate a sanitized staged copy rather than leaking raw live DB; exclude credential locators, machine paths, logs and transient operational state from the portable copy. Keep mapping identity only as appropriate and disabled after import. Verify checksums, database integrity, required revision/asset closure and logical manifest. Write backup to temporary path, flush, then rename; never replace an existing valid backup before verifying new one. A verified checksum is not proof of recovery; run test restore into isolation.

Recovery mode restores into a new data root, validates and explicitly switches active pointer; normal Import & Merge never replaces active data. Retention and automation are proposed features; if implemented, keep at least last known recoverable copy and report missed backups while app closed. External backup targets may be network shares, but the live DB stays local. No hidden background service required. Local backups alone do not protect against drive loss.

Schema upgrades: check supported range and migration hashes, verify pre-upgrade backup, migrate in isolation or transaction as appropriate, rebuild projections and validate semantic data. Preserve revision hashes/bytes; domain decoder migrations read old version rather than mutate history. If migration fails, retain prior data, report recovery instructions and do not launch against a partially migrated schema. No downgrade unless explicit supported migration exists; older app should refuse newer schema safely. Tests cover each supported migration chain, not just latest clean install. `JDCM_REFERENCE_SCHEMA.sql` is an empty-db reference; convert to reviewed, numbered production migrations and matching Drizzle schema before adoption.

## 12. Foundry persistence and synchronization

Keep Foundry data external to canonical JDCM. `foundry_sources` preserves original imported JSON as an inert restricted asset, with exact source core/system version when available, document type/UUID, converter version, loss report and original fingerprint. Keep unsupported fields for review; never execute macro text or automatically export unknown module flags. Per-file import without stable external identity or known source world prompts for mapping or creates a separate record. Version adapters translate known profiles only, with explicit warnings and tests. Core versions 12/13/14 are target requirements; candidate system profiles in master spec remain unverified. No direct writes to Foundry database.

`foundry_connections` stores campaign ID, normalized server endpoint and exact world ID; credential locator is local-only and no credential value in SQLite. Integration disabled by default. Validate campaign/world mapping before every operation, including retries. A mapping associates one native record with one remote document UUID per connection; actor-embedded item IDs and activities can be represented by adapter-level stable sub-ID mappings in a later migration where required. The initial physical mapping table targets top-level records; embedded mappings and durable remote snapshots are future design details of adapter implementation. Do not infer equality from display name. Prevent ambiguous dual connections to the same world for different campaigns unless explicitly authorized and supported.

On push/pull, compare last acknowledged native revision and remote normalized fingerprint to current states. Only known changed side may update approved fields; divergent edits require review. Never reset HP, expended spell slots, conditions or active combat state by default. The remote acknowledgement and local audit cannot be atomic across systems. Use durable job IDs and remote-supported idempotency or verify existence/fingerprint before retry; ambiguous timeout becomes `unknown`, not success. Store sanitized reports, not secrets. API feasibility, active GM client dependency and secure bridge protocol remain untested. The optional module must use supported Foundry APIs and not impose accounts on JDCM users.

## 13. Privacy and security invariants

Visibility is an export boundary for the single local DM, not account authorization. Default newly authored private data to `dm_only`. Mark public, party-known, character-specific and undiscovered as explicit policy; character-specific includes permitted character IDs. Use the most restrictive applicable field/record/link/asset policy, resolve audience membership in export service and never follow a disallowed link in reports. A public note linking a secret NPC must not expose the NPC title, stat block, filename, tooltip, hidden metadata or relationship through export. For user-visible placeholder text use a generic redacted label. Do not export original imported Foundry JSON or historical revision closure in player reports. Audit sanitized data and apply checks after rendering, including embedded assets.

Untrusted input: archive limits and safe path checks, verified hashes, bounded JSON, allowlisted schemas, sanitize HTML/Markdown/SVG, no scripts or SQLite statements from payloads, no remote asset loading without consent. Disable renderer Node access, enforce IPC sender validation and scoped file operations. Never put passwords, API tokens or actual private campaigns in Git or test fixtures. No JDCM account management, mandatory network or telemetry. If optional sync is off, no Foundry connection attempt.

## 14. Test plan and release gates

The reference validation script checks representative SQLite structural invariants. It is not a substitute for application tests; the tests below become Vitest/integration scenarios in the development repository, linked to master requirements.

| Test | Scenario | Expected result | Master trace |
|---|---|---|---|
| DB-001 | Fresh schema, FK enforcement and reopen | Valid data; clean integrity checks | APP-003 |
| DB-002 | Rename linked record | Live link follows UUID; pinned link retains previous name | LINK-002/004 |
| DB-003 | Wrong-record head / pinned revision | SQL rejects invalid association | LINK-003 |
| DB-004 | Duplicate ID with unequal revision hash | Reject invalid source, no changes | BAK-008/009 |
| DB-005 | Cycle and parent outside record | Reject cycle in service; cross-record edge rejected by SQL | BAK-009 |
| DB-006 | Linear incoming newer, older incoming | Newer head wins; all prior history retained | BAK-006 |
| DB-007 | Independent edits with clock drift | Both branches retained; local head remains until review | BAK-016 |
| DB-008 | Reimport identical archive twice | No duplicate active records/conflicts; same logical result | PACK-005 |
| DB-009 | Incoming deletion and unrelated local record | Neither local record erased/hidden automatically | BAK-005/007/021 |
| DB-010 | Missing required link/asset | Block required record dependency; explicit missing-art placeholder for DB-only import | LINK-003, ASSET-005 |
| DB-011 | Fault after blob publication, before DB commit | Old logical state intact; orphan safely tracked | BAK-015 |
| DB-012 | Fault after commit before UI acknowledgement | Committed state intact; operation report recoverable | BAK-015/018 |
| DB-013 | Consistent backup, restore on fresh data root | All included records and bytes verify; new install identity retained | BAK-001/002 |
| DB-014 | Corrupt archive or pre-backup failure | No mutating import | BAK-012/013 |
| DB-015 | Migration fails and newer schema opens in older app | Recoverable old data; unsupported schema refused | BAK-014, APP-003 |
| DB-016 | Protected SRD clone and component reskin | Source unchanged; same mechanical hash on narrative change | LIB-004, CC-001 |
| DB-017 | Historical encounter after template and nested spell change | Pinned historical closure unchanged | ENC-007, HIST-003 |
| DB-018 | Private linked data in public report/package | No leakage via text, history, paths, images, links | NOTE-005, report visibility requirements |
| DB-019 | Scope and library enablement | No cross-campaign leakage; disabled library absent from ordinary search | APP-004/005/006 |
| DB-020 | Quick note autosave / close / storage error | Durable saved state; failures shown | QUICK-001/002 |
| DB-021 | Mind map invalid edge and round trip | Reject dangling edge; preserve graph/layout | MIND-001/003 |
| DB-022 | Calendar revisions and approximate dates | Stable ordering and no silent reinterpretation | TIME-001/002/003 |
| DB-023 | Foundry mapping collision / wrong world | Reject or review; no duplicate/wrong target | FVTT-022, SYNC-002/004 |
| DB-024 | Foundry remote timeout and concurrent changes | Unknown status, verify before retry, no blind overwrite | SYNC-007 |
| DB-025 | Clean install/offline native driver | Database and SRD initialize without external tools | APP-001/002, LIB-001 |
| DB-026 | Share package with private ancestor | Block or fork sanitized identity; no revision spoofing | PACK-003/004/005 |
| DB-027 | Search projection rebuild and cache invalidation | Active results equal canonical heads; changed engine invalidates cache | APP-006, CC-004 |
| DB-028 | Snapshot concurrent with edit | Archive represents one consistent graph and pinned blob set | BAK-001/012 |

### 14.1 Performance targets (provisional test workload)

Measure on a documented midrange Windows reference computer: 10 campaigns, 25,000 active records, 100,000 revisions, 100,000 links, 2 GB assets. Track p50/p95 for indexed search, opening records, note autosave, link lookups, backup and merge; proposed interactive targets are p95 search <300 ms and record load <200 ms on warm local storage. These are unmeasured engineering targets, not guarantees. Adjust after profiling. Large imports and backups need progress/cancel before commit and responsive UI. Use lazy loading/pagination; don't materialize all history for ordinary views. Keep search indexes and thumbnails rebuildable; avoid unnecessary immutable revisions for unchanged or transient UI state.

### 14.2 Milestone implementation order

| Release | Persistence deliverable |
|---|---|
| 0.0.1 | Pin runtime/driver, establish tests, verify packaging and SQL support; review design and repo |
| 0.1.0 | Core records/scopes/revisions/heads, migrations, campaign CRUD, link repository, data directory; no production data migration claims until tested |
| 0.2.0 | Backup/restore, asset store, merge engine, recovery journal, fault-injection tests |
| 0.3.0 | Public archive schemas, package/library provenance, campaign archives and sharing closure |
| 0.4.0–0.6.0 | Typed SRD/creature/component/character validators, rules fixtures, Foundry file adapters |
| 0.7.0–0.11.0 | Calendar, encounters, notes, sessions, mind maps; historical pinning and link/search projections |
| 0.12.0 | Optional API bridge feasibility and mapping/job tables integration |
| 0.13.0–1.0.0 | Creative tools as scoped; full performance, migration, installer and recovery validation |

## 15. Open engineering decisions and disclosures

- **Selected under delegated technical authority:** embedded SQLite, canonical full revision snapshots, hybrid relational projections, scope immutability/copy semantics, stable IDs, DAG conflict resolution, content-addressed blobs, initial WAL/FULL policy and no automatic pruning.
- **Reference scope:** 26 infrastructure tables, two views and baseline indexes/triggers are supplied. Domain contract fields are logical designs, not finalized production validators; exact constraints for all rules payloads and embedded component anchors need implementation. Reference SQL does not by itself enforce cycle prevention, scope policy, exactly one head, projection consistency, filesystem atomicity or complete immutability of associated tables.
- **Pending spike:** exact SQLite driver/Drizzle/Electron versions, FTS5 availability, native packaging, data-root behavior, runtime defensive flags and cross-platform fsync/rename recovery.
- **Pending detailed specs:** public `.jdcpak`/`.jdcbak`/`.jdccmp` schemas, canonicalization implementation and test vectors, SRD stable ID/source inventory, per-type Zod contracts, precise calendar grammar, CR calibration, Foundry adapter compatibility and optional bridge, embedded-document mappings, encryption/key recovery if approved.
- **Not yet implemented or verified:** production app, data migrations, backup archive or merge code, assets, Foundry, installer, performance, security/privacy enforcement. Reference SQLite structural tests are the only executable checks in this deliverable. Proposed enhancements and future features retain master specification status.

## 16. References

1. SQLite foreign keys: https://www.sqlite.org/foreignkeys.html
2. SQLite STRICT tables: https://www.sqlite.org/stricttables.html
3. SQLite PRAGMA: https://www.sqlite.org/pragma.html
4. SQLite backup API: https://www.sqlite.org/backup.html
5. SQLite FTS5: https://www.sqlite.org/fts5.html
6. SQLite WAL: https://www.sqlite.org/wal.html
7. JSON Canonicalization Scheme (RFC 8785): https://www.rfc-editor.org/rfc/rfc8785
8. Parent baseline: `MASTER_PROJECT_SPECIFICATION.md` v1.0, especially sections 3–7, 12–15.

---

**Next action:** review this specification and companion SQL, then initialize the GitHub repository and implement 0.0.1 tooling. Adopt production migrations only after the runtime/installer compatibility spike and code review. The document version is independent of application releases.
