# JDCM v0.5.0 — Security and distribution review (open)

Date: 2026-12-16. Source review covered the v0.5.0 feature changes and Electron IPC/storage paths; baseline 6e6bcb1, release-hardening checkpoint 39413b5. This is targeted static review, not comprehensive penetration testing.

## Controls and fixes

Reviewed renderer sandbox/context isolation, disabled Node integration/webviews, permission and navigation restrictions, CSP, IPC sender validation, parameterized SQL in reviewed paths, image hash verification, strict archive path profiles, overwrite refusal and shared-asset reference cleanup.

- SEC-050-01: preserve visible SRD attribution in exported embedded Item descriptions even when optional provenance is disabled (567073a; regression test a1461c7).
- SEC-050-02: validate normalized PNG header dimensions before native decoding and compare decoded dimensions (c1a4797, 5d70703; regression test a9af248).
- Both release-hardening tests passed in maintainer-reported 212/212 Vitest run; CI at 39413b5 succeeded.

## Fresh dependency audit (maintainer report)

Full npm audit: 13 affected package entries (12 moderate, one high), not 13 distinct advisory IDs. npm audit --omit=dev: zero findings. The repository lockfile classifies the affected direct nodes below as development dependencies. Build-tool compromise can still affect shipped binaries; zero production audit findings does not certify Electron, bundled renderer code, MSI or runtime security.

| Package / locked version | Reported severity | Finding / action |
| --- | --- | --- |
| glob 7.2.3 | Moderate | GHSA-c6wh-w8c3-cv3g; ignore-pattern bypass; assess compatible upstream fix |
| minimatch 10.2.6 and nested 9.0.9 | Moderate | GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4; assess compatible upstream fix |
| app-builder-lib nested semver 7.7.4 | Moderate | GHSA-rfgr-cjwv-66j6; range parsing ReDoS; assess compatible upstream fix |
| tar 7.5.24 | High | Multiple reported extraction containment, parser and resource exhaustion advisories including GHSA-mpg7-vg3p-wc3m; npm reports non-force remediation available; prioritize |
| Dependent build-tool packages | Moderate / inherited | Audit proposes breaking downgrade of electron-builder 26.18.0 to 26.0.20 for other findings; do not apply force fix blindly |

Next: inspect non-force npm audit fix dry run and lockfile changes on isolated release-security branch; prioritize tar remediation and test clean install, full regression and MSI rebuild. Keep release candidate and source baseline intact. Do not treat a major override or downgrade as safe without compatibility testing. Build only trusted reviewed commits/lockfile, in isolated least-privilege environment with trusted dependencies and no unnecessary secrets. These mitigations reduce but do not eliminate risk. No risk exception granted.

## Distribution gates

Historical THIRD_PARTY_NOTICES.md is a review draft with stale v0.0.1/SRD language. Update against final artifact inventory, preserve original license texts, verify Electron/Chromium licenses, WiX tooling and MSI embedded contents, SRD CC-BY-4.0 attribution, and exact AGPL corresponding source/build scripts. Verify actual runtime advisories separately; npm audit is not an Electron runtime vulnerability assessment. Do not publish MSI until remediated or explicitly reviewed residual risks, license obligations, final installer tests and owner release approval are documented. No public release authorized by this review.
