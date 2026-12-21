# JDCM v0.6.0 — Character and NPC Manager

## Baseline and scope
Owner approved continuing into v0.6.0 on December 19, 2026. Start from validated v0.5.0 development source at 0a3184c305be1d07558536fdd361cdf84714751d (RC3 application source 09b8f5b293b6c3be5b81c231fdc8c89ede7771f0). Keep the v0.5.0 candidate and its release branch unchanged by feature work. Public MSI publication is a separate decision subject to applicable licensing obligations.

## Proposed implementation sequence
1. Character/NPC domain model and persistence: inspect existing campaign/content models; support stable IDs, campaign associations, player character versus NPC, identity, ancestry/species, class and level, ability scores, HP, AC, movement, notes and provenance. Reuse existing revision and archive infrastructure; migrate only if necessary.
2. Character/NPC management UI: searchable campaign roster, creation, editing, independent duplication, portraits, lifecycle controls, and detail views. Retain manual control of derived statistics and do not fabricate missing rules.
3. Mechanical integration: reference existing SRD spells, items, feats and creature abilities where appropriate; preserve homebrew and independent edits. Inventory and advancement scope to be refined against actual models; no full rules automation assumed.
4. Portability and validation: preserve character data in supported backups and campaign exports, verify migration/restore and regression behavior, and document limitations. Foundry export/import scope to be agreed after model review; do not promise unsupported automation.

## Completion criteria
Character/NPC records can be created, edited, saved, reopened and independently duplicated without data loss; associations and supported backup/restore behavior are correct; existing campaign and creature functionality remains intact; targeted automated and manual checks pass. Feature-specific design is provisional pending implementation review. No code, dependency, schema or packaging changes in this planning commit.

Deferred: combat encounter builder (v0.7.0), session planner/notes (v0.8.0), timeline expansion (v0.9.0), stability and integration (v1.0.0). Do not broaden the milestone without a specific reason.

## Stage 1 and Stage 2 acceptance (2026-12-20)
- Foundation and character archive integration: CI 50703434297 passed (226 Vitest + 9 SQLite + 9 storage = 244).
- Stage 2 roster implementation: commit bd6d02dfbf3c048551dd4de8b42f5518afc58ed7, CI 50704327210 successful. Owner reported all eight manual checks passed:
  1. Open existing campaign and select Characters.
  2. Create character with ability scores and combat statistics.
  3. Save, reopen and edit.
  4. Duplicate and independently edit.
  5. Archive, trash and restore.
  6. Create NPC and verify separate roster.
  7. Switch campaigns and verify isolation.
  8. Restart and verify persistence.
Stage 2 core roster accepted. Portrait/token support, revision-conflict resolution and permanent deletion remain unimplemented; do not imply tested. Next Stage 3: mechanical/compendium integration (structured spell, item and feat associations and safe snapshot portability); design to be agreed before expanding character mechanics. Preserve existing RC3 and main. No new application code in this acceptance commit.

## Stage 3A — Interactive character sheet acceptance (2026-12-20)
Implementation commit 9f7fcfef7535ea45c34837df1f009ecd786618b4; CI 50705270180 completed successfully. Owner reported 18/18 manual acceptance checks passed:
1. Existing characters open without losing entered data.
2. Level 5 PC proficiency +3.
3. Level 9 PC proficiency +4.
4. Ability modifiers match scores.
5. Saving throw proficiency calculations.
6. Skill proficiency calculations.
7. Expertise doubles proficiency.
8. Half proficiency rounds down.
9. Initiative and Passive Perception calculations.
10. Manual overrides take precedence.
11. Clearing overrides restores automatic calculations.
12. Ability checks, saving throws, skills and Initiative roll correctly.
13. Rolls appear in existing dice history.
14. Unknown bonuses cannot be rolled.
15. NPC proficiency can be entered manually.
16. Character duplication preserves independent mechanical settings.
17. Mechanical settings persist after restarting.
18. Cancel discards unsaved edits.
Stage 3A accepted. Legacy character-v1 revisions are preserved; character-v2 includes optional sheet settings. No new dependencies or database migration. Class/species proficiency assignment and situational modifiers/advantage/disadvantage are not automated. No new application code or RC3 changes in this acceptance checkpoint.

## Approved Stage 3 sequence (revised 2026-12-20)
Owner requested guided character creation, guided level advancement, and a subsequent opt-in homebrew mode before Foundry integration. This supersedes the earlier Stage 3 sequence; accepted stages and the immediate Stage 3B milestone are unchanged.

| Stage | Scope | Status |
| --- | --- | --- |
| 3A | Interactive sheet and derived statistics | Accepted |
| 3B | Equipment and inventory | Accepted |
| 3C | Spellcasting | Accepted |
| 3D | Feats, features and abilities | Next |
| 3E | Portraits and tokens | Planned |
| 3F | Guided Character Creator, SRD only | Planned |
| 3G | Guided Level Up Wizard, SRD only | Planned |
| 3H | Optional homebrew creation and advancement | Planned |
| 3I | Foundry character/NPC integration | Planned |
| 4 | Final acceptance and release | Planned |

Preserve portable independent content snapshots, existing provenance, manual overrides and immutable revision history. Scope each implementation to its milestone. Stage 3B–3E designs must support structured grants, quantities, choice provenance, level requirements and reusable validation needed by the later wizards without implementing the wizards prematurely.

### Stage 3F — Guided Character Creator
Use the bundled SRD 5.2.1 (D&D 2024) as the sole default option catalog. The guided workflow follows the owner's requested order:
1. Generate base ability scores: roll 4d6 drop lowest six times, 27-point buy with SRD costs, standard array, or DM-approved manual base array. Keep base scores and subsequent adjustments separate. Distinguish manual scores from SRD-generated scores; manual entry is not permission to select non-SRD content.
2. Select class and applicable starting choices (including proficiencies, feature choices, spell choices, weapon mastery/fighting styles or other options when granted). Use class-aware score allocation recommendations and allow revisiting prior steps.
3. Select species and applicable traits/choices. Do not apply legacy species ability-score bonuses to the 2024 rules profile.
4. Select background and apply its allowed ability-score increases, origin feat, proficiencies and equipment; resolve duplicate or overlapping proficiencies according to the applicable SRD rule. Resolve language choices from their actual granting rule. Apply class, species and background grants only once.
5. Select alignment and personal details (name, player, physical description, personality and history); include a final choice review.
6. Select portrait/token artwork, with the option to finish without an image.
Show any still-required selections, equipment package/coin alternatives, eligible spells and feats, and calculated starting statistics before final creation. Allow navigation back/forward without duplicating grants, and invalidate or flag dependent choices when earlier selections change. Cancel leaves persistent data unchanged. Finish creates a single campaign-scoped character with complete portable structured selections and provenance; retain manual creation for existing characters and NPCs.

### Stage 3G — Level Up Wizard
Reuse the same rules engine, structured SRD option catalog, eligibility checks and grant logic. Guide the player from their current level to the next level, through level 20, and support higher starting levels by sequentially applying the same progression. Include existing-class advancement and SRD multiclassing with eligibility checks; distinguish total level from per-class levels, first-class grants from multiclass grants, and class-based spell preparation from combined slot progression. Offer rolled or fixed HP increase, hit dice, class/subclass features, ability score/feat choices, proficiency changes, spells, resource progression and other level-dependent selections when applicable. Support XP threshold tracking and DM-authorized milestone advancement without inventing prerequisites or silently granting options. Show a before/after change summary, recalculate dependent statistics (including Constitution changes and maximum HP), preserve unrelated inventory/notes/artwork and explicit overrides, and commit atomically as a new revision using the expected head. Cancel leaves the existing character unchanged. Never apply a level grant twice. Existing manually created characters require explicit mapping/confirmation of their prior advancement state; do not reconstruct it by guessing.

### Stage 3H — Optional homebrew
After SRD-only creation and advancement are validated, add an unchecked-by-default "Allow homebrew options" checkbox at character creation and a deliberate way to opt in for existing characters/advancement. Default eligible options remain restricted to verified SRD 5.2.1 entries; no automatic inclusion of local homebrew. Enabled mode adds compatible locally authored/imported content, clearly labeled with source/provenance; it does not automatically waive prerequisites or authorize inclusion of non-SRD copyrighted commercial material. Store mode and source references/portable snapshots; enforce selection eligibility in the domain/storage layer, not just UI filtering. Disabling mode must not silently remove existing homebrew selections; surface conflicts and require explicit resolution before proceeding. Homebrew class/species/background/feat/spell/item options need structured grants and choice rules to participate in automatic advancement; unsupported mechanics must be explicitly identified for DM handling.

### Shared rules and acceptance requirements
- Use a versioned, deterministic, data-driven rules/choice engine for creation, advancement and validation; distinguish descriptive SRD text from executable rules. Audit actual SRD option coverage by class, subclass, species, background, feat, spell and level; expose every applicable SRD choice, not just a sample. Missing/unsupported data must block an affected required automatic selection or be clearly reported for explicit handling; do not label incomplete coverage complete.
- Strict SRD mode validates selections and prerequisites against the bundled SRD catalog at the authoritative save boundary. Preserve CC BY 4.0 attribution and distinguish original source from user modifications.
- Track source IDs, selection/grant IDs, per-class levels, ability-score generation and adjustments, advancement history, proficiencies, resource grants, and independent item/spell/feature snapshots where needed for portability; keep derived values separate from manual overrides.
- Tests: all three SRD score-generation methods plus manual array, background bonuses, starting choices for every bundled class/species/background, conditional selections, invalid choice rejection, change/back/cancel behavior, no duplicate grants, level progression and multiclass rules, homebrew default-off and opt-in isolation, revision/backup/restore/copy compatibility, and Foundry export of the resulting supported mechanics.
- Foundry integration follows all three wizard stages; preserve native supported mechanics and explicitly report unsupported automation.

Reference: https://www.dndbeyond.com/srd (SRD 5.2.1, Character Creation, Level Advancement, Multiclassing, Classes and Character Origins). These are planned requirements, not implemented functionality. No application code, dependencies, database schema, main, or RC3 changes in this roadmap revision.

## Stage 3B — Equipment and inventory acceptance (2026-12-21)
Implementation commit a6a460bcddc7be0802dae5978353954e384d1cf9; corrected unused TypeScript helper in 7c691fc573fd828600acc23fceaf624097a50195. CI 50876210649 succeeded. Owner confirmed local automated suite passed and all 19 manual acceptance checks passed:
1. Existing characters retain previously saved information.
2. Open and search SRD item library.
3. Drag Longsword into inventory.
4. Add item using Add button.
5. Transfer existing homebrew item.
6. Create custom inventory item.
7. Independently edit assigned item without altering source.
8. Quantity changes update carried weight.
9. Currency and coin weight.
10. Creature size and carrying capacity.
11. Equipped armor and shield calculate standard AC after clearing manual override.
12. Manual AC override takes precedence.
13. Equipped weapon ability and proficiency configuration.
14. Weapon attack and damage rolls.
15. Attunement count.
16. Remove item and update inventory.
17. Independent inventory editing after duplication.
18. Inventory persists after restart.
19. Cancel discards unsaved inventory edits.
Stage 3B accepted. Inventory snapshots retain source and grant identities; character-v3 supports inventory while preserving earlier revisions. Weapon mastery, alternate damage modes, special item powers and special unarmored defense remain manual; attunement limit is advisory. No new dependencies or database schema migration. Next Stage 3C: portable spell snapshots, spellcasting profiles, spell attack/DC calculation, resource tracking and explicit casting actions. Automatic class-specific eligibility, spell progression and multiclass slot grants belong to the later rules-engine/wizard milestones; no claim of full spell automation. No application code changes in this acceptance checkpoint.

## Stage 3C — Spellcasting acceptance (2026-12-21)
Implementation commit b1a994bd3ecf1f4a45f85c597ff2186311ba1eaf; CI 50882949014 succeeded. Owner reported 28/28 manual checks passed:
1. Existing character data retained.
2. Create casting profile and select casting ability.
3. Spell attack and save DC calculations.
4. Independent second casting profile.
5. Manual casting overrides.
6. SRD spell library search and filtering.
7. Drag SRD spell into assigned list.
8. Add button spell assignment.
9. Homebrew transfer and custom creation.
10. Independent spell editing without source changes.
11. Configure normal and Pact Magic slots.
12. Save and open sheet.
13. Cantrip casting without slot expenditure.
14. Prepared spell slot expenditure.
15. Higher-level slot selection for upcasting.
16. Pact Magic casting.
17. Ritual casting without slot expenditure.
18. At-will and limited-use casting.
19. Unprepared and exhausted resource restrictions.
20. Concentration tracking.
21. Explicit confirmation before replacing concentration.
22. End concentration manually.
23. Configured attack, damage and healing rolls.
24. Short-rest Pact Magic and eligible limited-use recovery.
25. Long-rest normal slot recovery.
26. Independent resources after duplication.
27. Restart persistence.
28. Cancel discards unsaved configuration.
Stage 3C accepted. Optional character-v4 spellcasting preserves previous revision formats. Multiple profiles, shared normal slots, separate Pact Magic, source/grant snapshots and immutable saved resource changes are implemented. Automatic class eligibility, preparation limits, multiclass progression and slot grants remain wizard milestones. Upcasting selects resources but does not scale effects automatically; component costs, targets, situational effects and save resolution are manual. Rests restore spellcasting resources only. Next Stage 3D: reusable structured feats/features/abilities, source and grant provenance, explicit activation and resource tracking, compatible mechanical rolls and portable independent snapshots. Review existing Creature Creator mechanics for reuse; no automatic class/species/background grants until guided creation. No application code changes in this acceptance checkpoint.
