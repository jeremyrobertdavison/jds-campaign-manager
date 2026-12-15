# Creature Creator — Stage 4: Challenge Rating Estimation Acceptance

## Validated baseline

- Branch: `development/v0.5.0-ability-library`
- Tested code commit: `a32f67a996c4fd9176b380b367299777bc24f362`
- Date: 2026-12-14
- Maintainer-reported manual acceptance: 32/32 passed.
- Cumulative Stage 3A, 3B, 3C and 4 manual acceptance: 94/94 across their respective tested baselines.
- GitHub Actions: [49432582453](https://github.com/jeremyrobertdavison/jds-campaign-manager/actions/runs/49432582453) was in progress when checked; automated acceptance remains pending until a successful result is confirmed.

## Interface and live calculations (9/9)

| Manual check | Result |
| --- | --- |
| Challenge Rating Analysis is visible | PASS |
| Blank creature does not receive a complete CR recommendation | PASS |
| AC and HP produce defensive CR | PASS |
| Increasing HP affects defensive CR | PASS |
| Increasing AC affects defensive analysis | PASS |
| Structured attack produces offensive CR | PASS |
| Increasing damage increases modeled DPR | PASS |
| Combined recommended CR displayed | PASS |
| Calculation breakdown accessible | PASS |

## Combat mechanics (13/13)

| Manual check | Result |
| --- | --- |
| Alternative standard actions are not all used each turn | PASS |
| Structured multiattack combined damage calculated | PASS |
| Damaging bonus action increases DPR | PASS |
| Reaction probability affects damaging reactions | PASS |
| Legendary action budget adjustable | PASS |
| Recharge expected usage appears in breakdown | PASS |
| Limited-use ability usage restricted | PASS |
| Area target count adjustable | PASS |
| Lair action inclusion toggle works | PASS |
| Healing affects effective HP | PASS |
| Temporary HP does not stack across uses | PASS |
| Resistance affects effective HP | PASS |
| Unmodeled abilities generate warnings | PASS |

## DM override and persistence (6/6)

| Manual check | Result |
| --- | --- |
| Recommendation does not overwrite assigned CR | PASS |
| Apply Recommended CR changes assigned CR | PASS |
| Derived XP and proficiency update | PASS |
| Manually assigned CR remains assigned | PASS |
| Explicit XP and proficiency overrides retained | PASS |
| Combat assumptions persist after save and reopen | PASS |

## SRD reference comparisons (4/4)

| Manual check | Result |
| --- | --- |
| Aboleth clone estimator operates without crashing | PASS |
| Adult Red Dragon clone estimator operates without crashing | PASS |
| Published CR is not automatically overwritten | PASS |
| Incomplete mechanics and sparse benchmark warnings displayed where applicable | PASS |

## Scope and outstanding gates

Stage 4 manual acceptance is complete for the reported workflows. Automated CI remains a separate gate. These checks verify functional behavior, not the accuracy of CR predictions against published SRD CRs or actual encounters. Estimation is advisory and uses a documented heuristic; incomplete mechanics, conditional effects, and sparse reference samples remain limitations. See CREATURE_CREATOR_CR_ESTIMATION.md.

Stage 5 creature artwork and Stage 6 native Foundry Actor/Activity export and runtime verification remain pending. No merge or release is implied by this report.
