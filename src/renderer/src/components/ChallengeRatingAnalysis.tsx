// SPDX-License-Identifier: AGPL-3.0-only
import { useMemo } from 'react'
import { derivedCreatureStats, type CreatureDesign } from '../../../shared/creatureDesign'
import { prepareLibraryAbility } from '../../../shared/abilityLibrary'
import { crOptions, crValue, estimateChallenge, type CrEstimate } from '../../../shared/crEstimator'
import { srdCrBenchmarks } from '../../../shared/crBenchmarks'

const fmt=(n:number|undefined)=>n===undefined?'—':Number(n.toFixed(2)).toLocaleString()
function Rating({label,cr}:{label:string;cr?:string}):React.JSX.Element {
 return <div><div className="controls wrap-controls"><span>{label}</span><strong>{cr??'—'}</strong></div><progress aria-label={label} value={cr===undefined?0:crValue(cr)} max={30} style={{width:'100%'}}/></div>
}
export default function ChallengeRatingAnalysis({fields,design,blocked,onField,onApply}:{fields:Readonly<Record<string,string>>;design:CreatureDesign;blocked:boolean;onField:(key:string,value:string)=>void;onApply:(cr:string)=>void}):React.JSX.Element {
 const options=crOptions(fields)
 const result=useMemo<{estimate?:CrEstimate;error?:string}>(()=>{try{
  // Analyze a temporary copy: never rewrite the saved source or review status.
  const prepared={...design,components:design.components.map(c=>prepareLibraryAbility(c))}
  return {estimate:estimateChallenge(fields,prepared,srdCrBenchmarks())}
 }catch(e){return {error:e instanceof Error?e.message:String(e)}}},[fields,design])
 const e=result.estimate,reference=e?.recommended?derivedCreatureStats({challengeRating:e.recommended}):undefined
 return <section className="panel creator-preview" aria-label="Challenge Rating Analysis"><p className="eyebrow">ADVISORY · THREE-ROUND MODEL</p><h2>Challenge Rating Analysis</h2><div className="compendium-metrics"><div><span>Recommended CR</span><strong>{e?.recommended??'—'}</strong><small>{reference?.xp===undefined?'XP not specified':fmt(reference.xp)+' XP'} · PB {reference?.proficiency===undefined?'—':'+'+reference.proficiency}</small></div><div><span>Assigned CR</span><strong>{fields.challengeRating||'—'}</strong><small>DM-controlled</small></div></div>
 {result.error&&<p role="status" className="notice">Estimate unavailable: {result.error}</p>}
 <Rating label="Offensive CR" cr={e?.offensive}/><Rating label="Defensive CR" cr={e?.defensive}/>
 {e&&<><dl className="compendium-facts">{[['Armor class',e.defense.ac],['Hit points',e.defense.hp],['Effective HP',e.defense.effectiveHp],['Modeled damage per round',e.combat.dpr],['Weighted attack bonus',e.combat.attackBonus],['Weighted save DC',e.combat.saveDc],['Healing (3 rounds)',e.combat.healing],['Temporary HP',e.combat.temporary],['Damage-defense multiplier',e.defense.multiplier]].map(([label,value])=><div key={String(label)}><dt>{label}</dt><dd>{fmt(value as number|undefined)}</dd></div>)}</dl>
 <details><summary>Calculation breakdown</summary><p className="muted">Damage before hit and save probabilities. Expected uses may be fractional. Greedy scheduling is an approximation.</p><p>Round damage: {e.combat.roundDamage.map(fmt).join(' / ')}</p><table className="creator-abilities"><thead><tr><th>Ability</th><th>Uses</th><th>Damage</th></tr></thead><tbody>{e.combat.uses.map((u,i)=><tr key={i}><td>{u.name} ({u.activation})</td><td>{fmt(u.uses)}</td><td>{fmt(u.damage)}</td></tr>)}</tbody></table>{e.offenseReference&&<p>Offense reference CR {e.offenseReference.cr}: {fmt(e.offenseReference.dpr)} DPR, {e.offenseReference.offenseSamples} direct samples.</p>}{e.defenseReference&&<p>Defense reference CR {e.defenseReference.cr}: {fmt(e.defenseReference.hp)} effective HP, AC {fmt(e.defenseReference.ac)}, {e.defenseReference.defenseSamples} direct samples.</p>}</details>
 {e.warnings.length>0&&<details open><summary>Estimation limitations ({e.warnings.length})</summary><ul>{e.warnings.map(w=><li key={w}>{w}</li>)}</ul></details>}</>}
 <details><summary>Combat assumptions</summary><fieldset disabled={blocked}><label className="creator-field">Legendary action budget: {options.legendaryBudget}<input type="range" min={0} max={10} step={1} value={options.legendaryBudget} onChange={ev=>onField('crLegendaryBudget',ev.target.value)}/></label><label className="creator-field">Reaction trigger probability: {Math.round(options.reactionChance*100)}%<input type="range" min={0} max={100} step={1} value={Math.round(options.reactionChance*100)} onChange={ev=>onField('crReactionPercent',ev.target.value)}/></label><label className="creator-field">Area effect targets: {options.areaTargets}<input type="range" min={1} max={10} step={1} value={options.areaTargets} onChange={ev=>onField('crAreaTargets',ev.target.value)}/></label><label><input type="checkbox" checked={options.includeLair} onChange={ev=>onField('crIncludeLair',ev.target.checked?'Yes':'No')}/> Include lair actions</label></fieldset></details>
 <p className="muted">JDCM estimate, not an official CR formula. Review the modeled abilities and assumptions. Assigned CR never changes automatically; explicit XP and PB overrides are retained.</p><button type="button" className="primary" disabled={blocked||!e?.recommended||fields.challengeRating===e.recommended} onClick={()=>{if(e?.recommended)onApply(e.recommended)}}>Apply Recommended CR</button></section>
}
