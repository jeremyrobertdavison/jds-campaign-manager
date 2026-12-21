// SPDX-License-Identifier: AGPL-3.0-only
import { formattedSrdText, metadata } from './srd/catalog'
import type { WorkspaceEntry } from './srd/workspaces'
import { newAssignedSpell, validateAssignedSpell, type AssignedSpell } from './characterSpellcasting'
import { parseDice } from './dice'

export function parseSpellLevel(value:string):number|null{
  const s=value.trim()
  if(/^cantrip(?: \(.*\))?$/i.test(s))return 0
  const m=s.match(/^(?:level\s+)?([0-9])(?:st|nd|rd|th)?(?:\s+level)?$/i)
  return m?Number(m[1]):null
}
function flag(value:string|undefined):boolean|null{
  return value==='Yes'?true:value==='No'?false:null
}
function formula(value:string|undefined):string{
  if(!value)return ''
  try{parseDice(value);return value.trim()}catch{return ''}
}
/** Preserve complete reference text; never infer executable damage or healing from ambiguous prose. */
export function spellFromEntry(e:WorkspaceEntry,id:string,profileId:string):AssignedSpell{
  if(e.kind!=='spell')throw new Error('Choose a spell.')
  const s=newAssignedSpell(id,profileId),f=e.fields
  if(e.source==='srd'&&e.reference){
    s.source={kind:'srd',id:e.reference.id,revisionId:'',label:'SRD '+metadata.version+' · '+e.name,
      attribution:metadata.attribution+' Source pages '+e.reference.pageStart+'–'+e.reference.pageEnd+'. Adapted into an assigned spell snapshot.',fields:{...f}}
    s.description=formattedSrdText(e.reference)
  }else if(e.content&&(e.source==='homebrew'||e.source==='package')){
    s.source={kind:e.source,id:e.content.id,revisionId:e.content.revisionId,label:e.name,
      attribution:(e.content.packages??[]).map(p=>JSON.stringify(p)).join('\n'),fields:{...f}}
    s.description=e.content.description
  }else throw new Error('Spell source unavailable.')
  s.name=e.name;s.level=parseSpellLevel(f.level??'')
  s.ritual=flag(f.ritual);s.concentration=flag(f.concentration)
  s.attack=flag(f.spellAttack)
  s.damageFormula=formula(f.damageFormula);s.damageType=f.damageType??'';s.healingFormula=formula(f.healing)
  return validateAssignedSpell(s)
}
