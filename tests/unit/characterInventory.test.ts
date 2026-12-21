// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { it } from 'vitest'
import { newCharacterDraft, duplicateCharacterDraft, validateCharacter } from '../../src/shared/character'
import { emptyInventory, newInventoryItem, inventoryTotals, equipmentArmorClass, weaponRolls, validateInventory } from '../../src/shared/characterInventory'
import { inventoryItemFromEntry, parseInventoryArmor, parseInventoryWeight } from '../../src/shared/inventorySources'
import { referenceEntries, homebrewEntries } from '../../src/shared/srd/workspaces'
import { rollDice } from '../../src/shared/dice'
import type { ContentRecord } from '../../src/shared/content'
const base=()=>({...newCharacterDraft('character'),level:5,abilityScores:{str:18,dex:16,con:12,int:10,wis:10,cha:10},inventory:emptyInventory()})
it('calculates known weight, coin weight, size-based carrying capacity and unknown weights',()=>{
  const r=base();r.inventory.size='Medium';r.inventory.coins.gp=100
  r.inventory.items=[{...newInventoryItem('a'),weight:3,quantity:4},newInventoryItem('b')]
  assert.deepEqual(inventoryTotals(r),{knownWeight:14,unknownStacks:1,capacity:270,coinCount:100,attuned:0,overweight:false})
  r.inventory.size='Tiny';assert.equal(inventoryTotals(r).capacity,135)
  r.inventory.size='Large';assert.equal(inventoryTotals(r).capacity,540)
  r.inventory.capacityOverride=10;assert.equal(inventoryTotals(r).overweight,true)
})
it('parses bounded SRD weights and conventional armor expressions without guessing',()=>{
  for(const [s,n] of [['3 lb.',3],['1½ lb.',1.5],['½ lb.',.5],['1/2 lb.',.5],['0.25 lb.',.25],['—',null],['Varies',null]] as const)assert.equal(parseInventoryWeight(s),n)
  assert.deepEqual(parseInventoryArmor('14 + Dex modifier (max 2)'),{mode:'dex',base:14,dexCap:2})
  assert.deepEqual(parseInventoryArmor('16'),{mode:'fixed',base:16,dexCap:null})
  assert.deepEqual(parseInventoryArmor('+2'),{mode:'shield',base:2,dexCap:null})
  assert.equal(parseInventoryArmor('Special'),null)
})
it('uses manual AC override, explicit standard mode, capped Dexterity and one shield',()=>{
  const r=base();assert.equal(equipmentArmorClass(r).value,null);r.inventory.armorMode='standard'
  assert.equal(equipmentArmorClass(r).value,13)
  const armor={...newInventoryItem('armor','armor'),equipped:true,armor:{mode:'dex' as const,base:14,dexCap:2}}
  const shield={...newInventoryItem('shield','armor'),equipped:true,armor:{mode:'shield' as const,base:2,dexCap:null}}
  r.inventory.items=[armor,shield];assert.equal(equipmentArmorClass(r).value,18)
  r.abilityScores.dex=8;assert.equal(equipmentArmorClass(r).value,15)
  r.inventory.items.push({...shield,id:'shield2'});assert.equal(equipmentArmorClass(r).value,null)
  assert.equal(equipmentArmorClass({...r,armorClass:21}).value,21)
})
it('calculates equipped weapon attacks and damage using explicit proficiency and ability',()=>{
  const r=base(),w={...newInventoryItem('sword','weapon'),equipped:true}
  w.weapon={...w.weapon!,ability:'str',proficient:true,damage:'1d8',damageType:'Slashing',magicBonus:1}
  assert.deepEqual(weaponRolls(r,w),{attack:'1d20 + 8',damage:'1d8 + 5',flatDamage:null})
  assert.equal(rollDice(weaponRolls(r,w).attack!,()=>10).total,18)
  w.weapon.proficient=false;assert.equal(weaponRolls(r,w).attack,'1d20 + 5')
  w.weapon.proficient=null;assert.equal(weaponRolls(r,w).attack,null)
  w.weapon.attackOverride=0;assert.equal(weaponRolls(r,w).attack,'1d20')
  w.weapon.damageBonusOverride=0;assert.equal(weaponRolls(r,w).damage,'1d8')
  w.weapon.damage='1';assert.equal(weaponRolls(r,w).flatDamage,1)
  w.requiresAttunement=true;assert.equal(weaponRolls(r,w).attack,null)
  w.attuned=true;assert.equal(weaponRolls(r,w).attack,'1d20')
  w.equipped=false;assert.equal(weaponRolls(r,w).attack,null)
})
it('copies an actual SRD weapon with source identity, attribution and independent editable mechanics',()=>{
  const e=referenceEntries.find(x=>x.kind==='weapon'&&x.name.toLowerCase()==='longsword')
  assert.ok(e)
  const item=inventoryItemFromEntry(e,'sword')
  assert.equal(item.name,e.name);assert.equal(item.source.kind,'srd');assert.equal(item.source.id,e.id)
  assert.ok(item.source.attribution.includes('5.2.1')||item.source.attribution.includes('Creative Commons'))
  assert.equal(item.weapon?.damage,'1d8');assert.equal(item.weight,3)
  item.source.fields.damage='changed';assert.notEqual(e.fields.damage,'changed')
})
it('copies local item revisions without altering compendium mechanics',()=>{
  const record:ContentRecord={id:'local-item',revisionId:'revision-1',name:'Moonblade',description:'Custom weapon',kind:'item',
    status:'active',createdAt:'2026-12-20',updatedAt:'2026-12-20',hasRevisionConflict:false,
    mechanics:{fields:{itemType:'weapon',category:'Martial Melee Weapons',damage:'1d8 Slashing',weight:'3 lb.',bonus:'2'}}}
  const e=homebrewEntries([record])[0],item=inventoryItemFromEntry(e,'copy')
  assert.equal(item.source.revisionId,record.revisionId);assert.equal(item.weapon?.magicBonus,2)
  item.weapon!.damage='2d8';assert.equal(record.mechanics!.fields.damage,'1d8 Slashing')
})
it('rejects duplicate IDs, repeated grant IDs, invalid quantities, bad dice and invalid currency',()=>{
  const i=emptyInventory(),item=newInventoryItem('a','weapon')
  for(const bad of [{...i,items:[item,item]},{...i,items:[{...item,grantId:'grant'},{...item,id:'b',grantId:'grant'}]},
    {...i,items:[{...item,quantity:0}]},{...i,coins:{...i.coins,gp:-1}},{...i,items:[{...item,weapon:{...item.weapon!,damage:'eval()'}}]}])assert.throws(()=>validateInventory(bad))
  assert.deepEqual(validateInventory(i),i)
})
it('preserves optional legacy fields and independently clones inventory data',()=>{
  const old=newCharacterDraft('npc');assert.deepEqual(validateCharacter(old),old)
  const r=base();r.inventory.items=[{...newInventoryItem('a'),quantity:2}];r.inventory.coins.gp=100
  const copy=duplicateCharacterDraft(r);copy.inventory!.items[0].quantity=1;copy.inventory!.coins.gp=5
  assert.equal(r.inventory.items[0].quantity,2);assert.equal(r.inventory.coins.gp,100)
})
