# JDCM — Windows build procedure

## Prerequisites

Windows x64 development machine, Git, Node.js 26.14.0 and npm (versions used in this milestone). Use reviewed source and the committed lockfile. The application runtime is supplied by Electron, not the developer's Node.js installation. Network access is required to acquire build dependencies/toolsets on a fresh machine; the installed application is designed to work offline.

## Build

From CMD at the repository root, use an uppercase drive letter in the path (the lowercase path caused a Vitest initialization failure during testing).

```cmd
cd /d C:\Development\jds-campaign-manager
npm ci
npm run test:all
npm run build:win
```

The configured build command is `npm run build && electron-builder --win msi --x64 --publish never`. Output: `dist/JDCM-Setup-0.0.1-x64.msi`. The intended MSI settings are per-user, simplified installation, desktop and Start menu shortcuts, and no automatic launch. The previous NSIS override is not required. The initial MSI build used Electron Builder 26.18.0 and downloaded `wix-4.0.0.5512.2.7z`; toolset review remains open.

## Verify

```cmd
certutil -hashfile dist\JDCM-Setup-0.0.1-x64.msi SHA256
fc /b THIRD_PARTY_NOTICES.md dist\win-unpacked\resources\THIRD_PARTY_NOTICES.md
```

Use full 7-Zip to inspect the MSI and verify cabinet contents and the installed application. Record the exact artifact hash, source commit, effective build settings, toolchain, and acceptance results. Use the release checklist and security review before publication. Build success is not release authorization.

Old NSIS executables and block maps may remain in `dist`; do not publish them. Release from a clean checkout/output directory, without private user data or credentials. Do not bypass Windows security warnings. The current installer is unsigned.

## Data and upgrade testing

Development data: `%LOCALAPPDATA%\JDCM-dev`. Installed data: `%LOCALAPPDATA%\JDCM`. Use a clean Windows VM and standard account for acceptance. Test MSI repair, uninstall and reinstall with disposable data; do not install over an existing NSIS installation. A version-to-version upgrade remains a separate future test.
