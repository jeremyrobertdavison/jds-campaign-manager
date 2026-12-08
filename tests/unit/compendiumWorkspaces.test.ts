// SPDX-License-Identifier: AGPL-3.0-only
import { it } from 'vitest'
import assert from 'node:assert/strict'
import { catalog, compendiumPages, isCompendiumPage, searchSrd } from '../../src/shared/srd/catalog'
import { referenceEntries, homebrewEntries, filtersFor, filterOptions, filterWorkspace, sortWorkspace, classLevelReference } from '../../src/shared/srd/workspaces'
import type { ContentRecord } from '../../src/shared/content'
const get=(name:string,kind:string)=>{const r=referenceEntries.find(e=>e.name===name&&e.kind===kind);assert.ok(r,`${kind}: ${name}`);return r}
const kind=(k:string)=>referenceEntries.filter(e=>e.kind===k)
const filter=(k:string,f:Record<string,string>)=>filterWorkspace(kind(k),'','all',f)
it('keeps all 1316 references and stable source identities without modifying catalog records',()=>{
  assert.equal(referenceEntries.length,1316);assert.deepEqual(referenceEntries.map(e=>e.id),catalog.map(r=>r.id));assert.ok(referenceEntries.every(e=>e.source==='srd'&&e.reference&&!e.content));assert.ok(!Object.hasOwn(catalog.find(r=>r.name==='Fireball')!.fields,'classes'))
})
it('derives complete creature filter metadata, including fractional CRs, swarms and alternate sizes',()=>{
  const creatures=kind('creature');for(const r of creatures){for(const key of ['size','creatureType','alignment','challengeRating'])assert.ok(r.facets[key]?.length,`${r.name}: ${key}`)}
  assert.deepEqual(get('Bandit','creature').facets.size,['Small','Medium']);assert.deepEqual(get('Bandit','creature').facets.creatureType,['Humanoid']);assert.deepEqual(get('Swarm of Bats','creature').facets.creatureType,['Beast']);assert.ok(filter('creature',{challengeRating:'1/4'}).length>0)
  assert.ok(filter('creature',{creatureType:'Dragon',size:'Huge',alignment:'Chaotic Evil'}).some(r=>r.name==='Adult Red Dragon'))
  const cr=filterOptions(creatures,filtersFor('creature')[0]);assert.deepEqual(cr.slice(0,4),['0','1/8','1/4','1/2'])
})
it('derives class membership from every spell header and handles multiline class lists',()=>{
  const spells=kind('spell');for(const r of spells){assert.ok(r.facets.classes?.length,r.name);assert.ok(r.facets.classes.every(v=>['Bard','Cleric','Druid','Paladin','Ranger','Sorcerer','Warlock','Wizard'].includes(v)),r.name)}
  assert.ok(get('Aid','spell').facets.classes.includes('Ranger'));assert.ok(filter('spell',{level:'3',school:'Evocation',classes:'Wizard'}).some(r=>r.name==='Fireball'));assert.ok(!filter('spell',{classes:'Cleric'}).some(r=>r.name==='Fireball'))
})
it('filters concentration and ritual from spellcasting metadata rather than body text',()=>{
  assert.equal(get('Detect Magic','spell').fields.ritual,'Yes');assert.equal(get('Detect Magic','spell').fields.concentration,'Yes');assert.equal(get('Fireball','spell').fields.concentration,'No');assert.equal(get('Fireball','spell').fields.ritual,'No');assert.ok(filter('spell',{ritual:'Yes',concentration:'Yes'}).some(r=>r.name==='Detect Magic'))
})
it('filters magic item types, rarity variants and attunement declarations',()=>{
  assert.ok(kind('magic-item').every(r=>r.facets.category?.length&&r.facets.rarity?.length&&r.facets.attunement?.length));assert.deepEqual(get('Amulet of the Planes','magic-item').facets.rarity,['Very Rare']);assert.ok(filter('magic-item',{rarity:'Very Rare',attunement:'Required'}).some(r=>r.name==='Amulet of the Planes'));assert.ok(!filter('magic-item',{rarity:'Rare'}).some(r=>r.name==='Amulet of the Planes'));assert.ok(filter('magic-item',{rarity:'Legendary'}).some(r=>r.name==='Belt of Giant Strength'));assert.equal(get('Bag of Holding','magic-item').fields.attunement,'Not indicated')
})
it('combines weapon mastery, damage and property filters',()=>{
  assert.ok(filter('weapon',{mastery:'Nick',damageType:'Piercing',properties:'Finesse'}).some(r=>r.name==='Dagger'));assert.ok(!filter('weapon',{mastery:'Nick',properties:'Heavy'}).some(r=>r.name==='Dagger'));assert.ok(kind('weapon').every(r=>r.facets.mastery?.length))
})
it('sorts costs across denominations and numerical weights without treating unknown values as zero',()=>{
  const records=['Club','Dagger','Longsword'].map(name=>get(name,'weapon'));assert.deepEqual(sortWorkspace(records,'cost').map(r=>r.name),['Club','Dagger','Longsword']);assert.deepEqual(sortWorkspace(records,'cost',true).map(r=>r.name),['Longsword','Dagger','Club']);const gear=kind('gear');assert.ok(gear.some(r=>r.fields.weight==='1/2 lb.'));assert.ok(sortWorkspace(gear,'weight').slice(-1)[0].facets.weightBand.includes('Unspecified / varies'));assert.ok(sortWorkspace(gear,'cost',true).slice(-1)[0].facets.costBand.includes('Unspecified / varies'))
  assert.ok(filter('armor',{armorClass:'18',costBand:'Over 100 GP'}).some(r=>r.name==='Plate Armor'))
})
it('exposes all classes, species and backgrounds with source-derived filters',()=>{
  for(const r of kind('class'))assert.ok(r.fields.subclass&&r.fields.primaryAbility,r.name);assert.equal(get('Ranger','class').fields.subclass,'Hunter');assert.ok(filter('species',{size:'Small'}).some(r=>r.name==='Human'));assert.ok(filter('species',{speed:'35 feet'}).some(r=>r.name==='Goliath'));assert.ok(filter('background',{abilityScores:'Wisdom',skills:'Insight'}).some(r=>r.name==='Acolyte'));assert.ok(filter('feat',{category:'Origin',prerequisite:'None listed'}).some(r=>r.name==='Alert'))
})
it('shows a selected class progression row and labeled base features without changing the complete reference',()=>{
  const r=get('Ranger','class').reference!,before=JSON.stringify(r);const detail=classLevelReference(r,'1');const t=detail.layout.find(b=>b.type==='table'&&b.caption==='Ranger Features');assert.ok(t&&t.type==='table');assert.equal(t.rows.length,2);assert.equal(t.rows[1][0],'1');assert.ok(detail.layout.some(b=>b.type==='heading'&&b.text==='Level 1: Favored Enemy'));assert.ok(!detail.layout.some(b=>b.type==='heading'&&b.text.startsWith('Level 2:')));assert.equal(JSON.stringify(r),before);assert.equal(classLevelReference(r,'all'),r)
})
it('organizes rules by original chapter page ranges and keeps conditions independently accessible',()=>{
  assert.ok(kind('rule').every(r=>r.facets.category?.length));assert.equal(kind('condition').length,15);assert.equal(get('Ability Check','rule').fields.category,'Rules Glossary');assert.ok(filter('rule',{category:'Gameplay Toolbox'}).length>0)
})
it('combines active local drafts and imported records with reference search and source filters',()=>{
  const local:ContentRecord={id:'local',revisionId:'r1',kind:'spell',name:'Fireball',description:'My personal spell.',status:'active',createdAt:'2026-01-01',updatedAt:'2026-01-01',hasRevisionConflict:false};const imported:ContentRecord={...local,id:'imported',packages:[{id:'p',name:'Test package',author:'Author',version:'1',description:'',license:'',publisherInstallationId:'publisher'}]};const entries=homebrewEntries([local,imported,{...local,id:'trash',status:'deleted'},{...local,id:'archived',status:'archived'}]);assert.deepEqual(entries.map(e=>e.source),['homebrew','package']);const both=[get('Fireball','spell'),...entries];assert.equal(filterWorkspace(both,'fireball','all',{}).length,3);assert.equal(filterWorkspace(both,'personal','homebrew',{}).length,1);assert.equal(filterWorkspace(both,'test package','package',{}).length,1);assert.equal(filterWorkspace(both,'','all',{level:'3'}).length,1);assert.equal(filterWorkspace(both,'','srd',{}).length,1)
})

it('routes classes, species and backgrounds to independent compendium pages without losing records',()=>{
  const expected=[['Classes','class',12],['Species','species',9],['Backgrounds','background',4]] as const
  for(const [page,category,count] of expected){
    assert.ok(isCompendiumPage(page));assert.deepEqual(compendiumPages[page],[category]);const records=searchSrd(compendiumPages[page],'');assert.equal(records.length,count);assert.ok(records.every(r=>r.kind===category));assert.ok(filtersFor(category).length>0)
  }
  assert.equal(isCompendiumPage('Classes & Species'),false)
  const routed=Object.values(compendiumPages).flatMap(categories=>searchSrd(categories,''));assert.equal(routed.length,catalog.length);assert.equal(new Set(routed.map(r=>r.id)).size,catalog.length)
})
