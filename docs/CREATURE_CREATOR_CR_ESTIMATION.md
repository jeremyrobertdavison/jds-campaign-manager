# Creature Creator — Stage 4: Challenge Rating Analysis

Open Creature Creator. The advisory analysis panel updates across editor tabs as draft statistics and abilities change. Recommended and assigned CR are separate. Apply Recommended CR changes only the assigned CR; save the creature to persist it. Explicit XP and proficiency overrides remain intact. The existing manual CR field remains available.

## Methodology

JDCM uses a three-round expected-resource model, not an official D&D 2024 CR formula. It chooses actions greedily by damage plus half healing per action cost, includes configurable bonus/reaction/legendary/lair opportunities, accounts for limited uses and expected recharge, and expands structured sequences while consuming referenced resources. Damage is before hit/save probabilities; attack bonuses and save DCs adjust the offensive reference separately. Activities on a component are assumed cumulative.

Effective HP adds modeled self-healing and non-stacking temporary HP, then applies an equal-weight damage-type defense multiplier capped at 2. Conditions, control, summons, spellcasting, conditional traits and unmodeled prose are not fully priced.

Benchmarks are cached from bundled SRD 5.2.1 published CR and recognizable creature mechanics. Medians by CR are smoothed to a nondecreasing HP/DPR envelope; missing bins use interpolation, extrapolation or fallback heuristics. Offensive samples with obviously incomplete active abilities are excluded. Sample counts are visible. This is reference-based estimation, not a validated predictor of published CR. Sparse/high-CR samples can produce large deviations. AC and weighted attack/DC differences adjust the nearest benchmark by one ladder step per two points; combined CR is the nearest legal numeric rating to the average of offensive and defensive estimates. No recommendation is produced if either side is unavailable.

## Assumptions and persistence

Defaults: legendary budget 3 per round, reaction probability 50%, area targets 1, lair actions excluded. Controls are validated optional mechanical fields on the creature record and use existing revision/backup/package storage. No database migration or dependency is needed. CR analysis prepares a temporary copy of recognizable SRD mechanics without altering source abilities. Manual-review warnings remain visible.

## Verification

Run npm run test:all. The new crEstimator.test.ts suite covers scheduling, sequence dependencies, recharge/limited uses, non-stacking temporary HP, defenses, missing data, overrides, validation and representative SRD reference records. Manual Electron acceptance is still required. Quantitative prediction accuracy against held-out SRD creatures is not established. Stage 5 artwork and Stage 6 Foundry integration remain separate milestones.
