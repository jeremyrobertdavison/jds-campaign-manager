# Creature Creator — Native Foundry NPC export

Save the creature, click Export to Foundry VTT, choose target and artwork options, and review compatibility warnings. Export produces a ZIP containing actor.json, README.txt and selected managed artwork under jdcm-assets/. Extract the ZIP, copy or upload artwork to matching paths in Foundry user data, then import actor.json into a disposable NPC Actor using Import Data. Do not upload the ZIP as a module.

Target profiles: Foundry 12 / D&D5e 4.4.4; Foundry 13 / D&D5e 5.2.4; Foundry 14 / D&D5e 6.1.2. These are intended schema targets, not runtime certifications. Verify exact attack bonuses, save DCs, damage, healing, activation, usage and recharge in each installation. Passive traits remain passive. Multiattack execution, special targeting, skill and saving throw overrides and conditional effects require manual handling. Shared usage resources may need manual adjustments for combined activities. Legendary budget is an estimate setting and must be checked against actual rules. No scripts or macros are exported.

Only the current saved active creature revision can export. Archive creation verifies artwork hashes and refuses overwrite. Existing standalone Item export and import are unchanged. Artwork credits remain in README independently of optional JDCM flags. Runtime acceptance and automated CI must pass before release.
