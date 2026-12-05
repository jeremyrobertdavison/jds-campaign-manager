# v0.0.1 release checklist

## Previously verified (maintainer-reported)

- [x] UI acceptance: 15/15.
- [x] SQLite compatibility: 9/9 in Electron.
- [x] Storage and migrations: 9/9 in Electron.
- [x] Vitest: 5/5; consolidated automated testing passed.
- [x] CI run 47410009521 succeeded.
- [x] Preliminary Windows x64 NSIS installer built.
- [x] Preliminary installed application acceptance: 25/25.
- [x] Database survives uninstall/reinstall of preliminary build.
- [x] Branding artwork approved (without tagline in logo).

- [x] Automated NSIS 3.12 build and installer acceptance (historical; not approved for public distribution).
- [x] Simplified MSI exploratory build and 26/26 maintainer-reported acceptance tests.
- [x] Default MSI integration build and all 23 automated tests passed.

## Final candidate release gates

- [ ] Review the release documentation and confirm no private campaign data is included.
- [ ] Enable private vulnerability reporting on GitHub.
- [ ] Verify build uses the approved icon; check installer, executable, Start menu and taskbar after installation.
- [ ] Complete dependency license/notice review, include required original notices in binary distribution, and verify exact source is available with the binary.
- [ ] Review fresh npm audit findings and runtime dependencies; review WiX build tool provenance, licensing and security; resolve or explicitly approve time-limited residual risk before publishing.
- [ ] Verify final MSI contains no unexpected custom actions or embedded binaries; review cabinet and installed payload against staged application files.
- [ ] Verify MSI build on second development machine and CI; publish only the approved MSI, never historical NSIS test binaries.
- [ ] Run `npm run test:all` and build with `npm run build:win` (publishing disabled in the script).
- [ ] Test the final MSI on a clean Windows x64 VM without developer tools. Confirm launch, offline operation, settings, theme persistence, database status and installation UUID persistence.
- [ ] Repeat repair and uninstall/reinstall with a disposable production database; confirm it is preserved.
- [ ] Record final signing status; do not present unsigned binaries as signed.
- [ ] Commit reviewed source, documentation, branding and notices; CI must pass.
- [ ] Merge into main and verify CI on the exact release source.
- [ ] Build the final installer from the clean, exact release commit; repeat applicable smoke checks if rebuilt.
- [ ] Generate SHA-256 checksum for the exact final installer.
- [ ] Tag `v0.0.1` at the verified commit and publish a GitHub prerelease with installer, checksum, release notes and corresponding source available at the same release.

Do not mark a gate complete solely because the preliminary build passed. A true version-to-version upgrade test is deferred to the first subsequent version; uninstall/reinstall is not an upgrade test.

## Scope disclosure

This is a project initialization preview. Campaign records, SRD, full backup/restore and Foundry Sync are not implemented. This preview must not be advertised as a fully functional campaign manager.
