// SPDX-License-Identifier: AGPL-3.0-only
import type { ContentInput } from './content'
import { foundryProfiles, type FoundryProfile } from './foundry'
import { validateMechanics } from './mechanics'
import { abilityKeys, componentText, creatureDamageTypes, derivedCreatureStats, upgradeLegacyCreature, type CreatureComponent, type CreatureDesign, type RollValue, type TargetDetails } from './creatureDesign'
import { prepareLibraryAbility } from './abilityLibrary'
import { metadata } from './srd/catalog'
import { tokenSettings } from './creatureArtwork'

type Json=Record<string,unknown>
export interface FoundryNpcItem {_id:string;name:string;type:'feat';system:Json&{activities:Record<string,Json>};effects:never[];flags:Json}
export interface FoundryNpcActor {img?:string;name:string;type:'npc';system:Json;prototypeToken:Json;items:FoundryNpcItem[];effects:never[];flags:Json}
export interface FoundryNpcConversion {actor:FoundryNpcActor;warnings:string[]}
const html=(text:string)=>'<p>'+text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;').replace(/@(?=[A-Za-z]+\[)/g,'＠').replace(/\[\[/g,'［［').replace(/\n/g,'<br>')+'</p>'
const formula=(r:RollValue)=>r.kind==='fixed'?String(r.value):r.formula.replace(/−/g,'-').replace(/d%/gi,'d100')
const part=(r:RollValue,type:string)=>({types:[type],custom:{enabled:true,formula:formula(r)},scaling:{mode:'',number:1,formula:''}})
const sizes:Record<string,string>={Tiny:'tiny',Small:'sm',Medium:'med',Large:'lg',Huge:'huge',Gargantuan:'grg'}
const creatureTypes=['aberration','beast','celestial','construct','dragon','elemental','fey','fiend','giant','humanoid','monstrosity','ooze','plant','undead']
const recovery:Record<string,string>={'short-rest':'sr','long-rest':'lr',day:'day'}
function useData(c:CreatureComponent,warn:(s:string)=>void):Json{
 if(c.usage&&c.recharge)warn('Combined limited uses and recharge require manual resource tracking; limited uses are mapped.')
 if(c.usage){const period=recovery[c.usage.recovery];if(!period&&c.usage.recovery!=='manual')warn('Turn/round recovery requires manual reset in Foundry.');return {spent:0,max:String(c.usage.max),recovery:period?[{period,type:'recoverAll',formula:''}]:[]}}
 return c.recharge?{spent:0,max:'1',recovery:[{period:'recharge',type:'recoverAll',formula:String(c.recharge.min)}]}:{spent:0,max:'',recovery:[]}
}
function rangeData(t:TargetDetails|undefined,warn:(s:string)=>void):Json{
 if(!t)return {}
 const distance=t.range??t.reach
 if(t.longRange!==undefined||t.area||t.target)warn('Long range, area shape and target restrictions are retained in description; automatic targeting is not configured.')
 return distance===undefined?{}:{range:{override:true,units:'ft',value:String(distance),special:''}}
}
function convertComponent(c:CreatureComponent,design:CreatureDesign,index:number,profile:FoundryProfile,provenance:boolean,warnings:string[]):FoundryNpcItem{
 const warn=(s:string)=>warnings.push(c.name+': '+s)
 const activities:Record<string,Json>={}
 const uses=useData(c,warn),activation=c.activation==='regional'?'':c.activation
 if(c.review==='manual')warn('Source mechanics require review; only structured or conservatively extracted values are exported.')
 if(c.cost!==1&&['action','bonus','reaction','lair'].includes(c.activation))warn('Nonstandard action cost must be tracked manually.')
 if(c.activation==='regional')warn('Regional effects are descriptive, not executable.')
 const passive=c.activation==='passive'||c.activation==='regional'
 if(passive&&c.activities.length)warn('Passive or regional mechanics retained as descriptive text; no active roll buttons generated.')
 if(c.activities.length>1&&!passive)warn('Multiple activities are separate controls, not automatically chained; shared limited uses may need manual tracking when combining them.')
 let sequence=0
 function add(type:string,name:string,extra:Json={}){
  const id='A'+String(index+1).padStart(7,'0')+String(++sequence).padStart(8,'0')
  activities[id]={_id:id,type,name,sort:sequence*1000,activation:{type:activation,value:c.cost,condition:'',override:true},consumption:{spellSlot:false,targets:uses.max?[{type:'itemUses',target:'',value:'1',scaling:{mode:'',formula:''}}]:[]},effects:[],...extra}
 }
 if(!passive){
  for(const a of c.activities){
   switch(a.kind){
    case 'attack':{
     const modes=a.mode==='melee-or-ranged'?['melee','ranged']:[a.mode]
     if(a.attackType==='other')warn('Unspecified attack classification mapped to weapon; review in Foundry.')
     for(const mode of modes)add('attack',modes.length>1?a.name+' ('+mode+')':a.name,{...rangeData(mode==='melee'&&a.target?{...a.target,range:undefined}:a.target,warn),attack:{ability:'none',bonus:String(a.bonus),flat:true,type:{value:mode,classification:a.attackType==='spell'?'spell':'weapon'}},damage:{includeBase:false,parts:a.damage.map(d=>part(d.roll,d.type.toLowerCase()))}})
     break
    }
    case 'save':if(a.onSuccess==='other')warn('Custom success outcome must be handled manually; no damage on successful save is the placeholder.');add('save',a.name,{...rangeData(a.target,warn),save:{ability:[a.ability],dc:{calculation:'',formula:String(a.dc)}},damage:{onSave:a.onSuccess==='half'?'half':'none',parts:a.damage.map(d=>part(d.roll,d.type.toLowerCase()))}});break
    case 'damage':add('damage',a.name,{damage:{critical:{allow:false},parts:a.damage.map(d=>part(d.roll,d.type.toLowerCase()))}});break
    case 'healing':add('heal',a.name,{healing:part(a.roll,a.temporary?'temphp':'healing')});break
    case 'utility':add('utility',a.name,{roll:{formula:a.roll?formula(a.roll):'',name:a.name,prompt:false,visible:true}});break
    case 'sequence':warn('Multiattack sequence is descriptive; execute the referenced embedded Items individually.');add('utility',a.name);break
   }
  }
  if(!c.activities.length){warn('No structured activities; exported as a descriptive feature with a manual use control.');add('utility',c.name)}
 }
 return {_id:'I'+String(index+1).padStart(15,'0'),name:c.name,type:'feat',system:{type:{value:'monster'},description:{value:html([componentText(c,design),c.origin?.kind==='srd'?'Adapted from SRD 5.2.1: '+c.origin.name+'\n'+metadata.attribution:c.origin?.attribution??''].filter(Boolean).join('\n\n')),chat:''},activities,uses},effects:[],flags:provenance?{jdcm:{componentId:c.id,activation:c.activation,profile,...(c.origin?{origin:c.origin}:{})}}:{}}
}
/** Pure NPC conversion. No active effects, scripts, remote assets or macros. */
export function exportFoundryNpc(input:ContentInput,profile:FoundryProfile,provenance=true):FoundryNpcConversion{
 if(!Object.prototype.hasOwnProperty.call(foundryProfiles,profile)||input.kind!=='creature'||!input.name.trim()||!input.mechanics)throw new Error('Choose a structured creature and supported Foundry target.')
 const m=validateMechanics('creature',input.mechanics)
 if(m.fields.abilityTemplate==='Yes')throw new Error('Ability templates are not NPC Actors.')
 const f=m.fields,raw=m.creatureDesign??upgradeLegacyCreature(f).creatureDesign
 const design={...raw,components:raw.components.map(c=>prepareLibraryAbility(c))}
 const warnings:string[]=['Native Actor/Activity conversion requires verification in the target Foundry installation. Conditional effects and automatic sequence execution are not generated.']
 const num=(k:string)=>f[k]?.trim()&&/^[+-]?\d+$/.test(f[k])?Number(f[k]):undefined
 const attributes:Json={},details:Json={alignment:f.alignment??''},traits:Json={}
 const ac=num('armorClass'),hp=num('hitPoints')
 if(ac!==undefined)attributes.ac={calc:'flat',flat:ac};else warnings.push('Armor class missing; Foundry may apply defaults.')
 if(hp!==undefined)attributes.hp={value:hp,max:hp,...(f.hitDice?{formula:f.hitDice}:{})};else warnings.push('Hit points missing; Foundry may apply defaults.')
 const stats=derivedCreatureStats(f)
 if(f.challengeRating)details.cr=f.challengeRating.includes('/')?1/Number(f.challengeRating.split('/')[1]):Number(f.challengeRating);else warnings.push('CR missing; Foundry may apply defaults.')
 if(f.proficiencyBonus||f.experiencePoints)warnings.push('Explicit XP/proficiency overrides retained in biography; Foundry derives these from CR.')
 const type=(f.creatureType??'').toLowerCase()
 if(type)details.type=creatureTypes.includes(type)?{value:type,subtype:f.subtype??''}:{value:'custom',custom:f.creatureType,subtype:f.subtype??''}
 if(sizes[f.size])traits.size=sizes[f.size];else if(f.size)warnings.push('Variable or unsupported size requires manual selection.')
 const abilities:Json={}
 for(const key of abilityKeys){const n=num(key);if(n!==undefined)abilities[key]={value:n};if(f[key+'Save'])warnings.push(key.toUpperCase()+' saving throw override retained in biography; configure target-system bonuses/proficiency manually.')}
 if(f.skills)warnings.push('Skill bonuses retained in biography; configure proficiency manually.')
 if(f.initiative)warnings.push('Initiative override retained in biography; configure manually.')
 if(f.speed){const movement:Json={units:'ft',hover:/\bhover\b/i.test(f.speed)};let matched=false;for(const p of f.speed.split(/[,;]/)){const match=p.trim().match(/^(?:(walk|fly|swim|climb|burrow)\s+)?(\d+)\s*(?:ft\.?|feet)(?:\s*\(hover\))?$/i);if(match){movement[(match[1]??'walk').toLowerCase()]=profile==='12'?Number(match[2]):match[2];matched=true}else warnings.push('Movement qualifier retained in biography: '+p.trim())}if(matched)attributes.movement=movement}
 if(f.senses){const senses:Json={units:'ft',special:f.senses};for(const match of f.senses.matchAll(/\b(darkvision|blindsight|tremorsense|truesight)\s+(\d+)\s*(?:ft\.?|feet)/gi))senses[match[1].toLowerCase()]=Number(match[2]);attributes.senses=senses}
 for(const [key,target] of [['resistances','dr'],['immunities','di'],['vulnerabilities','dv']] as const){if(!f[key])continue;const value=f[key].split(/[,;]/).map(s=>s.trim().toLowerCase()),known=value.filter(s=>creatureDamageTypes.some(t=>t.toLowerCase()===s)),custom=value.filter(s=>!known.includes(s));traits[target]={value:[...new Set(known)],custom:custom.join('; ')};if(custom.length)warnings.push(key+' with qualifiers require manual review.')}
 if(f.conditionImmunities){const allowed=['blinded','charmed','deafened','exhaustion','frightened','grappled','incapacitated','invisible','paralyzed','petrified','poisoned','prone','restrained','stunned','unconscious'];const value=f.conditionImmunities.split(/[,;]/).map(s=>s.trim().toLowerCase());traits.ci={value:value.filter(v=>allowed.includes(v)),custom:value.filter(v=>!allowed.includes(v)).join('; ')}}
 if(f.languages)traits.languages={value:[],custom:f.languages}
 const notes=design.sectionNotes?.map(n=>n.activation+': '+n.text)??[]
 const originalStats=Object.entries(f).filter(([k,v])=>v&&!k.startsWith('art')&&!k.startsWith('cr')).map(([k,v])=>k+': '+v)
 details.biography={value:html([input.description,...originalStats,...notes,stats.xp===undefined?'':'JDCM XP: '+stats.xp,stats.proficiency===undefined?'':'JDCM proficiency: '+stats.proficiency].filter(Boolean).join('\n\n')),public:''}
 const token=tokenSettings(f)
 const prototypeToken={name:input.name,width:token.width,height:token.height,actorLink:false,texture:{scaleX:token.scale,scaleY:token.scale}}
 const resources:Json={}
 if(design.components.some(c=>c.activation==='legendary')){const max=num('crLegendaryBudget')??3;resources.legact=profile==='12'?{max,value:max}:{max,spent:0};warnings.push('Legendary resource maximum uses the configured estimate budget (default 3); confirm actual encounter rules.')}
 if(design.components.some(c=>c.activation==='lair'))warnings.push('Lair initiative and encounter context require manual configuration.')
 const items=design.components.map((c,i)=>convertComponent(c,design,i,profile,provenance,warnings))
 return {actor:{name:input.name,type:'npc',system:{abilities,attributes,details,traits,resources},prototypeToken,items,effects:[],flags:provenance?{jdcm:{profile,systemVersion:foundryProfiles[profile]}}:{}},warnings:[...new Set(warnings)]}
}

export interface FoundryNpcExportOptions {profile:FoundryProfile;portrait:boolean;token:boolean;provenance:boolean}
export function validateFoundryNpcOptions(raw:unknown):FoundryNpcExportOptions {
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Invalid NPC export options.')
 const o=raw as Record<string,unknown>
 if(Object.keys(o).some(k=>!['profile','portrait','token','provenance'].includes(k))||typeof o.profile!=='string'||!Object.prototype.hasOwnProperty.call(foundryProfiles,o.profile)||typeof o.portrait!=='boolean'||typeof o.token!=='boolean'||typeof o.provenance!=='boolean')throw new Error('Invalid NPC export options.')
 return {profile:o.profile as FoundryProfile,portrait:o.portrait,token:o.token,provenance:o.provenance}
}
