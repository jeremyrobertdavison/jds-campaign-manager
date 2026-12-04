<div align="center">
  <img src="resources/icon.png" width="240" alt="JD's Campaign Manager logo: an open book and a gold d20" />
  <h1>JD's Campaign Manager</h1>
  <p>Free, open-source, desktop-first campaign management software for Dungeon Masters.</p>
</div>

## Project status

**v0.0.1 — Project Initialization (early development preview).**

JDCM is building toward a comprehensive, offline-capable campaign workspace for Dungeons & Dragons (2024 rules). This version establishes the desktop application and storage foundation. It is not yet a usable campaign manager: the campaign modules are placeholders, and the SRD is not yet bundled. Do not use this preview as the sole store for important campaign data.

## What works in v0.0.1

- Desktop application with a dashboard, module navigation, Settings and About.
- Dark and light themes with persistent preferences.
- Local SQLite initialization, stable installation identity, migration history and pre-migration database snapshots.
- Separate development and installed-application databases.
- No account or internet connection required for the implemented core features.
- Automated TypeScript, Vitest, SQLite and storage checks, with Windows GitHub Actions CI.

## Planned capabilities

- Character sheets, NPCs, timelines, quests and world information.
- D&D 2024 SRD compendiums, homebrew spells, feats, items and creatures.
- Creature Creator with editable reusable components, recommended CR and DM override.
- Encounter Builder with balancing, creature recommendations, XP and rewards.
- Campaign Notes, Quick Notes, Session Planner, mind maps and linked records.
- Campaign recaps, reports, portable content packages and image exports.
- Full backups and additive database imports; preserve newer revisions and unrelated records.
- Foundry VTT import/export and optional Foundry Sync.
- Token and map creation tools are longer-term objectives.

These are roadmap features, not claims about the current build.

## Install on Windows

When the preview is published, download `JDCM-Setup-0.0.1-x64.exe` from the [GitHub Releases page](https://github.com/jeremyrobertdavison/jds-campaign-manager/releases). Verify the published SHA-256 checksum before running the installer. This initial release targets Windows x64. Linux and macOS installers are future targets.

The installer bundles the required runtime; Node.js, Git, SQLite and Visual Studio Code are not required for end users. The initial preview may be unsigned, in which case Windows can warn about its publisher. Do not disable OS security protections; obtain the installer only from the official repository and inspect its provenance.

## Local data

The installed Windows application stores its database and managed data under `%LOCALAPPDATA%\JDCM`. Development builds use `%LOCALAPPDATA%\JDCM-dev`. Uninstalling and reinstalling the preliminary build preserved the database in maintainer testing. Full backup/restore and campaign migration tools are not yet implemented.

## Development

Prerequisites: Git and Node.js 26.14.0 (the version used for this milestone), with npm. A conventional terminal is recommended; PowerShell users can use `npm.cmd` if script execution policy blocks `npm.ps1`.

```cmd
git clone https://github.com/jeremyrobertdavison/jds-campaign-manager.git
cd jds-campaign-manager
npm ci
npm run dev
```

```cmd
npm run test:all
npm run build
npm run build:win -- --publish never
```

Use the lockfile for reproducible dependency resolution. For the preview, Windows packaging is the verified target; other platforms have not been validated. Installer builds are generated in `dist/`.

## Documentation

- [Master Project Specification](docs/MASTER_PROJECT_SPECIFICATION.md)
- [Database Design Specification](docs/DATABASE_DESIGN_SPECIFICATION.md)
- [Storage foundation](docs/STORAGE_FOUNDATION.md)
- [Testing foundation](docs/TESTING_FOUNDATION.md)
- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## License

JDCM application source is licensed under [GNU AGPL v3.0 only](LICENSE). Third-party components retain their respective licenses. User-created campaign content does not become AGPL-licensed merely because it is managed in JDCM.

The project is independent and is not affiliated with or endorsed by Wizards of the Coast or Foundry Virtual Tabletop. Dungeons & Dragons and Foundry VTT are referenced to describe intended compatibility. Future SRD content will retain its separate license and attribution.
