# Contributing to JD's Campaign Manager

Thanks for helping build a free, local-first tool for Dungeon Masters.

## Workflow

Open an issue for nontrivial changes and reference applicable requirement IDs from `docs/MASTER_PROJECT_SPECIFICATION.md`. Use a short-lived branch, small commits and a pull request into `main`. Explain the problem, implementation, tests and any remaining limitations.

Use the pinned lockfile (`npm ci`), run `npm run test:all`, and run `npm run build`. For UI changes include manual regression results; for database changes include migration, backup and rollback evidence. Do not merge failing CI or publish an untested installer. Preserve existing user data and document changes to portable file formats.

## License and provenance

Contributions are provided under the project's AGPL-3.0-only license unless an explicitly approved separate content license applies. By signing off a commit you certify the [Developer Certificate of Origin](https://developercertificate.org/). Use `git commit -s` for new contributions; enforcement is not yet automated.

Only submit material you are authorized to distribute. Do not contribute non-SRD rulebook content, third-party artwork without redistribution rights, private campaign data, credentials, or generated installers. Document new dependencies and their license obligations. Homebrew licensing is separate from application licensing.

## Design principles

The application should be usable offline without accounts, retain user control, keep imports non-destructive, and never silently discard data. Discuss architectural or scope changes before implementation.

Report security concerns privately as described in [SECURITY.md](SECURITY.md).
