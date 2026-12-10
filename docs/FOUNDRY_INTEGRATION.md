# Foundry integration (v0.4.0 Stage 4B)

Foundry Integration under Administration supports previewing and importing one standalone D&D5e Item JSON file (up to 2 MiB) as a new local record. Export from individual supported compendium references, or search and select up to 500 records in Administration. A single record exports to JSON; multiple records export to a ZIP containing separate Item JSON documents, not a native Foundry compendium or an importable ZIP. Extract the ZIP first. Existing destination files are not overwritten. No connection, account, or module is required.

## Target profiles

| Foundry core | D&D5e system | Minimum core build from system manifest |
| --- | --- | --- |
| 12 | 4.4.4 | 12.331 |
| 13 | 5.2.4 | 13.347 |
| 14 | 6.1.2 | 14.367 |

These are schema-based targets, not a runtime compatibility certification. Check Setup → Game Systems for the installed version. Runtime testing of each target is required before describing it as supported in production.

The native schema fields are implemented against the tagged upstream manifests and data models:
- https://github.com/foundryvtt/dnd5e/tree/release-4.4.4/module/data/item
- https://github.com/foundryvtt/dnd5e/tree/release-5.2.4/module/data/item
- https://github.com/foundryvtt/dnd5e/tree/release-6.1.2/module/data/item

## Scope and limitations

Reference text and supported basic fields are transferred. Spells have level, school, casting time/range/duration when recognizable, components, and preparation model; weapons have recognized damage, mastery, properties and range; armor has recognized base AC, armor category and Strength requirement; physical items have recognized rarity, price and weight; feats have description and prerequisite text. Equippable magic items have native attunement when required. Unknown or complex values remain in the description on export. Grouped SRD magic items are exported as reference Items, not separate variants. Generic gear maps to loot; recognized potions and scrolls map to consumables, other magic items to equipment. Staffs or magic weapons without concrete base-weapon data need configuration in Foundry. No activities, Active Effects, scaling automation, scripts, actor references, linked assets or macros are generated. Review before use.

Imports use a narrow native-field mapping, not a lossless Foundry backup or full round trip. Unsupported fields/automation, flags, original identity, advancement, effects, and images are not saved. Import descriptions are plain text; nothing in an imported document executes. Each confirmed import uses the ordinary structured content save path, and therefore participates in revisions, backups and content packages. Imports and exports preserve the source attribution present in the description. Original SRD content stays protected.

Actual runtime testing: create a disposable D&D5e world with the target system version, create a new Item of the matching document subtype, right-click it in the Items directory and use Import Data. Inspect sheet fields and description; configure activities and effects separately as needed. Export a native Item using Export Data, preview it in JDCM and save it. Compare mapped fields and verify original records were not changed. Test a bulk ZIP after extraction. Do not import over a valued existing Foundry Item.

## v0.4.0 recorded validation

The final development regression run passed 9/9 Foundry tests and 185/185 total automated tests. Six live Foundry 14 export/import spot checks passed for Fireball, Dagger, Plate Armor, Ring of Protection, Alert and Backpack, including the selected mechanical fields. The exact installed D&D5e system version was not reported. The full manual import/preview/cancel and bulk export checklist is not yet independently recorded; Foundry 12 and 13 runtime checks remain provisional.
