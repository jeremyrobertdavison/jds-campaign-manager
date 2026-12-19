# Creature Creator — Stage 1 (v0.5.0)

The creature workshop will use one versioned mechanical definition for stat-block presentation, dice rolling, CR analysis and native Foundry activities. This stage establishes the data contract; it is not the full workshop or an Actor exporter.

## Record format

The existing `ContentInput` creature record retains its `mechanics.fields` map for basic statistics. Optional `mechanics.creatureDesign` is a version-1 component graph stored in the existing immutable revision envelope. No SQLite schema migration is required. Legacy records are unchanged until the user explicitly prepares a creature copy or converts ability fields. Older applications do not understand the new payload and should not open/edit/restore records containing it.

Each component has a UUID, name, activation type, cost, description, review state, optional usage and recharge details, optional source provenance, and an ordered set of activities. An activity has its own UUID. Activity types are attack, saving throw, damage, healing, utility, and a sequence referring to other local component IDs. Attack bonuses and save DCs are explicit; damage parts carry a damage type and a fixed amount or a validated dice formula. Passive and regional effects cost zero actions. Section notes retain source rules that are not independent abilities (e.g. legendary action budgets). Spell embedding, conditional effects, resource synchronization, complex targeting and automation mapping are later implementation work, not implied by this data contract.

Component copying allocates fresh identities. Full-graph cloning remaps sequence references; isolated sequence copies are rejected until their dependencies can be copied or remapped explicitly. Invalid numbers, formulas, duplicate IDs, dangling sequence references and mixed legacy/new ability representations are rejected. Component updates participate in existing record revision, backup, selective content package, and restoration services. The basic editor preserves the component graph and excludes legacy ability text fields when a graph is present.

## Preparation and review

From Bestiary, choose an SRD creature and select **Prepare creature copy**. It groups named source paragraphs by section and attaches continuation paragraphs and spell list facts to the appropriate component. Section-level rules remain separate. Source text and SRD attribution are retained in the copied record, and source identity and attribution accompany each extracted component. Preparation is non-destructive. Existing homebrew with mechanical fields can use **Prepare creature components**; legacy prose is segmented by paragraph and requires human review. Neither operation automatically claims that prose has been converted into working native activities. The resulting components are marked `manual` until their mechanics are modeled and checked. The existing reference renderer exposes generated text via the shared dice-link component. Review status must inform export validation in Stage 6.

The new basic statistic fields include subtype, proficiency/XP overrides, passive Perception and condition immunities. Standard proficiency and XP derive from the assigned CR (CR 0 XP is left unspecified because 0 or 10 may apply). The XP table is a standard default; source-specific exceptions and lair adjustments require overrides. Ability modifiers derive from known ability scores; unspecified values remain unspecified. This is not a CR estimator.

## Acceptance gates for later stages

- Drag existing abilities into a creature, independently edit, reorder, and save reusable copies. Provide keyboard alternatives.
- Generated stat blocks, dice results, CR calculations and Foundry export must share the component definition.
- Each actual ability must become an independent native Foundry Actor embedded Item/feature with appropriate functional roll activities. Preserve passive activation, usage, recharge and action economy; do not silently export text-only substitutes for active mechanics.
- Complex conditional automation and sequences must be clearly identified and tested. Test actual Foundry runtime combat, not only JSON serialization. No mandatory Foundry modules.
- Artwork, dedicated component/action editors, CR estimation, Actor import/export and complete SRD mechanical extraction are not included in this stage.

## Validation

Run `npm run test:all`. `creatureDesign.test.ts` adds 12 tests for activity shape validation, source preservation, graph cloning, dice links, derived statistics, legacy conversion, revision persistence, backup and package round-trips. All 330 SRD creature records can be prepared; this does not certify that every ability has been interpreted or fully automated.
