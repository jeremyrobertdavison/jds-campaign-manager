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

## Approved Stage 3 sequence
3A Interactive sheet (accepted); 3B equipment and inventory (next); 3C spellcasting; 3D feats/features/abilities; 3E portraits/tokens; 3F Foundry character/NPC integration. Stage 4 final acceptance and release. Preserve portable independent content snapshots, existing provenance, manual overrides and immutable revision history. Scope each implementation to its milestone.
