# JDCM v0.5.0 RC3 — Mandatory licensing decision
2026-12-17. Replaces the earlier expanded technical review checklist under the owner's mandatory-only direction. RC3 remains frozen. This is a technical handoff, not a legal opinion or authorization to distribute.

## Evidence already available
See RELEASE_VALIDATION_v0.5.0.md and RUNTIME_SOURCE_NOTICE_v0.5.0_RC3.md. The MSI and exact JDCM source archive have recorded matching hashes; 175 manual feature, 230 regression and 30 installer checks passed. Original Electron/Chromium notices, application notices, patched FFmpeg archive, Electron source archive, patch series and recorded build settings are available. No new compilation, duplicate verification or acceptance testing required solely for assurance.

## Two focused decisions before binary distribution
1. **Copyright compliance:** Given the original installed notices, complete application source archive, prepared FFmpeg/Electron source archives, pinned Chromium/Node dependency references and separate FFmpeg DLL, determine whether the proposed companion distribution satisfies AGPL section 6, LGPL 2.1 sections 4 and 6 (including source/build materials, notices, replacement or another permitted mechanism), and applicable MPL/other covered-source obligations. Specify only concrete missing materials or mandatory notice placement changes. Consider WiX only insofar as its terms actually apply to the generated installer or redistributed material; no CustomAction/Binary tables were found. Preserve CC BY 4.0 attribution and original license notices. No requirement for an independent Electron build or reproducibility test has been established.
2. **Patent permissions:** Does redistribution of the standard unmodified Electron 44.13.2 Windows x64 runtime with H.264/AAC enabled require separate patent authorization for the intended distributor, territories and model? If so, identify permissions, any applicable exemptions, conditions or fees, and whether upstream licensing covers downstream distribution. Assess other applicable codec rights as needed; copyright compliance does not establish patent rights.

Counsel needs actual distributor identity (individual/entity), intended distribution territories, free/paid model, estimated distribution volume, existing relevant agreements and third-party redistribution plans. These facts should be provided privately, not inferred or committed here.

## Disposition
- If existing materials suffice, finalize source notice and publish matching sources/notices alongside the approved MSI. Maintain source availability under applicable terms.
- If a concrete mandatory requirement is unmet, identify the specific corrective action. An installed-file change requires separate owner approval; do not change RC3.
- Qualified legal advice is recommended for unresolved questions; obtaining counsel sign-off is a project decision, not a universal legal prerequisite. Patent pool descriptions alone cannot establish JDCM's liability or clearance.
- No scope expansion, repeated testing, additional audit or release authorization implied. Retain private legal communications outside GitHub.

## References
- https://ffmpeg.org/legal.html (guidance expressly includes recommendations beyond legal requirements)
- https://spdx.org/licenses/LGPL-2.1-or-later.html
- https://www.mozilla.org/en-US/MPL/2.0/
- https://spdx.org/licenses/AGPL-3.0-only.html
- https://creativecommons.org/licenses/by/4.0/legalcode
- https://www.via-la.com/licensing-programs/avc-h-264/
- https://www.via-la.com/licensing-programs/aac/
- https://www.via-la.com/licensing-programs/mpeg-audio/
