# JDCM v0.0.1 storage foundation

Driver decision: use `node:sqlite` in the Electron main process after the user-reported 9/9 Electron compatibility tests (Electron 44.12.1, embedded Node 24.23.0, SQLite 3.54.1). Drizzle integration is deferred until the record repositories are introduced. The reference SQL remains design-only, not a production migration.

Migration 1 creates `installation` and `schema_migrations`, matching the reference table definitions. Subsequent migrations must append immutable numbered SQL and may not contain transaction controls. SQL checksums normalize CRLF to LF. Existing unknown or newer schemas and mismatched ledger hashes are refused. Upgrades from a recognized nonzero schema create and verify a SQLite snapshot before changes. Migrations run in a transaction. This is not yet the full portable backup/merge engine.

Windows database roots: `%LOCALAPPDATA%\JDCM-dev` for unpackaged development, `%LOCALAPPDATA%\JDCM` for packaged execution (appData fallback if LOCALAPPDATA is absent). On other platforms the corresponding Electron appData directory is used. This refines the earlier illustrative roaming AppData location to avoid roaming a live SQLite database on Windows. Electron's existing UI preference store is unchanged. Do not place live databases in a network or sync folder. No user data belongs in the repository.

Run `npm run typecheck`, `node_modules\.bin\electron.cmd scripts\Test-JDCM-Storage.cjs` and `npm run dev` from the repository in Windows CMD. Verify Settings > Local storage and installation ID persistence. The automated test operates in a temporary directory and never opens user data. Test-only migration 2 is not included in the production migration plan.

Validation in generation environment: storage test 9/9 passed under Node 22.16.0, implementation TypeScript syntax transpilation passed. Full Electron build, TypeScript typechecking with repository dependencies, runtime UI, installer and crash-recovery tests remain pending. No SRD or campaign records are stored yet. No backup archives or restore UI are implemented.
