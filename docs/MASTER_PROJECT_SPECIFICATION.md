# JD's Campaign Manager
## Master Project Specification v1.0

**Create. Prepare. Play. Remember.**

| Document control | Value |
|---|---|
| Specification version | 1.0 |
| Date | December 4, 2026 |
| Project | JD's Campaign Manager (JDCM) |
| Status | Initial requirements baseline; ready for maintainer review and repository adoption |
| Application version | 0.0.0 — design stage; no implementation verified |
| Maintainer | Project founder / repository owner |
| Software license | GNU AGPL v3.0 (AGPL-3.0-only) |
| Target ruleset | Dungeons & Dragons 2024 revision (5.5e) |
| Initial bundled content | SRD 5.2.1, separately licensed CC BY 4.0 |
| Distribution | Public GitHub repository; standalone desktop installers |

## 1. Purpose and scope

JDCM is an open-source, offline-capable desktop application for Dungeon Masters to create, organize, prepare, run and preserve tabletop roleplaying campaigns. It combines campaign knowledge management, a rules compendium, character sheets, a modular creature designer, encounter preparation, session planning and portable content sharing. Its purpose is to reduce duplicated preparation and fragmented information, not to replace a virtual tabletop.

The application must be usable by a person who has no knowledge of programming, networking, containers or databases. Installation and first launch should feel like using an ordinary desktop application: download an installer, install, launch, and start working. The core application must not require an account, subscription, internet connection, developer tools, or a separately configured service. Foundry VTT is optional; a DM who plays exclusively at a physical table receives the complete core experience.

### 1.1 Status and interpretation

This specification consolidates decisions from the core project conversation. The document version is independent of the software version. It establishes a design baseline, not a claim that the application exists or has passed tests.

- **R — Required:** Explicitly requested by the founder or directly necessary to fulfill an approved requirement. Target the initial stable release unless the requirement has a separately stated delivery gate.
- **D — Design decision:** Technical selection made under the founder's delegated authority, or a concrete implementation safeguard needed to meet a requirement. Treat as an engineering baseline; revise through documented architecture decisions if testing warrants it.
- **P — Proposed:** Earlier assistant recommendation or newly specified enhancement, not individually approved as mandatory. Schedule after review; do not block 1.0 solely on it.
- **F — Future / aspirational:** A desired direction beyond the initial stable release, unless explicitly promoted through change control.

A requirement describes the result; its acceptance criterion is a proposed measurable test of that result. All acceptance criteria in this document are untested. The roadmap is a proposed sequence, not a delivery date or commitment to a particular implementation before feasibility is demonstrated.

### 1.2 Product principles

1. The DM owns and controls campaign data; the application never holds it hostage.
2. Core functionality works offline, without registration or mandatory paid services.
3. Homebrew is a first-class citizen, with editing and sharing as easy as using the bundled rules.
4. Campaign information is interconnected, searchable and reusable.
5. Automation is advisory where judgment is involved; the DM may override recommendations.
6. Imports are additive by default; a newer record must not be silently replaced with an older one.
7. DM-only material must not leak through player-facing exports or optional integrations.
8. Backups, recoverability and safe upgrades are release gates.
9. Source code and portable file formats are documented and open.
10. The application must remain usable during play, including keyboard navigation and low-friction access to notes.

### 1.3 Non-goals for the initial stable release

- Mandatory user accounts, role administration, subscriptions, telemetry or cloud hosting.
- A full virtual tabletop, multiplayer network play or replacement for Foundry.
- A separately deployed database or application server for desktop users.
- Redistribution of proprietary D&D sourcebooks or third-party artwork without permission.
- A mathematically exact guarantee of encounter difficulty or creature CR.
- A full professional-grade world or battle map editor; advanced map creation is aspirational.
- Mandatory AI services, other tabletop rulesets, or a hosted community marketplace.
- Unattended live bidirectional synchronization as a condition for shipping the core desktop app. Optional Foundry automation is in scope; expansion to fully automated sync is gated by a separate feasibility and safety milestone.

## 2. Users and primary workflows

The initial user is a single DM running the application under their existing operating-system account. JDCM is not an account-based service. Visibility markings govern what the DM intentionally shares; they do not protect local files from another person with access to the same OS account.

| Workflow | Expected outcome |
|---|---|
| First launch | Create a campaign, browse installed SRD content, or import previous data immediately. |
| Create homebrew | Build or duplicate a record, edit mechanics and narrative, save to a library, use in campaigns. |
| Prepare a session | Write a plan, link notes, creatures, spells, NPCs and completed encounter designs; export a DM preparation packet. |
| Run a game | Quickly open referenced information, jot down spontaneous notes, and record actual outcomes. |
| Maintain campaign continuity | Review timeline, session history, notes, characters and linked records. |
| Share content | Export selected homebrew and permitted assets as `.jdcpak`; another DM imports it without losing existing data. |
| Move computers | Export a complete `.jdcbak`, install JDCM on another machine and merge the backup. |
| Use Foundry | Import/export individual records, select compatible target versions, and optionally link a campaign to its Foundry world. |

## 3. Functional requirements

Each requirement ID is stable for GitHub issues, test cases and release tracking. Multiple acceptance conditions in a row are all part of the intended behavior. Unless otherwise stated, application features are available without internet access.

### 3.1 Application foundation and campaign workspace

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| APP-001 | R | Standalone desktop application with a simple executable installer. | A clean supported machine without Node.js, Python, Docker or a database server installs and launches the app. |
| APP-002 | R | No JDCM accounts, login, activation or registration. | First launch reaches the workspace without credentials; normal use works offline. |
| APP-003 | R | Persist campaign data locally and separate it from installed binaries. | Restart and application upgrade retain records, relationships and images. |
| APP-004 | D | Manage multiple campaigns, with an active campaign selector and dashboard. | Create two campaigns and switch between them without mixing campaign-specific records. |
| APP-005 | D | Separate reusable global libraries from campaign-specific content. | One library entry may be used in two campaigns without exposing either campaign's private notes. |
| APP-006 | D | Provide global search across names, aliases, tags and supported text fields, scoped to the active campaign and enabled libraries. | Search finds matching records and identifies their type and source. |
| APP-007 | D | Provide settings for appearance, rules, storage, content, integrations, backups and application information. | All essential configuration is accessible without editing a config file. |
| APP-008 | D | Support keyboard navigation, accessible controls, readable contrast and dark/light appearance. | Essential workflows are operable without a mouse; no status relies on color alone. |
| APP-009 | D | User-controlled updates; no mandatory telemetry. | No unsolicited analytics are transmitted; updates do not run without consent. |
| APP-010 | P | Reusable worlds shared by multiple campaigns at different dates. | Two campaigns can refer to the same world while retaining separate session histories. |

### 3.2 Player characters and NPCs

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| CHAR-001 | R | Create, edit, duplicate, search and manage player character sheets. | A DM can build or import a character, reopen the sheet and recover all saved fields. |
| CHAR-002 | R | Represent 2024 character mechanics: level, class/subclass, species, background, ability scores, skills, saves, proficiencies, HP, AC, speed, initiative, conditions and resources. | A fixture character's stored and derived values match independently checked expected results. |
| CHAR-003 | R | Manage inventory, equipment, spells, spell slots, feats, features, portraits and descriptive notes. | Linked content appears in the sheet; equipping or modifying an item updates applicable derived stats. |
| CHAR-004 | D | Support manual adjustments for homebrew and rules exceptions. | A DM can override an automatically derived value, see that it is overridden, and reset it. |
| CHAR-005 | D | Track advancement and preserve important character revisions. | Level changes and prior saved character revisions remain inspectable. |
| NPC-001 | R | Dedicated NPC manager with searchable profiles, statistics and portraits. | Create an NPC with a biography and optional combat stat block; find it via search. |
| NPC-002 | D | Record motivations, allegiances, relationships, locations, status, DM secrets and linked references. | A character note and a session plan can both link to the same NPC. |
| NPC-003 | D | Allow NPCs to reference a reusable creature template while maintaining independent instance values. | Changing an NPC's current HP does not mutate the original bestiary creature. |

Design notes: A character sheet should distinguish base statistics, modifiers, derived values and current state (for example, maximum HP versus current HP). Complete automated enforcement of every published subclass or edge case is not claimed. Core supported SRD mechanics receive fixtures; freeform homebrew must remain expressible even where automation is unavailable.

### 3.3 Compendiums and homebrew

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| LIB-001 | R | Bundle SRD 5.2.1 by default and make it browsable offline. | A fresh installation can search installed content without downloading anything. |
| LIB-002 | R | Manage creatures, spells, feats, equipment and magic items. | Each category supports browsing, filtering, opening, creation, editing and duplication. |
| LIB-003 | D | Include applicable SRD classes, subclasses, species, backgrounds, conditions, features and rules reference. | A source inventory maps every applicable SRD entry to a structured record or reference entry. |
| LIB-004 | D | Keep bundled SRD records protected from casual editing. | Editing an SRD entry produces an editable homebrew copy; original content stays unchanged. |
| LIB-005 | R | Homebrew records support custom names, descriptive text, mechanics and associated artwork. | An original homebrew record persists, is usable in other modules, and exports with provenance. |
| LIB-006 | D | Track source, stable identity, author/attribution, license, revision and tags. | Installed content shows its source; eligible exports preserve attribution and modification information. |
| LIB-007 | D | Filter by relevant category-specific fields (e.g., CR, habitat, creature type, spell level, rarity). | Filter combinations return correct matches, including custom records. |
| LIB-008 | D | Reusable feature/component library with source references and independent editable copies. | A feature can be reused across creatures without mutation of its source. |

Content import should use a repeatable, auditable extraction and normalization pipeline. Maintain a catalog of SRD source sections, stable upstream IDs, source version, verification counts, and known parsing exceptions. Do not label the library complete until it has been checked against the chosen official release. Missing art receives an original or appropriately licensed placeholder, never an unlicensed official illustration.

### 3.4 Creature Creator

The creature designer is a flagship module. It must permit a DM to build original creatures from structured statistics and reusable mechanics while retaining full control over the resulting stat block.

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| CC-001 | R | Independently edit imported component names, descriptions, flavor and mechanics. | Copy a dragon breath feature, rename it Superheated Vapor Exhaust, rewrite its narrative, and retain identical mechanical fields without modifying the source. |
| CC-002 | R | Enter creature HP, AC and all six ability scores; manage other standard stat block fields. | Changes persist and update displayed ability modifiers and applicable derived values. |
| CC-003 | R | Drag and drop weapons and reusable creature features onto the creature workspace. | Add a weapon and a trait/action from the library; remove and reorder them; keyboard equivalent is available. |
| CC-004 | R | Continuously display a recommended CR from current stats and components. | Changing HP, AC, attack damage or a supported mechanical trait updates the estimate or flags insufficient data. |
| CC-005 | R | DM can override the recommended CR. | An assigned CR remains in effect while editing stats; it determines standard XP and proficiency unless separately overridden. |
| CC-006 | D | Support all standard fractional CRs (0, 1/8, 1/4, 1/2) and integers 1–30, with explicit handling for nonstandard custom values. | CRs sort numerically and map to verified XP/proficiency tables; CR 0 supports its appropriate XP variants. |
| CC-007 | D | Save an original creature or clone an existing one; preview a readable 2024-style stat block. | A saved creature appears in the Bestiary and Encounter Builder. |
| CC-008 | D | Structured actions, traits, bonus actions, reactions, legendary actions/resistances, spellcasting, recharge, limited uses, movement, senses and defenses. | Supported mechanics persist, render correctly and can be included in Foundry exports. |
| CC-009 | D | Support freeform/custom abilities and explicit manual mechanical assessment. | Unsupported mechanics are preserved, flagged in analysis, and not silently treated as zero difficulty. |
| CC-010 | P | Adaptive component scaling, target-CR recommendations, creature archetypes and multi-phase boss templates. | DM can select a scaling mode or target and inspect proposed edits without forced changes. |

#### Component semantics

Separate the display name, narrative description and source provenance from structured effects. The component instance may contain action economy, attack formula, damage dice/types, save ability/DC, area shape/size, recharge, uses, targets, conditions and effect duration. Preserve additional original text and allow a custom stat-block description. When custom prose changes mechanics, require the DM to update the corresponding structured fields or mark them unmodeled. Pure narrative reskins must not change the calculated CR. Imported component instances are copies with a source reference, not mutable aliases to the SRD.

#### CR engine design (D)

- A deterministic, versioned heuristic engine calibrated against licensed 2024-era SRD creatures. CR is an estimate, not an official exact formula.
- Evaluate effective survivability (HP, AC, saves, resistance/immunity, recovery and defensive actions) and expected offensive output (attack accuracy, save DCs, damage, action economy, recharge and control). Model scenario assumptions such as target count and a short combat horizon explicitly.
- Record confidence/coverage, assumptions, main drivers and warnings for unusual mechanics. An unknown or unmodeled component must lower confidence; display an estimate range where defensible, or mark the estimate incomplete.
- Keep `recommended_cr` and `assigned_cr` separate. An override persists until the DM resets it. Calculate XP from assigned CR under the selected rules profile, not from the estimate. Derived proficiency and CR estimates must not form an uncontrolled circular dependency; use deterministic bounded evaluation or explicit assigned-proficiency input.
- Build calibration and holdout fixtures across CR bands. Compare estimation error, bias and outliers; do not claim accuracy until measured. Review against actual playtests.
- Regression checks: narrative-only edit leaves estimate unchanged; stronger modeled damage or durability does not lower the estimate in otherwise identical fixtures; unknown effects raise a warning; fractional CR and manual overrides survive save/import/export.

The estimator algorithm, calibration dataset, accuracy thresholds and effect weights require their own design and validation document. No placeholder mathematical formula from earlier interface demonstrations is production logic.

### 3.5 Combat Encounter Builder

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| ENC-001 | R | Search a creature library and drag creatures into a combat deck. | Add multiple creatures, adjust quantities, remove entries and save an encounter; keyboard alternative works. |
| ENC-002 | R | Recommend creatures by habitat/terrain, CR and applicable filters. | Select terrain and CR range; matching SRD and homebrew creatures are suggested. |
| ENC-003 | R | Provide encounter difficulty and balancing metrics based on party composition. | Use character levels or manual party inputs; a known 2024 XP-budget example matches a verified rule fixture. |
| ENC-004 | R | Calculate encounter XP and reward suggestions. | Total creature XP and per-character distribution are correct under the selected rule settings; reward generation is editable. |
| ENC-005 | R | Save encounters as linkable records usable in Campaign Notes and the Session Planner. | Both modules link to the same encounter and display its participants and current or pinned details. |
| ENC-006 | D | Show balancing warnings beyond XP: action economy, large CR disparity, extreme burst damage, unsupported effects. | A deliberately extreme fixture raises an informative, nonblocking warning. |
| ENC-007 | D | Separate reusable encounter design from actual combat instances and outcome records. | Editing an encounter template cannot rewrite a completed session's history. |
| ENC-008 | P | Encounter waves, objectives, environmental hazards, traps, tactics and random encounter generation. | A DM can define waves/objectives and see relevant assumptions and warnings. |
| ENC-009 | P | Lightweight combat tracker for initiative, rounds, HP and conditions. | A live combat state can be tracked without changing base bestiary records. |

Use the verified 2024 encounter budget rules rather than automatically applying the 2014 encounter multipliers. For mixed-level parties, sum applicable per-character XP budgets. Display total XP, difficulty budget, suggested difficulty and additional risks separately. Do not treat the budget as a guarantee of fairness. Treasure suggestions must use licensed rules/data or an explicitly identified JDCM homebrew algorithm, and remain DM-editable.

### 3.6 Timeline and world information

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| TIME-001 | R | Manage in-world timeline events, dates, descriptions and links. | Add, edit, sort and filter events; link an event to a character, note or session. |
| TIME-002 | D | Support fictional calendars with custom year/month/day definitions and eras. | Define a calendar with non-Gregorian month lengths; dates sort chronologically and round-trip in a backup. |
| TIME-003 | D | Distinguish real-world play dates from in-world dates and planned events from confirmed history. | A planned session event is not added to canonical chronology until the DM confirms it. |
| TIME-004 | P | Recurring events, holidays, moon phases, countdowns and reminders. | Advance an in-world date; configured countdowns and repeat events update correctly. |
| WORLD-001 | P | World encyclopedia for locations, nations, cultures, religions, deities and planes. | World entries can be linked from notes, timeline and session plans. |
| WORLD-002 | P | Faction, quest, plot/mystery and clue management. | A faction or quest has participants, status, objectives and private notes, and is linkable. |
| WORLD-003 | P | Merchant, travel and standalone treasure generators. | Generate editable inventories, journeys or rewards without overwriting existing records. |

Custom calendar implementation must define ordering, date validation and calendar changes before finalizing its schema. The example calendar may include multiple moons; astronomy simulation is not a release requirement.

### 3.7 Universal record linking

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| LINK-001 | R | Campaign Notes and Session Planner link to characters, NPCs, creatures, spells, features, feats, items and combat encounters. | Every listed type can be inserted from a searchable record picker and opened from both modules. |
| LINK-002 | D | Stable UUID-based references, not name or mutable file-path references. | Rename a target; existing links still resolve. |
| LINK-003 | D | Preserve and validate references during export, import and migration. | Import a linked record graph; all included targets resolve or are clearly reported as missing. |
| LINK-004 | D | Support live references and pinned revisions/historical snapshots. | Updating a creature changes an upcoming live plan but leaves a pinned completed-session record unchanged. |
| LINK-005 | P | Inline `@` or wiki-style linking, backlinks, reference cards, hover previews and embedded stat blocks. | Search and insert a link without leaving the editor; backlinks show referencing records. |
| LINK-006 | P | Automatically generated relationship graph. | A graph represents explicit data relationships and excludes unconfirmed mind-map hypotheses. |

Implement a shared record registry, relationship service and link picker early; notes and encounter links must not become bespoke disconnected link systems. Deleted or missing records must display a recoverable broken-reference state rather than silently disappearing. Cross-campaign references must respect library scope and export visibility.

### 3.8 Campaign Notes, Quick Notes and Session Planner

These are three distinct workspaces. Campaign Notes is an organized campaign knowledge base; Quick Notes is a low-friction scratchpad; Session Planner prepares specific upcoming games. They may reference each other but must not require the same organizational structure.

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| NOTE-001 | R | Dedicated Campaign Notes module for persistent campaign information. | Create, edit, save, reopen and search campaign notes. |
| NOTE-002 | R | Link notes to application records, including completed encounter designs. | An inline reference opens its correct target; the note survives export/import. |
| NOTE-003 | D | Provide formatted text, simple headings/lists and usable Markdown export. | Formatting and links survive save/reopen and appear in the exported document. |
| NOTE-004 | P | Nested folders, tags, templates, pinned notes, attachments and backlinks. | Organize and retrieve a note through each implemented mechanism. |
| NOTE-005 | D | Store note revisions and visibility markings. | Restore a prior note revision; DM-only content is excluded from player exports. |
| QUICK-001 | R | Separate plain Quick Notes section for spontaneous ideas and live game notes. | Create a note immediately without choosing a template, folder or linked record. |
| QUICK-002 | D | Autosave quick notes and expose a shortcut or side panel from the session workspace. | Capture a note during another task; close and reopen without losing it. |
| QUICK-003 | P | Pins, tags, global/campaign scope and promotion to structured content. | Promote an idea to a campaign note while preserving the original text. |
| PLAN-001 | R | Dedicated Campaign Session Planner. | Create separate session plans with number/title, notes and planned content. |
| PLAN-002 | R | Link all supported records, including existing combat deck encounters. | A session plan references a creature, spell, character, item and saved encounter without re-entering them. |
| PLAN-003 | D | Organize preparation by sections or scenes; include planned objectives, relevant records, rewards, clues and notes. | Build a preparation plan and open its links from a single workspace. |
| PLAN-004 | D | Export a pre-session deep dive or DM briefing from plan data and linked records. | Export includes selected preparation content and readable stat blocks without internet access. |
| PLAN-005 | P | Reorder scenes, reusable templates, checklists and contingency branches. | A scene can be deferred to a later session; the plan does not dictate player actions. |
| HIST-001 | D | Separate actual session records from proposed plans. | Mark a planned scene as not occurring and exclude it from the factual recap. |
| HIST-002 | R | Generate campaign recaps from actual recorded events and notes. | A DM can review and export a factual recap without fabricated outcomes. |
| HIST-003 | D | Preserve completed-session reference snapshots and confirmed timeline events. | A later creature revision does not alter the creature version used in a historical encounter. |

The editor should support ordinary typing, undo/redo, autosave with visible status, clear unsaved-change handling and a record-link picker. Quick Notes must remain fast and simple even if Campaign Notes becomes a sophisticated editor.

### 3.9 Visual mind mapping

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| MIND-001 | R | Visual mind-mapping workspace. | Create a mind map, add/edit nodes, connect them, reposition them, and save/reopen the layout. |
| MIND-002 | D | Support freeform ideas and nodes linked to application records. | Create one hypothetical node and one linked creature node; opening the link shows the correct record. |
| MIND-003 | D | Pan/zoom, connection labels, colors, deletion/undo and portable layout persistence. | Export/import preserves node positions, edges and links. |
| MIND-004 | P | Images, grouping, collapsible branches, reusable templates, node-to-record conversion and diagram exports. | An exported diagram matches the visible selected map and excludes hidden data where applicable. |

A mind map is manually authored and can contain speculation; it must not automatically create factual database relationships or timeline events. A separate relationship graph, if implemented, derives from explicit records and links.

### 3.10 Artwork and creative tools

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| ASSET-001 | R | Store and readily export character and creature images, including portraits and creature-type artwork. | Import an image, associate it with a record or creature-type default, restart, and export the original file. |
| ASSET-002 | D | Maintain a managed asset repository for portraits, tokens, maps, illustrations and attachments. | Multiple records can reference the same image without duplicating its bytes. |
| ASSET-003 | D | Preserve original images and distinguish derived thumbnails/tokens. | Creating a thumbnail or token never overwrites the source image. |
| ASSET-004 | D | Export individual and selected bulk assets, with provenance/license where available. | Exported files remain usable outside JDCM; names/path collisions are resolved safely. |
| ASSET-005 | D | Back up and migrate assets together with their references. | After restoring a backup to a clean machine, all included images resolve without the original file paths. |
| TOKEN-001 | F | Integrated token creator with crop, scale, circular/square frames and transparent PNG/WebP export. | A token generated from a portrait is usable as a Foundry asset and the original is unchanged. |
| MAP-001 | P | Interactive map viewer with zoom and linked markers. | A marker opens the correct location record or note. |
| MAP-002 | F | Integrated battle-map and world-map creation. | Define a separate editor scope, grid/export format, art rights and acceptance tests before implementation. |

Asset rights remain with their respective owners. Do not assume a local import is redistributable; community exports must preserve applicable licenses and make rights review easy.

### 3.11 Content Manager and community packages

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| PACK-001 | R | Import and export content through `.jdcpak` packages, accessible from Settings. | Export selected homebrew on machine A and import on machine B without manually recreating records. |
| PACK-002 | R | DM-to-DM sharing of creatures, items, spells, feats and associated permitted assets. | A package preserves the selected mechanics, narrative text and included artwork. |
| PACK-003 | D | Select specific records, content categories and dependencies. | Exporting a creature with a homebrew spell identifies the spell dependency and allows its inclusion. |
| PACK-004 | D | Validate package version, schema, licensing metadata, asset hashes, record IDs and dependencies before import. | Malformed or incomplete packages produce actionable errors without modifying the destination. |
| PACK-005 | D | Preview additions, updates, duplicates and conflicts; no silent overwrite. | Importing the same package twice produces no duplicate records; unrelated records stay intact. |
| PACK-006 | D | Track installed package identity/version, provenance and campaign library enablement. | A new package revision updates only compatible descendant records; local forks are preserved or reviewed. |
| PACK-007 | D | No executable content or arbitrary filesystem access in packages. | A package containing path traversal or executable scripts is rejected or quarantined; scripts are never run. |
| PACK-008 | P | Community package repository/browser, package updates and safe uninstall. | A creator submits a validated, licensed package; disabling/removing it does not silently delete campaign dependencies. |

The Content Manager is separate from Backup & Restore. A content package deliberately shares selected material; it is not an application recovery image. Private notes and credentials are excluded unless a supported export explicitly includes appropriate private records after review. Creator-selected licensing must be intentional, not silently assigned to the DM's work.

### 3.12 Reports and exports

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| REPORT-001 | R | Export campaign recaps and comprehensive pre-session deep dives. | Generate both reports from selected campaign/session data, review content and save usable files. |
| REPORT-002 | D | Support PDF, Markdown and structured JSON outputs; HTML is proposed. | PDF opens independently, Markdown is readable/editable, JSON validates against its versioned schema. |
| REPORT-003 | D | DM-only vs player-safe output selection and preview. | A player-safe report contains no hidden names, notes, references, asset filenames or embedded metadata revealing DM secrets. |
| REPORT-004 | D | Include selected stat blocks, relevant NPCs, encounters, items, spells, notes and timeline entries in a report. | A linked encounter packet includes its creature details and reward information without duplicate conflicting values. |
| REPORT-005 | P | Character/NPC dossiers, world gazetteer, encounter packets and configurable templates. | Exported reports include the fields and visibility permitted by the chosen template. |

Recaps and reports must work without AI. The initial engine assembles user-entered summaries and factual structured records; it must not invent events. A DM can edit narrative content before exporting. AI-assisted drafting, if ever introduced, is optional and requires a separate privacy design.

### 3.13 Foundry VTT file interoperability

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| FVTT-001 | R | Individual creature export to Foundry NPC Actor JSON. | Import a generated creature into a supported Foundry installation and open its sheet. |
| FVTT-002 | R | Individual item/equipment/magic item export. | Import exported items and verify applicable fields. |
| FVTT-003 | R | Individual spell export. | Import a spell and verify level, activation, effects and supported activities. |
| FVTT-004 | R | Individual feat/feature export. | Import a feat or creature feature and verify supported mechanics. |
| FVTT-005 | R | Select Foundry target core version before export. | UI offers supported core/system profiles and rejects incompatible combinations. |
| FVTT-006 | R | Target Foundry core v12, v13 and v14. | At least one explicitly verified dnd5e release per core version passes the relevant import/export suite. |
| FVTT-007 | D | Version adapters depend on Foundry core AND installed dnd5e system versions. | The same canonical record exports through two different adapters with the correct schema. |
| FVTT-008 | D | Preserve mechanically functional supported attacks, saves, damage, uses, recharge, activities and effects. | Roll or activate an exported representative mechanic in Foundry; unsupported mechanics produce warnings. |
| FVTT-009 | D | Provide associated artwork/token files and mapping instructions. | The DM can install assets and see correct images; JSON does not falsely promise embedded images. |
| FVTT-010 | P | Bulk file transfer. | Multiple selected records can be exported/imported with a single operation. |
| FVTT-011 | P | Foundry compendium/content-module packaging. | A generated package installs into a verified target and includes permitted dependencies. |
| FVTT-012 | P | Dedicated optional JDCM Connect companion module (implementation vehicle for Sync). | Module installation and connection instructions work in a verified environment. |
| FVTT-013 | D | Remember preferred Foundry export profile locally. | The next export defaults to the last selected profile and allows changes. |
| FVTT-014 | R | Import existing Foundry player characters. | A Foundry-exported Actor becomes a usable JDCM character, including supported embedded records. |
| FVTT-015 | R | Import NPCs and creatures. | An existing Foundry monster is editable in the Creature Creator or NPC manager. |
| FVTT-016 | R | Import items and equipment. | Foundry items convert into appropriate compendium types. |
| FVTT-017 | R | Import spells, feats and features. | Imported records can be referenced and exported again. |
| FVTT-018 | R | Import from Foundry core v12, v13 and v14. | Each verified core/system pair passes representative file import tests. |
| FVTT-019 | D | Detect source metadata where present; ask for a source profile when uncertain. | Unrecognized or missing version metadata does not cause guessed conversion. |
| FVTT-020 | D | Preserve original imported JSON and safely retained unsupported fields. | A conversion report lists omissions; original data remains retrievable. |
| FVTT-021 | P | Cross-version conversion. | A supported v12 import can be exported to a verified v14 profile with explicit loss warnings. |
| FVTT-022 | D | Additive import and stable external identity mapping. | Reimport the same Foundry record without creating accidental duplicates or replacing a newer local edit. |
| FVTT-023 | D | Import/export compatibility and conflict reports. | A module-specific automation field is flagged rather than silently executed or discarded. |
| FVTT-024 | D | Character and NPC export through corresponding Actor adapters. | A representative PC with inventory and spells and an NPC both round-trip within a verified profile. |

Foundry offers native JSON transfer for Actors and Items [4, 5]. The canonical JDCM schema must never depend on Foundry's private storage layout. Initial candidate profiles are core v12 / dnd5e 4.x, core v13 / dnd5e 5.x and core v14 / dnd5e 6.x; these are candidate families, not tested compatibility declarations. Pin exact versions against upstream manifests and test them before publishing a supported matrix [7]. Verify 2024 rules mode and supported older schema limitations. Imported 2014-era or mixed homebrew data must not be silently rewritten as 2024 rules.

### 3.14 Optional Foundry Sync and API integration

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| SYNC-001 | R | Optional automated Foundry API import/export, independent of the core offline app. | With integration disabled, all core functions work and no Foundry requests occur. With it enabled, a verified supported record transfers via an authorized connection. |
| SYNC-002 | R | Associate a JDCM campaign with a specific Foundry server and world. | Link two test campaigns to different worlds; records cannot be sent to the wrong world. |
| SYNC-003 | D | Manual push/pull, connection test, dry-run preview and explicit conflict review as first sync milestone. | Change a linked creature and transfer it to the authorized world, with a visible result and no unrelated changes. |
| SYNC-004 | D | Persist external document mapping, revision/fingerprint and last successful sync state. | A second identical sync is idempotent and does not create duplicate Actors. |
| SYNC-005 | D | Use authorized supported Foundry document APIs, not direct world database writes. | An unauthorized action is rejected; a supported update persists via the public API. |
| SYNC-006 | D | Secure credentials and explicit consent; private notes, deletions and runtime resources protected by default. | No DM-only text is pushed by default; current HP, spell slots and active combat state are not reset by design edits. |
| SYNC-007 | D | Conflict detection, clear failure status, retry and audit trail. | Simulate connectivity loss and concurrent edits; retries do not duplicate data or silently overwrite divergent changes. |
| SYNC-008 | F | Automated push/pull or bidirectional background synchronization beyond manual transfer. | Separate readiness gate verifies conflict handling, ordering, active sessions, secure transport, recovery and no unintended deletions. |

**Proposed architecture:** JDCM Connect, an optional TypeScript/JavaScript Foundry module, uses public document APIs [6] to execute explicitly authorized operations on the correct world. Start with a feasibility spike to determine a secure communication path and whether an active authorized GM browser session is needed. Foundry's documented client API is not assumed to be a remotely accessible REST service. No requirement to bypass Foundry authentication or rely on unsupported internal APIs.

**Suggested authority defaults:** JDCM owns homebrew design fields, lore, notes and preparation; Foundry owns live HP, spell slots, active conditions and combat state. Character progression and inventory require explicit sync policy. Deletion propagation remains disabled; one side removing a record is not permission to erase it on the other. Never infer record identity from a display name alone. A confirmed remote update is reported only after Foundry acknowledges it; use safe retry/idempotency keys where applicable. Do not claim atomic commits across independent applications.

## 4. Data protection, backup and migration

Data protection is an early milestone and a release gate, not optional polish. A complete backup is portable state, not just a raw database file. The application must provide normal export/import operations that merge into populated installations; replacement recovery is a distinct workflow.

| ID | Status | Requirement | Acceptance criterion |
|---|---|---|---|
| BAK-001 | R | Export complete portable installation state as `.jdcbak`. | Include database, revisions, campaign records, libraries, assets, portable preferences, mappings and package metadata. |
| BAK-002 | R | Import full application backup into another installation. | A new machine recovers all included portable data without original machine paths. |
| BAK-003 | R | Database-only export. | Produce a consistent database snapshot or documented portable logical database export. |
| BAK-004 | R | Database import. | Validate and stage incoming JDCM database data, then merge it into current records. |
| BAK-005 | R | Additive, non-destructive default import. | Unique records from both source and destination survive. |
| BAK-006 | R | Preserve the newer revision of a conflicting record. | When the incoming version descends from local, use incoming; when local descends from incoming, preserve local. |
| BAK-007 | R | Preserve unrelated existing data. | No record is removed just because it is absent from the import. |
| BAK-008 | D | Stable record UUIDs. | The same record resolves to the same ID across installations. |
| BAK-009 | D | Revision ancestry and content hashing. | Concurrent independent changes are distinguished from linear updates. |
| BAK-010 | P | Scheduled backups when application is running; optional OS scheduling later. | A due backup completes and is visible; missed backups are reported without requiring hidden services. |
| BAK-011 | P | Configurable retention and backup history. | Retention deletes only eligible backup files, never the sole verified recovery copy without warning. |
| BAK-012 | D | Integrity checks for archives, database and assets. | Truncation, altered assets and malformed manifests are detected before import. |
| BAK-013 | D | Verified pre-import backup before a mutating merge. | If backup creation fails, the merge does not proceed. |
| BAK-014 | D | Verified pre-migration backup. | Failed upgrade leaves recoverable previous data. |
| BAK-015 | D | Transactional database merge and crash-safe asset staging. | Inject a failure midway; no partial logical import or broken live asset references remain. |
| BAK-016 | D | Preview and review conflicts; retain prior revisions. | Independent edits are shown to the DM; neither branch is silently discarded. |
| BAK-017 | P | Optional encrypted backups, with explicit password-loss warning. | Encrypted backup cannot be opened without credentials; correct credentials restore it. |
| BAK-018 | D | Audit reports for import and recovery. | Report additions, updates, skipped records, conflicts, missing assets and failures. |
| BAK-019 | R | Individual campaign archive using approved `.jdccmp` extension. | Export one campaign with dependencies and import it without altering unrelated campaigns. |
| BAK-020 | D | Configurable backup destination including external storage. | Write a verified backup to a selected external disk or accessible backup share. |
| BAK-021 | D | No deletion propagation on normal imports. | A source deletion/tombstone leaves existing destination data recoverable and active unless separately confirmed. |
| BAK-022 | D | Test restore and guided disaster recovery. | Restore into an isolated new data directory; verify record counts, links, checksums and assets before activation. |

### 4.1 Merge identity and decision rules

Use persistent UUIDs, immutable revision IDs, parent revision IDs (support multiple parents after resolving a divergence), content hashes and UTC audit timestamps. Revision numbers are display hints, not global ordering guarantees. Timestamps alone are not a reliable conflict-resolution method. Preserve source identities and remap imported references consistently when a DM deliberately creates a duplicate.

| Condition | Default additive merge action |
|---|---|
| New UUID | Add incoming record and required links. |
| Same UUID and equivalent canonical content | No duplicate; retain compatible revision metadata. |
| Incoming revision is a descendant of local | Activate incoming revision; retain prior local revision. |
| Local revision is a descendant of incoming | Preserve active local revision. |
| Divergent revisions, incomplete ancestry or same revision ID with different content | Hold for review; preserve both payloads; reject invalid identity collisions. |
| Same display name, different UUID | Keep both; warn if helpful. |
| Destination record absent from import | Preserve destination record. |
| Incoming deletion marker | Never delete destination automatically; report as informational. |
| Missing required dependency | Resolve from destination or import dependency; otherwise block affected record/transaction and report. |
| Newer unsupported schema | Refuse mutating import; retain original archive untouched. |
| Older supported schema | Migrate a staged copy before calculating merge. |
| Older SRD package | Keep installed newer SRD; do not overwrite local homebrew. |

For divergent edits, offer local, incoming, or a separately named duplicate; retain historical revision payloads. Default to no destructive automatic resolution. A manual resolution creates a new revision with explicit ancestry where appropriate. Imports must be repeatable and produce the same logical result when run again with no intervening changes.

### 4.2 Consistent backup and import sequence

1. Obtain a consistent database snapshot using SQLite's supported backup facilities [8]; do not simply copy an open database file. Coordinate the snapshot and referenced immutable assets so the archive represents one logical state.
2. Write the archive to a temporary file, validate database integrity, schema, manifest and checksums, then publish the completed archive atomically where supported. Never label an incomplete file a verified backup.
3. For import, parse the manifest and validate size limits, file types, path safety, declared assets and schema. Use a private staging directory; keep source files unchanged. Treat SQLite imports as untrusted data: read through a constrained connection and validate known tables and records rather than executing imported schema/triggers or arbitrary SQL.
4. Migrate staged data if supported. Calculate deterministic merge plan; check required links and dependencies, preview conflicts, and obtain DM approval where needed. Recheck destination revisions before commit to avoid stale previews.
5. Create and verify a destination backup. Stage validated assets by content hash; publish immutable assets before committing references. Avoid modifying existing asset bytes. Record staged operations for crash recovery; orphaned unreferenced files may be cleaned only after safe validation.
6. Execute database changes in a transaction. Validate foreign keys, graph references and asset existence. Roll back on failure; retain recovery logs and backups. On startup after interruption, reconcile staged operations and incomplete backups.
7. Produce a result report; never silently skip an invalid record. A database-only import with unavailable external art must report missing assets and use an explicit placeholder or require asset resolution, without erasing existing artwork.

### 4.3 Disaster recovery vs ordinary import

Normal Import & Merge never replaces the active database wholesale. Disaster Recovery may restore a snapshot into a **new isolated data directory**; validate it before switching the application to it. Existing data must be preserved unless the DM explicitly opts into deletion in a separate, clearly labeled action. On a fresh installation, an empty destination can be populated without conflicts. Machine-specific paths, installation identity, caches, API keys and stored integration credentials are not blindly restored. Integration connections are disabled until the DM reconnects them on the new machine.

Recommend external/off-site backup copies using the 3-2-1 principle. Local backups on the same disk alone are not disaster recovery. Scheduled backups cannot run while a standalone application is closed unless an explicitly installed scheduling mechanism exists; this must not be required for ordinary use.

## 5. Architecture and technology decisions

### 5.1 Decision register

The founder approved AGPL-3.0, desktop-first operation, no user accounts, the three native extensions, and the previously proposed design standards. Backend/database choices were delegated. The register below identifies the resulting design baseline; supporting libraries and platform packaging must be validated rather than treated as proven.

| ID | Decision | Selection | Basis |
|---|---|---|---|
| ADR-001 | Software license | AGPL-3.0-only | Approved; exact SPDX identifier follows earlier recommendation |
| ADR-002 | Application architecture | Standalone desktop-first | Approved |
| ADR-003 | Frontend | React + TypeScript | Technical selection |
| ADR-004 | Backend | Node.js + TypeScript local service layer | Delegated selection |
| ADR-005 | Database | Embedded SQLite | Delegated selection |
| ADR-006 | Data model | Relational core + validated JSON mechanics | Delegated design |
| ADR-007 | Assets | Managed filesystem; immutable content-addressed originals | Technical selection |
| ADR-008 | Distribution | Conventional native installers | Approved |
| ADR-009 | Desktop framework | Electron | Technical selection |
| ADR-010 | Foundry integration | File adapters + optional authorized API bridge | Approved capability; bridge design pending spike |
| ADR-011 | Authentication | No local application accounts or login | Approved |
| ADR-012 | Repository | Public GitHub monorepo | GitHub approved; monorepo technical selection |
| ADR-013 | Backup format | `.jdcbak` | Approved |
| ADR-014 | Campaign archive | `.jdccmp` | Approved |
| ADR-015 | Appearance | Dark default, light alternative | Approved design standard |
| ADR-016 | Contributions | DCO + pull requests | Proposed governance |
| ADR-017 | Content package | `.jdcpak` | Approved |
| ADR-018 | Operating systems | Windows first, Linux and macOS targets | Proposed validation order |
| ADR-019 | Offline operation | Required for core features | Approved |
| ADR-020 | Installer | Electron Builder | Technical selection |
| ADR-021 | Server edition | Deferred; reusable core boundaries | Founder open to hybrid later |
| ADR-022 | Updates | User-controlled | Approved design standard |
| ADR-023 | Telemetry | None initially | Approved design standard; stronger default selected |
| ADR-024 | Rules and default data | D&D 2024; SRD 5.2.1 | Approved rules/SRD; pinned version baseline |

### 5.2 Process model

```mermaid
flowchart TD
    A[Desktop renderer: React and TypeScript] --> B[Typed preload API: restricted IPC]
    B --> C[Electron main: application services]
    C --> D[Canonical domain and rules engine]
    C --> E[Import, export, backup and reporting services]
    C --> F[Optional Foundry adapters and sync]
    D --> G[SQLite repositories]
    E --> G
    E --> H[Managed asset store]
    F --> G
    F -. authorized connection only .-> I[Foundry world / optional bridge]
```

- **Renderer:** local bundled UI; no general Node.js/filesystem access. React handles interface state and presents service results.
- **Preload:** narrowly scoped, typed methods validated on both sides where appropriate; never expose generic IPC, raw SQL or arbitrary file reads.
- **Main process/service layer:** application lifecycle, domain operations, secure storage, dialogs, database access and approved network requests. Large imports, reports or image tasks may use isolated workers to avoid freezing the UI.
- **Core domain:** independent TypeScript modules for records, rules, revision logic, content formats, calculations and validation. No Electron renderer dependency in core logic. This preserves future hybrid/server possibilities without requiring a server today.
- **Persistence:** a local database and managed assets. One application instance per data directory by default; serialize mutating operations. Enable foreign keys on connections; use a tested journaling and backup configuration. Keep live SQLite data on local storage, not a network share [9].
- **Integration:** isolated adapters for versioned external formats. Neither Foundry nor the internet is a dependency for core application startup.

### 5.3 Technology stack

| Layer | Selected / candidate technology |
|---|---|
| Desktop and runtime | Electron with bundled Node.js and Chromium |
| Language | TypeScript throughout |
| UI/build | React, Vite, Tailwind CSS, shadcn/ui |
| Schema validation | Zod; published JSON Schemas for exchange formats |
| Data access | SQLite + Drizzle ORM; SQLite driver to be selected and packaging-tested |
| Desktop IPC | Electron contextBridge with allowlisted methods and validated payloads |
| Drag/drop | dnd-kit with accessible keyboard alternatives |
| Rich editing | Tiptap open-source core |
| Mind maps and optional graphs | React Flow |
| Creative canvas | Konva.js, when creative tools are scheduled |
| Image processing | Sharp candidate; verify native dependency packaging |
| Reports | Local Chromium PDF rendering; Markdown/JSON serializers |
| Testing | Vitest, Playwright and real installed-application smoke tests |
| Packaging | Electron Builder; OS-specific CI artifacts |
| Source control and releases | Git, GitHub Actions, GitHub Releases |

Pin exact versions, lockfiles and supported runtimes after a compatibility spike. Native modules must be rebuilt or bundled for the selected Electron ABI and each supported architecture where necessary. Prefer no paid dependencies and no runtime network requirements for bundled UI resources. A dependency license inventory and vulnerability scan are mandatory engineering checks, not proof that all candidates are already approved.

### 5.4 Security design

Follow Electron security guidance [3]: sandbox renderers, enable context isolation, disable Node integration in the renderer, restrict IPC and navigation, apply a content security policy, validate sender and input, and avoid loading arbitrary remote pages into privileged windows. Use an allowlisted local asset protocol or scoped file handles rather than exposing the filesystem. Sanitize imported HTML, rich text, Markdown, SVG and reports; disable macros, executable scripts, event handlers, unsafe URLs and remote resource loading by default.

Treat archives and Foundry JSON as untrusted. Enforce limits on file count, expanded size, nesting, image dimensions and processing resources; reject traversal, absolute paths, symlinks, duplicate unsafe paths and archive bombs. Check actual file types. Store imported images as data, not executable content. Do not enable SQLite extension loading or execute SQL supplied by imports. Prevent formula/script injection where exports support active formats.

Foundry credentials belong in OS-protected storage where available; if secure storage is unavailable, use session-only credentials or an explicit secure fallback. Do not put secrets in archives, diagnostic logs or source control. Restrict connections to user-approved endpoints and worlds, validate certificates for HTTPS, and do not require users to disable certificate checks. Core app binds no inbound network service by default. A future server edition requires its own threat model and authentication design.

Private content visibility is an export boundary, not local access control. Report serialization must filter at the data layer, not merely hide text in the UI. Include negative tests for secret leakage through linked records, embedded images, filenames, metadata and hidden sections.

## 6. Conceptual data design

The following entities guide the detailed database specification. This is not final SQL DDL. Define types, indexes, constraints and migrations in the dedicated database design before feature implementation.

| Entity / subsystem | Core responsibilities |
|---|---|
| Installation / preferences | Local installation ID, schema version, appearance, data directory, export defaults |
| Record registry | Stable UUID, type, library/campaign scope, active revision, status |
| Revisions | Immutable payload or structured snapshot, revision ID, parent IDs, hash, timestamps, origin |
| Libraries and packages | Global/campaign scope, source identity, package version, author/license, enabled status |
| Campaign / world | Campaign metadata, active rules profile, optional shared world, calendar |
| Character / NPC | Sheet stats, progression, inventory instances, features, resources, biographies |
| Creature | Stat block, component instances, habitat, artwork, assigned/recommended CR and analysis version |
| Compendium item / spell / feat / feature | Typed mechanics, narrative, sources, flags, links |
| Encounter template | Creature references or pinned revisions, quantities, party inputs, budget/rewards |
| Combat/session instance | Actual participants, state, outcomes and captured revision references |
| Timeline / calendar | Calendar definitions, in-world date values, events, visibility, confirmation state |
| Campaign note / quick note | Editor content, title, scope, timestamps, revision, visibility |
| Session plan / session record | Planned scenes, actual outcomes, links, recap text and snapshots |
| Mind map | Nodes, edges, layout, freeform text, linked record IDs and visibility |
| Record link | Source UUID, target UUID, type, optional pinned revision, context |
| Asset / asset reference | Hash, media type, size, dimensions, provenance, usage and relative managed path |
| Foundry mapping / sync job | Server/world/system/document identity, last-sync fingerprints, operation state |
| Import / audit record | Source, merge plan, result, conflicts, affected records, diagnostics |

### 6.1 Invariants

- Global UUID identity persists through moves, exports and updates; intentional duplication assigns a new UUID and records source lineage.
- Foreign keys and validated domain constraints prevent orphaned required relationships. Prefer a shared registry to unconstrained polymorphic ID pairs.
- Store live state separately from reusable designs. Current HP and inventory instances must not mutate a base creature or item template.
- Preserve immutable revision history and pin records used by completed sessions; pruning must not remove revisions still referenced by history or necessary to resolve merges.
- Canonical serialization has a documented normalization/version algorithm. Content hashes detect equivalence, not ownership or authenticity; exclude transient UI state from content hashes.
- Asset references are relative to the managed store and derived from content identity, not original upload paths. An asset may be referenced by multiple records and revisions.
- Record revisions and asset publication occur through the service layer; the renderer never mutates database files directly.
- Content scope and visibility are explicit and inherited conservatively when exporting.
- Database schema, record schema, archive format, rules profile and application version evolve independently. Unsupported newer data is rejected safely, not guessed.

### 6.2 Example record envelope (illustrative, not final schema)

```json
{
  "id": "8b9ef04d-4571-4d92-a643-fb65f6a8a230",
  "type": "creature",
  "record_schema_version": 1,
  "library_id": "library-example",
  "active_revision": {
    "id": "revision-example-5",
    "parents": ["revision-example-4"],
    "sequence_hint": 5,
    "modified_at": "2026-12-04T15:00:00Z",
    "origin_installation_id": "installation-example",
    "content_hash": "sha256:example"
  },
  "visibility": "dm_only",
  "source": {"kind": "homebrew", "license": null},
  "data": {
    "name": "Example War Machine",
    "armor_class": 18,
    "hit_points": 150,
    "abilities": {"str": 18, "dex": 14, "con": 18, "int": 8, "wis": 12, "cha": 6},
    "assigned_cr": "14",
    "recommended_cr": null,
    "cr_override": true
  }
}
```

IDs and hash strings above are illustrative placeholders; valid UUIDs/hashes and a validated payload will be required in production. A `null` license denotes no redistribution license asserted; it does not mean public domain.

## 7. Portable file standards

All native file extensions are approved. Their internal format is a design baseline, subject to a separately versioned schema and test vectors.

| Format | Purpose | Default import |
|---|---|---|
| `.jdcpak` | Shareable, selected content and eligible assets | Additive package import |
| `.jdcbak` | Full portable installation backup | Additive merge; separate isolated recovery mode |
| `.jdccmp` | Individual campaign archive and dependencies | Additive campaign import |
| `.json` | Individual records, Foundry transfer, portable logical data | Schema-aware validation and merge |
| `.sqlite` | Consistent JDCM database-only snapshot | Staged and validated database merge |
| `.pdf`, `.md`, `.html` | Human-readable reports (HTML proposed) | Not a database restore format |
| `.png`, `.webp`, original formats | Image and token export | Asset import where supported |

Native archives use a ZIP container with documented entry paths, JSON manifest, versioned records, asset files and SHA-256 integrity metadata. File extensions do not replace content validation. Encryption, if implemented, uses a separately documented authenticated-encryption envelope; do not invent cryptographic algorithms or silently change archive semantics.

```text
example.jdcpak
  manifest.json
  checksums.sha256
  README.md
  LICENSES/                     # applicable licenses and notices
  content/
    records.json
    revisions.json              # as needed for portable identity and updates
    links.json
  assets/
    <content-hash>.<extension>
```

Manifest minimum: format kind/version, stable package/archive ID, package revision or backup creation date, creator/source, app and record schema compatibility, rules profile, dependency IDs/versions, record index, asset index with sizes/hashes, licensing and attribution metadata, and optional notes. `.jdcbak` additionally contains a consistent database snapshot and/or portable logical data, complete portable preferences, revision history and a recovery manifest. `.jdccmp` includes selected campaign data, links and dependency closure or explicit external dependency declarations. Do not recursively include previous backups, caches, logs or credentials by default.

Exported manifests must distinguish original content, modified derivatives and third-party material. Package uninstall/update must account for existing references. A manifest is descriptive metadata, not executable instructions; do not fetch arbitrary dependency URLs automatically. Publish schemas, sample archives, compatibility rules and migration fixtures in the repository.

## 8. UI and interaction standards

Desktop-first modern interface with restrained fantasy styling, persistent navigation, dark and light themes, scalable text, accessible keyboard shortcuts, clear save status and useful empty states. Favor predictable layout over decorative complexity. All drag-and-drop actions must have an accessible alternative. Aim for WCAG 2.2 AA where applicable; validate with keyboard and screen-reader testing rather than claiming compliance prematurely.

### 8.1 Proposed navigation

| Area | Initial required / baseline destinations | Proposed or later destinations |
|---|---|---|
| Campaign | Dashboard, Characters, NPCs, Campaign Notes, Quick Notes, Session Planner, Session History, Timeline, Mind Maps | Quests, Factions, World Encyclopedia, Relationship Graph |
| Compendiums | Bestiary, Spells, Magic Items, Equipment, Feats, Features/Components, Classes, Species, Backgrounds, Rules | Expanded rules and community browsing |
| DM Workshop | Creature Creator, Combat Encounter Builder, Asset Manager | Treasure, Merchants, Travel, Maps, Token Creator |
| Administration | Content Manager, Foundry Integration, Backup & Restore, Reports & Exports, Settings, About | Community library and advanced creative tools |

The navigation may hide or mark unimplemented modules during pre-1.0 releases. Do not present nonfunctional placeholders as supported features.

### 8.2 First launch and common workflows

First launch opens a welcome workspace: Create Campaign, Browse Compendium, Import Backup, Import Campaign, or Import from Foundry as the corresponding features become available. No mandatory wizard, account screen or license activation. User can begin working immediately. Use OS-native file dialogs, drag-and-drop with previews, in-app explanations, progress indicators for long tasks, cancellation before irreversible commit, and actionable error messages. Do not demand that users manually locate SQLite files or edit configuration.

The design should support a fast path during play: global search, a Quick Notes panel, linked stat blocks, and access to the active session. Warn before destructive operations; provide undo or revision recovery when practical. Save drafts safely and clearly mark failed writes.

## 9. Installation, updates and operations

### 9.1 Platform strategy

Windows x64 is the proposed first installer validation target, followed by supported Linux and macOS builds. Example release artifacts are `JDCM-Setup-<version>-x64.exe`, `JDCM-<version>-arm64.dmg`, and a Linux AppImage or Debian package. Exact OS minimum versions, CPU architectures, package types, signatures and notarization are decided after packaging validation. Do not advertise an OS or architecture as supported until a clean-machine installer test passes.

The installer bundles runtime dependencies and pre-seeded SRD data when its compendium milestone ships. Use per-user installation when feasible; no separate database, admin configuration, mandatory network connection or Docker. Distinguish application files from data files. Preserve data on uninstall by default; any purge is separately and explicitly confirmed. Windows/macOS signing and notarization may require credentials and cost; resolve before a public stable release. Never recommend disabling OS security protections as the normal install path.

### 9.2 Storage layout (illustrative)

```text
<OS-appropriate local application data>/JDCM/
  database/jdcm.sqlite
  assets/                     # managed originals and derivatives
  content/                    # installed content metadata as needed
  backups/                    # configurable, not recursively archived
  exports/
  settings/
  logs/                       # redacted; no secrets
  cache/                      # regenerable
```

Use the operating system's appropriate local app-data directory, rather than a roaming or network database path. Provide Settings > Storage with Open Data Folder, Change Backup Destination and guided data relocation. A move must verify free space, copy and validate data, then switch directories with rollback; never delete the previous copy until explicitly authorized. Store application settings portably, but keep machine-specific settings and credentials separate.

### 9.3 Upgrades and resilience

User-controlled release discovery, no forced updates. Verify installer provenance/checksums/signatures as appropriate. Before schema changes, create a verified backup; apply migrations in order, validate integrity and maintain a recovery route to the previous app/data combination. Reject unsupported database downgrades rather than letting an older app corrupt a newer schema. Include migration tests from every documented supported upgrade baseline. If a write fails, preserve existing data and show the error; never reset the database as an automatic repair action.

## 10. Open-source licensing and governance

Application source code: AGPL-3.0-only [1]. Distribute the license, copyright notices and corresponding source/build instructions required by the license with public releases. No additional restrictions that contradict AGPL. Preserve third-party notices and license compatibility; track dependencies with an inventory/SBOM where practical.

The bundled D&D SRD 5.2.1 is provided under CC BY 4.0 [2], separate from the application license. Include the exact attribution required by the official SRD, link to its source and license, and identify modifications or structured conversions. The SRD does not grant a general right to redistribute all official D&D books, art, trademarks or non-SRD content. Do not bundle unauthorized material or imply official endorsement. Use original JDCM branding.

User-created campaigns and homebrew are not automatically relicensed under AGPL. Community packages must declare applicable content licenses; users retain applicable rights in their own content. Imported proprietary records may be usable locally where law and applicable terms permit, but the project does not grant redistribution rights. Public repository examples must be original or appropriately licensed; do not use the founder's private campaign files, secrets, portraits or session material without explicit permission.

Proposed governance: public GitHub monorepo `jds-campaign-manager`, `main` branch, short-lived feature branches, pull requests, GitHub Issues, GitHub Actions, tagged Semantic Versioning releases, changelog, DCO sign-off (pending maintainer adoption), contribution guidelines and private vulnerability reporting channel. Optional future community repository should have its own content/license review policy. No repository creation or publishing is performed by this specification.

## 11. Repository organization

```text
jds-campaign-manager/
  .github/workflows/
  .github/ISSUE_TEMPLATE/
  src/
    main/                      # Electron lifecycle and services
    preload/                   # restricted typed bridge
    renderer/                  # UI modules
    core/
      database/                # persistence contracts and repositories
      records/                 # registry, revisions, linking
      rules/                   # verified 2024 tables and logic
      creature-creator/
      encounters/
      content-packages/
      backup/
      reports/
      foundry/
      assets/
  resources/srd-5.2.1/
  resources/icons/
  schemas/
  migrations/
  tests/                       # unit, integration, fixtures, installer smoke
  docs/
    MASTER_PROJECT_SPECIFICATION.md
    ARCHITECTURE.md
    DATABASE_DESIGN.md
    UI_DESIGN.md
    CONTENT_FORMAT.md
    BACKUP_AND_RECOVERY.md
    FOUNDRY_INTEGRATION.md
    TESTING.md
    ROADMAP.md
  package.json
  electron-builder.yml
  README.md
  LICENSE
  THIRD_PARTY_NOTICES.md
  CHANGELOG.md
  CONTRIBUTING.md
  SECURITY.md
  .gitignore
```

This layout is proposed, not an existing repository. Include dependency lockfile, reproducible build instructions and synthetic fixtures. Exclude live databases, WAL/SHM files, backups, credentials, local logs, private images, build output and machine-specific configuration from Git. Keep SRD source/license artifacts only where redistribution is authorized.

## 12. Release roadmap

Sequence milestones by foundational dependencies, not calendar estimates. Early 0.x builds may be incomplete but must explicitly disclose supported features and should preserve all real user data created in supported workflows. File-based Foundry adapters should ship alongside each relevant module when verified, not all be postponed until Sync.

| Release | Milestone | Exit criteria |
|---|---|---|
| 0.0.1 | Project initialization | Specification adopted; repo, AGPL, notices, tooling, build/test scripts, architecture spike; clean Windows launch proof. |
| 0.1.0 | Application foundation | Desktop shell, initial installer, campaign CRUD, stable IDs, revision registry, local database, safe storage and link service. |
| 0.2.0 | Data protection | Full backup, database export/import, additive merge, asset storage, rollback, restore tests and migration gates. |
| 0.3.0 | Content infrastructure | `.jdcpak` and `.jdccmp` formats, import/export, source metadata, library scope, schema and archive validation. |
| 0.4.0 | Compendiums | Verified SRD 5.2.1 library, browse/search, homebrew editing, applicable Foundry Item adapters. |
| 0.5.0 | Creature Creator | Modular drag/drop, narrative and mechanics editors, CR estimation and override, creature Foundry adapters. |
| 0.6.0 | Character management | Character and NPC sheets, inventory, spell/feature references, Actor import/export. |
| 0.7.0 | Timeline and world management | Timeline, calendar and event linking; world/faction/quest enhancements if adopted. |
| 0.8.0 | Encounter Builder | Combat deck, terrain/CR suggestions, party budgets, XP and editable rewards, saved encounters. |
| 0.9.0 | Notes and knowledge | Separate Campaign Notes and Quick Notes, universal references, exports and optional backlinks. |
| 0.10.0 | Session management | Dedicated planner, linked encounters, actual history, recaps and pre-session packets. |
| 0.11.0 | Mind maps | Freeform visual canvas, linked nodes, saved layout, portability. |
| 0.12.0 | Foundry automation | Feasibility spike, campaign/world mapping, verified optional manual API push/pull and safe conflicts. |
| 0.13.0 | Creative tools / polish | Asset workflows complete; token and interactive map tools if scope and capacity permit. |
| 0.14.0 | Release candidate preparation | Required scope audit, packaging, accessibility, security, performance, documentation and end-to-end tests. |
| 1.0.0 | Stable desktop release | All required baseline functionality and release gates pass; publish verified supported-platform and Foundry matrices. |
| Post-1.0 | Expanded capabilities | Fully automatic Foundry Sync, advanced map editors, optional server edition and community browser as separately approved. |

If optional Foundry automation cannot be safely implemented through supported interfaces, report the blocker and obtain a scope decision; do not quietly mark a required capability complete. The mandatory 1.0 baseline includes automated API-assisted transfer in the optional integration, not unattended background sync. Token/map creation remain aspirational, not hidden release blockers.

## 13. Verification and acceptance

### 13.1 Test strategy

- Unit tests for rules, dice math, CR estimator, XP budgets, validation, identity, visibility and merge decisions.
- Integration tests with real SQLite files, migration sequences, archive round trips, image processing, reports and IPC validation.
- UI tests for creation/editing, drag/drop and accessible alternatives, autosave, navigation, links, preview and confirmation flows.
- Real Foundry integration tests on exact core/system versions using synthetic actors/items, including working activities, failures and asset handling.
- Fault injection for corrupted files, full disk, failed migration, process interruption, invalid archive, divergent edits and network failures.
- Installer smoke tests on clean supported operating systems, offline and without developer tools; update/uninstall retention tests.
- Manual DM workflow testing, usability/accessibility checks and regression checklists by release. Test fixtures must not contain private campaign data or unlicensed assets.

### 13.2 Critical end-to-end acceptance scenarios

| Test ID | Scenario | Pass condition |
|---|---|---|
| E2E-001 | Clean install and offline first launch | No extra runtime/account; app opens and initializes storage; SRD available at relevant milestone. |
| E2E-002 | Create a campaign and linked notes | Character, NPC, spell, item and creature links resolve after restart and rename. |
| E2E-003 | Create a creature from reusable components | Drag weapon and breath component, reskin name/description, preserve original, update CR estimate, override CR and save. |
| E2E-004 | Build and link an encounter | Terrain/CR filter, add monsters, verify budget and XP, generate editable rewards, link from notes and plan. |
| E2E-005 | Plan and document a session | Create plan, capture Quick Notes, record actual results, export a recap and deep dive; unplayed scenes excluded from history. |
| E2E-006 | Historical revision stability | After creature update, completed session retains original pinned stat block; live upcoming plan can see newer revision. |
| E2E-007 | Mind map persistence | Freeform and record-linked nodes, edge labels and positions survive restart and archive transfer. |
| E2E-008 | Community package round trip | Selected homebrew, dependencies, permitted art and source metadata import into separate install, repeated import is idempotent. |
| E2E-009 | Full backup and migration | Machine B merges A's backup; both retain unique campaigns and assets; no machine-specific credentials restored. |
| E2E-010 | Newer revision merge | A revision 5 descendant supersedes B revision 3; an older incoming revision never supersedes active revision 5. |
| E2E-011 | Divergent edits | Two revision 5 branches survive review; no silent winner by clock timestamp. |
| E2E-012 | Failed import recovery | Corrupted archive, simulated write error or interrupted operation does not leave partial logical changes. |
| E2E-013 | Foundry file compatibility | Each documented v12/v13/v14 system profile passes applicable character/creature/item/spell/feat round trips and representative mechanics. |
| E2E-014 | Optional API sync | Correct world updated, unrelated state untouched, retry safe, conflict visible, sync off means no requests. |
| E2E-015 | Player-safe export | DM-only note, private link target, filename and hidden metadata are absent in exported handout. |
| E2E-016 | Upgrade and uninstall | Installer updates binaries; migration creates backup; records survive; uninstall preserves data by default. |
| E2E-017 | Unsafe content import | Path traversal, oversize archive and script-bearing data cannot execute or write outside managed storage. |
| E2E-018 | Standalone recovery | Restore isolated `.jdcbak` to clean directory; verify records, links, revisions and assets before activation. |

### 13.3 Release gates

For every release, run all applicable existing regression tests. Block publication on failures in database integrity, migrations, backup/restore, non-destructive merging, unsafe imports or critical privacy/security. For releases before a feature exists, explicitly mark its tests not applicable rather than claiming success. No stable release with missing required features unless the maintainer formally changes the baseline.

Additional gates: documented supported operating systems and dependency versions, reproducible installation/build instructions, accessible core workflows, attribution/license review, no unresolved critical vulnerabilities, changelog and known limitations. Fix or explicitly scope out major regressions before release. Establish measured performance targets with representative large campaign datasets during the foundation milestone; do not promise unmeasured response times.

## 14. Risks and remaining engineering decisions

| Risk / open decision | Mitigation / next action |
|---|---|
| Native SQLite/image libraries and Electron packaging | Build a small packaged prototype with database read/write, image handling and clean Windows installation before broad feature coding. |
| Windows/macOS signing costs and platform compatibility | Determine distribution/signing policy and test clean OS installations; publish truthful compatibility matrix. |
| Detailed database and revision schema | Complete `DATABASE_DESIGN.md`; prototype divergent revision merge and recovery before locking migrations. |
| SRD extraction accuracy and rights | Verify official source, inventory and attribution; test parsing and avoid non-SRD content. |
| 2024 rules/CR estimation complexity | Verify licensed rule sources and original algorithms; establish fixtures, confidence flags and validation thresholds. |
| Foundry schema drift | Pin exact core + dnd5e versions; maintain isolated adapters and actual test worlds. |
| Foundry Sync transport | Feasibility and threat-model spike, authorized GM context, secure world identity and conflict tests. |
| Rich editor and canvas compatibility | Prototype link storage, offline rendering, accessible controls and portable layout; review dependencies. |
| Backup archive and database import security | Fuzz parsers, constrain staging, test crash recovery, validate restored relationships/assets. |
| Large project scope | Preserve R/D/P/F status; schedule proposed features separately; do not grow the stable baseline without review. |
| Repository governance and exact third-party licensing | Confirm DCO policy, project namespace, asset/example rights and license notices prior to public release. |

## 15. Change control and immediate next steps

The master specification remains a living, versioned document. New requirements receive stable IDs, a status, acceptance criteria and release assignment. Architecture decisions record context, alternatives, rationale and consequences. A change to the stable scope, backup semantics, portability or privacy requires explicit maintainer review. Implementation changes may be delegated, but must not silently weaken approved behavior.

**Next milestone: 0.0.1 — Project initialization.**

1. Adopt this specification in `docs/MASTER_PROJECT_SPECIFICATION.md` and record any corrections or promoted proposed requirements.
2. Establish the detailed architecture and database design, including record identities, revision ancestry, linking, backup transactions and import staging.
3. Initialize the GitHub repository with AGPL license, README, contribution/security policy, changelog and ignore rules. No live campaign data in source control.
4. Select and pin exact dependency versions after license/compatibility review; build a minimal Electron/React/TypeScript/SQLite prototype.
5. Produce and validate a clean-machine Windows installer that initializes local storage and starts offline with no account.
6. Create automated tests for create/save/reopen, database revision identity, packaged launch and failure handling. Establish the first regression checklist and release only after applicable tests pass.

**Current disposition:** requirements gathering complete; master specification authored; detailed database design, implementation, repository setup, compatibility tests and installers remain outstanding. No code, GitHub changes, backups or working integrations are represented as completed by this document.

## 16. External references

Official upstream references consulted for licensing and technical constraints (December 4, 2026). Exact dependency versions and full compatibility are to be verified during implementation.

1. GNU Affero General Public License v3.0 — https://www.gnu.org/licenses/agpl-3.0.html
2. Wizards of the Coast / D&D Beyond, SRD 5.2.1 and licensing — https://www.dndbeyond.com/srd ; Creator FAQ — https://www.dndbeyond.com/creator-faq ; CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/
3. Electron security and IPC guidance — https://www.electronjs.org/docs/latest/tutorial/security ; https://www.electronjs.org/docs/latest/tutorial/context-isolation/ ; https://www.electronjs.org/docs/latest/tutorial/ipc
4. Foundry VTT Actor import/export — https://foundryvtt.com/article/actors/
5. Foundry VTT Item import/export — https://foundryvtt.com/article/items/
6. Foundry VTT public developer API — https://foundryvtt.com/api/ ; https://foundryvtt.com/api/modules/foundry.documents.html
7. Foundry D&D 5e system releases and compatibility — https://github.com/foundryvtt/dnd5e/releases
8. SQLite Online Backup API — https://sqlite.org/backup.html
9. SQLite write-ahead logging constraints — https://www.sqlite.org/wal.html

---

*End of Master Project Specification v1.0.*
