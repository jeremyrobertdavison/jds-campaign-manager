# Creature Creator — Stage 2 (v0.5.0)

Open **DM Workshop → Creature Creator**. The editor and live stat block are side by side when space permits; on smaller windows they stack vertically. The workshop works independently of the active campaign and supports both themes.

## Workflow

- **New Creature** starts a blank mechanical record. Unknown statistics remain blank, rather than assigning invented defaults.
- **Open Creature** lists active homebrew and package creatures, including older descriptive drafts. A legacy record is prepared into components in memory; saving is required to persist that conversion.
- **Clone / Reskin** lists SRD, homebrew and package creatures. The copied record has independent components and activities. Source SRD records cannot be edited. Existing multiattack references are remapped on graph cloning.
- **Save Creature** saves the current record or creates a new one. Existing revision identity is passed to the storage service, which rejects stale edits. **Save as New** gives a saved creature and its components independent identities, adding a Copy suffix. Neither operation replaces the source.
- **Statistics, Defenses, Movement, Senses, Components and Lore** expose the current creature fields. CR is assigned manually; PB and XP derive from assigned CR unless overridden. CR 0 XP must be assigned explicitly. No automatic encounter balancing or CR estimator is included.
- Components can be reordered, removed, renamed and given new descriptions. A component referenced by a structured sequence cannot be removed until the dependent sequence is removed. Renaming or flavor editing does not modify structured activities. Manual source text may contain mechanics, so edits to that text require review.
- The preview derives statistics and component text from the current draft and uses the shared dice renderer. Source notes are retained separately. SRD attribution is preserved when saving a reskin, even if the source description is rewritten.

## Unsaved changes

Switching application pages (including search-result navigation), starting a new creature, opening or cloning a creature prompts to save, discard or cancel when changes are unsaved. Cancel keeps the draft. A failed save leaves the draft and confirmation open. If a replacement picker is cancelled after choosing discard, the previous draft is still available until a replacement is selected. Save is disabled during a conflicting backup operation.

The guard covers application navigation, not closing the Electron window or terminating the application. Save before closing; there is no crash recovery or draft autosave in this stage.

## Validation and remaining scope

Run `npm run test:all` and `node scripts/Verify-JDCM-SRD.cjs`. The new `creatureWorkspace.test.ts` suite tests draft independence, legacy preparation, source attribution, validation, component ordering/dependencies, dice link generation, and real SQLite revision/copy behavior. Manual Electron acceptance is required for the GUI and navigation. No SQLite migration, new dependencies or catalog edits are required.

Stage 3 introduces reusable library drag-and-drop and full mechanical activity editing. Stage 4 adds CR estimation, Stage 5 artwork, Stage 6 native Foundry Actor items/activities and runtime roll testing. Manual source abilities must not be treated as fully automated Foundry features until mechanically reviewed.
