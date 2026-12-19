# JDCM v0.5.0 — Runtime source notice (DRAFT)
Prepared 2026-12-17 for RC3. **Review material only: not an authorization to distribute or a representation of completed compliance.** Finalize and verify download availability before publishing. The installed notices remain unchanged.

JD's Campaign Manager (JDCM) application code is AGPL-3.0-only. Third-party runtime components retain their respective licenses. The SRD-derived reference data is CC BY 4.0; see the original SRD attribution in THIRD_PARTY_NOTICES.md.

## Candidate identity
- Intended Windows x64 MSI: JDCM-Setup-0.5.0-x64.msi (a byte-identical copy of preserved RC3).
- SHA-256: 9ba8a92a13adad4c9a7893471c908c82f00346d76c8b9923be27bf4e9e10c29e.
- Exact application source: 09b8f5b293b6c3be5b81c231fdc8c89ede7771f0.
- Electron 44.13.2, source commit 520adc535499d696c4c24969d770bd3e73cdb774, Chromium 152.0.7977.169, Node.js 24.24.0.
- Electron and Chromium original runtime notices are installed as LICENSE.electron.txt and LICENSES.chromium.html. The latter is a cross-platform credits document, not a Windows binary SBOM.

## FFmpeg attribution and source
JDCM uses FFmpeg libraries through Electron. The inspected Windows x64 source configuration identifies LGPL version 2.1 or later (https://spdx.org/licenses/LGPL-2.1-or-later.html). FFmpeg project: https://ffmpeg.org/. Preserve all applicable upstream copyrights and full license texts. No claim of ownership of the runtime or patent clearance is made.

The Chromium FFmpeg base is commit 2b68d2babae73714846961fb0ee47e3b3d2e39a9:
https://chromium.googlesource.com/chromium/third_party/ffmpeg/+/2b68d2babae73714846961fb0ee47e3b3d2e39a9

The ordered eight Electron patches were applied to a separate working tree; resulting Git tree 915c2b001a78236ea13eb7508b5acd5019f1da85. The original patch series remains in the Electron source:
https://github.com/electron/electron/tree/520adc535499d696c4c24969d770bd3e73cdb774/patches/ffmpeg

Build references (not a claim of reproduced binary):
- Electron source: https://github.com/electron/electron/tree/520adc535499d696c4c24969d770bd3e73cdb774
- Chromium source: https://chromium.googlesource.com/chromium/src/+/refs/tags/152.0.7977.169
- Node source: https://github.com/nodejs/node/tree/v24.24.0 (Electron-specific patches must also be considered).
- Electron DEPS, build/args/all.gn, build/args/release.gn, patches/config.json, docs/development/build-instructions-gn.md and build-instructions-windows.md.
- FFmpeg BUILD.gn, ffmpeg_generated.gni, ffmpeg_options.gni, chromium/config/Chrome/win/x64 and related build materials.
- Default release args: is_component_ffmpeg=true, ffmpeg_branding="Chrome", proprietary_codecs=true. The reviewed FFmpeg config has CONFIG_GPL=0, CONFIG_NONFREE=0, CONFIG_VERSION3=0 and FFMPEG_LICENSE="LGPL version 2.1 or later". H.264 and AAC decoders enabled. Source settings are not a complete binary codec inventory.

The project owner reports the locally installed Electron DLL and RC3 staged ffmpeg.dll match SHA-256 5cf920fcc05400c7ecf2123b86edc5ad64736fdc70964b1b91cfc5969fb3c6a6. Official upstream binary comparison and source completeness remain pending. No runtime changes made for JDCM.

## Intended companion downloads
These are prepared local artifacts, not published URLs. Provide equivalent access alongside the MSI without additional charge; insert verified version-specific download links before release.

| Artifact | SHA-256 | Evidence |
| --- | --- | --- |
| JDCM-0.5.0-Source.zip | 139f041670fa8324a5eeae12902502d48930dccfa4269697c5e43f14b4b47871 | Independently inspected ZIP; selected source blobs checked |
| FFmpeg-Electron-44.13.2-Patched-Source.zip | 4fb5666b148a12c0c8287b40c1a8b86955cb7a606f8acf6605fa3813ed1293bb | Owner hash; path inventory reviewed |
| Electron-44.13.2-Source.zip | 56ccd13c11edcd7cd0e93dba488ffdb2bea04e026b310cc21c06c2e5aa25fedf | Owner hash; path inventory reviewed |
| Electron-44.13.2-FFmpeg-Patches.zip | 736e90e08a450f156b04bfe01f13fc5ab6de2216f8a84076a4b2399322c8ac71 | Owner hash; path inventory reviewed |

Include original LICENSE.electron.txt, LICENSES.chromium.html, application third-party notices, final source-access notice, any additional covered-source materials and full checksum manifest. Exact runtime license hashes reviewed: Electron 5154e165bd6c2cc0cfbcd8916498c7abab0497923bafcd5cb07673fe8480087d; Chromium d77c7ad6859645db4e9482d2cc60c641381fb2da96941733dedfe53daa1a6c92.

## Recipient rights and remaining work
Do not impose restrictions on lawful modification or reverse engineering for debugging modifications to LGPL-covered libraries. Determine and verify a suitable interface-compatible library replacement mechanism under LGPL 2.1 section 6, and retain relevant notices and corresponding source under sections 4 and 6. No claim that separate DLL presence alone satisfies this test. Confirm whether existing installed attribution is sufficiently prominent or changes are required. Map actual Windows runtime MPL/LGPL and other source-requiring code to matching source and modifications, including relevant build files. Do not claim that the two source trees alone contain all required Chromium dependencies. Establish durable source access, and obtain qualified codec patent/redistribution review before public release.

References: https://ffmpeg.org/legal.html ; https://spdx.org/licenses/LGPL-2.1-or-later.html ; https://www.mozilla.org/en-US/MPL/2.0/ ; https://spdx.org/licenses/AGPL-3.0-only.html .

See [legal-review checklist](LEGAL_REVIEW_v0.5.0_RC3.md). If a mandatory change affects the MSI, preserve RC3 and return to the owner for a separate decision rather than silently substituting another binary.
