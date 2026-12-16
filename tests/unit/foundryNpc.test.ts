// SPDX-License-Identifier: AGPL-3.0-only
import { it, expect } from 'vitest'
import { exportFoundryNpc, validateFoundryNpcOptions } from '../../src/shared/foundryNpc'
import { metadata } from '../../src/shared/srd/catalog'
import { newCreatureDraft } from '../../src/shared/creatureWorkspace'
import { newAbility } from '../../src/shared/abilityTemplates'
import { newActivity } from '../../src/shared/abilityEditor'
import { type CreatureComponent } from '../../src/shared/creatureDesign'
import { writeFoundryNpcArchive } from '../../src/main/foundryNpcFiles'
import { openStorage } from '../../src/main/storage/database'
import { storeBanner } from '../../src/main/storage/bannerAssets'
import { saveContent } from '../../src/main/storage/content'
import { ZipReader } from '../../src/main/backup/zipReader'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const options={profile:'14' as const,portrait:true,token:true,provenance:true}
const sample=()=>{
 const d=newCreatureDraft()
 d.name='Test Drake';d.description='<script>bad()</script>'
 d.mechanics.fields={size:'Large',creatureType:'Dragon',armorClass:'17',hitPoints:'90',challengeRating:'5',str:'19',speed:'30 ft., fly 60 ft.',resistances:'Fire',artTokenWidth:'3',artTokenScale:'125'}
 const attack:CreatureComponent={...newAbility(),name:'Claw',review:'structured',activities:[{id:crypto.randomUUID(),kind:'attack',name:'Claw',mode:'melee',attackType:'weapon',bonus:9,target:{reach:10},damage:[{type:'Slashing',roll:{kind:'dice',formula:'2d6 + 5'}},{type:'Fire',roll:{kind:'fixed',value:4}}]}]}
 const save:CreatureComponent={...newAbility(),name:'Breath',recharge:{min:5},review:'structured',activities:[{id:crypto.randomUUID(),kind:'save',name:'Breath',ability:'dex',dc:17,onSuccess:'half',damage:[{type:'Fire',roll:{kind:'dice',formula:'8d6'}}]}]}
 const passive:CreatureComponent={...newAbility(),name:'Keen Senses',activation:'passive',cost:0,description:'Keen senses.',review:'structured'}
 const heal:CreatureComponent={...newAbility(),name:'Ward',activation:'legendary',cost:2,review:'structured',usage:{max:2,recovery:'day'},activities:[{id:crypto.randomUUID(),kind:'healing',name:'Ward',temporary:true,roll:{kind:'dice',formula:'2d8'}}]}
 const seq=newActivity('sequence','Multiattack');if(seq.kind!=='sequence')throw Error()
 const multi:CreatureComponent={...newAbility(),name:'Multiattack',review:'structured',activities:[{...seq,steps:[{componentId:attack.id,count:2}]}]}
 d.mechanics.creatureDesign.components=[attack,save,passive,heal,multi]
 return d
}
it('converts exact roll mechanics, action costs and passive features across profiles',()=>{
 const d=sample(),before=JSON.stringify(d)
 for(const profile of ['12','13','14'] as const){
  const {actor,warnings}=exportFoundryNpc(d,profile)
  expect(actor.type).toBe('npc');expect(actor.items).toHaveLength(5)
  expect(actor.system.attributes).toMatchObject({ac:{calc:'flat',flat:17},hp:{value:90,max:90}})
  expect(actor.prototypeToken).toMatchObject({width:3,height:2,texture:{scaleX:1.25,scaleY:1.25}})
  const [attack,save,passive,heal,multi]=actor.items
  expect(Object.values(attack.system.activities)[0]).toMatchObject({type:'attack',attack:{flat:true,bonus:'9',ability:'none'},damage:{includeBase:false,parts:[{custom:{enabled:true,formula:'2d6 + 5'},types:['slashing']},{custom:{enabled:true,formula:'4'},types:['fire']}]}})
  expect(Object.values(save.system.activities)[0]).toMatchObject({type:'save',save:{ability:['dex'],dc:{calculation:'',formula:'17'}},damage:{onSave:'half'},consumption:{targets:[{type:'itemUses',value:'1'}]}})
  expect(save.system.uses).toMatchObject({max:'1',recovery:[{period:'recharge',formula:'5'}]})
  expect(passive.system.activities).toEqual({})
  expect(Object.values(heal.system.activities)[0]).toMatchObject({type:'heal',activation:{type:'legendary',value:2},healing:{types:['temphp']}})
  expect(heal.system.uses).toMatchObject({max:'2',recovery:[{period:'day'}]})
  expect(Object.values(multi.system.activities)[0].type).toBe('utility')
  expect(warnings.join(' ')).toContain('Multiattack')
  expect(actor.system.resources).toMatchObject({legact:profile==='12'?{max:3,value:3}:{max:3,spent:0}})
  expect(JSON.stringify(actor)).not.toContain('<script>')
  expect(actor.items.every(i=>i._id.length===16&&i.effects.length===0)).toBe(true)
  expect(exportFoundryNpc(d,profile,false).actor.items.every(i=>Object.keys(i.flags).length===0)).toBe(true)
 }
 expect(JSON.stringify(d)).toBe(before)
})
it('rejects invalid profile, options and ability templates',()=>{
 expect(()=>validateFoundryNpcOptions({...options,profile:'99'})).toThrow()
 expect(()=>validateFoundryNpcOptions({...options,path:'x'})).toThrow()
 const d=sample();d.mechanics.fields.abilityTemplate='Yes';expect(()=>exportFoundryNpc(d,'14')).toThrow()
})
it('exports saved artwork with matching relative paths, rejects stale revision and refuses overwrite',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'jdcm-npc-')),root=join(dir,'app'),{db}=await openStorage(root)
 try{
  const png={originalName:'pixel.png',mediaType:'image/png' as const,base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jS8sAAAAASUVORK5CYII='}
  const p=storeBanner(root,png,1,1),t=storeBanner(root,png,1,1),d=sample()
  Object.assign(d.mechanics.fields,{artPortraitId:p.assetId,artTokenId:t.assetId,artPortraitArtist:'Artist'})
  const record=saveContent(db,d,undefined,[p,t]),identity={id:record.id,revisionId:record.revisionId},path=join(dir,'npc.zip')
  expect((await writeFoundryNpcArchive(db,root,path,identity,options)).artworkCount).toBe(2)
  await expect(ZipReader.create(path)).rejects.toThrow('Invalid or duplicate backup path.')
  const zip=await ZipReader.createFoundryNpc(path)
  try{
   const actor=JSON.parse((await zip.metadata('actor.json')).bytes.toString('utf8'))
   expect(actor.img).toBe('jdcm-assets/'+p.assetId+'.png')
   expect(actor.prototypeToken.texture.src).toBe('jdcm-assets/'+t.assetId+'.png')
   expect((await zip.verify(actor.img)).sha256).toBe(p.sha256)
   expect((await zip.verify(actor.prototypeToken.texture.src)).sha256).toBe(t.sha256)
   expect((await zip.metadata('README.txt')).bytes.toString('utf8')).toContain('Artist: Artist')
  }finally{await zip.close()}
  await expect(writeFoundryNpcArchive(db,root,path,identity,options)).rejects.toThrow()
  const noart=join(dir,'noart.zip')
  expect((await writeFoundryNpcArchive(db,root,noart,identity,{...options,portrait:false,token:false})).artworkCount).toBe(0)
  const empty=await ZipReader.createFoundryNpc(noart)
  try{expect(empty.paths.sort()).toEqual(['README.txt','actor.json'])}finally{await empty.close()}
  saveContent(db,{...d,name:'Updated'},identity)
  await expect(writeFoundryNpcArchive(db,root,join(dir,'stale.zip'),identity,options)).rejects.toThrow()
 }finally{db.close();rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})}
})

it('retains SRD attribution in copied ability descriptions when optional flags are disabled',()=>{
 const d=sample(),c=d.mechanics.creatureDesign.components[0]
 c.origin={kind:'srd',recordId:'example',name:'SRD example',attribution:metadata.attribution}
 for(const profile of ['12','13','14'] as const){const {actor}=exportFoundryNpc(d,profile,false);expect(actor.items[0].flags).toEqual({});expect(JSON.stringify(actor.items[0].system.description)).toContain('Creative Commons Attribution');expect(JSON.stringify(actor.items[0].system.description)).toContain('Adapted from SRD 5.2.1')}
})
