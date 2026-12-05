# Changelog

[0.2.0] — Backup and Restoration (alpha)
Added
Portable `.jdcbak` archives containing SQLite snapshots, registered artwork, record revisions, and supported portable preferences.
Backup inspection with ZIP, checksum, database integrity, schema, asset, and inventory validation.
Restoration preview and additive, ancestry-aware campaign merging; duplicate prevention and preservation of unrelated local campaigns.
Mandatory pre-restoration safety backups and optional theme/active-campaign preference restoration.
Preservation of divergent revision histories with persistent conflict indicators; recovery of permanently deleted campaigns from existing backups.
Independent Daily, Weekly, and On Exit automatic backup options, configurable destination, and combined retention of 1–10 automatic backups (default 3).
Persistent backup history, Backup Now, inspect/restore from history, Show in folder, confirmed deletion, and missing-file/failure reporting.
Collapsible navigation headings with persistent local preferences.
29 backup unit tests.
Changed
Automatic rotation excludes manual and safety backups and only runs after successful verified automatic backup creation.
Corrected Stage 1 backup asset array typing.
Database schema remains version 3; no new NPM dependencies.
Validation
58/58 manual acceptance tests across the v0.2.0 stages and navigation enhancement.
79/79 automated regression tests, with both TypeScript checks passing.
Known limitations
Backups are unencrypted ZIP32 archives under 4 GiB and require a destination supporting hard links.
Restore supports current schema 3 campaign records; interactive conflict resolution is not yet available.
Scheduling is application-only; on-exit backups require normal shutdown. History begins with Stage 4.
Individual campaign archives (`.jdccmp`) and shareable content packages (`.jdcpak`) are planned for v0.3.0.
Public binary distribution and build-tool reviews remain deferred.
