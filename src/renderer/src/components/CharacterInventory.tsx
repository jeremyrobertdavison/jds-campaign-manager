// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useMemo, useState } from 'react'
import type { CharacterInput } from '../../../shared/character'
import type { ContentRecord } from '../../../shared/content'
import { referenceEntries, homebrewEntries, type WorkspaceEntry } from '../../../shared/srd/workspaces'
import { isInventoryEntry, inventoryItemFromEntry } from '../../../shared/inventorySources'
import { emptyInventory, inventoryKinds, inventorySizes, coinKinds, newInventoryItem, inventoryTotals, equipmentArmorClass, weaponRolls,
  type CharacterInventory, type InventoryItem, type InventoryKind, type InventorySize, type WeaponSettings, type ArmorSettings } from '../../../shared/characterInventory'
import { CharacterRollButton } from './DiceRoller'

const labels:Record<InventoryKind,string>={weapon:'Weapon',armor:'Armor',gear:'Gear','magic-item':'Magic item'}
const signed=(n:number)=>n>=0?'+'+n:String(n)
const pounds=(n:number)=>Number(n.toFixed(3)).toLocaleString()+' lb.'
const dragType='application/x-jdcm-inventory-entry'
const entryKey=(e:WorkspaceEntry)=>e.source+':'+e.id
function Num({label,value,min=0,max=100000,step=1,onChange}:{label:string;value:number|null;min?:number;max?:number;step?:number|string;onChange:(n:number|null)=>void}):React.JSX.Element{
  return <label>{label}<input type="number" min={min} max={max} step={step} value={value??''} onChange={e=>onChange(e.target.value===''?null:Number(e.target.value))}/></label>
}
function InventorySummary({record}:{record:CharacterInput}):React.JSX.Element {
  const inv=record.inventory??emptyInventory(),t=inventoryTotals(record),ac=equipmentArmorClass(record)
  return <><div className="character-sheet-summary">
    <div><small>Carried weight (includes coins)</small><strong>{pounds(t.knownWeight)}{t.unknownStacks?' + unknown':''}</strong>{t.unknownStacks>0&&<small>{t.unknownStacks} stack(s) with unknown weight</small>}</div>
    <div><small>Carrying capacity</small><strong>{t.capacity===null?'—':pounds(t.capacity)}</strong>{t.overweight&&<small className="notice">Over capacity</small>}</div>
    <div><small>Armor Class</small><strong>{ac.value??'—'}</strong><small>{ac.reason}</small></div>
  </div><p className="muted">Attuned items: {t.attuned} / 3 standard slots. {t.attuned>3?'Above the usual limit; confirm an applicable feature or DM ruling.':''} {inv.items.some(i=>i.requiresAttunement&&i.equipped&&!i.attuned)?'Some equipped items require attunement.':''}</p></>
}
function ItemEditor({item,onChange}:{item:InventoryItem;onChange:(i:InventoryItem)=>void}):React.JSX.Element{
  const patch=(v:Partial<InventoryItem>)=>onChange({...item,...v})
  function changeKind(kind:InventoryKind):void{
    if(kind===item.kind)return
    patch({kind,weapon:kind==='weapon'?newInventoryItem(item.id,'weapon').weapon:null,armor:null})
  }
  const setWeapon=(v:Partial<WeaponSettings>)=>{if(item.weapon)patch({weapon:{...item.weapon,...v}})}
  const setArmor=(v:Partial<ArmorSettings>)=>{if(item.armor)patch({armor:{...item.armor,...v}})}
  return <div className="inventory-item-editor">
    <div className="character-fields">
      <label>Name<input required maxLength={120} value={item.name} onChange={e=>patch({name:e.target.value})}/></label>
      <label>Type<select value={item.kind} onChange={e=>changeKind(e.target.value as InventoryKind)}>{inventoryKinds.map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></label>
      <Num label="Quantity" min={1} value={item.quantity} onChange={v=>patch({quantity:v??0})}/>
      <Num label="Unit weight (lb.; blank unknown)" value={item.weight} step="any" onChange={v=>patch({weight:v})}/>
      <label><span>Equipped (one unit)</span><input type="checkbox" checked={item.equipped} onChange={e=>patch({equipped:e.target.checked})}/></label>
      <label><span>Attuned (one unit)</span><input type="checkbox" checked={item.attuned} onChange={e=>patch({attuned:e.target.checked})}/></label>
      <label>Requires attunement<select value={item.requiresAttunement===null?'':String(item.requiresAttunement)} onChange={e=>patch({requiresAttunement:e.target.value===''?null:e.target.value==='true'})}><option value="">Unknown / not indicated</option><option value="true">Yes</option><option value="false">No</option></select></label>
    </div>
    {(item.kind==='weapon'||item.kind==='magic-item')&&<label><span>Weapon mechanics</span><input type="checkbox" checked={item.weapon!==null} onChange={e=>patch({weapon:e.target.checked?newInventoryItem(item.id,'weapon').weapon:null,armor:e.target.checked?null:item.armor})}/></label>}
    {item.weapon&&<div className="character-fields">
      <label>Attack / damage ability<select value={item.weapon.ability??''} onChange={e=>setWeapon({ability:e.target.value===''?null:e.target.value as 'str'|'dex'})}><option value="">Unknown</option><option value="str">Strength</option><option value="dex">Dexterity</option></select></label>
      <label>Weapon proficiency<select value={item.weapon.proficient===null?'':String(item.weapon.proficient)} onChange={e=>setWeapon({proficient:e.target.value===''?null:e.target.value==='true'})}><option value="">Unknown</option><option value="true">Proficient</option><option value="false">Not proficient</option></select></label>
      <label>Base damage (e.g. 1d8)<input maxLength={160} value={item.weapon.damage} onChange={e=>setWeapon({damage:e.target.value})}/></label>
      <label>Damage type<input maxLength={120} value={item.weapon.damageType} onChange={e=>setWeapon({damageType:e.target.value})}/></label>
      <Num label="Magic attack/damage bonus" min={-10} max={10} value={item.weapon.magicBonus} onChange={v=>setWeapon({magicBonus:v??0})}/>
      <Num label="Attack total override" min={-1000} max={1000} value={item.weapon.attackOverride} onChange={v=>setWeapon({attackOverride:v})}/>
      <Num label="Damage modifier override" min={-1000} max={1000} value={item.weapon.damageBonusOverride} onChange={v=>setWeapon({damageBonusOverride:v})}/>
    </div>}
    {(item.kind==='armor'||item.kind==='magic-item')&&<label><span>Armor mechanics</span><input type="checkbox" checked={item.armor!==null} onChange={e=>patch({armor:e.target.checked?{mode:'fixed',base:10,dexCap:null}:null,weapon:e.target.checked?null:item.weapon})}/></label>}
    {item.armor&&<div className="character-fields">
      <label>AC formula<select value={item.armor.mode} onChange={e=>setArmor({mode:e.target.value as ArmorSettings['mode'],dexCap:null})}><option value="fixed">Fixed AC</option><option value="dex">Base + Dexterity modifier</option><option value="shield">Shield bonus</option></select></label>
      <Num label="Base AC / shield bonus" max={99} value={item.armor.base} onChange={v=>setArmor({base:v??0})}/>
      {item.armor.mode==='dex'&&<Num label="Dexterity bonus cap (blank unlimited)" max={30} value={item.armor.dexCap} onChange={v=>setArmor({dexCap:v})}/>}
    </div>}
    <label>Item description<textarea rows={4} maxLength={100000} value={item.description} onChange={e=>patch({description:e.target.value})}/></label>
    <details><summary>Source and original reference fields</summary><p className="character-notes">{item.source.label}</p>
      <dl>{Object.entries(item.source.fields).map(([k,v])=><div key={k}><dt>{k}</dt><dd className="character-notes">{v}</dd></div>)}</dl>
      {item.source.attribution&&<p className="character-notes">{item.source.attribution}</p>}</details>
  </div>
}
export function CharacterInventoryEditor({draft,blocked,onChange}:{draft:CharacterInput;blocked:boolean;onChange:(i:CharacterInventory)=>void}):React.JSX.Element{
  const inv=draft.inventory??emptyInventory()
  const [records,setRecords]=useState<ContentRecord[]>([]),[error,setError]=useState(''),[query,setQuery]=useState(''),[source,setSource]=useState('all'),[selected,setSelected]=useState<string|null>(null),[picker,setPicker]=useState(false),[dragOver,setDragOver]=useState(false)
  useEffect(()=>{if(!picker)return;let live=true;void window.jdcm.listContent().then(v=>{if(live)setRecords(v)}).catch(e=>{if(live)setError(String(e))});return()=>{live=false}},[picker])
  const entries=useMemo(()=>[...referenceEntries.filter(isInventoryEntry),...homebrewEntries(records).filter(isInventoryEntry)], [records])
  const options=entries.filter(e=>(source==='all'||e.source===source)&&(!query.trim()||e.name.toLowerCase().includes(query.trim().toLowerCase())))
    .sort((a,b)=>a.name.localeCompare(b.name)).slice(0,100)
  const patch=(v:Partial<CharacterInventory>)=>onChange({...inv,...v})
  function add(item:InventoryItem):void{if(blocked)return;patch({items:[...inv.items,item]});setSelected(item.id);setError('')}
  function addReference(e:WorkspaceEntry):void{try{add(inventoryItemFromEntry(e,crypto.randomUUID()))}catch(e){setError(String(e))}}
  const current=inv.items.find(i=>i.id===selected)
  return <fieldset className="character-form-fields" disabled={blocked}><legend>Equipment and inventory</legend>
    <InventorySummary record={draft}/>
    <div className="character-fields">
      <label>Creature size<select value={inv.size??''} onChange={e=>patch({size:e.target.value===''?null:e.target.value as InventorySize})}><option value="">Unknown</option>{inventorySizes.map(s=><option key={s}>{s}</option>)}</select></label>
      <Num label="Capacity override (lb.)" max={10000000} step="any" value={inv.capacityOverride} onChange={v=>patch({capacityOverride:v})}/>
      <label>Armor Class mode<select value={inv.armorMode} onChange={e=>patch({armorMode:e.target.value as CharacterInventory['armorMode']})}><option value="manual">Manual only</option><option value="standard">Standard armor and shield</option></select></label>
    </div>
    <p className="muted">The Armor Class field above remains an explicit override. Clear it to use standard equipment AC. Special unarmored defense, armor training penalties and other magical effects require manual handling.</p>
    <h4>Currency</h4><div className="inventory-currency">{coinKinds.map(c=><Num key={c} label={c.toUpperCase()} max={100000000} value={inv.coins[c]} onChange={v=>patch({coins:{...inv.coins,[c]:v??0}})}/>)}</div>
    <div className="controls wrap-controls"><button type="button" className="outline" onClick={()=>setPicker(v=>!v)}>{picker?'Hide item library':'Browse item library'}</button>
      <button type="button" className="primary" onClick={()=>add(newInventoryItem(crypto.randomUUID()))}>+ Custom item</button></div>
    {picker&&<section className="inventory-library"><div className="character-fields"><label>Search item library<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Longsword, shield, potion…"/></label>
      <label>Source<select value={source} onChange={e=>setSource(e.target.value)}><option value="all">All sources</option><option value="srd">SRD</option><option value="homebrew">Homebrew</option><option value="package">Imported package</option></select></label></div>
      <p className="muted">Drag an item into the inventory below or select Add. Showing up to 100 matches. Item assignments are independent copies.</p>
      <div className="inventory-library-list">{options.map(e=><div key={entryKey(e)} draggable={!blocked} onDragStart={event=>{event.dataTransfer.setData(dragType,entryKey(e));event.dataTransfer.effectAllowed='copy'}} className="inventory-library-entry">
        <span>{e.name} <small className="muted">· {e.source} · {e.kind}</small></span><button type="button" className="outline" onClick={()=>addReference(e)}>Add</button></div>)}</div>
    </section>}
    <div className={'inventory-drop'+(dragOver?' inventory-drop-active':'')} onDragOver={e=>{if(!blocked&&e.dataTransfer.types.includes(dragType)){e.preventDefault();e.dataTransfer.dropEffect='copy';setDragOver(true)}}}
      onDragLeave={()=>setDragOver(false)} onDrop={e=>{e.preventDefault();setDragOver(false);if(blocked)return;const entry=entries.find(x=>entryKey(x)===e.dataTransfer.getData(dragType));if(entry)addReference(entry);else setError('Item reference unavailable.')}}>
      <h4>Assigned equipment ({inv.items.length})</h4>{!inv.items.length&&<p className="muted">Drop an item here or add one above.</p>}
      {inv.items.map(i=><div className="inventory-library-entry" key={i.id}><span>{i.quantity} × {i.name} · {labels[i.kind]}{i.equipped?' · Equipped':''}{i.attuned?' · Attuned':''}</span>
        <div className="controls wrap-controls"><button type="button" className="outline" onClick={()=>setSelected(i.id===selected?null:i.id)}>{i.id===selected?'Close details':'Edit'}</button><button type="button" className="outline campaign-danger" onClick={()=>{patch({items:inv.items.filter(x=>x.id!==i.id)});if(selected===i.id)setSelected(null)}}>Remove</button></div></div>)}
    </div>
    {current&&<ItemEditor key={current.id} item={current} onChange={i=>patch({items:inv.items.map(x=>x.id===i.id?i:x)})}/>}
    {error&&<p role="alert" className="notice">{error}</p>}
  </fieldset>
}
export default function InventoryView({record}:{record:CharacterInput}):React.JSX.Element{
  const inv=record.inventory??emptyInventory()
  return <section className="character-sheet"><h3>Inventory</h3><InventorySummary record={record}/>
    <div className="inventory-currency">{coinKinds.map(c=><div key={c}><small>{c.toUpperCase()}</small><strong>{inv.coins[c].toLocaleString()}</strong></div>)}</div>
    {!inv.items.length?<p className="muted">No equipment assigned.</p>:inv.items.map(i=>{const rolls=weaponRolls(record,i);return <details key={i.id} className="inventory-view-item"><summary>{i.quantity} × {i.name} · {labels[i.kind]}{i.equipped?' · Equipped':''}{i.attuned?' · Attuned':''}</summary>
      <p className="muted">{i.weight===null?'Unknown weight':pounds(i.weight)+' each'} · {i.source.label}</p>
      {i.weapon&&i.equipped&&<div className="controls wrap-controls">
        <CharacterRollButton formula={rolls.attack} label={record.name+' — '+i.name+' attack'} text={rolls.attack?'Attack: '+rolls.attack:'Attack: unknown'}/>
        {rolls.flatDamage!==null?<strong>Damage: {rolls.flatDamage} {i.weapon.damageType}</strong>:<CharacterRollButton formula={rolls.damage} label={record.name+' — '+i.name+' damage'} text={rolls.damage?'Damage: '+rolls.damage+' '+i.weapon.damageType:'Damage: unknown'}/>}</div>}
      <p className="character-notes">{i.description||'No description.'}</p>{i.source.attribution&&<p className="muted character-notes">{i.source.attribution}</p>}
    </details>})}
    <p className="muted">Weapon rolls use the selected ability, proficiency and entered modifiers. Results are raw rolls; situational effects, alternate damage modes, mastery and special item powers remain manual.</p>
  </section>
}
