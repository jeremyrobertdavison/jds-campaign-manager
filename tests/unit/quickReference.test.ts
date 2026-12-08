// SPDX-License-Identifier: AGPL-3.0-only
import { it } from 'vitest'
import assert from 'node:assert/strict'
import { referenceEntries, homebrewEntries, filterWorkspace } from '../../src/shared/srd/workspaces'
import { entryKey, pageForEntry, searchReference, randomReference, referenceClipboard, emptyQuickReference, toggleFavorite, recordViewed, parseQuickReference, MAX_RECENT, MAX_FAVORITES } from '../../src/shared/srd/quickReference'
import { metadata } from '../../src/shared/srd/catalog'
import { parseBackupPreferences } from '../../src/main/backup/createBackup'
import type { ContentRecord } from '../../src/shared/content'
const fireball=referenceEntries.find(e=>e.name==='Fireball'&&e.kind==='spell')!
const local:ContentRecord={id:'aaaa1111-2222-4333-8444-555555555555',kind:'spell',name:'Fireball',description:'Personal unique phrase',status:'active',revisionId:'rev',createdAt:'2026-01-01',updatedAt:'2026-01-01',hasRevisionConflict:false}
it('ranks name matches above body matches across the entire catalog',()=>{
  const results=searchReference(referenceEntries,'Fireball');assert.equal(results[0].name,'Fireball');assert.ok(results.some(e=>e.kind!=='spell'));assert.equal(searchReference(referenceEntries,'').length,1316)
})
it('includes active local and package content but excludes archived and trashed records',()=>{
  const entries=[...referenceEntries,...homebrewEntries([local,{...local,id:'deleted',status:'deleted'},{...local,id:'archived',status:'archived'}])];assert.equal(searchReference(entries,'Personal unique phrase','local').length,1);assert.equal(searchReference(entries,'Personal unique phrase','srd').length,0);assert.equal(searchReference(entries,'Fireball').filter(e=>e.name==='Fireball').length,2)
})
it('routes every record including generic items and distinguishes source identities',()=>{
  for(const entry of referenceEntries)assert.ok(pageForEntry(entry));const copy=homebrewEntries([{...local,id:fireball.id}])[0];assert.notEqual(entryKey(copy),entryKey(fireball));assert.equal(pageForEntry(homebrewEntries([{...local,kind:'item'}])[0]),'Items & Equipment');assert.equal(pageForEntry(fireball),'Spells')
})
it('toggles favorites by stable key and round-trips preferences with limits',()=>{
  const initial=emptyQuickReference(), key=entryKey(fireball), p=toggleFavorite(initial,key);assert.deepEqual(initial.favorites,[]);assert.deepEqual(parseQuickReference(JSON.parse(JSON.stringify(p))),p);assert.deepEqual(toggleFavorite(p,key),initial);assert.throws(()=>parseQuickReference({favorites:Array(MAX_FAVORITES+1).fill(key),recent:[]}));assert.throws(()=>parseQuickReference({favorites:['bad'],recent:[]}))
})
it('deduplicates recently viewed records and bounds history to 30',()=>{
  let p=emptyQuickReference();for(const e of referenceEntries.slice(0,MAX_RECENT+5))p=recordViewed(p,entryKey(e));assert.equal(p.recent.length,MAX_RECENT);const key=p.recent[4];p=recordViewed(p,key);assert.equal(p.recent[0],key);assert.equal(new Set(p.recent).size,MAX_RECENT)
})
it('random selection uses the full filtered set and handles empty results',()=>{
  const dragons=filterWorkspace(referenceEntries.filter(e=>e.kind==='creature'),'','all',{creatureType:'Dragon'});assert.equal(randomReference(dragons,()=>0),dragons[0]);assert.equal(randomReference(dragons,()=>0.99999),dragons.at(-1));assert.equal(randomReference([]),undefined);assert.throws(()=>randomReference(dragons,()=>1))
})
it('copies normalized source text with required attribution and local mechanical fields',()=>{
  const text=referenceClipboard(fireball);assert.ok(text.includes(metadata.attribution));assert.ok(text.includes('Fireball'));assert.ok(text.includes('8d6'));const home=homebrewEntries([{...local,mechanics:{fields:{level:'3',school:'Evocation'}}}])[0];const copied=referenceClipboard(home);assert.ok(copied.includes('level: 3'));assert.ok(copied.includes(local.description))
})
it('accepts old backup preferences without inserting empty quick reference data',()=>{
  const old={theme:'dark',activeCampaignId:null};assert.deepEqual(parseBackupPreferences(old),old);const quickReference=toggleFavorite(emptyQuickReference(),entryKey(fireball));assert.deepEqual(parseBackupPreferences({...old,quickReference}),{...old,quickReference});assert.throws(()=>parseBackupPreferences({...old,quickReference:{favorites:['bad'],recent:[]}}))
})
