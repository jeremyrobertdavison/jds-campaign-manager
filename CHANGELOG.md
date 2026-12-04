# Changelog

Significant changes to JD's Campaign Manager are recorded here. Application versions are independent of database and archive-format versions.

## [Unreleased]

## [0.0.1] — Release candidate (publication date pending)

### Added
- Electron, React and TypeScript desktop foundation.
- Dashboard, navigation, placeholder module pages, Settings and About.
- Persistent light/dark theme preferences.
- Local SQLite storage with installation UUID, numbered migrations and migration checksums.
- Verified pre-migration snapshots, transaction rollback and protection against unknown/newer schemas.
- Single-instance behavior and separate development/production storage directories.
- Restricted preload IPC bridge, context isolation, sandboxing, navigation restrictions and CSP.
- SQLite compatibility tests, storage regression tests and Vitest unit tests.
- Windows GitHub Actions continuous integration and preliminary standalone NSIS installer.
- Approved charcoal-and-gold book/d20 branding assets.

### Validation before final branding
- Maintainer reported 15 UI acceptance tests, 9 SQLite compatibility tests, 9 storage tests, 5 Vitest tests and 25 installed-application checks passed.
- GitHub Actions run 47410009521 completed successfully.
- Maintainer verified database preservation after uninstall/reinstall of the preliminary installer.

### Known limitations
- Campaign creation, SRD compendiums, Foundry integration, content packages and full backup/restore are not implemented.
- Existing migration snapshots are not a full user-facing backup system.
- Final branded installer, clean-machine testing, third-party notices and release checksum remain release gates.
- A real version-to-version upgrade test is deferred until a subsequent version exists.
- Code signing is not configured; Windows may warn about an unsigned publisher.

[Unreleased]: https://github.com/jeremyrobertdavison/jds-campaign-manager/compare/v0.0.1...HEAD
[0.0.1]: https://github.com/jeremyrobertdavison/jds-campaign-manager/releases/tag/v0.0.1
