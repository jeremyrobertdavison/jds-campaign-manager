# JDCM v0.5.0 — RC2 release validation (open)
Date: 2026-12-17. Maintainer-reported Windows x64 MSI compiled with Electron Builder 26.18.1 and Electron 44.12.1. Source commit 291d905e12db37d730a215c740c4705e87e5461b, clean working tree reported; security branch pushed successfully. No merge or publication authorized.

## Candidate artifact
- JDCM-Setup-0.5.0-x64-RC2.msi
- SHA-256: be3ef388253aafa11a704efa98fda889327059ec89a0e773df683b27345d521e (maintainer-reported certutil result; bytes not independently inspected)
- Unsigned. RC2 identifies this exact binary, not a later rebuild.
- CI: [50111563383](https://github.com/jeremyrobertdavison/jds-campaign-manager/actions/runs/50111563383) completed successfully. Notice checkpoint df09c9f also passed CI (50113109495).

## Evidence
- Prior manual acceptance: 175/175 across feature checkpoints; Foundry 12/13/14 tested as reported.
- RC2 clean npm ci, dependency tree, Node/web TypeScript, 212/212 unit tests (21 files), 9/9 SQLite, 9/9 storage, 7/7 required SRD checks (optional original PDF skipped), production and MSI compilation passed.
- Full audit 11 moderate affected entries; production audit 0. Tar/semver findings cleared. See SECURITY_REVIEW_v0.5.0.md.
- ASAR path search reported no matching standalone affected build dependencies. Both staged inventories reviewed: 30 ASAR and 78 staging path entries, including directories. Only two standalone Electron Toolkit packages listed, both with license files. Application LICENSE and Electron/Chromium notices present by path; external third-party notices present. Actual contents, bundled code and MSI extraction remain unverified.

## Outstanding gates
1. Verify actual staged ASAR/license contents, bundled code, unpacked files and MSI administrative extraction on disposable VM, actual license notices, runtime dependencies/advisories, WiX components and AGPL corresponding source. Third-party notices have been updated to v0.5.0 and SRD attribution but remain a review draft; correcting distributed notices requires fresh build, checksum and final acceptance.
2. Document residual risk disposition and obtain explicit owner approval if deferring remaining findings.
3. Clean offline per-user MSI installation on a disposable Windows VM, verify version, shortcuts, campaign/creature persistence, artwork, Foundry export and backup. Verify original runtime notices present. On separate VM upgrade populated v0.4.1 with verified backup to v0.5.0; verify existing data, identity, preferences and restore. Verify uninstall/reinstall retains data. Do not downgrade to edit new records.
4. Final release owner approval, merge, exact source tag and publication. No release implied. Do not publish until gates close. Any changed binary requires new hash and applicable revalidation.

RC3 preparation: review current Electron 44 runtime releases and decide whether to update before the final build. Any runtime update requires lockfile verification and full regression. Retain RC2 unchanged.
