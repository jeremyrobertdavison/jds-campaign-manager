// SPDX-License-Identifier: AGPL-3.0-only
import { it, expect } from 'vitest'
import { combatProfile, defenseProfile, estimateChallenge, applyRecommendedCr, crOptions, crLabels, type CrBenchmark } from '../../src/shared/crEstimator'
import { srdCrBenchmarks } from '../../src/shared/crBenchmarks'
import { newAbility } from '../../src/shared/abilityTemplates'
import { newActivity } from '../../src/shared/abilityEditor'
import { derivedCreatureStats, type CreatureComponent, type CreatureDesign } from '../../src/shared/creatureDesign'
import { validateMechanics } from '../../src/shared/mechanics'
import { catalog } from '../../src/shared/srd/catalog'
import { creatureDesignFromSrd } from '../../src/shared/srd/workspaces'
import { prepareLibraryAbility } from '../../src/shared/abilityLibrary'
const design=(...components:CreatureComponent[]):CreatureDesign=>({version:1,components})
const strike=(damage:number,activation:CreatureComponent['activation']='action'):CreatureComponent=>({...newAbility(),name:'Strike',activation,cost:1,review:'structured',activities:[{id:crypto.randomUUID(),kind:'attack',name:'Strike',mode:'melee',attackType:'weapon',bonus:5,damage:[{type:'Fire',roll:{kind:'fixed',value:damage}}]}]})
const refs:CrBenchmark[]=crLabels.map((cr,i)=>({cr,hp:5+10*i,ac:12,dpr:1+5*i,attack:5,dc:13,defenseSamples:4,offenseSamples:4}))
it('schedules the best standard action without counting every attack separately',()=>{
 const a=strike(10),b=strike(20)
 expect(combatProfile(design(a,b)).roundDamage).toEqual([20,20,20])
 const seq=newActivity('sequence','Multiattack');if(seq.kind!=='sequence')throw Error()
 const root={...newAbility(),name:'Multiattack',review:'structured' as const,activities:[{...seq,steps:[{componentId:a.id,count:2},{componentId:b.id,count:1}]}]}
 expect(combatProfile(design(a,b,root)).dpr).toBe(40)
})
it('models independent bonus, reaction, legendary and lair budgets',()=>{
 const d=design(strike(10),strike(4,'bonus'),strike(6,'reaction'),strike(3,'legendary'),strike(8,'lair'))
 expect(combatProfile(d).dpr).toBe(26)
 expect(combatProfile(d,{legendaryBudget:0,reactionChance:0,areaTargets:1,includeLair:true}).dpr).toBe(22)
})
it('uses limited resources and expected recharge without exceeding the action budget',()=>{
 const a={...strike(30),usage:{max:1,recovery:'day' as const}},b=strike(10)
 expect(combatProfile(design(a,b)).roundDamage).toEqual([30,10,10])
 const c={...strike(30),recharge:{min:5}}
 expect(combatProfile(design(c,b)).dpr).toBeCloseTo(190/9)
})
it('does not stack temporary HP and adjusts effective HP for damage defenses',()=>{
 const heal={...newAbility(),activation:'legendary' as const,cost:1,review:'structured' as const,activities:[{id:crypto.randomUUID(),kind:'healing' as const,name:'Ward',temporary:true,roll:{kind:'fixed' as const,value:10}}]}
 const p=combatProfile(design(strike(10),heal))
 expect(p.temporary).toBe(10)
 expect(defenseProfile({hitPoints:'100',armorClass:'15',resistances:'Fire'},p).effectiveHp).toBeGreaterThan(110)
})
it('does not recommend CR for an incomplete creature; preserves assigned CR and overrides',()=>{
 expect(estimateChallenge({},design(),refs).recommended).toBeUndefined()
 const fields={hitPoints:'45',armorClass:'12',challengeRating:'9',experiencePoints:'99',proficiencyBonus:'7'}
 const e=estimateChallenge(fields,design(strike(21)),refs)
 expect(e.recommended).toBe('1')
 expect(fields.challengeRating).toBe('9')
 const applied=applyRecommendedCr(fields,e.recommended!)
 expect(derivedCreatureStats(applied).xp).toBe(99)
 expect(derivedCreatureStats(applied).proficiency).toBe(7)
 expect(derivedCreatureStats(applyRecommendedCr({},'5')).xp).toBe(1800)
})
it('validates persistent options and flags manual mechanics',()=>{
 const fields=validateMechanics('creature',{fields:{crLegendaryBudget:'2',crReactionPercent:'75',crAreaTargets:'3',crIncludeLair:'Yes'}}).fields
 expect(crOptions(fields)).toEqual({legendaryBudget:2,reactionChance:.75,areaTargets:3,includeLair:true})
 expect(()=>validateMechanics('creature',{fields:{crLegendaryBudget:'11'}})).toThrow()
 expect(combatProfile(design({...strike(10),review:'manual'})).warnings.join(' ')).toContain('mechanical review')
})
it('builds a finite monotonic reference ladder and analyzes representative SRD creatures',()=>{
 const b=srdCrBenchmarks()
 expect(b.map(x=>x.cr)).toEqual(crLabels)
 expect(b.reduce((n,x)=>n+x.defenseSamples,0)).toBeGreaterThan(0)
 expect(b.reduce((n,x)=>n+x.offenseSamples,0)).toBeGreaterThan(0)
 b.forEach((x,i)=>{expect(Number.isFinite(x.dpr)).toBe(true);if(i){expect(x.hp).toBeGreaterThanOrEqual(b[i-1].hp);expect(x.dpr).toBeGreaterThanOrEqual(b[i-1].dpr)}})
 for(const name of ['Aboleth','Adult Red Dragon']){
  const record=catalog.find(x=>x.kind==='creature'&&x.name===name)!
  const input=creatureDesignFromSrd(record)!,m=input.mechanics!
  const e=estimateChallenge(m.fields,{...m.creatureDesign!,components:m.creatureDesign!.components.map(c=>prepareLibraryAbility(c))},b)
  expect(e.defensive).toBeDefined();expect(e.warnings.length).toBeGreaterThan(0)
  expect(e.recommended===undefined||crLabels.includes(e.recommended)).toBe(true)
 }
})
