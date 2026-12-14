// SPDX-License-Identifier: AGPL-3.0-only
import { it, expect } from 'vitest'
import { catalog } from '../../src/shared/srd/catalog'
import { creatureDesignFromSrd } from '../../src/shared/srd/workspaces'
import { addLibraryAbility, deserializeAbility, prepareLibraryAbility, serializeAbility } from '../../src/shared/abilityLibrary'
import { componentText, type CreatureComponent } from '../../src/shared/creatureDesign'
import { splitDiceText } from '../../src/shared/dice'
import { newCreatureDraft, creatureSaveInput } from '../../src/shared/creatureWorkspace'
it('extracts and independently transfers the actual SRD Aboleth Tentacle',()=>{
 const source=creatureDesignFromSrd(catalog.find(r=>r.name==='Aboleth')!)!.mechanics!.creatureDesign!.components.find(c=>c.name==='Tentacle')!
 expect(source).toBeDefined()
 const before=JSON.stringify(source),prepared=prepareLibraryAbility(source)
 const copy=addLibraryAbility({version:1,components:[]},deserializeAbility(serializeAbility(prepared))).components[0]
 const attack=copy.activities.find(a=>a.kind==='attack')
 expect(attack).toBeDefined()
 if(attack?.kind!=='attack')throw Error('Missing attack')
 expect(attack.bonus).toBe(9)
 expect(attack.target?.reach).toBeGreaterThan(0)
 expect(attack.damage.length).toBeGreaterThan(0)
 expect(copy.id).not.toBe(source.id)
 expect(copy.activities[0].id).not.toBe(prepared.activities[0].id)
 expect(splitDiceText(componentText(copy)).some(p=>p.formula)).toBe(true)
 copy.name='Reskinned Tentacle'
 expect(JSON.stringify(source)).toBe(before)
 const draft=newCreatureDraft();draft.mechanics.creatureDesign.components=[copy]
 expect(creatureSaveInput(draft,draft).mechanics.creatureDesign.components[0]).toEqual(copy)
})
it('preserves structured activation, usage, damage, and review and rejects invalid payloads',()=>{
 const c:CreatureComponent={id:crypto.randomUUID(),name:'Test',activation:'reaction',cost:1,description:'When attacked.',review:'structured',usage:{max:2,recovery:'day'},activities:[{id:crypto.randomUUID(),kind:'save',name:'Save',ability:'dex',dc:15,onSuccess:'half',damage:[{type:'Fire',roll:{kind:'dice',formula:'2d6'}}]}]}
 const copy=addLibraryAbility({version:1,components:[]},deserializeAbility(serializeAbility(c))).components[0]
 expect(copy.usage).toEqual(c.usage)
 expect(copy.activation).toBe('reaction')
 expect(copy.activities[0]).toEqual({...c.activities[0],id:copy.activities[0].id})
 expect(()=>deserializeAbility('{"name":"text only"}')).toThrow()
})
