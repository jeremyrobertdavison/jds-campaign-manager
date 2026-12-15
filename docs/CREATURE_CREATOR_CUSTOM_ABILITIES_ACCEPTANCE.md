# Creature Creator — Stage 3C: Custom Abilities and Bestiary Transfers Acceptance

## Validated baseline

- Branch: `development/v0.5.0-ability-library`
- Tested code commit: `200b2b260dc2abd8968806943bc773b732ce6e53`
- Date: 2026-12-14
- Maintainer-reported manual acceptance: 27/27 passed.
- GitHub Actions push workflow: [49413250291](https://github.com/jeremyrobertdavison/jds-campaign-manager/actions/runs/49413250291), completed successfully.
- Combined Stage 3A, 3B and 3C manual acceptance: 62/62 across their respective tested baselines.

## Custom ability creation (6/6)

| Manual check | Result |
| --- | --- |
| Create an ability on a completely blank creature | PASS |
| Configure a custom attack and damage formula | PASS |
| Create a passive trait from scratch | PASS |
| Create a custom saving throw ability | PASS |
| Cancel does not assign an ability | PASS |
| Custom abilities persist after saving and reopening | PASS |

## Reusable templates (11/11)

| Manual check | Result |
| --- | --- |
| Save a custom ability to the Ability Library | PASS |
| Locate it using the Custom templates filter | PASS |
| Reuse the template on a different creature | PASS |
| Edit the library template independently | PASS |
| Existing creatures remain unchanged | PASS |
| Duplicate an assigned ability | PASS |
| Duplicate a library template | PASS |
| Move a template to Trash | PASS |
| Previously assigned copies remain functional | PASS |
| Restart JDCM; custom templates persist | PASS |
| Templates do not appear as creatures in the Bestiary | PASS |

## Bestiary and dependencies (7/7)

| Manual check | Result |
| --- | --- |
| Open Aboleth in the Bestiary | PASS |
| Expand Transfer abilities to Creature Creator | PASS |
| Transfer Tentacle using Add | PASS |
| Transferred attack and damage rolls work | PASS |
| Create structured multiattack referencing two assigned abilities | PASS |
| Save multiattack as a library template | PASS |
| Transfer template to a new creature and verify dependencies and references | PASS |

## Portability (3/3)

| Manual check | Result |
| --- | --- |
| Templates are included in Content Manager | PASS |
| Export and import a template using a content package | PASS |
| Templates survive backup and restoration | PASS |

## Scope and outstanding gates

Stage 3C is accepted for the tested workflows. Custom templates use explicitly marked creature content records, with independent component identities, existing revision storage, and tested package and backup round trips. No new dependency or SQLite schema migration was introduced by this stage. Direct Bestiary transfer via Add opens a new draft; cross-page drag-and-drop and targeting existing unsaved drafts are not certified by these checks. Full extraction of all SRD mechanics, automated sequence execution, and native Foundry Actor/Activity runtime compatibility remain unverified. This is not full v0.5.0 release acceptance.

Stage 4 (CR estimation with DM override) is the next planned development milestone, followed by creature artwork and native Foundry Actor export. No merge or release is implied by this report.
