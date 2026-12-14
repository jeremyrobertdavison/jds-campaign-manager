# Creature Creator — Stage 3A: Ability Library Acceptance

## Validated baseline

- Branch: `development/v0.5.0-ability-library`
- Tested code commit: `c7c88549189bcb24a2fcff4827f8431251cb1b6b`
- Date: 2026-12-14
- Maintainer-reported manual acceptance: 11/11 passed.
- GitHub Actions push workflow: [49372873763](https://github.com/jeremyrobertdavison/jds-campaign-manager/actions/runs/49372873763), completed successfully.

| Manual check | Result |
| --- | --- |
| Ability Library visible | PASS |
| Search for Aboleth | PASS |
| Locate Tentacle | PASS |
| Drag Tentacle into Assigned components | PASS |
| Clickable attack and damage rolls | PASS |
| Add button transfers ability | PASS |
| Rename transferred ability | PASS |
| Original ability unchanged | PASS |
| Save creature | PASS |
| Close and reopen; Tentacle persists | PASS |
| Activation and source filters | PASS |

## Scope and outstanding gates

Stage 3A is accepted for the tested library workflow. This is not full Stage 3 or v0.5.0 release acceptance. The initial extraction conservatively models recognizable explicit mechanics while preserving source descriptions and manual-review status. It does not establish complete mechanical extraction of every SRD ability, or runtime Foundry compatibility.

Remaining: full mechanical component/activity editor, custom ability creation, reusable custom templates, direct Bestiary stat-block transfer workflow, sequence dependency handling, and additional category/mechanical regression and manual checks. CR estimation, artwork and native Foundry Actor/Activity conversion remain later stages. No changes to main or release publication are authorized by this acceptance report.
