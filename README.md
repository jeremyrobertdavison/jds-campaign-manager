# JD's Campaign Manager (JDCM)

Free, open-source, desktop-first campaign management software for Dungeon Masters.

JD's Campaign Manager is designed to provide a comprehensive, offline-capable workspace for creating, organizing, and running Dungeons & Dragons campaigns using the 2024 rules.

## Project status

**v0.1.0 — Campaign Management (alpha)**

The first functional campaign management milestone is complete. Users can create, customize, organize, and manage multiple campaigns, with persistent local storage and dedicated campaign workspaces.

JDCM is still in early development. Character sheets, NPC management, encounter building, session planning, and other content modules are not yet implemented. The D&D 2024 SRD is not yet bundled. Full backup and restoration is the next development milestone; do not rely on this alpha as the sole store for important campaign data.

See the [GitHub Releases page](https://github.com/jeremyrobertdavison/jds-campaign-manager/releases) for versioned source releases and release notes.

## What works in v0.1.0

### Campaign library

- Create, edit, open, and switch between multiple campaigns.
- Store campaign names, descriptions, and ruleset information.
- Search by campaign name or description.
- Sort by name, creation date, or last modification date.
- Filter campaigns by Active, Archived, or Trash status.

### Campaign customization

- Select, preview, replace, or remove custom campaign banner artwork (PNG or JPEG).
- Display campaign artwork in the library and campaign dashboard.
- Store managed copies of artwork locally, independent of the original image files.
- Preserve campaign identity and revision history when editing campaign details.
- Support Dungeons & Dragons (2024 rules) as the initial ruleset.

### Campaign dashboard

- Open a dedicated workspace for each campaign.
- Display campaign information, banner artwork, and campaign-specific navigation.
- Remember the active campaign between application launches.
- Review recent campaign activity based on actual record revisions.
- Access campaign settings directly from the workspace.

### Campaign administration

- Archive campaigns and restore them to the active library.
- Move campaigns to Trash and recover them without losing their records or artwork.
- Permanently delete campaigns from Trash with explicit typed confirmation.
- Preserve unrelated campaigns, shared artwork, and existing backup files during permanent deletion.

### Application foundation

- Electron, React, and TypeScript desktop application.
- Dark and light themes with persistent preferences.
- Local SQLite storage, stable installation identity, and transactional database migrations.
- Database schema version 3, with automatic pre-migration database snapshots.
- Separate development and installed-application data directories.
- No account or internet connection required for implemented core features.
- Windows x64 MSI packaging support.
- Automated TypeScript, Vitest, SQLite, and storage checks, with Windows GitHub Actions CI.

## Getting started on Windows

### Release availability

JDCM's early alpha releases are intended for development and evaluation. The project currently follows a source-code prerelease approach; a publicly distributed Windows installer is not promised for this milestone.

Download the source from the [GitHub Releases page](https://github.com/jeremyrobertdavison/jds-campaign-manager/releases), or clone the repository using the development instructions below.

### Build and install locally

From the repository root, with the development prerequisites installed:

```sh
npm ci
npm run build:win
```

The Windows x64 installer for this version is generated at:

```text
dist/JDCM-Setup-0.1.0-x64.msi
```

The installer bundles the required runtime. Once installed, the application does not require Node.js, Git, SQLite, or Visual Studio Code to run.

Windows x64 is the current packaging target. Linux and macOS installers are future objectives. Alpha installers are unsigned; Windows may warn about the publisher. Do not disable operating-system security protections. Outstanding build-tool security and binary distribution licensing reviews remain open.

## Local data and privacy

| Environment | Windows data directory |
| --- | --- |
| Installed application | `%LOCALAPPDATA%\JDCM` |
| Development build | `%LOCALAPPDATA%\JDCM-dev` |

Campaign records and managed artwork are stored locally. JDCM does not require an account or cloud service for its implemented functionality.

Uninstalling and reinstalling the preliminary Windows MSI preserved application data in maintainer testing. Database migrations create pre-upgrade database snapshots, but these are not a substitute for complete backups of the database and artwork.

Until full backup and restoration is implemented, close JDCM and keep independent copies of the entire relevant data directory before upgrades or major changes. Permanently deleting a campaign removes its live application records and associated history; existing backups may still contain that data. Database schema upgrades may prevent older application versions from opening the upgraded database.

## Development roadmap

| Version | Milestone | Status |
| --- | --- | --- |
| v0.0.1 | Technical Foundation | Complete |
| v0.1.0 | Campaign Management | Functionally complete |
| v0.2.0 | Backup and Restoration | Next |
| v0.3.0 | Content Management and Campaign Import/Export | Planned |
| v0.4.0 | SRD and Compendiums | Planned |
| v0.5.0 | Creature Creator | Planned |
| v0.6.0 | Character and NPC Management | Planned |
| v0.7.0 | Encounter Builder | Planned |
| v0.8.0 | Session Planner and Campaign Notes | Planned |
| v0.9.0 | Campaign Timeline | Planned |
| v0.10.0 | Record Linking and Relationships | Planned |

### Additional planned capabilities

- Character sheets, NPCs, quests, factions, and world information.
- D&D 2024 SRD compendiums and homebrew spells, feats, items, and creatures.
- Creature Creator with reusable components, recommended challenge rating (CR), and DM override.
- Encounter Builder with encounter balancing, creature recommendations, XP, and rewards.
- Campaign Notes, Quick Notes, Session Planner, mind maps, and linked records.
- Campaign recaps, reports, and image exports.
- Full backups (`.jdcbak`), individual campaign archives (`.jdccmp`), and shareable content packages (`.jdcpak`).
- Additive imports with revision-aware conflict handling that preserve newer revisions and unrelated records.
- Foundry VTT import/export and optional Foundry Sync.
- Token and map creation tools as longer-term objectives.

These are roadmap objectives, not claims about the current build. Future scope and milestone assignments may change as development progresses.

## Development

### Prerequisites

- Git
- Node.js 26.14.0 and npm (the development environment used for this milestone)
- A conventional terminal, such as Command Prompt or PowerShell
- Visual Studio Code or another editor (optional)

If PowerShell execution policy blocks `npm.ps1`, use `npm.cmd` instead.

### Clone and run

```sh
git clone https://github.com/jeremyrobertdavison/jds-campaign-manager.git
cd jds-campaign-manager
npm ci
npm run dev
```

To work from the exact v0.1.0 source rather than the latest development code, check out the `v0.1.0` tag before running `npm ci`.

### Testing and building

```sh
npm run test:all
npm run build
npm run build:win
```

Use the committed lockfile for reproducible dependency resolution. Windows installer builds are generated in `dist/`. The Windows build command explicitly disables automatic publishing.

### v0.1.0 validation results

| Test suite | Result |
| --- | --- |
| TypeScript (Node and web) | Passed |
| Storage unit tests | 5/5 passed |
| Campaign unit tests | 27/27 passed |
| SQLite runtime compatibility | 9/9 passed |
| Storage regression tests | 9/9 passed |
| **Automated regression total** | **50/50 passed** |
| Campaign Library acceptance | 7/7 passed |
| Campaign Customization acceptance | 12/12 passed |
| Campaign Dashboard acceptance | 9/9 passed |
| Campaign Administration acceptance | 11/11 passed |
| Permanent Deletion acceptance | 7/7 passed |
| **Manual acceptance total** | **46/46 passed** |

These results reflect maintainer testing during v0.1.0 development. They do not constitute a security certification or verification of a final publicly distributed installer.

## Documentation

- [Master Project Specification](docs/MASTER_PROJECT_SPECIFICATION.md)
- [Database Design Specification](docs/DATABASE_DESIGN_SPECIFICATION.md)
- [Storage foundation](docs/STORAGE_FOUNDATION.md)
- [Testing foundation](docs/TESTING_FOUNDATION.md)
- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## Contributing

JDCM is an open-source project. Bug reports, feature suggestions, and contributions are welcome. Please consult the [contribution guidelines](CONTRIBUTING.md) before submitting changes. For security concerns, follow the [security policy](SECURITY.md).

## License

JDCM application source is licensed under the [GNU Affero General Public License v3.0 only (AGPL-3.0-only)](LICENSE). Third-party components retain their respective licenses. User-created campaign content does not become AGPL-licensed merely because it is managed in JDCM.

Copyright © 2026 Jeremy Robert Davison.

JDCM is an independent project and is not affiliated with or endorsed by Wizards of the Coast or Foundry Virtual Tabletop. Dungeons & Dragons and Foundry VTT are referenced to describe intended compatibility.
