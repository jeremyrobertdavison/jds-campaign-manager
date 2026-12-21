// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react'
import { characterAbilities, type CharacterInput } from '../../../shared/character'
import { characterSkills, skillKeys, deriveCharacterSheet, emptyCharacterSheet, characterD20Formula,
  type CharacterSheetSettings, type DerivedBonus, type SaveProficiency, type SkillProficiency } from '../../../shared/characterSheet'
import { CharacterRollButton } from './DiceRoller'

const names={str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'}
const signed=(n:number|null)=>n===null?'—':n>=0?'+'+n:String(n)
const proficiencyLabel=(p:SkillProficiency)=>p===null?'Not entered':p==='none'?'Not proficient':p==='half'?'Half proficiency':p==='expertise'?'Expertise':'Proficient'
function OverrideField({label,value,onChange,min=-1000,max=1000}:{label:string;value:number|null;onChange:(n:number|null)=>void;min?:number;max?:number}):React.JSX.Element{
  return <label>{label}<input type="number" min={min} max={max} step={1} value={value??''} placeholder="Auto" onChange={e=>onChange(e.target.value===''?null:Number(e.target.value))}/></label>
}
function ProficiencyField({label,value,allowExpertise,onChange}:{label:string;value:SkillProficiency;allowExpertise:boolean;onChange:(p:SkillProficiency)=>void}):React.JSX.Element{
  return <label>{label}<select value={value??''} onChange={e=>onChange(e.target.value===''?null:e.target.value as SkillProficiency)}>
    <option value="">Not entered</option><option value="none">Not proficient</option><option value="proficient">Proficient</option>
    {allowExpertise&&<><option value="half">Half proficiency</option><option value="expertise">Expertise</option></>}
  </select></label>
}
export function CharacterSheetEditor({draft,blocked,onChange}:{draft:CharacterInput;blocked:boolean;onChange:(sheet:CharacterSheetSettings)=>void}):React.JSX.Element{
  const sheet=draft.sheet??emptyCharacterSheet()
  // Invalid draft inputs remain editable; native controls and shared validation guard saving.
  return <fieldset disabled={blocked} className="character-form-fields"><legend>Character sheet mechanics</legend>
    <p className="muted">Player character proficiency follows total level. NPC proficiency must be entered manually. Blank overrides use the calculated value, where available. Enter proficiency explicitly for saving throws and skills; nothing is inferred from class or species.</p>
    <div className="character-fields">
      <OverrideField label="Proficiency bonus override" min={0} max={100} value={sheet.proficiencyOverride} onChange={v=>onChange({...sheet,proficiencyOverride:v})}/>
      <OverrideField label="Initiative bonus override" value={sheet.initiativeOverride} onChange={v=>onChange({...sheet,initiativeOverride:v})}/>
      <OverrideField label="Passive Perception override" value={sheet.passivePerceptionOverride} onChange={v=>onChange({...sheet,passivePerceptionOverride:v})}/>
    </div>
    <details><summary>Ability checks and saving throws</summary><div className="character-mechanics-editor">
      {characterAbilities.map(a=><div className="character-mechanic-row" key={a}><strong>{names[a]}</strong>
        <OverrideField label={names[a]+' check override'} value={sheet.checks[a]} onChange={v=>onChange({...sheet,checks:{...sheet.checks,[a]:v}})}/>
        <ProficiencyField label={names[a]+' save proficiency'} value={sheet.saves[a].proficiency} allowExpertise={false}
          onChange={v=>onChange({...sheet,saves:{...sheet.saves,[a]:{...sheet.saves[a],proficiency:v as SaveProficiency}}})}/>
        <OverrideField label={names[a]+' save override'} value={sheet.saves[a].override}
          onChange={v=>onChange({...sheet,saves:{...sheet.saves,[a]:{...sheet.saves[a],override:v}}})}/>
      </div>)}
    </div></details>
    <details><summary>Skill proficiency and overrides (18 skills)</summary><div className="character-mechanics-editor">
      {skillKeys.map(k=><div className="character-mechanic-row" key={k}><strong>{characterSkills[k].name} ({characterSkills[k].ability.toUpperCase()})</strong>
        <ProficiencyField label={characterSkills[k].name+' proficiency'} value={sheet.skills[k].proficiency} allowExpertise
          onChange={v=>onChange({...sheet,skills:{...sheet.skills,[k]:{...sheet.skills[k],proficiency:v}}})}/>
        <OverrideField label={characterSkills[k].name+' override'} value={sheet.skills[k].override}
          onChange={v=>onChange({...sheet,skills:{...sheet.skills,[k]:{...sheet.skills[k],override:v}}})}/>
      </div>)}
    </div></details>
  </fieldset>
}
function RollValue({record,label,bonus}:{record:CharacterInput;label:string;bonus:DerivedBonus}):React.JSX.Element{
  return <span className="character-roll-value"><CharacterRollButton formula={characterD20Formula(bonus.value)} label={record.name+' — '+label} text={signed(bonus.value)}/>{bonus.overridden&&<small className="muted" title="Manual total override">Manual</small>}</span>
}
export default function CharacterSheet({record}:{record:CharacterInput}):React.JSX.Element{
  const derived=deriveCharacterSheet(record),sheet=record.sheet??emptyCharacterSheet()
  const [showSkills,setShowSkills]=useState(true)
  return <section className="character-sheet">
    <h3>Character sheet</h3>
    <div className="character-sheet-summary">
      <div><small>Proficiency bonus</small><strong>{signed(derived.proficiency.value)}</strong>{derived.proficiency.overridden&&<small className="muted">Manual</small>}</div>
      <div><small>Initiative</small><RollValue record={record} label="Initiative" bonus={derived.initiative}/></div>
      <div><small>Passive Perception</small><strong>{derived.passivePerception.value??'—'}</strong>{derived.passivePerception.overridden&&<small className="muted">Manual</small>}</div>
    </div>
    <h4>Ability checks &amp; saving throws</h4>
    <table className="character-sheet-table"><thead><tr><th>Ability</th><th>Check</th><th>Save proficiency</th><th>Save</th></tr></thead><tbody>
      {characterAbilities.map(a=><tr key={a}><th scope="row">{names[a]}</th><td><RollValue record={record} label={names[a]+' check'} bonus={derived.checks[a]}/></td>
        <td>{proficiencyLabel(sheet.saves[a].proficiency)}</td><td><RollValue record={record} label={names[a]+' saving throw'} bonus={derived.saves[a]}/></td></tr>)}
    </tbody></table>
    <div className="campaign-heading"><h4>Skills</h4><button type="button" className="outline" aria-expanded={showSkills} onClick={()=>setShowSkills(v=>!v)}>{showSkills?'Hide skills':'Show skills'}</button></div>
    {showSkills&&<table className="character-sheet-table"><thead><tr><th>Skill</th><th>Ability</th><th>Proficiency</th><th>Bonus</th></tr></thead><tbody>
      {skillKeys.map(k=><tr key={k}><th scope="row">{characterSkills[k].name}</th><td>{characterSkills[k].ability.toUpperCase()}</td><td>{proficiencyLabel(sheet.skills[k].proficiency)}</td>
        <td><RollValue record={record} label={characterSkills[k].name+' check'} bonus={derived.skills[k]}/></td></tr>)}
    </tbody></table>}
    <p className="muted">Click a known bonus to roll a d20 with that modifier. A dash indicates an unknown value. Rolls do not change character records. Situational modifiers and advantage/disadvantage are not automated.</p>
  </section>
}
