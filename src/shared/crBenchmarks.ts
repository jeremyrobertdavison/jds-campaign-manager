// SPDX-License-Identifier: AGPL-3.0-only
import { catalog } from './srd/catalog'
import { creatureDesignFromSrd } from './srd/workspaces'
import { prepareLibraryAbility } from './abilityLibrary'
import { combatProfile, defenseProfile, crLabels, defaultCrOptions, type CrBenchmark } from './crEstimator'
const median=(a:number[]):number|undefined=>{if(!a.length)return undefined;const s=[...a].sort((x,y)=>x-y),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2}
type Sample={hp:number[];ac:number[];dpr:number[];attack:number[];dc:number[]}
const fresh=():Sample=>({hp:[],ac:[],dpr:[],attack:[],dc:[]})
/** Interpolate empty bins on the CR ladder; extrapolate with an explicitly labeled slope. */
function fill(values:(number|undefined)[],fallback:(i:number)=>number,growing:boolean):number[]{
 const indices=values.flatMap((v,i)=>v===undefined?[]:[i])
 if(!indices.length)return values.map((_,i)=>fallback(i))
 const out=values.map((v,i)=>{
  if(v!==undefined)return v
  const lo=indices.filter(j=>j<i).pop(),hi=indices.find(j=>j>i)
  if(lo!==undefined&&hi!==undefined)return values[lo]!+(values[hi]!-values[lo]!)*(i-lo)/(hi-lo)
  const edge=lo??hi!,other=lo!==undefined?indices[indices.length-2]:indices[1]
  if(other===undefined)return Math.max(0,values[edge]!+fallback(i)-fallback(edge))
  const slope=(values[edge]!-values[other]!)/(edge-other)
  return Math.max(0,values[edge]!+(i-edge)*(growing?Math.max(0,slope):slope))
 })
 // Smooth isolated decreases by enforcing a non-decreasing envelope.
 if(growing)for(let i=1;i<out.length;i++)out[i]=Math.max(out[i],out[i-1]+0.01)
 return out
}
let cached:CrBenchmark[]|undefined
export function srdCrBenchmarks():readonly CrBenchmark[]{
 if(cached)return cached
 const bins=crLabels.map(fresh)
 for(const record of catalog){
  if(record.kind!=='creature')continue
  const index=crLabels.indexOf(record.fields.challengeRating);if(index<0)continue
  const bin=bins[index]
  try{
   const input=creatureDesignFromSrd(record),design=input?.mechanics?.creatureDesign
   if(!input?.mechanics||!design)continue
   const prepared={...design,components:design.components.map(c=>prepareLibraryAbility(c))}
   const combat=combatProfile(prepared,defaultCrOptions),defense=defenseProfile(input.mechanics.fields,combat)
   if(defense.effectiveHp!==undefined&&defense.ac!==undefined){bin.hp.push(defense.effectiveHp);bin.ac.push(defense.ac)}
   // Exclude obviously incomplete offensive parses, notably textual multiattacks.
   const active=prepared.components.filter(c=>['action','bonus','reaction','legendary'].includes(c.activation))
   const incomplete=active.some(c=>!c.activities.length||/\bmultiattack\b/i.test(c.name)&&!c.activities.some(a=>a.kind==='sequence'))
   if(combat.dpr>0&&!incomplete){bin.dpr.push(combat.dpr);if(combat.attackBonus!==undefined)bin.attack.push(combat.attackBonus);if(combat.saveDc!==undefined)bin.dc.push(combat.saveDc)}
  }catch{/* Unsupported records are excluded, never assigned invented statistics. */}
 }
 const hp=fill(bins.map(b=>median(b.hp)),i=>5+i*15,true),ac=fill(bins.map(b=>median(b.ac)),i=>11+i/5,false)
 const dpr=fill(bins.map(b=>median(b.dpr)),i=>1+i*5,true),attack=fill(bins.map(b=>median(b.attack)),i=>2+i/3,false),dc=fill(bins.map(b=>median(b.dc)),i=>10+i/3,false)
 cached=crLabels.map((cr,i)=>({cr,hp:hp[i],ac:ac[i],dpr:dpr[i],attack:attack[i],dc:dc[i],defenseSamples:bins[i].hp.length,offenseSamples:bins[i].dpr.length}))
 return cached
}
