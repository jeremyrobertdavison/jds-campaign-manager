# v0.4.0 — Release validation

Status: release candidate. This document separates evidence already reported from checks still to perform. No installer or source release has been published as part of this documentation change.

## Recorded evidence

- Final Stage 4B Windows development regression: 167/167 Vitest tests in 13 files, 9/9 Electron SQLite compatibility tests, 9/9 Electron storage regression tests; both TypeScript checks passed (185/185 total).
- Reported manual passes: FMT-001–014, CW-001–025, SE-001–020, DR-023–029, QR-001–017, and six Foundry 14 spot checks (Fireball, Dagger, Plate Armor, Ring of Protection, Alert, Backpack). Earlier SRD-001–023 and DR-001–022 results were not individually reported in full. The six Foundry examples do not certify all workflow cases or all target versions.
- Reconstructed release catalog: `node scripts/Verify-JDCM-SRD.cjs` passed all eight checks with the supplied PDF. Regeneration with PyMuPDF 1.26.7 produced an identical catalog. The creature name/start-page index also reconciled during extraction. Counts and stable identities are verified; rules transcription has not been independently audited cell by cell.
- Source fingerprint (SHA-256): `8974902d109d6e63672d7c490bde9ccf052410503d9cfa768237154fbc5e3d87`.
- Generated catalog fingerprint (SHA-256, LF-normalized): `12203acde4f2881194ec9c5b1872156a3b134ce9def1962929f396c3fa0f1d08`.

## Build on the development machine

Close all JDCM instances. Use Command Prompt from the branch `development/v0.4.0`. Review the current working tree before applying release documentation; do not overwrite unrelated edits.

```cmd
cd /d C:\Development\jds-campaign-manager
git status --short
npm run test:all
node scripts\Verify-JDCM-SRD.cjs
npm run build:win
```

`build:win` includes the production build and creates the MSI without automatic publication. Stop on any failure. Expected output: `dist\JDCM-Setup-0.4.0-x64.msi`. Optionally verify the PDF by supplying its exact local path as a second argument to the integrity script. It is not required for the application or normal release checks.

```cmd
certutil -hashfile "dist\JDCM-Setup-0.4.0-x64.msi" SHA256
```

Record the actual SHA-256, build outcome, commit ID and installed runtime versions. The integrity script is separate from `test:all`; expected regression total remains 185. Do not use development data under `%LOCALAPPDATA%\JDCM-dev` as evidence of installed application persistence.

## Production test environment

Use a disposable Windows x64 VM or separate test Windows user. Use trusted locally built installers and normal Windows security controls. A VM without development tools provides the cleanest installed/offline check. Do not delete or rename the real campaign data folder. Copy a verified full backup to independent storage before changing installed versions. Test with disposable records, not the sole copy of a real campaign.

### Upgrade and persistence

1. On a clean test profile install the previously built v0.3.0 MSI. Confirm its version, create a campaign with artwork and at least one descriptive spell, item, creature and feat, create revisions and optionally install a content package. Record names, identities where visible, revision counts, active campaign and theme. Create and inspect a full `.jdcbak` backup and save a separate copy outside the app data directory. Capture a VM snapshot if available.
2. Close v0.3.0 and install v0.4.0 over it using the MSI. Confirm the version in About, open the original campaign, inspect artwork, drafts, package provenance and history. Check that new SRD content appears without duplicating editable data. Do not downgrade or run older code against this upgraded database: structured payloads and kinds have changed despite schema version 4 remaining unchanged.
3. Create a new structured record, change one mechanical field, add favorites and create a fresh backup. Close and reopen; verify persistence. Uninstall v0.4.0 normally, leaving user data in place; reinstall the same MSI and verify old and new records, revisions, artwork, preferences and installation identity where observable. Retain both backups.
4. For a separate clean-install test, use a fresh VM snapshot or another empty Windows user profile. Verify new storage is initialized and all reference categories are accessible without importing a package or requiring developer tools. Do not reset the upgraded profile.

### Offline and workflow checks

Disconnect the test VM from the network after installing (or use an isolated test environment). Launch JDCM from the Start menu, not `npm run dev`. Verify About and attribution, all compendium destinations, representative records in each category, global search, favorites, random selection, clipboard copy, dashboard dice roller, Aboleth attack `+9` and Fireball `8d6`. Edit a structured homebrew copy, save/reopen, create a backup and inspect it. Reconnect only if needed for separate external Foundry testing.

In a disposable Foundry 14 world, record the exact installed D&D5e system version. Six reference imports were already reported successful. Complete the additional workflow tests: export an active homebrew Item, export a multi-record ZIP and extract the JSONs, verify overwrite protection, import a native Foundry JSON into JDCM and inspect the preview, cancel once (no record added), confirm once (one independent record added), reject an unsupported/malformed document, verify SRD attribution when optional provenance is disabled, check new content in the proper compendium and reopen JDCM. Foundry 12/13 remain provisional until tested live; do not claim certification. Review the detailed Foundry guide for supported fields and automation exclusions.

## Release acceptance checklist

| ID | Gate | Evidence/status before final run |
| --- | --- | --- |
| RV-001 | 1,316 SRD records and category counts | Reconstructed catalog PASS; rerun on Windows |
| RV-002 | Unique deterministic IDs and source ranges | Reconstructed catalog PASS; rerun on Windows |
| RV-003 | Source attribution in README, SRD docs, UI, copies and exports | Source docs PASS; verify installed UI/export |
| RV-004 | All compendium categories reachable | Development acceptance PASS; verify installed |
| RV-005 | Existing descriptive drafts and campaign data remain readable | Development acceptance PASS; upgrade pending |
| RV-006 | Structured revisions, backups and packages preserve fields | Development acceptance PASS; production spot check |
| RV-007 | Quick Reference persistence and restore | Development acceptance PASS; production spot check |
| RV-008 | Foundry workflows | 9 automated + 6 Foundry 14 spots PASS; remaining workflow checks pending |
| RV-009 | Production build | Pending |
| RV-010 | Windows MSI build and recorded hash | Pending |
| RV-011 | Clean install without development tools | Pending |
| RV-012 | v0.3.0 upgrade preserves data | Pending |
| RV-013 | Uninstall/reinstall preserves data | Pending |
| RV-014 | Installed application offline | Pending |
| RV-015 | Production dice and attack links | Pending |
| RV-016 | Final regression rerun | 185/185 prior run PASS; rerun |
| RV-017 | README updated | Prepared; review and apply |
| RV-018 | CHANGELOG updated | Prepared; review and apply |
| RV-019 | Release notes and validation record | Draft prepared; record final results |
| RV-020 | Merge, tag and publish source prerelease | Not performed; after acceptance and final review |

## Publication gate

Do not publish until pending required gates have been accepted. Record any explicitly deferred checks, especially runtime coverage for Foundry 12/13. Update README and CHANGELOG from release candidate to alpha, update the roadmap status to functionally complete and record the final evidence, not just planned tests. Retain prior changelog entries. Review the actual repository diff, including third-party notices (do not replace unknown notice files); keep the exact SRD attribution in README, docs and exported references. This is a source-only alpha prerelease. Public MSI distribution is not approved by this validation; outstanding binary-distribution/build-tool review remains separate.

Commit on the development branch, push, and confirm CI. Merge by pull request into `main`, confirm the merged commit and CI, then create an annotated `v0.4.0` tag on that exact commit if no such tag already exists. Publish a GitHub prerelease from that tag using the release notes; do not attach the local MSI. GitHub-generated source archives are sufficient. Do not begin v0.5.0 from an unmerged or unverified release baseline.
