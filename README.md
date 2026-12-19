# JD's Campaign Manager (JDCM)

Free, open-source, desktop-first campaign management software for Dungeon Masters.

JD's Campaign Manager is designed to provide a comprehensive, offline-capable workspace for creating, organizing, and running Dungeons & Dragons campaigns using the 2024 rules.

## Project status

**v0.5.0 — Creature Creator (alpha release candidate)**

JDCM now includes an offline Creature Creator, reusable mechanical ability library, advisory Challenge Rating analysis, managed creature artwork and native Foundry NPC Actor export. Existing campaign management, SRD 5.2.1 compendiums, Item interoperability, backups, content packages and revision history remain available.

This is an alpha application. Character/NPC management, encounter building, session planning and timeline tools remain future milestones. Keep independent backups. RC3 feature acceptance (175/175), automated regression (230/230) and installation acceptance (30/30) are complete. Security review is complete subject to documented conditional residual risk acceptance. Public binary release remains pending mandatory licensing determinations and owner approval.

See the [GitHub Releases page](https://github.com/jeremyrobertdavison/jds-campaign-manager/releases) for versioned source releases and release notes.

## What works in v0.5.0

### Creature Creator

- Create, open, clone and reskin creatures in DM Workshop, with live stat blocks and clickable dice rolls.
- Search and transfer independent structured abilities, create and edit attacks, saves, damage, healing, utility, passive traits and sequences; save reusable templates and transfer sequence dependencies.
- Advisory three-round CR analysis with SRD reference benchmarks, configurable assumptions, explicit DM approval and manual overrides. This is not an official CR formula.
- Import PNG, JPEG or WebP portraits and tokens; create transparent tokens from portraits with crop and border controls. Store attribution and token dimensions locally.
- Preserve creature artwork, custom abilities and revision histories in supported backups and content packages.
- Export saved creatures as native Foundry NPC Actor ZIP archives with embedded Items, Activities, optional artwork, and compatibility instructions. Maintainer-reported runtime checks passed for Foundry 12 / D&D5e 4.4.4, 13 / 5.2.4 and 14 / 6.1.2.
- Conditional effects, automated multiattack execution, complex targeting and custom skill/save bonuses require manual handling. See [CR methodology](docs/CREATURE_CREATOR_CR_ESTIMATION.md) and [Foundry export guide](docs/CREATURE_CREATOR_FOUNDRY_EXPORT.md).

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
- Require a complete safety backup before restoring; optionally restore theme, active campaign and Quick Reference preferences while retaining the destination installation identity.
- Configure independent Daily, Weekly, and On Exit backups. Daily is enabled by default; weekly and on-exit backups are initially disabled. Weekly periods run Monday–Sunday in local calendar time.
- Choose a backup directory and retain the last 1–10 automatic backups (default: 3 across all automatic categories). Manual and pre-restoration backups are excluded from automatic rotation.
- Use Backup Now, persistent backup history, inspection, restoration, Show in folder, and confirmed deletion. Missing files and backup failures are reported.
- Collapse or expand sidebar navigation groups; local navigation preferences survive application restarts.

Scheduled backups run only while JDCM is open, with missed calendar periods handled on reopening. On-exit backups require normal shutdown. Older automatic backups are rotated only after a successful verified automatic backup.

### Reusable content and administration

- Create and edit descriptive or structured D&D 2024 creatures, spells, items, feats, classes, species and backgrounds in the Content Manager. Existing descriptive drafts remain editable.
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

### Bundled SRD and compendiums

- 1,316 read-only SRD 5.2.1 records: 330 creatures, 339 spells, 258 grouped magic item headings, 38 weapons, 13 armor entries, 79 gear entries, 15 equipment references, 17 feats, 12 classes, 9 species, 4 backgrounds, 15 conditions and 187 rules references.
- Specialized filters, structured stat blocks and spell details, sortable equipment tables, class progression and dedicated Classes, Species and Backgrounds workspaces.
- Active homebrew and package-associated records alongside protected SRD references, with source filtering and independent editable copies of supported SRD records.
- Structured mechanical fields persist in immutable revisions, backups and content packages. Creature Creator supports structured abilities; unmodeled source mechanics and class progression remain textual.
- Source text and page references remain available; extracted table layouts and grouped variants are not a manually verified transcription of every rule. Consult the original PDF for discrepancies.

### Dice rolling and Quick Reference

- Dashboard and top-bar dice roller; click supported numeric dice expressions or explicit creature attack bonuses in displayed reference text.
- Compound additive dice expressions, individual results, rerolls and a shared in-session history of the latest 30 rolls. Advanced keep/drop notation, symbolic modifiers and automatic Advantage/Disadvantage are not supported.
- Ctrl+K global search across bundled and active editable references, persistent favorites and recently viewed records, filtered random selection and readable plain-text clipboard exports.
- Favorites and recently viewed records are portable application preferences in full backups, not campaign or content-package records.

### Foundry VTT reference Items

- Export supported spells, weapons, armor, equipment, magic items and feats as individual JSON files or a ZIP of individual documents (up to 500 selected records).
- Preview and import one supported D&D5e Item JSON as independent homebrew; no Foundry connection or credentials required.
- Schema-targeted profiles: Foundry 12 / D&D5e 4.4.4; Foundry 13 / D&D5e 5.2.4; Foundry 14 / D&D5e 6.1.2. Foundry 14 six-record live export/import spot checks passed; the installed game system version was not recorded. Foundry 12 and 13 have conversion tests but no live runtime certification.
- Standalone Item conversion remains reference-level; full combat automation, Active Effects and lossless round trips are not supported. Native NPC Actor export is available separately in Creature Creator. Extract bulk ZIPs before importing into Foundry. Review imported data before use.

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
dist/JDCM-Setup-0.5.0-x64.msi
```

The installer bundles the required runtime. Once installed, the application does not require Node.js, Git, SQLite, or Visual Studio Code to run.

Windows x64 is the current packaging target. Linux and macOS installers are future objectives. Alpha installers are unsigned; Windows may warn about the publisher. Do not disable operating-system security protections. The RC3 build-tool security review is complete subject to documented conditional residual risk acceptance. Mandatory binary distribution licensing determinations remain open.

## Local data and privacy

| Environment | Windows data directory |
| --- | --- |
| Installed application | `%LOCALAPPDATA%\JDCM` |
| Development build | `%LOCALAPPDATA%\JDCM-dev` |

Campaign records and managed artwork are stored locally. JDCM does not require an account or cloud service for its implemented functionality.

Uninstalling and reinstalling the preliminary Windows MSI preserved application data in maintainer testing. Database migrations create pre-upgrade database snapshots, but these are not a substitute for complete backups of the database and artwork.

Create and inspect complete `.jdcbak` backups before upgrades or major changes, and keep copies on independent storage. Backups are unencrypted ZIP32 archives (under 4 GiB); use a destination supporting hard links, such as local NTFS. Checksums detect corruption, not authenticity; restore only trusted backups. Restoration supports compatible schema 3 and 4 campaign and reusable content records, with schema 3 archives migrated in temporary storage. Interactive revision resolution creates a new common descendant while preserving history. Backup history begins with Stage 4; earlier backups can still be selected through the file picker. Local backup schedules, history, and navigation collapse preferences are not portable backup preferences. Permanently deleting a campaign or content record removes its live application records and associated history; existing backups may still contain that data. Database schema upgrades may prevent older application versions from opening the upgraded database. v0.4.0 retains schema 4 but introduces new structured payloads and record kinds: schema equality does not guarantee backward compatibility. Do not open or edit v0.4.0 data in older versions; use a pre-upgrade backup and separate test environment if rollback is needed.

## Development roadmap

| Version | Milestone | Status |
| --- | --- | --- |
| v0.0.1 | Technical Foundation | Complete |
| v0.1.0 | Campaign Management | Functionally complete |
| v0.2.0 | Backup and Restoration | Functionally complete |
| v0.3.0 | Content Management and Campaign Import/Export | Functionally complete |
| v0.4.0 | SRD and Compendiums | Release validation |
| v0.5.0 | Creature Creator | RC3 validated; binary release pending |
| v0.6.0 | Character and NPC Management | Planned |
| v0.7.0 | Encounter Builder | Planned |
| v0.8.0 | Session Planner and Campaign Notes | Planned |
| v0.9.0 | Campaign Timeline | Planned |
| v0.10.0 | Record Linking and Relationships | Planned |

### Additional planned capabilities

- Character sheets, NPCs, quests, factions, and world information.
- Creature Creator with reusable components, recommended challenge rating (CR), and DM override.
- Encounter Builder with encounter balancing, creature recommendations, XP, and rewards.
- Campaign Notes, Quick Notes, Session Planner, mind maps, and linked records.
- Campaign recaps, reports, and image exports.
- Extend existing portable archives, revision-aware imports, and conflict resolution to future record types and dependencies.
- Expanded Foundry VTT Actor and character-related document conversions, combat automation and optional Foundry Sync.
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

After publication, check out the `v0.4.0` tag to reproduce this release rather than using the latest development code.

### Testing and building

```sh
npm run test:all
node scripts/Verify-JDCM-SRD.cjs
npm run build
npm run build:win
```

Use the committed lockfile for reproducible dependency resolution. Windows installer builds are generated in `dist/`. The Windows build command explicitly disables automatic publishing.

### Historical v0.4.0 validation results

| Test suite | Result |
| --- | --- |
| TypeScript (Node and web) | Passed |
| Vitest (13 files, including 9 Foundry tests) | 167/167 |
| SQLite runtime compatibility | 9/9 |
| Storage regression | 9/9 |
| **Automated regression total** | **185/185 passed** |
| SRD source integrity (separate release check) | 8/8 in reconstructed release catalog |
| SRD formatting acceptance | 14/14 reported |
| Compendium workspace acceptance | 25/25 reported |
| Structured content editor acceptance | 20/20 reported |
| Attack-roll enhancement acceptance | 7/7 reported |
| Quick Reference acceptance | 17/17 reported |
| Foundry 14 runtime spot checks | 6/6 reported |

These are recorded development-build results and a separate catalog verification against the supplied source PDF. The earlier full SRD, general dice roller and Foundry workflow checklists have not been reported individually in full. The final installer, upgrade, offline, and remaining workflow checks must be recorded before publication. See [release validation](docs/RELEASE_VALIDATION_v0.4.0.md). Do not add the separate integrity checks to the Vitest total.

## Documentation

- [v0.5.0 release validation](docs/RELEASE_VALIDATION_v0.5.0.md)
- [v0.5.0 security review](docs/SECURITY_REVIEW_v0.5.0.md)
- [RC3 mandatory licensing decisions](docs/LEGAL_REVIEW_v0.5.0_RC3.md)
- [RC3 draft runtime source notice](docs/RUNTIME_SOURCE_NOTICE_v0.5.0_RC3.md)
- [Creature Creator Foundry export](docs/CREATURE_CREATOR_FOUNDRY_EXPORT.md)

- [Master Project Specification](docs/MASTER_PROJECT_SPECIFICATION.md)
- [Database Design Specification](docs/DATABASE_DESIGN_SPECIFICATION.md)
- [Backup format v1](docs/BACKUP_FORMAT_V1.md)
- [Storage foundation](docs/STORAGE_FOUNDATION.md)
- [Testing foundation](docs/TESTING_FOUNDATION.md)
- [SRD 5.2.1 and attribution](docs/SRD-5.2.1.md)
- [Dice roller](docs/DICE_ROLLER.md)
- [Quick Reference](docs/QUICK_REFERENCE.md)
- [Foundry integration](docs/FOUNDRY_INTEGRATION.md)
- [v0.4.0 release validation](docs/RELEASE_VALIDATION_v0.4.0.md)
- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## Contributing

JDCM is an open-source project. Bug reports, feature suggestions, and contributions are welcome. Please consult the [contribution guidelines](CONTRIBUTING.md) before submitting changes. For security concerns, follow the [security policy](SECURITY.md).

## License

JDCM application source is licensed under the [GNU Affero General Public License v3.0 only (AGPL-3.0-only)](LICENSE). Third-party components retain their respective licenses. User-created campaign content does not become AGPL-licensed merely because it is managed in JDCM.

### SRD attribution

This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

The bundled SRD-derived reference data is licensed under CC-BY-4.0, not AGPL-3.0-only. JDCM application code remains AGPL-3.0-only. Adaptations include text extraction, segmentation, whitespace and table normalization, category indexing, metadata and stable identifiers. Preserve the required attribution when redistributing adapted material. See [SRD documentation](docs/SRD-5.2.1.md).

Copyright © 2026 Jeremy Robert Davison (application code).

JDCM is an independent project and is not affiliated with or endorsed by Wizards of the Coast or Foundry Virtual Tabletop. Dungeons & Dragons and Foundry VTT are referenced to describe intended compatibility.
