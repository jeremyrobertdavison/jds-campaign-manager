// SPDX-License-Identifier: AGPL-3.0-only
import { DiceText } from './DiceRoller'
import type { ContentInput } from '../../../shared/content'
import { mechanicalFields, type Mechanics } from '../../../shared/mechanics'
export function MechanicalDetails({kind,mechanics}:{kind:ContentInput['kind'];mechanics:Mechanics}):React.JSX.Element {
 const defs=mechanicalFields(kind,mechanics.fields.itemType)
 return <section className="panel"><h3>Mechanical properties</h3><dl className="compendium-facts">{defs.filter(d=>!d.multiline&&mechanics.fields[d.key]).map(d=><div key={d.key}><dt>{d.label}</dt><dd><DiceText text={mechanics.fields[d.key]}/></dd></div>)}</dl>{defs.filter(d=>d.multiline&&mechanics.fields[d.key]).map(d=><section key={d.key}><h3>{d.label}</h3><p className="campaign-description"><DiceText text={mechanics.fields[d.key]}/></p></section>)}</section>
}
export default function MechanicalEditor({input,onChange,disabled}:{input:ContentInput;onChange:(input:ContentInput)=>void;disabled:boolean}):React.JSX.Element {
 const mechanics=input.mechanics
 if(!mechanics)return <section className="panel"><p className="muted">Descriptive draft. No statistics will be assumed.</p><button type="button" className="outline" disabled={disabled} onClick={()=>onChange({...input,mechanics:{fields:input.kind==='item'?{itemType:'gear'}:{}}})}>Add mechanical properties</button></section>
 const fields=mechanics.fields,defs=mechanicalFields(input.kind,fields.itemType)
 function change(key:string,value:string):void {
  let next={...fields,[key]:value}
  if(key==='itemType'){const allowed=new Set(mechanicalFields(input.kind,value).map(d=>d.key));next=Object.fromEntries(Object.entries(next).filter(([k])=>allowed.has(k)))}
  onChange({...input,mechanics:{fields:next}})
 }
 return <fieldset disabled={disabled} className="mechanical-editor"><legend>Mechanical properties</legend><p className="muted">Leave unknown fields empty. Changing item type removes fields that do not apply to the new type.</p><div className="mechanical-fields">{defs.map(d=><label key={d.key} className={d.multiline?'mechanical-wide':''}>{d.label}{d.options?<select required={d.key==='itemType'} value={fields[d.key]??''} onChange={e=>change(d.key,e.target.value)}>{d.key!=='itemType'&&<option value="">Not specified</option>}{d.options.map(v=><option key={v} value={v}>{v}</option>)}</select>:d.multiline?<textarea rows={4} maxLength={60000} value={fields[d.key]??''} onChange={e=>change(d.key,e.target.value)}/>:<input type={d.min!==undefined?'number':'text'} min={d.min} max={d.max} step={d.min!==undefined?1:undefined} maxLength={2000} value={fields[d.key]??''} onChange={e=>change(d.key,e.target.value)}/>}</label>)}</div></fieldset>
}
