// SPDX-License-Identifier: AGPL-3.0-only
export interface QuickReferencePreferences { favorites:string[]; recent:string[] }
export const MAX_FAVORITES=1000, MAX_RECENT=30
export const emptyQuickReference=():QuickReferencePreferences=>({favorites:[],recent:[]})
const validKey=/^(srd|local):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function parseQuickReference(value:unknown):QuickReferencePreferences {
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid quick reference preferences.')
  const {favorites,recent}=value as Record<string,unknown>
  function parseList(v:unknown,max:number):string[]{if(!Array.isArray(v)||v.length>max||v.some(k=>typeof k!=='string'||!validKey.test(k)))throw new Error('Invalid quick reference record identities.');return [...new Set(v as string[])]}
  return {favorites:parseList(favorites,MAX_FAVORITES),recent:parseList(recent,MAX_RECENT)}
}
export function toggleFavorite(p:QuickReferencePreferences,key:string):QuickReferencePreferences {
  if(!validKey.test(key))throw new Error('Invalid reference identity.')
  if(p.favorites.includes(key))return {...p,favorites:p.favorites.filter(k=>k!==key)}
  if(p.favorites.length>=MAX_FAVORITES)throw new Error('Favorites limit reached. Remove a favorite first.')
  return {...p,favorites:[...p.favorites,key]}
}
export function recordViewed(p:QuickReferencePreferences,key:string):QuickReferencePreferences {
  if(!validKey.test(key))throw new Error('Invalid reference identity.')
  return {...p,recent:[key,...p.recent.filter(k=>k!==key)].slice(0,MAX_RECENT)}
}
