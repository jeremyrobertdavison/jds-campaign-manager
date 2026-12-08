// SPDX-License-Identifier: AGPL-3.0-only
export type DiceTerm = { sign: 1 | -1; count: number; sides: number } | { sign: 1 | -1; modifier: number }
export interface DiceRoll { formula: string; total: number; terms: { sign: 1 | -1; rolls?: number[]; sides?: number; modifier?: number; subtotal: number }[] }
export interface DiceTextPart { text: string; formula?: string }
const MAX_LENGTH=160, MAX_DICE=100, MAX_SIDES=10000, MAX_MODIFIER=1000000
const die='(?:[0-9]*[dD](?:[0-9]+|%))'
const term=`(?:${die}|[0-9]+)`
const expression=new RegExp(`(?<![\\p{L}\\p{N}_.])(?:[+−-][ \\t]*)?${term}(?:[ \\t]*[+−-][ \\t]*${term})*(?![\\p{L}\\p{N}_]|\\.[0-9])`,'gu')

/** Only explicit dice and integer addition/subtraction; never evaluates code. */
export function parseDice(formula:string):DiceTerm[] {
  if(formula.length>MAX_LENGTH||!formula.trim())throw new Error('Enter a dice formula of up to 160 characters.')
  const normalized=formula.trim().replace(/−/g,'-')
  if(!new RegExp(`^[+-]?[ \\t]*${term}(?:[ \\t]*[+-][ \\t]*${term})*$`).test(normalized))throw new Error('Use dice and whole-number modifiers, for example 2d6 + 3 or 1d8 + 1d4 - 2.')
  const parts=normalized.match(/[+-]?[ \t]*(?:[0-9]*[dD](?:[0-9]+|%)|[0-9]+)/g)??[]
  let countTotal=0
  const terms:DiceTerm[]=parts.map(part=>{
    const clean=part.replace(/[ \t]/g,'');const sign:1|-1=clean.startsWith('-')?-1:1;const body=clean.replace(/^[+-]/,'')
    const match=body.match(/^([0-9]*)d([0-9]+|%)$/i)
    if(match){const count=Number(match[1]||1),sides=match[2]==='%'?100:Number(match[2]);countTotal+=count
      if(!Number.isSafeInteger(count)||count<1||countTotal>MAX_DICE||!Number.isSafeInteger(sides)||sides<2||sides>MAX_SIDES)throw new Error('Roll 1–100 dice in total, with 2–10,000 sides per die.')
      return {sign,count,sides}
    }
    const modifier=Number(body);if(!Number.isSafeInteger(modifier)||modifier>MAX_MODIFIER)throw new Error('Modifiers must be whole numbers no greater than 1,000,000.')
    return {sign,modifier}
  })
  if(!countTotal)throw new Error('Include at least one die, for example d20.')
  return terms
}
/** Rejection sampling avoids modulo bias. Uses the local platform RNG, no network. */
function randomDie(sides:number):number {
  const limit=Math.floor(0x100000000/sides)*sides, buffer=new Uint32Array(1)
  do { globalThis.crypto.getRandomValues(buffer) } while(buffer[0]>=limit)
  return buffer[0]%sides+1
}
export function rollDice(formula:string,draw:(sides:number)=>number=randomDie):DiceRoll {
  const terms=parseDice(formula).map(t=>{
    if('modifier' in t)return {sign:t.sign,modifier:t.modifier,subtotal:t.sign*t.modifier}
    const rolls=Array.from({length:t.count},()=>{const n=draw(t.sides);if(!Number.isInteger(n)||n<1||n>t.sides)throw new Error('Invalid random die result.');return n})
    return {sign:t.sign,rolls,sides:t.sides,subtotal:t.sign*rolls.reduce((a,b)=>a+b,0)}
  })
  return {formula:formula.trim(),total:terms.reduce((n,t)=>n+t.subtotal,0),terms}
}
// Explicit stat-block attack labels only. Do not interpret unrelated signed numbers,
// saving throw DCs, or bonuses described in ordinary prose as attacks.
const attackBonus=/\b(?:Attack[ \t\u00a0]+Roll|(?:Melee|Ranged)(?:[ \t\u00a0]+or[ \t\u00a0]+(?:Melee|Ranged))?[ \t\u00a0]+(?:Weapon|Spell)[ \t\u00a0]+Attack)[ \t\u00a0]*:[ \t\u00a0]*([+−-][ \t\u00a0]*[0-9]+)(?![\p{L}\p{N}_]|\.[0-9])/giu

/** Preserve source text verbatim; link explicit dice expressions and labeled attack bonuses. */
export function splitDiceText(text:string):DiceTextPart[] {
  const parts:DiceTextPart[]=[];let offset=0
  const links:{start:number;end:number;formula:string}[]=[]
  for(const match of text.matchAll(expression)){
    const value=match[0],start=match.index??0,end=start+value.length
    if(!/[dD]/.test(value))continue
    // Do not make a misleading partial link in unsupported arithmetic or dice suffixes.
    if(/[\p{L}\p{N}_]/u.test(text[end]??'')||/^[ \t]*[*/×÷^]/.test(text.slice(end))||/[*/×÷^][ \t]*$/.test(text.slice(0,start))||/^[ \t]*[+−-][ \t]*[0-9]/.test(text.slice(end)))continue
    try{parseDice(value)}catch{continue}
    links.push({start,end,formula:value})
  }
  for(const match of text.matchAll(attackBonus)){
    const value=match[1],end=(match.index??0)+match[0].length,start=end-value.length
    // An explicit dice formula or compound/symbolic modifier is not a flat bonus.
    if(/^[ \t\u00a0]*[+−*/×÷^-]/.test(text.slice(end))||links.some(link=>link.start<end&&link.end>start))continue
    const modifier=Number(value.replace(/−/g,'-').replace(/[ \t\u00a0]/g,''))
    const formula=`1d20 ${modifier<0?'-':'+'} ${Math.abs(modifier)}`
    try{parseDice(formula)}catch{continue}
    links.push({start,end,formula})
  }
  for(const link of links.sort((a,b)=>a.start-b.start)){
    if(link.start<offset)continue
    if(link.start>offset)parts.push({text:text.slice(offset,link.start)})
    parts.push({text:text.slice(link.start,link.end),formula:link.formula});offset=link.end
  }
  if(offset<text.length)parts.push({text:text.slice(offset)})
  return parts
}
