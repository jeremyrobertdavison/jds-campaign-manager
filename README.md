# JD's Campaign Manager (JDCM)

Free, open-source, desktop-first campaign management software for Dungeon Masters.

JD's Campaign Manager is designed to provide a comprehensive, offline-capable workspace for creating, organizing, and running Dungeons & Dragons campaigns using the 2024 rules.

## Project status

**v0.3.0 — Content Management and Portability (alpha)**

Campaign management, backup/restoration, reusable content administration, individual campaign archives and shareable content packages are implemented. Users can manage homebrew drafts, transfer campaigns, and resolve divergent record revisions without erasing history.

JDCM is still in early development. Character sheets, NPC management, encounter building, session planning, and other content modules are not yet implemented. The D&D 2024 SRD is not yet bundled. SRD compendiums and structured D&D mechanics editors are next. Keep independent backup copies; do not rely on this alpha as the sole store for important campaign data.

See the [GitHub Releases page](https://github.com/jeremyrobertdavison/jds-campaign-manager/releases) for versioned source releases and release notes.

## What works in v0.3.0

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

### Backup and restoration

Open **Administration → Backup & Restore** to create, inspect, restore, or manage backups.

- Export a consistent SQLite snapshot, registered artwork (including historical banners), revision history, and supported portable preferences into one `.jdcbak` archive.
- Include active, archived, and trashed campaigns; inspect archive checksums, database integrity, schema compatibility, and campaign inventory before restoring.
- Preview additive restoration: import missing campaigns, apply newer descendant revisions, and preserve unrelated local data and newer local revisions.
- Preserve divergent revision histories and flag conflicts without silently replacing the local active revision.
- Require a complete safety backup before restoring; optionally restore theme and active campaign preferences while retaining the destination installation identity.
- Configure independent Daily, Weekly, and On Exit backups. Daily is enabled by default; weekly and on-exit backups are initially disabled. Weekly periods run Monday–Sunday in local calendar time.
- Choose a backup directory and retain the last 1–10 automatic backups (default: 3 across all automatic categories). Manual and pre-restoration backups are excluded from automatic rotation.
- Use Backup Now, persistent backup history, inspection, restoration, Show in folder, and confirmed deletion. Missing files and backup failures are reported.
- Collapse or expand sidebar navigation groups; local navigation preferences survive application restarts.

Scheduled backups run only while JDCM is open, with missed calendar periods handled on reopening. On-exit backups require normal shutdown. Older automatic backups are rotated only after a successful verified automatic backup.

### Reusable content and administration

- Create and edit descriptive D&D 2024 creature, spell, item and feat drafts in the Content Manager.
- Search and filter by category, source and lifecycle state; duplicate records into independent homebrew copies.
- Archive, restore, move to Trash and permanently delete eligible records; bulk lifecycle changes are transactional.
- Permanently deleting a record requires typed confirmation and is blocked for unsupported dependencies.
- Inspect revision history, restore historical content or campaign artwork, compare divergent revisions and resolve conflicts by choosing or manually combining versions. Resolution preserves the original histories.
- Browse package metadata and provenance, including package identity, version, author and stated license.

### Portable campaign archives and content packages

- Export one campaign and its current and historical artwork and revisions as a `.jdccmp` archive, excluding unrelated data.
- Preview and merge campaign imports using revision ancestry, or import the current version as a new active campaign with a fresh identity and history.
- Create `.jdcpak` packages from selected homebrew records, assign metadata and reuse authored package identities for updates.
- Inspect packages before selective import; preserve local records, newer revisions, conflicts and provenance.
- Require a complete safety backup before campaign or package imports. All three portable formats use ZIP32 archives and integrity checks, and complete `.jdcbak` backups include supported reusable content and package provenance.

### Interface consistency

- Shared centered `ActionModal` dialogs for creation, editing, lifecycle confirmations, revisions, package and campaign imports, backup restoration and backup settings.
- Keyboard focus, Escape cancellation when idle, internal scrolling, and busy-state protection prevent off-screen forms from making the application appear frozen.

### Application foundation

- Electron, React, and TypeScript desktop application.
- Dark and light themes with persistent preferences.
- Local SQLite storage, stable installation identity, and transactional database migrations.
- Database schema version 4, with automatic pre-migration database snapshots.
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
dist/JDCM-Setup-0.3.0-x64.msi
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

Create and inspect complete `.jdcbak` backups before upgrades or major changes, and keep copies on independent storage. Backups are unencrypted ZIP32 archives (under 4 GiB); use a destination supporting hard links, such as local NTFS. Checksums detect corruption, not authenticity; restore only trusted backups. Restoration supports compatible schema 3 and 4 campaign and reusable content records, with schema 3 archives migrated in temporary storage. Interactive revision resolution creates a new common descendant while preserving history. Backup history begins with Stage 4; earlier backups can still be selected through the file picker. Local backup schedules, history, and navigation collapse preferences are not portable backup preferences. Permanently deleting a campaign or content record removes its live application records and associated history; existing backups may still contain that data. Database schema upgrades may prevent older application versions from opening the upgraded database.

## Development roadmap

| Version | Milestone | Status |
| --- | --- | --- |
| v0.0.1 | Technical Foundation | Complete |
| v0.1.0 | Campaign Management | Functionally complete |
| v0.2.0 | Backup and Restoration | Functionally complete |
| v0.3.0 | Content Management and Campaign Import/Export | Functionally complete |
| v0.4.0 | SRD and Compendiums | Next |
| v0.5.0 | Creature Creator | Planned |
| v0.6.0 | Character and NPC Management | Planned |
| v0.7.0 | Encounter Builder | Planned |
| v0.8.0 | Session Planner and Campaign Notes | Planned |
| v0.9.0 | Campaign Timeline | Planned |
| v0.10.0 | Record Linking and Relationships | Planned |

### Additional planned capabilities

- Character sheets, NPCs, quests, factions, and world information.
- Verified D&D 2024 SRD compendiums and structured mechanics editors for homebrew spells, feats, items, and creatures.
- Creature Creator with reusable components, recommended challenge rating (CR), and DM override.
- Encounter Builder with encounter balancing, creature recommendations, XP, and rewards.
- Campaign Notes, Quick Notes, Session Planner, mind maps, and linked records.
- Campaign recaps, reports, and image exports.
- Extend existing portable archives, revision-aware imports, and conflict resolution to future record types and dependencies.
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

To work from the exact v0.3.0 source rather than the latest development code, check out the `v0.3.0` tag before running `npm ci`.

### Testing and building

```sh
npm run test:all
npm run build
npm run build:win
```

Use the committed lockfile for reproducible dependency resolution. Windows installer builds are generated in `dist/`. The Windows build command explicitly disables automatic publishing.

### v0.3.0 validation results

| Test suite | Result |
| --- | --- |
| TypeScript (Node and web) | Passed |
| Storage unit tests | 5/5 |
| Campaign unit tests | 27/27 |
| Backup unit tests | 29/29 |
| Content unit tests | 7/7 |
| Campaign archive tests | 10/10 |
| Content package tests | 10/10 |
| Content administration tests | 14/14 |
| SQLite runtime compatibility | 9/9 |
| Storage regression tests | 9/9 |
| **Automated regression total** | **120/120 passed** |
| Content Manager acceptance | 14/14 |
| Campaign Import/Export acceptance | 16/16 |
| Content Packages acceptance | 18/18 |
| Content Administration acceptance | 20/20 |
| Modal interface acceptance | 16/16 |
| **v0.3.0 manual acceptance total** | **84/84 passed** |

These are maintainer-reported results from the final development build. They do not certify a publicly distributed installer. Content currently consists of descriptive drafts rather than full mechanical records. Official SRD content, content artwork, automated dependency discovery and structured editors remain planned. Package license metadata is descriptive, not independently authenticated.

## Documentation

- [Master Project Specification](docs/MASTER_PROJECT_SPECIFICATION.md)
- [Database Design Specification](docs/DATABASE_DESIGN_SPECIFICATION.md)
- [Backup format v1](docs/BACKUP_FORMAT_V1.md)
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
