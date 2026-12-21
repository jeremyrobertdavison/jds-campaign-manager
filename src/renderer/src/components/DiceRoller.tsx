// SPDX-License-Identifier: AGPL-3.0-only
import { createContext, useContext, useId, useState, type ReactNode } from 'react'
import { rollDice, splitDiceText, type DiceRoll } from '../../../shared/dice'
import ActionModal from './ActionModal'

type RollEntry=DiceRoll & { id:number; label?:string }
type DiceContextValue={history:RollEntry[]; roll:(formula:string,open?:boolean,label?:string)=>void; open:()=>void; clear:()=>void}
const DiceContext=createContext<DiceContextValue|null>(null)
function useDice():DiceContextValue { const context=useContext(DiceContext);if(!context)throw new Error('Dice provider is missing.');return context }
export function DiceProvider({children}:{children:ReactNode}):React.JSX.Element {
  const [history,setHistory]=useState<RollEntry[]>([]),[opened,setOpened]=useState(false)
  function roll(formula:string,open=false,label?:string):void {
    const result=rollDice(formula)
    setHistory(old=>[{...result,id:(old[0]?.id??0)+1,...(label?{label}:{})},...old].slice(0,30))
    if(open)setOpened(true)
  }
  return <DiceContext.Provider value={{history,roll,open:()=>setOpened(true),clear:()=>setHistory([])}}>{children}{opened&&<ActionModal titleId="dice-dialog-title" initialFocus="[data-dice-close]" onCancel={()=>setOpened(false)}><div className="dice-dialog-heading"><h2 id="dice-dialog-title">Dice Roller</h2><button type="button" className="outline" data-dice-close onClick={()=>setOpened(false)}>Close</button></div><DiceRoller inDialog/></ActionModal>}</DiceContext.Provider>
}
export function DiceText({text}:{text?:string|null}):React.JSX.Element {
  const dice=useDice()
  return <>{splitDiceText(text??'').map((part,i)=>part.formula?<button key={i} type="button" className="dice-link" title={`Roll ${part.formula}`} aria-label={`Roll ${part.formula}`} onClick={event=>{event.stopPropagation();dice.roll(part.formula!,true)}}>{part.text}</button>:<span key={i}>{part.text}</span>)}</>
}
export function CharacterRollButton({formula,label,text}:{formula:string|null;label:string;text:string}):React.JSX.Element {
  const dice=useDice()
  return <button type="button" className="dice-link" disabled={formula===null} title={formula===null?'Bonus not entered':'Roll '+label+': '+formula}
    aria-label={'Roll '+label+(formula===null?' (unknown bonus)':': '+formula)} onClick={()=>{if(formula!==null)dice.roll(formula,true,label)}}>{text}</button>
}
export function OpenDiceButton():React.JSX.Element {const dice=useDice();return <button type="button" className="outline" onClick={dice.open}>Dice Roller</button>}
function RollDetail({result}:{result:DiceRoll & {label?:string}}):React.JSX.Element {
  return <div className="dice-result"><div className="dice-result-heading"><span>{result.label&&<><strong>{result.label}</strong> · </>}{result.formula}</span><strong className="dice-total">{result.total}</strong></div><div className="dice-breakdown">{result.terms.map((t,i)=><div key={i}><span>{t.sign===-1?'− ':i?'+ ':''}{t.rolls?`${t.rolls.length}d${t.sides}`:'Modifier'}</span><span>{t.rolls?`[${t.rolls.join(', ')}]`:t.modifier}</span><strong>{t.subtotal}</strong></div>)}</div></div>
}
export function DiceRoller({inDialog=false}:{inDialog?:boolean}):React.JSX.Element {
  const dice=useDice(),id=useId(),[formula,setFormula]=useState(()=>inDialog?(dice.history[0]?.formula??'d20'):'d20'),[error,setError]=useState('')
  const latest=dice.history[0]
  function execute(value:string):void {try{dice.roll(value);setError('')}catch(e){setError(e instanceof Error?e.message:String(e))}}
  return <section className={inDialog?'dice-roller':'panel dice-roller'}>{!inDialog&&<h2>Dice Roller</h2>}<div className="controls wrap-controls dice-quick" role="group" aria-label="Quick dice rolls">{[4,6,8,10,12,20,100].map(s=><button key={s} type="button" className="outline" onClick={()=>{setFormula(`d${s}`);execute(`d${s}`)}}>d{s}</button>)}</div><form className="dice-form" onSubmit={event=>{event.preventDefault();execute(formula)}}><label htmlFor={id}>Dice formula<input id={id} value={formula} maxLength={160} placeholder="2d6 + 3" onChange={event=>{setFormula(event.target.value);setError('')}}/></label><button type="submit" className="primary">Roll</button></form><p className="muted">Use dice and numeric modifiers, e.g. 2d6 + 3 or 1d8 + 1d4. Click a highlighted dice formula or attack bonus in rules text to roll it.</p>{error&&<p className="notice" role="alert">{error}</p>}<div role="status" aria-live="polite" aria-atomic="true">{latest?<RollDetail result={latest}/>:<p className="muted">No rolls yet.</p>}</div>{latest&&<div className="controls wrap-controls"><button type="button" className="outline" onClick={()=>{setFormula(latest.formula);execute(latest.formula)}}>Roll again</button><button type="button" className="outline" onClick={dice.clear}>Clear history</button></div>}{dice.history.length>1&&<details className="dice-history"><summary>Recent rolls ({dice.history.length-1})</summary><ol>{dice.history.slice(1).map(r=><li key={r.id}><RollDetail result={r}/></li>)}</ol></details>}<p className="muted">Roll history is shared across workspaces for this application session only.</p></section>
}
