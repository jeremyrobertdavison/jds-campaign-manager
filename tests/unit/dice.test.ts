// SPDX-License-Identifier: AGPL-3.0-only
import { it } from 'vitest'
import assert from 'node:assert/strict'
import { parseDice, rollDice, splitDiceText } from '../../src/shared/dice'
import { catalog } from '../../src/shared/srd/catalog'

it('rolls dice and signed modifiers with individual results and a correct total',()=>{
 const values=[6,2,4];const r=rollDice('2d6 + 1d4 − 3',()=>values.shift()!)
 assert.equal(r.total,9);assert.deepEqual(r.terms.map(t=>t.subtotal),[8,4,-3]);assert.deepEqual(r.terms[0].rolls,[6,2])
})
it('supports omitted counts, uppercase D, percentile dice and signed first terms',()=>{
 assert.equal(rollDice('D20 + d% - 2',s=>s).total,118)
 assert.equal(rollDice('-d4 + 5',()=>2).total,3)
 assert.equal(rollDice('5 + d6',()=>1).total,6)
})
it('rejects malformed, oversized, nonnumeric and executable expressions before rolling',()=>{
 for(const f of ['','3','0d6','1d0','1d1','101d6','60d6+41d8','1d10001','d6+1000001','2d6+','2d6*3','d6kh1','2d6+2.5','d6+alert(1)','d6\n+d8','d6'.repeat(100)]){
   assert.throws(()=>rollDice(f,()=>{throw new Error('must not draw')}),e=>e instanceof Error&&e.message!=='must not draw',f)
 }
})
it('rejects invalid results from an injected RNG',()=>{
 for(const v of [0,7,NaN,1.5])assert.throws(()=>rollDice('d6',()=>v),/Invalid random/)
})
it('extracts formulas in prose without changing whitespace, punctuation, or fixed averages',()=>{
 const text='Hit: 13 (2d8 + 4) Fire damage.\nRecharge: D6. Add 1d4−2 or d20.'
 const parts=splitDiceText(text);assert.equal(parts.map(p=>p.text).join(''),text)
 assert.deepEqual(parts.flatMap(p=>p.formula?[p.formula]:[]),['2d8 + 4','D6','1d4−2','d20'])
})
it('does not link embedded identifiers or partial unsupported dice arithmetic',()=>{
 for(const text of ['abc2d6','2d6kh1','2d6*3','2*2d6','2d6 + 2.5','2d6+3d','2d6/2','101d6','2d6.5','v1d6','10 gp'])assert.equal(splitDiceText(text).some(p=>p.formula),false,text)
})
it('links common SRD hit dice, spell damage, weapon damage and table dice',()=>{
 for(const [name,kind,expected] of [['Fireball','spell','8d6'],['Dagger','weapon','1d4'],['Aboleth','creature','20d10'],['Ranger','class','D10']]){
 const record=catalog.find(r=>r.name===name&&r.kind===kind);assert.ok(record,name)
 const lines=record.layout.flatMap(b=>b.type==='table'?b.rows.flat():[b.text])
 assert.ok(lines.flatMap(splitDiceText).some(p=>p.formula?.includes(expected)),`${name}: ${expected}`)
 }
})
it('preserves every source block and validates every clickable formula in the catalog',()=>{
 let links=0
 for(const r of catalog)for(const b of r.layout)for(const line of b.type==='table'?b.rows.flat():[b.text]){
 const parts=splitDiceText(line);assert.equal(parts.map(p=>p.text).join(''),line)
 for(const p of parts)if(p.formula){parseDice(p.formula);links++}
 }
 assert.ok(links>1000,`Detected ${links} formulas`)
})
it('platform random rolls always produce integers within bounds',()=>{
 const r=rollDice('100d20');assert.ok(r.terms[0].rolls?.every(n=>Number.isInteger(n)&&n>=1&&n<=20));assert.ok(r.total>=100&&r.total<=2000)
})
it('links labeled attack modifiers while preserving their visible text and rolling one d20',()=>{
 const text='Tentacle. Melee Attack Roll: +9, reach 15 ft. Hit: 12 (2d6 + 5) Bludgeoning damage.'
 const parts=splitDiceText(text)
 assert.equal(parts.map(p=>p.text).join(''),text)
 assert.deepEqual(parts.filter(p=>p.formula),[{text:'+9',formula:'1d20 + 9'},{text:'2d6 + 5',formula:'2d6 + 5'}])
 assert.equal(rollDice(parts.find(p=>p.text==='+9')!.formula!,()=>13).total,22)
 for(const [input,expected] of [['Ranged Attack Roll: −2, range 60 ft.','1d20 - 2'],['Melee or Ranged Attack Roll: +0, reach 5 ft.','1d20 + 0'],['Melee Weapon Attack: +7 to hit','1d20 + 7'],['Ranged Spell Attack: + 4 to hit','1d20 + 4'],['Melee Attack Roll:\u00a0+9 (with Advantage if Grappled)','1d20 + 9']]){
  const p=splitDiceText(input);assert.equal(p.map(x=>x.text).join(''),input);assert.deepEqual(p.flatMap(x=>x.formula?[x.formula]:[]),[expected])
 }
})
it('does not treat nonattack bonuses, automatic hits, symbolic bonuses or malformed modifiers as attack rolls',()=>{
 for(const text of ['AC 17; Initiative +9; PB +4; DC 15; STR +5','Gain a +2 bonus to attack rolls.','Melee Attack Roll: Automatic hit','Melee Attack Roll: Bonus equals your spell attack modifier','Attack Roll: +9.5','Attack Roll: +9x','Attack Roll: +9 + Strength modifier','Attack Roll: +9 × 2','Attack Roll: +1000001'])assert.equal(splitDiceText(text).some(p=>p.formula),false,text)
 assert.deepEqual(splitDiceText('Attack Roll: 1d20 + 9').flatMap(p=>p.formula?[p.formula]:[]),['1d20 + 9'])
})
it('links every explicitly numbered creature attack in the bundled SRD without changing text',()=>{
 let count=0
 for(const r of catalog.filter(r=>r.kind==='creature'))for(const b of r.layout){
  if(b.type==='table')continue
  const matches=Array.from(b.text.matchAll(/\bAttack Roll:\s*([+−-]\d+)/g))
  const parts=splitDiceText(b.text);assert.equal(parts.map(p=>p.text).join(''),b.text)
  for(const m of matches){const bonus=Number(m[1].replace('−','-'));assert.ok(parts.some(p=>p.text===m[1]&&p.formula===`1d20 ${bonus<0?'-':'+'} ${Math.abs(bonus)}`),`${r.name}: ${m[0]}`);count++}
 }
 assert.equal(count,423)
})
