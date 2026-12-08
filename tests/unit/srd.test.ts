// SPDX-License-Identifier: AGPL-3.0-only
import { it } from 'vitest'
import assert from 'node:assert/strict'
import { catalog, metadata, searchSrd, draftFromSrd, compendiumPages, isCompendiumPage } from '../../src/shared/srd/catalog'
import { srdKinds } from '../../src/shared/srd/types'
const get=(name:string,kind:string)=>{const r=catalog.find(x=>x.name===name&&x.kind===kind);assert.ok(r);return r}
it('bundles the supplied SRD source, attribution and category counts',()=>{
  assert.equal(metadata.version,'5.2.1');assert.equal(metadata.license,'CC-BY-4.0');assert.equal(metadata.pageCount,364);assert.match(metadata.sourceSha256,/^[0-9a-f]{64}$/);assert.match(metadata.attribution,/https:\/\/www.dndbeyond.com\/srd/);assert.equal(catalog.length,1316)
  for(const kind of srdKinds)assert.equal(catalog.filter(r=>r.kind===kind).length,metadata.counts[kind])
})
it('has unique stable UUIDs and valid page ranges for all catalog entries',()=>{
  assert.equal(new Set(catalog.map(r=>r.id)).size,catalog.length)
  for(const r of catalog){assert.match(r.id,/^[\da-f]{8}-[\da-f]{4}-5[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);assert.ok(r.text.trim());assert.ok(r.pageStart>=5&&r.pageEnd>=r.pageStart&&r.pageEnd<=364)}
})
it('includes all 330 indexed creatures with primary statistics and checked sample values',()=>{
  assert.equal(metadata.counts.creature,330)
  for(const r of catalog.filter(r=>r.kind==='creature')){assert.match(r.fields.armorClass,/^\d+$/);assert.match(r.fields.hitPoints,/^\d+$/);assert.match(r.fields.challengeRating,/^\d+(\/\d+)?$/)}
  const a=get('Aboleth','creature');assert.equal(a.pageStart,258);assert.equal(a.fields.armorClass,'17');assert.equal(a.fields.hitPoints,'150');assert.equal(a.fields.challengeRating,'10')
  const d=get('Adult Red Dragon','creature');assert.equal(d.fields.hitPoints,'256');assert.equal(d.fields.challengeRating,'17')
})
it('includes 339 spells and maintains column order across spell boundaries',()=>{
  assert.equal(metadata.counts.spell,339)
  for(const r of catalog.filter(r=>r.kind==='spell')){assert.ok(Number(r.fields.level)>=0&&Number(r.fields.level)<=9);assert.ok(r.fields.school);assert.ok(r.fields.components);assert.equal((r.text.match(/^Casting Time:/gm)||[]).length,1)}
  const f=get('Fireball','spell');assert.equal(f.fields.level,'3');assert.equal(f.fields.range,'150 feet');assert.ok(!f.text.includes('Otherworldly Steed'));assert.ok(get('Find Steed','spell').text.includes('Otherworldly Steed'))
})
it('transcribes equipment tables and source page references',()=>{
  const d=get('Dagger','weapon');assert.equal(d.fields.damage,'1d4 Piercing');assert.equal(d.fields.mastery,'Nick');assert.equal(d.fields.cost,'2 GP');assert.equal(d.pageStart,91)
  const a=get('Plate Armor','armor');assert.equal(a.fields.armorClass,'18');assert.equal(a.fields.cost,'1,500 GP');assert.equal(a.pageStart,92)
  assert.equal(get('Acid','gear').fields.cost,'25 GP');assert.equal(metadata.counts['magic-item'],258)
})
it('searches categories case-insensitively without modifying source records',()=>{
  assert.ok(isCompendiumPage('Bestiary'));assert.equal(isCompendiumPage('constructor'),false);assert.equal(searchSrd(compendiumPages.Bestiary,'').length,330);assert.ok(searchSrd(['spell'],' FIREBALL ').some(r=>r.name==='Fireball'));assert.equal(searchSrd(['feat'],'zzz-no-match-zzz').length,0)
})
it('creates independent editable draft inputs with source attribution without altering the source',()=>{
  const r=get('Fireball','spell');const before=JSON.stringify(r);const draft=draftFromSrd(r);assert.ok(draft);assert.equal(draft.kind,'spell');assert.equal(draft.name,'Fireball (Copy)');assert.ok(draft.description.includes(metadata.attribution));draft.name='My Fireball';assert.equal(JSON.stringify(r),before);assert.equal(draftFromSrd(get('Fighter','class')),null)
})
it('formats every catalog entry into nonempty semantic blocks',()=>{
  for(const r of catalog){assert.ok(r.layout.length,r.name);for(const b of r.layout){if(b.type==='table'){assert.ok(b.rows.length,r.name);assert.ok(b.headerRows>=0&&b.headerRows<=b.rows.length);assert.ok(b.rows.every(row=>row.length>0),r.name)}else{assert.ok(b.text.trim(),r.name);assert.ok(!b.text.includes('\n'),r.name)}}}
})
it('renders all twelve class progression tables as twenty numbered levels',()=>{
  for(const r of catalog.filter(r=>r.kind==='class')){
    const t=r.layout.find(b=>b.type==='table'&&b.caption===`${r.name} Features`);assert.ok(t&&t.type==='table',r.name);assert.equal(t.headerRows,1,r.name);assert.equal(t.rows.length,21,r.name);assert.deepEqual(t.rows.slice(1).map(row=>row[0]),Array.from({length:20},(_,i)=>String(i+1)));assert.ok(t.rows.every(row=>row.length===t.rows[0].length),r.name)
  }
})
it('restores Ranger trait cells, exact progression values and interrupted prose',()=>{
  const r=get('Ranger','class');const traits=r.layout.find(b=>b.type==='table'&&b.caption==='Core Ranger Traits');assert.ok(traits&&traits.type==='table');assert.deepEqual(traits.rows[0],['Primary Ability','Dexterity and Wisdom']);assert.deepEqual(traits.rows[2],['Saving Throw Proficiencies','Strength and Dexterity']);const t=r.layout.find(b=>b.type==='table'&&b.caption==='Ranger Features');assert.ok(t&&t.type==='table');assert.deepEqual(t.rows[3],['3','+2','Ranger Subclass','2','4','3','—','—','—','—']);assert.deepEqual(t.rows[20],['20','+6','Foe Slayer','6','15','4','3','3','3','2']);assert.ok(r.layout.some(b=>b.type==='paragraph'&&b.text.includes('weapons of your choice with which you have proficiency')))
})
it('reflows spell and creature prose and preserves all six ability score rows',()=>{
  const f=get('Fireball','spell');assert.ok(f.layout.some(b=>b.type==='paragraph'&&b.text.includes('Each creature in a 20-foot-radius Sphere centered on that point')));assert.ok(f.layout.some(b=>b.type==='paragraph'&&b.lead==='Using a Higher-Level Spell Slot.'));for(const r of catalog.filter(r=>r.kind==='creature')){const a=r.layout.find(b=>b.type==='table'&&b.caption==='Ability Scores');assert.ok(a&&a.type==='table',r.name);assert.equal(a.rows.length,7,r.name);assert.deepEqual(a.rows.slice(1).map(row=>row[0]),['STR','DEX','CON','INT','WIS','CHA'],r.name)}
})
it('preserves cross-column Elf lineage cells and real magic item table headers',()=>{
  const e=get('Elf','species');const t=e.layout.find(b=>b.type==='table'&&b.caption==='Elven Lineages');assert.ok(t&&t.type==='table');assert.deepEqual(t.rows.find(row=>row[0]==='High Elf')?.slice(2),['Detect Magic','Misty Step']);assert.ok(!get('Gnome','species').text.includes('Detect Magic\nMisty Step'));const staff=get('Staff of Fire','magic-item').layout.find(b=>b.type==='table');assert.ok(staff&&staff.type==='table');assert.deepEqual(staff.rows[0],['Spell','Charge Cost','Spell','Charge Cost']);assert.deepEqual(staff.rows[2],['Fireball','3','',''])
})
