# JDCM v0.5.0 — Release validation (candidate; not publication approval)

Date: 2026-12-16. Feature freeze. Maintainer-reported local source checkpoint after fast-forward pull: 39413b5ae9310fba1b7190282fb92a727b1d624c. Working-tree cleanliness and final artifact inventory not independently established. CI at that commit: [49767569379](https://github.com/jeremyrobertdavison/jds-campaign-manager/actions/runs/49767569379), completed successfully.

## Recorded evidence

| Gate | Result |
| --- | --- |
| Stage 3–6 manual acceptance (across respective baselines) | 175/175 |
| Node and web TypeScript checks | Passed |
| Vitest | 212/212, 21/21 files |
| Electron SQLite compatibility | 9/9 |
| Electron storage regression | 9/9 |
| Automated regression total | 230/230 |
| SRD catalog integrity | 7/7 required; original PDF check optional and skipped |
| Production application build | Passed |
| Windows x64 MSI | Maintainer reports successful compilation |
| Full npm audit | 13 affected package findings (12 moderate, 1 high); open |
| npm audit --omit=dev | 0 reported findings; not runtime/installer certification |

## Initial MSI candidate

- File: dist/JDCM-Setup-0.5.0-x64.msi
- SHA-256 (maintainer-reported): `6573CD0EC3DA060B75F4F9764E26C42152CEA767CEFE4DEF7FF60BC257DB33DB`
- Electron 44.12.1; embedded Node 24.23.0; SQLite 3.54.1; Electron Builder 26.18.0; Vite 8.4.1.
- Unsigned per build log. No automatic publishing. Preserve this artifact for comparison, not public distribution. Any dependency or code change requires a fresh clean build, tests and checksum.

## Outstanding gates

- Review and remediate fresh build-tool audit findings, or obtain explicit maintainer approval of a documented time-limited residual risk if no compatible remediation exists. See SECURITY_REVIEW_v0.5.0.md.
- Verify exact candidate source/lockfile and clean npm ci; review runtime vulnerabilities separately.
- Verify actual installer and cabinet inventory, runtime license files, third-party notices, SRD attribution and corresponding source obligations.
- Clean offline install as standard user on a disposable Windows VM without Node/Git/VS Code, start application, check version, create and reopen test data, exercise artwork and Foundry export.
- On a separate disposable VM install v0.4.1, populate campaigns/content/history/preferences and create verified independent backup; upgrade to v0.5.0 and verify identity/data, artwork, preferences, old backup restore and new Creature Creator. Do not use older application versions to edit new payloads.
- Uninstall/reinstall v0.5.0 and verify persistence; verify backup restore independently. Record exact final installer hash and results.
- Final release approval, merge, tag and publication remain pending. No risk waiver or publication authorization is implied.
