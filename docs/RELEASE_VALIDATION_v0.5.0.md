# JDCM v0.5.0 — Release validation (open)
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
2. Owner conditional acceptance of SEC-001 through SEC-003 recorded December 17, 2026; verify the final binary and all mitigation conditions before closing this gate. Reassessment due January 16, 2027 or before the next release, whichever is earlier.
3. Clean offline per-user MSI installation on a disposable Windows VM, verify version, shortcuts, campaign/creature persistence, artwork, Foundry export and backup. Verify original runtime notices present. On separate VM upgrade populated v0.4.1 with verified backup to v0.5.0; verify existing data, identity, preferences and restore. Verify uninstall/reinstall retains data. Do not downgrade to edit new records.
4. Final release owner approval, merge, exact source tag and publication. No release implied. Do not publish until gates close. Any changed binary requires new hash and applicable revalidation.

RC3 preparation: review current Electron 44 runtime releases and decide whether to update before the final build. Any runtime update requires lockfile verification and full regression. Retain RC2 unchanged.

## RC3 preparation (2026-12-17)
Runtime commit 9726e98c42dd6ced28150382ade857f140e0c672 pushed. Electron 44.13.2, embedded Node 24.24.0, SQLite 3.54.1. Clean install and all 230 local regression checks passed, TypeScript passed, required SRD integrity 7/7 (optional PDF skipped), audit unchanged (11 moderate; production-only 0). RC2 application and both toolkit licenses matched original files byte-for-byte. CI reliability fix passed run 50117285383; runtime CI 50122425751 subsequently completed successfully. RC3 not yet compiled or assigned a checksum. Review original bundled renderer notices and compare actual runtime licenses and MSI payload; do not interpret successful local tests or staging path inventory as final distribution approval. Preserve the exact final source commit, build inputs, checksum and corresponding source.

## Owner security decision (2026-12-17)
The project owner explicitly accepted the three documented moderate residual build dependency risks for v0.5.0 under the mitigation and reassessment conditions, subject to final binary verification. See SECURITY_REVIEW_v0.5.0.md for the exact decision and conditions. The decision does not waive licensing, runtime security, installation acceptance, final source/hash verification, or publication approval. RC3 compilation and checksum still pending at this checkpoint. Preserve RC2.

## RC3 artifact checkpoint (2026-12-17)
- Exact source checkpoint: 09b8f5b293b6c3be5b81c231fdc8c89ede7771f0, clean working tree before build as reported.
- JDCM-Setup-0.5.0-x64-RC3.msi, unsigned, Windows x64, Electron 44.13.2, Electron Builder 26.18.1.
- SHA-256: 9ba8a92a13adad4c9a7893471c908c82f00346d76c8b9923be27bf4e9e10c29e (maintainer-reported certutil output; binary not independently hashed).
- TypeScript, electron-vite production compilation, native rebuild, ASAR and MSI packaging completed successfully. MSI copied to separate candidate storage.
- Staged resources/THIRD_PARTY_NOTICES.md matches source byte-for-byte (fc /b). RC3 staging and ASAR inventories generated but not yet reviewed. MSI payload, actual runtime notices, bundled code/license obligations and clean/upgrade/reinstall acceptance remain pending. Conditional owner acceptance not yet fully satisfied.
- Source checkpoint CI at review: 50124512374: completed, success.
- Preserve RC3 unchanged. Any further change to distributed contents requires a new candidate, checksum and applicable validation. This record alone does not authorize publication.

## RC3 payload and license checkpoint (2026-12-17)
Maintainer provided RC3 ASAR and staging inventories with the same listed paths as RC2: two standalone Electron Toolkit packages, application LICENSE, runtime notices, third-party notices and unpacked icon. RC3 application LICENSE and both Toolkit LICENSE files matched local originals byte-for-byte; Electron LICENSE and LICENSES.chromium.html matched the installed Electron distribution byte-for-byte; staged third-party notices matched source. SHA-256 staging manifest generated. Supplied log records an initial missing MSI path and administrative extraction exit 1622; maintainer subsequently explicitly reported successful extracted application payload verification. Record as owner-reported pass, not independently witnessed successful extraction or hash comparison. Retain successful extraction log and manifest comparison output as release evidence. Installer-specific MSI tables/streams, bundled renderer notice obligations, runtime advisory applicability and corresponding-source distribution remain separate outstanding gates. Proceed to disposable Windows VM installation acceptance without changing RC3. Conditional security acceptance remains conditional; no publication authorized.

## Stage A — RC3 clean installation acceptance (2026-12-17)
Project owner reported 13/13 passed, 0 failed, no observations provided, for RC3 (SHA-256 9ba8a92a13adad4c9a7893471c908c82f00346d76c8b9923be27bf4e9e10c29e). Maintainer-reported acceptance, not independently executed by reviewer.

| Test | Result |
| --- | --- |
| A-01 Installer launches successfully | PASS |
| A-02 Standard user installation | PASS |
| A-03 Application shortcuts | PASS |
| A-04 First application launch | PASS |
| A-05 Version verification | PASS |
| A-06 Storage initialization | PASS |
| A-07 Offline functionality | PASS |
| A-08 Campaign persistence | PASS |
| A-09 SRD compendiums | PASS |
| A-10 Creature Creator | PASS |
| A-11 Creature artwork | PASS |
| A-12 Foundry export | PASS |
| A-13 Backup and restore | PASS |

Stage A complete on owner report. Stage B populated v0.4.1 upgrade (12 checks), Stage C uninstall/reinstall (5 checks), installer-specific security/licensing and corresponding-source review, and final owner release approval remain pending. Preserve exact RC3 binary. Use disposable test VM with snapshot and verified v0.4.1 backup for upgrade; do not downgrade the Stage A database or use live campaign data. No publication authorized.

## Stage B — RC3 version upgrade acceptance (2026-12-17)
Project owner reported 12/12 passed, 0 failed, no observations provided, for the v0.4.1 to v0.5.0 RC3 in-place upgrade. Candidate SHA-256: 9ba8a92a13adad4c9a7893471c908c82f00346d76c8b9923be27bf4e9e10c29e. Maintainer-reported results, not independently executed by reviewer.

| Test | Result |
| --- | --- |
| B-01 Previous version baseline | PASS |
| B-02 Pre-upgrade backup | PASS |
| B-03 In-place installation | PASS |
| B-04 Application version | PASS |
| B-05 Campaign preservation | PASS |
| B-06 Content preservation | PASS |
| B-07 Installation identity | PASS |
| B-08 Preferences | PASS |
| B-09 Revision history | PASS |
| B-10 New functionality | PASS |
| B-11 Previous backup compatibility | PASS |
| B-12 Post-upgrade persistence | PASS |

Stages A and B complete on owner report (25/30 final installation checks passed). Stage C uninstall/reinstall (5 checks) pending. Use a populated disposable RC3 test installation, record data/identity baseline and verify a backup and VM snapshot before uninstalling. Verify retained data before any restoration. Preserve exact RC3; final installer-specific security/licensing, runtime advisory applicability, corresponding-source distribution and owner release approval remain outstanding. No publication authorized.

## Stage C — RC3 reinstallation acceptance (2026-12-17)
Project owner reported 5/5 passed, 0 failed, no observations provided, for preserved RC3 (SHA-256 9ba8a92a13adad4c9a7893471c908c82f00346d76c8b9923be27bf4e9e10c29e). Maintainer-reported acceptance, not independently executed by reviewer.

| Test | Result |
| --- | --- |
| C-01 Successful uninstallation | PASS |
| C-02 Application data preservation | PASS |
| C-03 Successful reinstallation | PASS |
| C-04 Data and identity preservation | PASS |
| C-05 Post-reinstallation functionality | PASS |

Functional installation acceptance complete on owner report: Stage A 13/13, Stage B 12/12, Stage C 5/5 (30/30). Prior feature acceptance 175/175 and local regression 230/230 are separate test executions. RC3 source CI passed. Preserve exact binary and source checkpoint 09b8f5b293b6c3be5b81c231fdc8c89ede7771f0. Remaining release gates: installer-specific MSI tables/streams, bundled renderer license completeness, runtime advisory applicability and corresponding-source distribution; confirmation of conditional mitigation compliance; final owner authorization and publication. RC3 remains unsigned. No release authorized by this record.

## RC3 final MSI structure review (2026-12-17)
Owner supplied read-only Windows Installer COM output: 19 tables (_Validation, AdminExecuteSequence, AdminUISequence, AdvtExecuteSequence, Component, Directory, Feature, FeatureComponents, File, Icon, InstallExecuteSequence, InstallUISequence, LaunchCondition, Media, MsiFileHash, MsiShortcutProperty, Property, Shortcut, Upgrade). Streams: cab1.cab, cab2.cab, Icon.JDCMIcon.exe, SummaryInformation. No CustomAction or Binary table. This supports the expected simplified MSI configuration; no separate custom-action binary identified. Icon stream name alone does not establish its byte contents. Previously owner-reported extracted application payload matched staging. Displayed SHA-256 was truncated but visible prefix matches preserved RC3; full final hash comparison remains required. Not a complete WiX license determination or independent binary audit.

## Scoped runtime advisory review (2026-12-17)
Official release index https://releases.electronjs.org/release/v44.13.2 confirms Dec 16 release, Chromium 152.0.7977.169, Node 24.24.0, V8 15.2.124.45. Detailed notes missing on index; https://releases.electronjs.org/release/v44.13.0 lists upstream backports. Reviewed ten entries displayed at https://github.com/electron/electron/security/advisories and their published Electron 44 affected/fixed ranges: GHSA-jr5w-w6x2-84p9 fixed 44.9.1; GHSA-296p-m29w-w257 and GHSA-5q23-9fhh-mfv4 fixed 44.10.0; GHSA-9qg3-w338-qgj3 and GHSA-9vrx-2w5f-5mw4 fixed 44.9.0; GHSA-x562-297c-g43g fixed 44.5.0; GHSA-3qxv-5xgr-q7w9 and GHSA-h3v5-h239-pg29 fixed 44.4.3; GHSA-997q-gvvc-jwmx and GHSA-fw47-9c62-h3vw fixed 44.3.0. All ten reviewed ranges exclude 44.13.2. This is a scoped vendor-advisory check, not comprehensive Chromium/Node/V8 CVE mapping or proof of absence of vulnerabilities. No new runtime blocker identified in this review. Remaining: bundled JS and original notices, applicable third-party/runtime source and WiX terms, exact corresponding source, full final checksum, mitigation compliance and owner release approval. Preserve RC3; no publication authorized.

## Release artifact checksum checkpoint (2026-12-17)
Owner supplied full SHA-256 output for preserved JDCM-Setup-0.5.0-x64-RC3.msi: 9ba8a92a13adad4c9a7893471c908c82f00346d76c8b9923be27bf4e9e10c29e, exact match to original RC3. Source archive JDCM-0.5.0-Source.zip generated using git archive --format=zip --prefix=JDCM-0.5.0/ from exact RC3 source commit 09b8f5b293b6c3be5b81c231fdc8c89ede7771f0; SHA-256 139f041670fa8324a5eeae12902502d48930dccfa4269697c5e43f14b4b47871. Both hashes are owner-reported; archive bytes and complete archive inventory not independently inspected. Verify source archive paths and build completeness, including any export exclusions or external resources, and complete bundled licensing/runtime source obligation review before publication. Preserve artifacts unchanged; no release authorization implied.

## Independent source archive and bundled-license screening (2026-12-17)
Uploaded JDCM-0.5.0-Source.zip independently hashed to 139f041670fa8324a5eeae12902502d48930dccfa4269697c5e43f14b4b47871 (3,717,111 bytes). ZIP integrity test passed; 185 entries (162 files, 23 directories), exact ordered match to supplied source inventory, no duplicates, traversal paths or symlinks. ZIP comment is exact RC3 source commit 09b8f5b293b6c3be5b81c231fdc8c89ede7771f0. Nine selected text files (package.json, package-lock.json, LICENSE, THIRD_PARTY_NOTICES.md, electron-builder.yml, electron.vite.config.ts, README.md, scripts/Verify-JDCM-SRD.cjs, docs/SRD-5.2.1.md) matched GitHub blob hashes after CRLF-to-LF normalization. Main/preload/renderer/shared code, build resources, schema, scripts and tests present. Independently ran archive SRD verification script in temporary directory with Node 22.16.0: 7/7 required checks, 1316 records, optional original PDF check skipped. No Windows rebuild performed, no full tree equivalence established. SHA256SUMS.txt matches independently hashed ZIP and owner-confirmed MSI checksum; public MSI filename intentionally omits RC3. Build guide contains historical v0.0.1 examples; release build command is unchanged and actual filename is version 0.5.0.

Supplied RC3-Bundled-License-Inventory.txt (20 lines) labels React 19.3.1, React DOM 19.3.1, Scheduler 0.28.0 and Rolldown runtime (lockfile 1.2.19 and Vite nested 1.3.4); all MIT per lock and represented in existing notices. No additional package identified by label screening; does not establish absence of unlabeled code or exact generator. Staged runtime includes ffmpeg.dll. Before public release inspect actual LICENSES.chromium.html for FFmpeg and any other source-requiring terms; establish exact downstream source revision, patches/configuration and compliant source availability (https://ffmpeg.org/legal.html). Electron v44.13.2 tag release page confirmed, but exact Electron/Chromium DEPS content could not be retrieved in this review; do not assume JDCM source ZIP alone fulfills runtime obligations. Review actual original third-party license texts, applicable WiX terms and source access. Preserve MSI and ZIP unchanged. No release approval yet.

## Runtime source provenance checkpoint (2026-12-17)
Previously unresolved upstream base revision identified: Electron v44.13.2 DEPS (https://github.com/electron/electron/blob/v44.13.2/DEPS) pins Chromium 152.0.7977.169 and Node v24.24.0. Chromium tag DEPS (https://raw.githubusercontent.com/chromium/chromium/152.0.7977.169/DEPS) pins Chromium FFmpeg fork at 2b68d2babae73714846961fb0ee47e3b3d2e39a9; Gitiles commit tree verified at https://chromium.googlesource.com/chromium/third_party/ffmpeg/+/2b68d2babae73714846961fb0ee47e3b3d2e39a9. This is the unpatched base, not necessarily the complete corresponding source. Electron tag-specific patches/config.json and patches/ffmpeg/.patches retrieved via GitHub: eight ordered FFmpeg patches, link_with_loader_path.patch, avformat_mov_keep_frag_index_current_on_its_fragment_in.patch, avcodec_h264_slice_reset_next_output_pic.patch, avformat_mov_zero_uninitialized_tts_data_realloc_slack.patch, cherry-pick-42a2a7a2b2ce.patch, cherry-pick-53a707254426.patch, cherry-pick-14908894b769.patch, cherry-pick-878e4c23c639.patch. Tag-specific build/args/release.gn sets is_component_ffmpeg=true and imports all.gn, which sets ffmpeg_branding="Chrome" and proprietary_codecs=true. Default tagged release configuration is shared-library FFmpeg with proprietary codecs enabled; actual RC3 binary configuration not independently decoded. Copyright/source obligations and possible codec patent obligations are separate; assess intended redistribution before approving. Do not replace FFmpeg or rebuild without a separate decision and revalidation. Obtain actual packaged LICENSES.chromium.html and original Electron LICENSE, archive matching upstream sources plus patches and relevant build scripts/configuration, verify completeness and distribution access. No blanket license clearance or release authorization implied. RC3 and JDCM source ZIP remain unchanged.

## Original runtime license review (2026-12-17)
Independently read both uploaded original RC3 runtime notices. LICENSE.electron.txt: 1,096 bytes, SHA-256 5154e165bd6c2cc0cfbcd8916498c7abab0497923bafcd5cb07673fe8480087d, MIT text. LICENSES.chromium.html: 20,488,091 bytes, SHA-256 d77c7ad6859645db4e9482d2cc60c641381fb2da96941733dedfe53daa1a6c92, 783 product notice blocks (cross-platform credits, not a Windows binary SBOM). Whole-file keyword screening identified FFmpeg LGPL-2.1+ baseline with optional GPL code; Mozilla Windows Cert code and Symphonia family MPL-2.0; Hunspell MPL-1.1 notice; WebKit-derived mixed terms; additional candidates include hyphenation patterns, dictionaries, ISimpleDOM, NSPR, Mozilla Personal Security Manager and other platform-specific or dual-licensed entries. JSZip expressly offers MIT as an alternative to GPL. Actual Windows linked components and applicable license choices are not established by credit entries alone. FFmpeg guidance https://ffmpeg.org/legal.html recommends exact source and build settings alongside binary, attribution, dynamic linkage and no restrictions on reverse engineering for library modification/debugging. Mozilla MPL-2.0 section 3.2 requires reasonable covered-source access and recipient notification https://www.mozilla.org/en-US/MPL/2.0/. Collect pinned FFmpeg base and Electron source including ordered patches, confirm build config and source completeness; map other actually shipped source-obligated components to matching revisions and access. Source collection not yet performed; no patent clearance or exhaustive distribution-license determination. Preserve RC3 unchanged and do not publish before outstanding requirements are resolved. No code/dependency changes.

## Runtime source retrieval checkpoint (2026-12-17)
Owner provided successful checkout output for Electron v44.13.2, peeled commit 520adc535499d696c4c24969d770bd3e73cdb774, and Chromium FFmpeg base 2b68d2babae73714846961fb0ee47e3b3d2e39a9. Eight patch filenames in local manifest match prior release-tag review; all eight patch files listed with nonzero sizes. Git diagnostic stderr was surfaced by PowerShell as NativeCommandError but final checkout and exact revision outputs confirm retrieval. Reviewed exact Electron commit script/apply_all_patches.py and script/lib/git.py: ordered patches imported via git am --keep-non-patch --keep-cr (three-way only when enabled). Next prepare isolated FFmpeg worktree and apply original patch bytes in manifest order, preserve upstream base and archive resulting tree and source/config materials. No patch application or source archive completeness verified yet. Other covered runtime source obligations and codec/patent assessment remain open; no release authorization. RC3 unchanged.

## FFmpeg patched source preparation (2026-12-17)
Owner-provided PowerShell transcript confirms all eight Electron v44.13.2 FFmpeg patches applied in manifest order via git am to separate worktree at base 2b68d2babae73714846961fb0ee47e3b3d2e39a9. Eight commits above base; tip abbreviated fb5c496; resulting tree 915c2b001a78236ea13eb7508b5acd5019f1da85. Diff: BUILD.gn, libavcodec/h264_slice.c, libavformat/isom.h, libavformat/mov.c, libavformat/rtpdec_qt.c; 5 files, 98 insertions, 38 deletions; diff --check and status --short produced no visible output. Original base checkout retained separately. This is maintainer-reported source preparation, not an independently reproduced build or proof of exact distributed DLL correspondence. Next archive exact patched tree, Electron release source and original patch series; retain hashes and matching build configuration, identify other applicable covered source and resolve redistribution/codec terms. Preserve RC3 installer and JDCM source archive unchanged. No publication authorized.

## Runtime source archive and DLL checkpoint (2026-12-17)
Owner-generated archive SHA-256 values and independently inspected uploaded text inventories:
- FFmpeg-Electron-44.13.2-Patched-Source.zip: 4fb5666b148a12c0c8287b40c1a8b86955cb7a606f8acf6605fa3813ed1293bb; 11340 entries (11015 files, 325 directories).
- Electron-44.13.2-Source.zip: 56ccd13c11edcd7cd0e93dba488ffdb2bea04e026b310cc21c06c2e5aa25fedf; 4867 entries (4349 files, 518 directories).
- Electron-44.13.2-FFmpeg-Patches.zip: 736e90e08a450f156b04bfe01f13fc5ab6de2216f8a84076a4b2399322c8ac71; 11 entries (9 files, 2 directories).
No duplicate or obvious traversal paths identified in inventory text. Electron LICENSE, DEPS, build/args/{all,release,ffmpeg}.gn, ordered patch series; FFmpeg COPYING.LGPLv2.1, GPL/LGPL variants, LICENSE.md, BUILD.gn, configure, ffmpeg_generated.gni, ffmpeg_options.gni, Chromium Chrome/win/x64 configuration and source paths present. Actual ZIP bytes, file contents and completeness not independently verified. Owner compared node_modules/electron/dist/ffmpeg.dll and dist/win-unpacked/ffmpeg.dll: both SHA-256 5cf920fcc05400c7ecf2123b86edc5ad64736fdc70964b1b91cfc5969fb3c6a6, matching. This does not independently validate official upstream binary or prove reproducibility.
Exact Electron release commit build/args/ffmpeg.gn sets ffmpeg_branding="Chromium", proprietary_codecs=false, shared library enabled, unlike default release.gn/all.gn. Official expanded assets https://github.com/electron/electron/releases/expanded_assets/v44.13.2 lists electron-v44.13.2-win32-x64.zip SHA-256 82eaf19f727e003616dd43143426a02dbd92a9263a9a0a3b6739bc4b79a0b9be and optional ffmpeg-v44.13.2-win32-x64.zip SHA-256 4efff39cc6556056aaa4c8d19fab0c21de69c3c9f8d6c30bec7b174d90a2b848. Alternative not installed or tested; switching would require new candidate and validation. Recommend explicit codec redistribution decision after qualified legal review; disabling proprietary FFmpeg codecs is not blanket patent clearance. Next verify archive bytes and inspect config flags, upstream binary provenance and applicable Chromium build materials and covered-source access; prepare final source notice only when source access verified. RC3 unchanged; no publication authorized.

## FFmpeg Windows x64 build configuration checkpoint (2026-12-17)
Owner supplied read-only output from patched Chromium FFmpeg Chrome/win/x64/config.h and config_components.h: FFMPEG_LICENSE="LGPL version 2.1 or later", CONFIG_SHARED=0, CONFIG_GPL=0, CONFIG_NONFREE=0, CONFIG_VERSION3=0. Selected enabled FFmpeg decoders: H264, AAC, MP3, VORBIS; selected disabled decoders: HEVC, VP8, VP9, AC3, EAC3, OPUS, AV1. These are source configuration values, not an independent binary or whole Chromium codec inventory. CONFIG_SHARED=0 is a standalone FFmpeg configure flag; Electron GN release.gn sets is_component_ffmpeg=true, consistent with a separate DLL, but replacement suitability still requires review. all.gn sets Chrome branding and proprietary_codecs=true; alternative ffmpeg.gn sets Chromium branding and proprietary_codecs=false. Copyright compliance and patent rights are distinct. Electron-builder documents top-level downloadAlternateFFmpeg: true (https://www.electron.build/docs/api/app-builder-lib.interface.commonconfiguration/); exact installed builder support must be checked before use. Recommend considering a packaging-only RC4 with official same-version alternate DLL to reduce unnecessary H264/AAC exposure, subject to owner authorization, media dependency review, pinned tool verification, renewed binary/source checks and acceptance testing. Alternatively retain RC3 pending qualified codec redistribution review. Alternative not installed or tested; no application/build configuration changes authorized by this record. Remaining gates include actual source archive verification, applicable runtime build materials and covered-source access, notice completeness, WiX terms, codec/patent review and final owner release approval. No public release authorized.

## Owner decision — retain RC3 (2026-12-17)
Owner explicitly selected retaining v0.5.0 RC3 unchanged and continuing runtime licensing preparation/legal review. No FFmpeg substitution, packaging/configuration change, rebuild or publication authorized. Prepared review-only docs/RUNTIME_SOURCE_NOTICE_v0.5.0_RC3.md and docs/LEGAL_REVIEW_v0.5.0_RC3.md, with source identities, checksums, recipient/source requirements, patent questions and technical evidence still needed. Original embedded THIRD_PARTY_NOTICES.md remains draft; counsel to assess whether external supplement suffices or an installed notice change is needed. Retain source archives and binary exactly. If mandatory modifications emerge, seek separate approval. Conditional build risk acceptance remains limited to previous terms and does not waive licensing or patent obligations. No legal clearance implied.
