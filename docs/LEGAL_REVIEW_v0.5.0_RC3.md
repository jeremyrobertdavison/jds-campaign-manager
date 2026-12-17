# JDCM v0.5.0 RC3 — Legal review checklist
Prepared 2026-12-17. Technical handoff for qualified open-source and patent counsel, not a legal opinion. Owner selected unmodified RC3; no publication approved. Evidence is in RELEASE_VALIDATION_v0.5.0.md and RUNTIME_SOURCE_NOTICE_v0.5.0_RC3.md. Do not store confidential attorney communications in a public repository.

## Decision questions
| ID | Priority | Question / required outcome | State |
| --- | --- | --- | --- |
| L-01 | Release blocker | Do the shipped H.264 and AAC decoder implementations require patent licenses for JDCM's intended territories and distribution model? Does upstream authorization extend to downstream distributors; what coverage, exclusions, reporting, fees, or conditions apply? Assess other enabled codecs and patents as appropriate. | Open |
| L-02 | Release blocker | Determine LGPL-2.1-or-later compliance route, including complete library source/build scripts, notices with each copy, user modification/debugging rights and suitable shared-library replacement. Verify actual binary linkage and replacement behavior; confirm AGPL/LGPL interoperability. | Open |
| L-03 | Release blocker | Does the existing installed attribution (including Chromium credits and the draft THIRD_PARTY_NOTICES.md) satisfy required prominence and source access, or are in-app/installed changes necessary? Review download page, About dialog and any applicable terms. FFmpeg's checklist includes recommendations beyond the legal text; distinguish them. | Open |
| L-04 | Release blocker | Establish actual Windows runtime source-obligated components, matching revisions and patches, covered-source access and terms (including MPL 1.1/2.0 and LGPL where applicable). Cross-platform credits are leads, not proof of linked code. Determine whether pinned upstream URLs plus locally hosted archives are adequate for each license. | Open |
| L-05 | Release blocker | Confirm exact AGPL corresponding source completeness, including applicable dependent source and build/install scripts; retain CC BY 4.0 SRD attribution and changes notice and confirm original bundled license texts. Review other shipped component notices. | Open |
| L-06 | Release blocker if applicable | Determine actual WiX version, tool license and any embedded WiX files/terms. Generated MSI alone is not proof that WiX code is redistributed; no CustomAction/Binary tables in RC3, but verify icon/cabinets and actual terms. | Open |
| L-07 | Release blocker | Approve distribution model, license/patent conditions, source-access retention and operational plan. No assumption that free, noncommercial, open-source or unused codecs automatically exempt redistribution. | Open |

## Questions for owner to answer privately for counsel
Who distributes (individual or legal entity), intended countries/territories, free download vs paid features/donations/sponsorship/commercial distribution, expected download volume, any agreements or codec licenses already held, and whether third-party distribution is planned. Do not assume any of these facts from the AGPL or current project description.

## Technical evidence still to assemble
- Verify actual ZIP bytes/CRC, expected Git tree and archived config content; preserve hashes. Compare the local Electron runtime with the official win32-x64 release ZIP verified against upstream SHASUMS256.txt; compare FFmpeg DLL hash.
- Record tagged upstream build/dependency materials and license-specific source map for Windows; determine necessary additional Chromium build files and other covered source. Do not download an arbitrary latest Chromium tree or assume a full build is legally mandatory. Obtain a matching source/build route and document gaps.
- Inspect About/installed attribution and any EULA or restrictions, original bundled application licenses and WiX tool version/licensing. Verify replacement mechanism only in disposable copy/test VM; never change preserved RC3.
- Prepare final public-facing source notice and checksum manifest after resolution. Verify each public download without authentication and retain source for applicable obligations.
- Preserve existing RC3 artifact and test evidence. If legal review requires modification, stop publication and request explicit approval for a new candidate and validation plan.

## Primary references
- FFmpeg compliance guidance: https://ffmpeg.org/legal.html
- LGPL-2.1-or-later text: https://spdx.org/licenses/LGPL-2.1-or-later.html (sections 4, 6)
- MPL 2.0: https://www.mozilla.org/en-US/MPL/2.0/ (section 3.2)
- AGPL-3.0-only: https://spdx.org/licenses/AGPL-3.0-only.html (sections 1, 6)
- Via Licensing Alliance AVC: https://www.via-la.com/licensing-programs/avc-h-264/
- AAC: https://www.via-la.com/licensing-programs/aac/
- MPEG Audio pool launch announced 2026-12-16: https://www.via-la.com/via-licensing-alliance-launches-mpeg-audio-patent-pool/ (counsel should confirm which program applies).
- WiX historical MS-RL text: https://github.com/wixtoolset/wix3/blob/master/src/chm/documents/main/license.html.md (not proof of exact RC3 tool version terms).

Patent pool pages establish the existence of licensing programs, not a determination of JDCM's liability, applicable patents or fees. No legal clearance is represented. Final sign-off must record decision, scope, conditions and date. Keep privileged analysis off public GitHub.
