# JDCM v0.0.1 — Dependency security review (draft)

Date: 2026-12-04
Candidate evidence: development/v0.0.1, commit 52755b5.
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
- Build cache lists NSIS 3.0.4.1, nsis-resources 3.4.1, and 7zip@1.0.0; installer payload and exact licenses remain to be verified.
- Final renderer HTML/CSP, installer signature, shipped notices and clean VM acceptance remain unverified.

## Open findings

| Finding | Severity in supplied audit | Exposure | Status |
| --- | --- | --- | --- |
| tar archive handling advisories (including GHSA-mpg7-vg3p-wc3m) | High | Development/build archive handling; potential build integrity impact | Open |
| minimatch GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4 | Moderate | Development/build glob handling | Open |

## Proposed treatment

Do not force-downgrade Electron Builder or apply blanket major-version overrides. Evaluate compatible upstream releases in a separate branch with a fresh lockfile review, clean install, all regression tests, packaging and installed-application tests. Until patched, do not process untrusted archives in the release build workflow, build from reviewed source/lockfile on an isolated least-privilege runner without unnecessary secrets, and do not publish from untrusted pull request jobs. These measures reduce exposure but do not fix vulnerable packages. Review the package manager and Electron runtime separately.

Before releasing: collect fresh audit JSON, confirm bundle and installer inventory, document remediation or explicit maintainer approval of a time-limited residual risk with a review date, and confirm runtime security status. High build-time findings remain open until remediated or formally reviewed; no exception is granted by this document.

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
