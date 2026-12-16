# Creature Creator — Stage 6 Foundry Export Acceptance

## Validated baseline

- Date: 2026-12-16
- Branch: `development/v0.5.0-ability-library`
- Code checkpoint: `192ad35edc93a1ba0a15b9b9de97d48d416e08f6`
- Maintainer-reported manual acceptance: 43/43 passed.
- Cumulative Stage 3A–6 manual checks: 175/175 across their respective tested checkpoints.
- CI: [49766424799](https://github.com/jeremyrobertdavison/jds-campaign-manager/actions/runs/49766424799) was in progress at verification. Automated acceptance remains pending until success is confirmed.

## JDCM export interface (10/10)

| Check | Maintainer result |
| --- | --- |
| Export to Foundry VTT visible | PASS |
| Unsaved creatures cannot be exported | PASS |
| Export dialog opens after saving | PASS |
| All three profiles selectable | PASS |
| Portrait and token inclusion options work | PASS |
| Provenance can be disabled | PASS |
| Embedded Item and Activity counts appear | PASS |
| Compatibility warnings displayed | PASS |
| Creature ZIP exported | PASS |
| Cancel does not modify creature | PASS |

## Export archive (6/6)

| Check | Maintainer result |
| --- | --- |
| actor.json included | PASS |
| Selected portrait and token files included | PASS |
| README contains import instructions | PASS |
| Artwork attribution preserved | PASS |
| Overwrite refused | PASS |
| Export without artwork succeeds | PASS |

## Foundry V14 — Native Actor (10/10)

| Check | Maintainer result |
| --- | --- |
| NPC Actor imports successfully | PASS |
| Name and type | PASS |
| AC and HP | PASS |
| Ability scores | PASS |
| Challenge rating | PASS |
| Movement and senses | PASS |
| Damage resistances and immunities | PASS |
| Portrait appears | PASS |
| Prototype token appears | PASS |
| Token dimensions and scaling | PASS |

## Foundry V14 — Native Activities (14/14)

| Check | Maintainer result |
| --- | --- |
| Individual embedded Items | PASS |
| Functional attack rolls | PASS |
| Attack bonuses match | PASS |
| Damage formulas and types match | PASS |
| Multiple damage parts function | PASS |
| Saving throw DC correct | PASS |
| Healing functions | PASS |
| Temporary HP functions | PASS |
| Bonus action and reaction activation retained | PASS |
| Legendary costs retained | PASS |
| Limited uses function | PASS |
| Recharge functions | PASS |
| Passive traits remain passive | PASS |
| Multiattack descriptions identify referenced abilities | PASS |

## Additional compatibility (3/3)

| Check | Maintainer result |
| --- | --- |
| Foundry V12 / D&D5e 4.4.4 NPC import and functional Activities | PASS |
| Foundry V13 / D&D5e 5.2.4 NPC import and functional Activities | PASS |
| Existing standalone Item exports remain functional | PASS |

## Scope and release gates

These results are maintainer-reported runtime acceptance for the tested workflows and target profiles, not universal compatibility certification. Multiattack execution, conditional effects, custom skill/save bonuses, complex targeting and combined resource mechanics remain subject to the documented manual limitations. See CREATURE_CREATOR_FOUNDRY_EXPORT.md.

The previous ZIP inspection regression failure was corrected in 192ad35; no backup path restrictions were relaxed. Verify successful full CI, complete release-wide regression testing, security and licensing review, README and changelog updates, MSI compilation and clean installation/upgrade verification before merging or publishing v0.5.0. No merge or release is implied by this checkpoint.
