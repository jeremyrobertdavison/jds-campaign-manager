# Creature Creator — Stage 3B: Mechanical Ability Editor Acceptance

## Validated baseline

- Branch: `development/v0.5.0-ability-library`
- Tested code commit: `150f948719828850f6f3f2179e29da00cfa9ac71`
- Date: 2026-12-14
- Maintainer-reported manual acceptance: 24/24 passed.
- GitHub Actions push workflow: [49375623361](https://github.com/jeremyrobertdavison/jds-campaign-manager/actions/runs/49375623361), completed successfully.
- Combined Stage 3A and 3B manual acceptance: 35/35 passed across the respective tested baselines.

| Manual check | Result |
| --- | --- |
| Open mechanical ability editor | PASS |
| Change ability name and description | PASS |
| Change activation type | PASS |
| Change attack bonus to +12 | PASS |
| Change damage formula to 3d8 + 4 | PASS |
| Change damage type to Fire | PASS |
| Add second damage type and formula | PASS |
| Change attack reach | PASS |
| Add saving throw activity and configure DC | PASS |
| Configure limited uses and recovery | PASS |
| Configure Recharge 5–6 | PASS |
| Add healing activity | PASS |
| Configure temporary hit points | PASS |
| Add utility activity | PASS |
| Create multiattack sequence referencing assigned ability | PASS |
| Preview reflects mechanical changes | PASS |
| Modified attack rolls clickable | PASS |
| Modified damage rolls clickable | PASS |
| Invalid dice formulas cannot be applied | PASS |
| Invalid range values cannot be applied | PASS |
| Passive abilities consume zero actions | PASS |
| Cancel discards unapplied changes | PASS |
| Original library ability unchanged | PASS |
| Save, close and reopen; modifications persist | PASS |

## Scope and outstanding gates

Stage 3B is accepted for the tested mechanical editor workflow. Changes are applied to a creature draft and persisted by saving the creature. Source provenance is retained; copied descriptive text may still require reconciliation with edited mechanics. These checks do not certify every SRD ability, every possible activity combination, or native Foundry runtime behavior.

Stage 3C remains next: custom ability creation, reusable custom templates, direct Bestiary stat-block transfers and safe sequence dependency handling across creatures. CR estimation, artwork and native Foundry Actor/Activity conversion remain later milestones. No database migration or new dependency was introduced in Stage 3B. No release or merge into main is implied by this report.
