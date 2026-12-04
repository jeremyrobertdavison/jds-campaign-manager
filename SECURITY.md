# Security policy

JDCM is an early development preview. No stable release is currently available; security fixes are expected on the latest development line rather than historical preview versions.

## Reporting a vulnerability

Use the [repository Security advisories page](https://github.com/jeremyrobertdavison/jds-campaign-manager/security/advisories) and its private vulnerability reporting option if enabled. The maintainer should enable private vulnerability reporting before public release. If the option is unavailable, open a public issue asking for a private reporting channel without describing the vulnerability or including sensitive material.

Include the application version, operating system, impact and safe reproduction steps. Do not post secrets, campaign databases, personal data or exploit payloads publicly. No response-time SLA is promised.

## Data handling

The desktop application requires no account. Campaign data belongs to the local OS user. Do not interpret DM-only visibility as encryption or access control between people sharing that OS account. Future imports and integrations must treat external data as untrusted and avoid executing embedded code.

## Release safeguards

Validate changes through automated regression tests and manual acceptance checks. Treat database migration, backup and restore failures as release blockers. Review new dependencies and distribution notices. Publish checksums and state the installer signing status honestly. The initial preview does not implement a complete backup/restore workflow.
