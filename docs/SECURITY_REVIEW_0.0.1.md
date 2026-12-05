# JDCM v0.0.1 — Dependency security review (draft)

Date: 2026-12-05
Candidate evidence: development/v0.0.1; application inspection at 52755b5, historical NSIS build at bc73f03, and subsequent uncommitted MSI integration (maintainer-reported).
Status: Open; not a release authorization or a vulnerability waiver.

## Evidence

- Maintainer reports all 23 automated regression tests passed, with both TypeScript checks passing separately.
- Prior full npm audit reported seven affected package entries (six moderate, one high); these are not seven distinct advisories.
- Prior `npm audit --omit=dev` reported zero findings.
- `tar@7.5.24` is used by app-builder-lib and node-gyp; minimatch 10.2.6 and 9.0.9 are used by app-builder-lib and @electron/universal respectively. All three are development-classified in the supplied inventory.
- ASAR file listing contains no standalone tar, minimatch or electron-builder-family modules. It does not establish the absence of bundled code, vulnerabilities in Electron itself, or the security of the installer.
- Electron runtime version reported: 44.12.1; embedded Node 24.23.0 and SQLite 3.54.1.

## Additional evidence reviewed

- Full audit JSON reports 7 affected package entries (6 moderate, 1 high), comprising 19 individual tar advisories and 2 minimatch advisories plus affected parent entries.
- Three compiled JavaScript files inspected: main, preload and renderer. No identifiable tar, minimatch or electron-builder-family references found. Renderer source labels identify React, React DOM, Scheduler and generated Rolldown runtime. This is static evidence, not a guarantee of absence of vulnerabilities.
- Main process enables sandbox, context isolation and web security; disables renderer Node integration and webviews; denies navigation, new windows and permissions; checks IPC sender. Preload exposes only app and storage metadata methods.
- Electron 44.12.1 was released December 3, 2026 and is a recent stable patch in the supported 44 line (https://releases.electronjs.org/release/v44.12.1). This is not a comprehensive runtime vulnerability scan.
- Historical NSIS experiments: NSIS 3.04 was replaced by pinned 3.12 (toolset 1.2.1), using a verified archive and direct compiler invocation to bypass a Windows wrapper quoting failure. The automated NSIS build was committed as bc73f03. Both build and maintainer acceptance tests passed. Installer/uninstaller inspection identified six distinct embedded plug-ins (System, nsExec, StdUtils, SpiderBanner, nsis7z, WinShell); license/source obligations remain unresolved. NSIS binaries are excluded from the planned public release, and the active workaround is being retired.
- MSI alternative built using Electron Builder 26.18.0. The exploratory build downloaded `wix-4.0.0.5512.2.7z`. Exact upstream source revision, license inventory, tool integrity and security applicability are not yet verified. No risk exception is implied.
- Traditional MSI inventory contained `Binary.WixUIWixca`, a Binary table, a CustomAction table and wizard graphics. Simplified MSI (oneClick=true, perMachine=false, runAfterFinish=false) inventory contained no such tables/binary/graphics and retained two cabinet streams, standard MSI tables and an icon. Cabinet and final MSI verification remain pending.
- Maintainer reported 26/26 simplified MSI acceptance tests passed, including offline per-user installation without developer tools or administrator privileges, repair, uninstall/reinstall, identity/data preservation and no unexpected application network activity. This is acceptance evidence for the tested candidate, not proof of general security or final release artifact behavior.
- Latest default Windows build (`npm run build:win`) generated `dist/JDCM-Setup-0.0.1-x64.msi`; all 23 automated tests and both TypeScript checks passed. Reported SHA-256: `db105d6544fa35ae5f73119da48eed33aa241782bcf5ffea16f3397488031fb3`. The current notices matched the staged unpacked copy byte-for-byte; they still described NSIS and are being revised. This checksum identifies a pre-documentation candidate, not the final artifact.
- Renderer HTML CSP inspected: scripts restricted to self, inline styles permitted. MSI and application are unsigned. Verify exact final source/build configuration, cabinet and installed contents, runtime notices, applicable runtime source obligations and final acceptance evidence before publishing.

## Open findings

| Finding | Severity in supplied audit | Exposure | Status |
| --- | --- | --- | --- |
| tar archive handling advisories (including GHSA-mpg7-vg3p-wc3m) | High | Development/build archive handling; potential build integrity impact | Open |
| minimatch GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4 | Moderate | Development/build glob handling | Open |
| WiX build tool provenance, licensing and security | Not assessed | MSI build integrity | Open |

## Proposed treatment

Do not force-downgrade Electron Builder or apply blanket major-version overrides. Evaluate compatible upstream releases in a separate branch with a fresh lockfile review, clean install, all regression tests, packaging and installed-application tests. Until patched, do not process untrusted archives in the release build workflow, build from reviewed source/lockfile on an isolated least-privilege runner without unnecessary secrets, and do not publish from untrusted pull request jobs. These measures reduce exposure but do not fix vulnerable packages. Review the package manager and Electron runtime separately.

Before releasing: collect fresh audit JSON, verify the exact WiX toolset provenance, licensing and applicable security findings; inspect final MSI outer and cabinet contents and confirm runtime notices/source availability, document remediation or explicit maintainer approval of a time-limited residual risk with a review date, and confirm runtime security status. High build-time findings remain open until remediated or formally reviewed; no exception is granted by this document.

## Proposed release decision (not approved)

Retain the tested lockfile for local acceptance testing. Do not publish binaries until
the maintainer has reviewed the high-severity build integrity risk and either
remediated it or explicitly accepted a time-limited exception. Proposed exception
expiry/review: 2027-01-04 or immediately upon a compatible patch or new relevant
advisory, whichever comes first. Build only from reviewed commits and trusted,
integrity-checked dependencies on an isolated least-privilege environment; no
untrusted archive or pull-request builds with release credentials. Record the
actual build configuration, runtime notices and final installer hash. The owner
must separately approve this proposal. No risk acceptance is implied.
