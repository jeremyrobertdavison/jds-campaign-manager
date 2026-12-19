# Changelog

Significant changes to JD's Campaign Manager are recorded here. Application versions are independent of database and archive-format versions.

## [Unreleased]

## [0.5.0] — Creature Creator (alpha release candidate)

### Added
- Dedicated Creature Creator with live stat blocks, independent cloning/reskinning, structured activities and reusable ability templates.
- Ability drag-and-drop, mechanical editing, dependency-aware multiattack transfers and direct Bestiary transfers.
- Advisory CR analysis with configurable combat assumptions, SRD-derived benchmarks and explicit DM approval.
- Managed portraits and tokens, local image import and crop controls, attribution, revision history and portable artwork.
- Native Foundry NPC Actor export with embedded Items and Activities, version profiles, artwork ZIP export and compatibility warnings.

### Changed
- Content package snapshots include selected creature artwork and historical references; permanent deletion protects shared assets.
- PNG dimensions are bounded before native decoding; SRD attribution survives optional Foundry provenance removal.
- No database migration or new feature dependencies. Runtime and build dependencies were updated during release hardening; Electron is pinned to 44.13.2 and Electron Builder to 26.18.1. New structured records must not be edited by older releases.

### Validation
- Maintainer-reported 175/175 Stage 3–6 manual checks; Foundry V12, V13 and V14 tested for the reported workflows.
- RC3: 230/230 automated regression tests (212 Vitest, 9 SQLite compatibility, 9 storage regression); both TypeScript checks passed. Candidate source CI and Windows x64 MSI build succeeded.
- Maintainer-reported 30/30 installation, upgrade, and uninstall/reinstall acceptance checks passed. The selected RC3 installer is preserved unchanged.
- Security review completed with conditional acceptance of three moderate residual build-dependency advisories; see the security review for conditions and reassessment requirements.

### Known limitations
- CR is an advisory heuristic, not an official or calibrated difficulty guarantee.
- Conditional effects, automated multiattack execution, complex targeting and custom skill/save bonuses require manual handling in Foundry.
- RC3 is unsigned. Public MSI distribution remains on hold pending the focused copyright/source/notice and codec patent determinations, and owner release authorization. See release validation documentation. No release is implied by these documentation updates.

## [0.4.1] — CI Reliability and Maintenance

### Fixed

- Increased the automated test timeout to 30 seconds in continuous integration environments to accommodate slower GitHub-hosted runners.
- Increased the CI test hook timeout to 30 seconds.
- Preserved existing local development timeouts and all test assertions.

### Changed

- Updated project release status and documentation.
- Windows x64 MSI installer distribution with SHA-256 checksum verification.

### Compatibility

- No database schema changes.
- No new dependencies.
- No changes to existing campaign data, content packages or backup formats.
- No changes to the bundled SRD 5.2.1 catalog.
- Compatible with existing v0.4.0 installations.

## [0.4.0] — SRD and Compendiums (alpha; release candidate)

### Added
- Bundled, offline SRD 5.2.1 catalog with 1,316 read-only records, source page ranges, CC-BY-4.0 attribution and deterministic UUIDv5 identifiers.
- Structured reference layouts, specialized filters, sortable equipment tables, class progression and separate Classes, Species and Backgrounds destinations.
- Structured homebrew editors for creatures, spells, items, feats, classes, species and backgrounds, with editable SRD copies and mechanical properties preserved in revisions, backups and content packages.
- Dashboard and top-bar dice roller, clickable numeric dice formulas and explicit creature attack bonuses; shared in-session roll history.
- Ctrl+K global search, favorites, recently viewed references, random selection within filters, clipboard export and portable Quick Reference preferences.
- Foundry D&D5e reference Item JSON export, bulk ZIP export and individual Item JSON import with preview, validation and independent homebrew identity; schema-targeted profiles for Foundry 12, 13 and 14.
- Read-only release SRD integrity verification script with optional source PDF fingerprint verification.

### Changed
- Homebrew and package-associated active content appear alongside protected source references; legacy descriptive drafts remain editable without invented mechanics.
- Added optional Quick Reference preferences to full backups without changing the database schema or archive format version.
- Corrected a dice-term sign type inference issue in the web TypeScript configuration.
- Database schema remains 4; no new NPM dependencies introduced by the v0.4.0 feature patches.

### Validation
- Maintainer-reported: 185/185 automated regression tests (167 Vitest, 9 SQLite compatibility, 9 storage regression), both TypeScript checks passed.
- Reported manual checks: 14 formatting, 25 compendium, 20 structured editor, 7 attack-roll, 17 Quick Reference, and 6 Foundry 14 runtime spot checks, all passed.
- Reconstructed catalog verification: all 1,316 records, deterministic identities, source fingerprint and exact regeneration of the supplied SRD PDF. This is not a cell-by-cell rules audit.
- Production MSI, upgrade, uninstall/reinstall, offline and remaining manual workflow checks pending. See release validation document for the gate.

### Known limitations
- Complex SRD table layouts, grouped variants and rules text may require source reconciliation; not every rule or table cell was manually audited.
- Basic creature actions and class progression are textual; automatic CR estimation and advanced builders are future work.
- Dice history is session-only. Symbolic expressions and automatic Advantage/Disadvantage are not supported.
- Foundry conversion is reference-level, not lossless or fully automated. Activities, Active Effects, Actor conversion and full character-related export are not included. Foundry 12 and 13 remain provisional without live runtime tests; Foundry 14 coverage is six runtime spot checks, not all document combinations.
- Older application versions must not edit new structured payloads even though schema version remains 4. Retain pre-upgrade backups.
- Public binary distribution and build-tool reviews remain deferred. Source-only alpha prerelease is the intended publication path.

## [0.3.0] — Content Management and Portability (alpha)

### Added
- Reusable Content Manager for descriptive creature, spell, item and feat drafts, with persistent identities and immutable revision histories.
- Individual campaign `.jdccmp` archives, isolated exports, preview, revision-aware import and independent-copy import mode.
- Selective `.jdcpak` content package export and import, package metadata, versioned package identities, author and license provenance, and package browsing.
- Mandatory safety backups before campaign and package imports; full backup/restoration integration for reusable records and provenance.
- Content duplication, lifecycle management, source filtering, bulk selection and transactional bulk administration; typed permanent deletion and current-schema dependency safeguards.
- Shared campaign and content revision history, historical restoration, comparison and conflict resolution preserving all branches.
- Database schema 4 with persistent package provenance, and temporary migration of compatible schema 3 archives.

### Changed
- Standardized modification and confirmation workflows around the shared centered `ActionModal` component, including keyboard focus, Escape, internal scrolling and busy-state protection.
- Fixed off-screen content editing and bulk confirmation behavior, including duplicated feat editing.
- No new NPM dependencies.

### Validation
- 84/84 final manual acceptance tests across four stages and the modal refinement.
- 120/120 automated regression tests (102 Vitest, 9 SQLite compatibility, 9 storage regression); both TypeScript checks passed.

### Known limitations
- Reusable content is descriptive; full mechanical editors, official SRD records, content artwork and automated dependency discovery remain future work.
- Independent campaign copies begin with the exported current version and fresh history; associated content relationships are not yet supported.
- Package licensing metadata describes stated terms; archive checksums are not proof of authenticity. Only import trusted files.
- Portable archives are unencrypted ZIP32 files and export destinations must support hard links.
- Older application versions cannot open the upgraded live schema 4 database. Public binary distribution and build-tool reviews remain deferred.

## [0.2.0] — Backup and Restoration (alpha)

### Added
- Portable `.jdcbak` archives containing SQLite snapshots, registered artwork, record revisions, and supported portable preferences.
- Backup inspection with ZIP, checksum, database integrity, schema, asset, and inventory validation.
- Restoration preview and additive, ancestry-aware campaign merging; duplicate prevention and preservation of unrelated local campaigns.
- Mandatory pre-restoration safety backups and optional theme/active-campaign preference restoration.
- Preservation of divergent revision histories with persistent conflict indicators; recovery of permanently deleted campaigns from existing backups.
- Independent Daily, Weekly, and On Exit automatic backup options, configurable destination, and combined retention of 1–10 automatic backups (default 3).
- Persistent backup history, Backup Now, inspect/restore from history, Show in folder, confirmed deletion, and missing-file/failure reporting.
- Collapsible navigation headings with persistent local preferences.
- 29 backup unit tests.

### Changed
- Automatic rotation excludes manual and safety backups and only runs after successful verified automatic backup creation.
- Corrected Stage 1 backup asset array typing.
- Database schema remains version 3; no new NPM dependencies.

### Validation
- 58/58 manual acceptance tests across the v0.2.0 stages and navigation enhancement.
- 79/79 automated regression tests, with both TypeScript checks passing.

### Known limitations
- Backups are unencrypted ZIP32 archives under 4 GiB and require a destination supporting hard links.
- Restore supports current schema 3 campaign records; interactive conflict resolution is not yet available.
- Scheduling is application-only; on-exit backups require normal shutdown. History begins with Stage 4.
- Individual campaign archives (`.jdccmp`) and shareable content packages (`.jdcpak`) are planned for v0.3.0.
- Public binary distribution and build-tool reviews remain deferred.

## [0.1.0] — Campaign Management (alpha)

### Added
- Persistent campaign library with creation, editing, search, sorting, and campaign switching.
- Managed campaign banner artwork and dedicated campaign dashboards.
- Remembered active campaign, campaign settings, and revision-based recent activity.
- Active, Archived, and Trash lifecycle states, restoration, and typed confirmation for permanent deletion.
- Preservation of shared artwork and unrelated campaign data during deletion.
- Database migrations through schema version 3 and 27 campaign unit tests.

### Validation
- 46/46 manual acceptance tests and 50/50 automated regression tests, with both TypeScript checks passing.

### Known limitations at this milestone
- D&D 2024 is the only supported ruleset; other content modules and SRD remain unimplemented.
- Full backup/restore and individual campaign archives remained planned.
- Public binary distribution and build-tool reviews remained deferred.

## [0.0.1] — Technical Foundation (alpha)

### Added
- Electron, React and TypeScript desktop foundation.
- Dashboard, navigation, placeholder module pages, Settings and About.
- Persistent light/dark theme preferences.
- Local SQLite storage with installation UUID, numbered migrations and migration checksums.
- Verified pre-migration snapshots, transaction rollback and protection against unknown/newer schemas.
- Single-instance behavior and separate development/production storage directories.
- Restricted preload IPC bridge, context isolation, sandboxing, navigation restrictions and CSP.
- SQLite compatibility tests, storage regression tests and Vitest unit tests.
- Windows GitHub Actions continuous integration and preliminary standalone NSIS installer (later replaced with Windows x64 MSI packaging).
- Approved charcoal-and-gold book/d20 branding assets.

### Validation before final branding
- Maintainer reported 15 UI acceptance tests, 9 SQLite compatibility tests, 9 storage tests, 5 Vitest tests and 25 installed-application checks passed.
- GitHub Actions run 47410009521 completed successfully.
- Maintainer verified database preservation after uninstall/reinstall of the preliminary installer.

### Known limitations at the time of the initial candidate
- Campaign creation, SRD compendiums, Foundry integration, content packages and full backup/restore are not implemented.
- Existing migration snapshots are not a full user-facing backup system.
- Final binary distribution review remained open; source-code prerelease approach adopted.
- A real version-to-version upgrade test is deferred until a subsequent version exists.
- Code signing is not configured; Windows may warn about an unsigned publisher.

[Unreleased]: https://github.com/jeremyrobertdavison/jds-campaign-manager/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/jeremyrobertdavison/jds-campaign-manager/releases/tag/v0.3.0
[0.2.0]: https://github.com/jeremyrobertdavison/jds-campaign-manager/releases/tag/v0.2.0
[0.1.0]: https://github.com/jeremyrobertdavison/jds-campaign-manager/releases/tag/v0.1.0
[0.0.1]: https://github.com/jeremyrobertdavison/jds-campaign-manager/releases/tag/v0.0.1
