# Third-party notices — JDCM v0.0.1 (review draft)

Evidence: Windows x64 branded build reported from commit `52755b5`, with the maintainer-provided ASAR and dependency inventories reviewed on December 4, 2026.

**Release gate:** This draft preserves the original license texts for the identified application packages and confirmed bundled renderer dependencies. It is not a completed distribution-license determination. Compiled JavaScript inspected; verify final unpacked resources, installed runtime notices, and NSIS installer components before release.

JD's Campaign Manager is licensed under AGPL-3.0-only. Third-party components retain their own licensing terms.

## Application components

| Component | Installed version | License | Evidence |
| --- | --- | --- | --- |
| `@electron-toolkit/preload` | 3.0.2 | MIT | Standalone package in app.asar |
| `@electron-toolkit/utils` | 4.0.0 | MIT | Standalone package in app.asar |
| `react` | 19.3.1 | MIT | Confirmed by renderer source labels and license comments |
| `react-dom` | 19.3.1 | MIT | Confirmed by renderer source labels and license comments |
| `scheduler` | 0.28.0 | MIT | Confirmed by renderer source labels and license comments |
| Rolldown generated runtime | 1.2.19 or 1.3.4 (exact generator not verified) | MIT | Renderer runtime source label; identical original license text in both installed versions |

## Electron runtime

Electron 44.12.1 is distributed with its own notices. The build inventory records `LICENSE.electron.txt` and `LICENSES.chromium.html`. Retain these original files and verify their presence in the actual installed application. Review the accompanying notices for embedded Chromium, Node.js and other components; the following application-package texts do not replace the runtime notices.

## Installer and other components — open review

The build cache contains NSIS 3.0.4.1, nsis-resources 3.4.1 and a 7zip@1.0.0 toolset (not necessarily the 7-Zip executable version). Cache presence is not proof of redistribution. Determine which stubs, compression code and plug-ins/helpers enter the final installer, including any LGPL components such as StdUtils if used, and preserve their applicable notices and meet source-distribution obligations. NSIS upstream distinguishes zlib/libpng, bzip2 and LZMA terms. The cache lists COPYING files for NSIS and 7zip, but their contents were not provided. See https://nsis.sourceforge.io/License for upstream licensing information. Build-only dependencies should not be described as shipped without evidence. Review any additional bundled code/assets before finalizing this document.

## Original application-package license texts

The following texts are reproduced from the supplied inventory. Identical notices are grouped; package versions are listed above.

### @electron-toolkit/preload, @electron-toolkit/utils

```
MIT License

Copyright (c) 2022-present, Alex.Wei

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### react, react-dom, scheduler

```
MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### Rolldown generated runtime

```
MIT License

Copyright (c) 2024-present VoidZero Inc. & Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

end of terms and conditions

The licenses of externally maintained libraries from which parts of the Software is derived are listed [here](https://github.com/rolldown/rolldown/blob/main/THIRD-PARTY-LICENSE).
```

## Source and content

Provide the exact corresponding source and build/install scripts alongside the binary release, consistent with AGPL-3.0 section 6. See https://www.gnu.org/licenses/agpl-3.0.en.html.

No SRD content is intended to be distributed in this initialization preview. Future SRD distribution requires its applicable license and attribution. User-provided artwork and campaign content retain their applicable rights.
