// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict'
import { it } from 'vitest'
import { emptyFeatures,newFeatureAssignment,newFeaturePool,validateCharacterFeatures,assignFeatureBundle,reconcileFeatureDesign,
  featureAvailability,useFeature,recoverFeatureResources,attemptFeatureRecharge } from '../../src/shared/characterFeatures'
import { newCharacterDraft,validateCharacter,duplicateCharacterDraft } from '../../src/shared/character'
import { abilityBundle,newAbility } from '../../src/shared/abilityTemplates'
import { newActivity } from '../../src/shared/abilityEditor'
import { removeCreatureComponent } from '../../src/shared/creatureWorkspace'
import { featureFromEntry } from '../../src/shared/featureSources'
import { referenceEntries } from '../../src/shared/srd/workspaces'
import type { CreatureComponent } from '../../src/shared/creatureDesign'

const fixture=()=>{
  const state=emptyFeatures()
  const first:CreatureComponent={...newAbility(),name:'Second Wind',activation:'bonus',usage:{max:3,recovery:'long-rest'},
    activities:[{...newActivity('healing','Heal'),kind:'healing',temporary:false,roll:{kind:'dice',formula:'1d10 + 5'}}]}
  const second:CreatureComponent={...newAbility(),name:'Focus action'}
  const third:CreatureComponent={...newAbility(),name:'Focus reaction',activation:'reaction'}
  const passive:CreatureComponent={...newAbility(),name:'Passive',activation:'passive',cost:0}
  const recharge:CreatureComponent={...newAbility(),name:'Recharge',recharge:{min:5}}
  state.design.components=[first,second,third,passive,recharge]
  state.pools=[{...newFeaturePool('focus'),name:'Focus',max:4,short:'all',long:'all'}]
  state.assignments=state.design.components.map(c=>newFeatureAssignment(c))
  state.assignments[0].short=1
  state.assignments[1]={...state.assignments[1],poolId:'focus',poolCost:2}
  state.assignments[2]={...state.assignments[2],poolId:'focus',poolCost:1}
  return validateCharacterFeatures(state)
}
it('shares a single pool across independent features and rejects excessive use without mutation',()=>{
  const s=fixture(),a=s.design.components[1].id,b=s.design.components[2].id
  const next=useFeature(useFeature(useFeature(s,a),b),b)
  assert.equal(next.pools[0].used,4);assert.equal(s.pools[0].used,0)
  assert.equal(featureAvailability(next,a),'Insufficient shared resources.')
  assert.throws(()=>useFeature(next,a),/Insufficient/)
  assert.equal(recoverFeatureResources(next,'short').pools[0].used,0)
})
it('tracks limited uses and partial short rest recovery, full long rest recovery',()=>{
  const s=fixture(),id=s.design.components[0].id
  const used=useFeature(useFeature(useFeature(s,id),id),id)
  assert.equal(used.assignments[0].used,3);assert.throws(()=>useFeature(used,id),/No uses/)
  assert.equal(recoverFeatureResources(used,'short').assignments[0].used,2)
  assert.equal(recoverFeatureResources(used,'long').assignments[0].used,0)
  assert.equal(recoverFeatureResources(used,'round').assignments[0].used,3)
})
it('rejects passive resource use and validates pool references, costs, grants and usage bounds',()=>{
  const s=fixture(),id=s.design.components[3].id
  assert.throws(()=>useFeature(s,id),/Passive/)
  for(const assignments of [
    s.assignments.map((a,i)=>i===3?{...a,poolId:'focus',poolCost:1}:a),
    s.assignments.map((a,i)=>i===1?{...a,poolId:'missing'}:a),
    s.assignments.map((a,i)=>i===1?{...a,poolCost:0}:a),
    s.assignments.map((a,i)=>i===0?{...a,used:4}:a),
    s.assignments.map((a,i)=>i<2?{...a,grantId:'duplicate'}:a),
    s.assignments.map((a,i)=>i===0?{...a,short:0}:a),
    s.assignments.slice(1)
  ])assert.throws(()=>validateCharacterFeatures({...s,assignments}))
  assert.throws(()=>validateCharacterFeatures({...s,pools:[{...s.pools[0],used:5}]}))
})
it('rolls a real bounded recharge attempt without restoring other resources',()=>{
  const s=fixture(),id=s.design.components[4].id,used=useFeature(s,id)
  assert.equal(used.assignments[4].charged,false)
  assert.throws(()=>useFeature(used,id),/Recharge/)
  const fail=attemptFeatureRecharge(used,id,()=>4)
  assert.equal(fail.roll,4);assert.equal(fail.recharged,false)
  const success=attemptFeatureRecharge(fail.state,id,()=>5)
  assert.equal(success.recharged,true);assert.equal(success.state.assignments[4].charged,true)
  assert.deepEqual(success.state.pools,used.pools);assert.throws(()=>attemptFeatureRecharge(success.state,id),/No recharge/)
})
it('copies full reusable ability sequences with fresh identities and remapped dependency references',()=>{
  const attack:CreatureComponent={...newAbility(),name:'Attack',activities:[newActivity('attack','Attack')]}
  const sequence:CreatureComponent={...newAbility(),name:'Sequence',activities:[{id:crypto.randomUUID(),kind:'sequence',name:'Sequence',steps:[{componentId:attack.id,count:2}]}]}
  const bundle=abilityBundle({version:1,components:[attack,sequence]},sequence.id)
  const s=assignFeatureBundle(emptyFeatures(),bundle),copyRoot=s.design.components[0],copyAttack=s.design.components[1]
  assert.notEqual(copyRoot.id,sequence.id);assert.notEqual(copyAttack.id,attack.id)
  const activity=copyRoot.activities[0];assert.equal(activity.kind,'sequence')
  if(activity.kind==='sequence')assert.equal(activity.steps[0].componentId,copyAttack.id)
  assert.throws(()=>removeCreatureComponent(s.design,copyAttack.id),/referenced/)
  copyAttack.name='Changed';assert.equal(attack.name,'Attack')
})
it('imports an actual SRD feat as attributed manual reference, not an automatic grant',()=>{
  const e=referenceEntries.find(x=>x.kind==='feat'&&x.name==='Alert');assert.ok(e)
  const f=featureFromEntry(e),s=assignFeatureBundle(emptyFeatures(),f.bundle,f.category)
  const c=s.design.components[0];assert.equal(c.name,e.name);assert.equal(c.origin?.recordId,e.id)
  assert.ok(c.origin?.attribution);assert.equal(c.activation,'passive');assert.equal(c.review,'manual')
  assert.equal(c.activities.length,0);assert.equal(s.assignments[0].category,'feat')
  c.description='Edited';assert.notEqual(e.reference?.text,'Edited')
})
it('reconciles resource settings when editing or removing components and preserves independent copies',()=>{
  const s=fixture(),used=useFeature(useFeature(s,s.design.components[0].id),s.design.components[0].id)
  const changed=reconcileFeatureDesign(used,{...used.design,components:used.design.components.map((c,i)=>i===0?{...c,usage:{max:1,recovery:'long-rest'}}:c)})
  assert.equal(changed.assignments[0].used,1)
  const removed=reconcileFeatureDesign(changed,removeCreatureComponent(changed.design,changed.design.components[0].id))
  assert.equal(removed.assignments.length,4);assert.equal(removed.pools.length,1)
  const old=newCharacterDraft('character');assert.deepEqual(validateCharacter(old),old)
  const record={...old,features:s},copy=duplicateCharacterDraft(record)
  copy.features!.pools[0].used=3;copy.features!.design.components[0].name='Changed'
  assert.equal(record.features.pools[0].used,0);assert.equal(record.features.design.components[0].name,'Second Wind')
})
it('supports full, partial and no recovery for shared pools and explicit turn, round and day resources',()=>{
  const s=fixture(),c=s.design.components[0]
  s.pools[0]={...s.pools[0],used:4,short:1,long:'none'}
  assert.equal(recoverFeatureResources(s,'short').pools[0].used,3)
  assert.equal(recoverFeatureResources(s,'long').pools[0].used,4)
  for(const period of ['turn','round','day'] as const){
    c.usage={max:3,recovery:period};s.assignments[0]={...s.assignments[0],used:2,short:null,long:null}
    assert.equal(recoverFeatureResources(s,period).assignments[0].used,0)
  }
})
