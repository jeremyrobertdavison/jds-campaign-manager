# Third-party notices — review pending

**Release gate:** This file is a review template, not a completed license notice bundle. Do not publish a binary until the actual packaged dependencies, their applicable notices and distribution obligations have been reviewed and fulfilled.

JDCM is AGPL-3.0-only. Third-party software remains subject to its own licensing terms. The exact dependency versions are established by `package-lock.json` and the packaged build, not version ranges in `package.json`.

## Components to verify

| Component | Verification required |
| --- | --- |
| Electron, Chromium and bundled Node.js | Verify shipped runtime license files and notices, including Chromium third-party notices. |
| React and React DOM | Verify actual bundled versions and preserve their required copyright/license text. |
| Electron Toolkit utilities and any bundled helpers | Verify actual versions, transitive dependencies and retained notices. |
| Other code or assets incorporated into the shipped app | Identify via build output and dependency inventory, verify obligations and include applicable texts. |
| Build/test tooling and NSIS installer components | Review source distribution and any redistributed artifacts separately. |

React can be bundled into production output even when listed under `devDependencies`. A production-only npm tree is therefore not a complete distribution inventory.

## Evidence collection

Run `node scripts/Collect-JDCM-License-Inventory.cjs` after installing dependencies and building the application. The report is written under `dist/` and should be reviewed together with the lockfile and packaged output. It collects available manifest metadata and license/notice files from installed packages. It does not prove which modules are bundled or that all license obligations are satisfied.

Check `dist/win-unpacked` for Electron/Chromium license files (commonly `LICENSE.electron.txt` and `LICENSES.chromium.html`). Verify their presence in the actual installed application as well. Do not replace original notices with summaries.

## SRD and user content

No SRD content is distributed in v0.0.1. Future SRD 5.2.1 distribution must include the applicable CC BY 4.0 license and required attribution from the original source. User-created content and uploaded artwork retain their own applicable rights.

## Before release

Complete the review with exact component versions, license texts and attributions; package any missing notices; confirm source availability and distribution obligations; update this document to record the final evidence. See the [AGPL text](https://www.gnu.org/licenses/agpl-3.0.en.html) for JDCM source-distribution requirements.
