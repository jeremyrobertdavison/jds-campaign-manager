// SPDX-License-Identifier: AGPL-3.0-only
import type { CampaignStatus } from './campaign'
import { validateCharacterFeatures, type CharacterFeatures } from './characterFeatures'
import { validateSpellcasting, type SpellcastingState } from './characterSpellcasting'
import { validateInventory, type CharacterInventory } from './characterInventory'
import { validateCharacterSheet, type CharacterSheetSettings } from './characterSheet'

export const characterKinds = ['character', 'npc'] as const
export type CharacterKind = typeof characterKinds[number]
export const characterAbilities = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const
export type CharacterAbility = typeof characterAbilities[number]
export type CharacterScores = Record<CharacterAbility, number | null>

/** Explicit null means unknown/unentered, not zero or an assumed rules value. */
export interface CharacterInput {
  kind: CharacterKind
  name: string
  playerName: string
  species: string
  className: string
  level: number | null
  abilityScores: CharacterScores
  maxHP: number | null
  currentHP: number | null
  temporaryHP: number | null
  armorClass: number | null
  speed: string
  notes: string
  sheet?: CharacterSheetSettings
  inventory?: CharacterInventory
  spellcasting?: SpellcastingState
  features?: CharacterFeatures
}
export interface CharacterIdentity { id: string; revisionId: string }
export interface CharacterRecord extends CharacterInput, CharacterIdentity {
  campaignId: string
  scopeId: string
  status: CampaignStatus
  createdAt: string
  updatedAt: string
  hasRevisionConflict: boolean
}

export function isCharacterKind(value: unknown): value is CharacterKind {
  return value === 'character' || value === 'npc'
}
function object(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length ||
      keys.some(key => !Object.prototype.hasOwnProperty.call(value, key))) {
    throw new Error('Invalid character details.')
  }
  return value as Record<string, unknown>
}
function shortText(value: unknown, label: string, max: number, required = false): string {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u001f\u007f\ud800-\udfff]/u.test(value) ||
      (required && !value.trim())) throw new Error('Invalid ' + label + '.')
  return value.trim()
}
function optionalInteger(value: unknown, label: string, min: number, max: number): number | null {
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error('Invalid ' + label + '.')
  }
  return value
}
export function validateCharacter(raw: unknown): CharacterInput {
  const hasSheet = !!raw && typeof raw === 'object' && Object.prototype.hasOwnProperty.call(raw,'sheet')
  const hasInventory = !!raw && typeof raw === 'object' && Object.prototype.hasOwnProperty.call(raw,'inventory')
  const hasSpellcasting = !!raw && typeof raw === 'object' && Object.prototype.hasOwnProperty.call(raw,'spellcasting')
  const hasFeatures = !!raw && typeof raw === 'object' && Object.prototype.hasOwnProperty.call(raw,'features')
  const v = object(raw, ['kind', 'name', 'playerName', 'species', 'className', 'level', 'abilityScores',
    'maxHP', 'currentHP', 'temporaryHP', 'armorClass', 'speed', 'notes', ...(hasSheet?['sheet']:[]), ...(hasInventory?['inventory']:[]), ...(hasSpellcasting?['spellcasting']:[]), ...(hasFeatures?['features']:[])])
  if (!isCharacterKind(v.kind)) throw new Error('Invalid character category.')
  const scores = object(v.abilityScores, characterAbilities)
  const abilityScores = Object.fromEntries(characterAbilities.map(key =>
    [key, optionalInteger(scores[key], key.toUpperCase() + ' score', 1, 30)])) as CharacterScores
  const maxHP = optionalInteger(v.maxHP, 'maximum HP', 0, 100000)
  const currentHP = optionalInteger(v.currentHP, 'current HP', 0, 100000)
  if (maxHP !== null && currentHP !== null && currentHP > maxHP) throw new Error('Current HP exceeds maximum HP.')
  if (typeof v.notes !== 'string' || v.notes.length > 10000 || /[\u0000\ud800-\udfff]/u.test(v.notes)) {
    throw new Error('Invalid character notes.')
  }
  return {
    kind: v.kind, name: shortText(v.name, 'character name', 120, true),
    playerName: shortText(v.playerName, 'player name', 120),
    species: shortText(v.species, 'species', 120),
    className: shortText(v.className, 'class', 120),
    level: optionalInteger(v.level, 'level', 1, 20),
    abilityScores, maxHP, currentHP, temporaryHP: optionalInteger(v.temporaryHP, 'temporary HP', 0, 100000),
    armorClass: optionalInteger(v.armorClass, 'armor class', 0, 99),
    speed: shortText(v.speed, 'speed', 200), notes: v.notes, ...(hasSheet?{sheet:validateCharacterSheet(v.sheet)}:{}), ...(hasInventory?{inventory:validateInventory(v.inventory)}:{}), ...(hasSpellcasting?{spellcasting:validateSpellcasting(v.spellcasting)}:{}), ...(hasFeatures?{features:validateCharacterFeatures(v.features)}:{})
  }
}
export function newCharacterDraft(kind: CharacterKind): CharacterInput {
  return validateCharacter({
    kind, name: kind === 'character' ? 'New Character' : 'New NPC', playerName: '', species: '', className: '',
    level: null, abilityScores: { str: null, dex: null, con: null, int: null, wis: null, cha: null },
    maxHP: null, currentHP: null, temporaryHP: null, armorClass: null, speed: '', notes: ''
  })
}
/** Never spread a stored record into a save request: identity and scope are server-owned. */
export function characterInput(record: CharacterInput): CharacterInput {
  const { kind, name, playerName, species, className, level, abilityScores, maxHP, currentHP,
    temporaryHP, armorClass, speed, notes, sheet, inventory, spellcasting, features } = record
  return validateCharacter({ kind, name, playerName, species, className, level, abilityScores, maxHP,
    currentHP, temporaryHP, armorClass, speed, notes, ...(sheet===undefined?{}:{sheet}), ...(inventory===undefined?{}:{inventory}), ...(spellcasting===undefined?{}:{spellcasting}), ...(features===undefined?{}:{features}) })
}
export function duplicateCharacterDraft(record: CharacterInput): CharacterInput {
  const input = characterInput(record)
  return { ...input, name: input.name.slice(0, 112).replace(/[\uD800-\uDBFF]$/, '') + ' (Copy)' }
}
export function characterModifier(score: number | null): number | null {
  const value = optionalInteger(score, 'ability score', 1, 30)
  return value === null ? null : Math.floor((value - 10) / 2)
}


export type CharacterAction = 'archive' | 'delete' | 'restore'
export type CharacterSort = 'name' | 'modified' | 'created'

export function nextCharacterStatus(status: CampaignStatus, action: unknown): CampaignStatus {
  if (action === 'archive' && status === 'active') return 'archived'
  if (action === 'delete' && (status === 'active' || status === 'archived')) return 'deleted'
  if (action === 'restore' && (status === 'archived' || status === 'deleted')) return 'active'
  throw new Error('Invalid character status transition.')
}

/** A pure roster query: no cross-campaign, cross-category or lifecycle leakage. */
export function filterCharacters(records: readonly CharacterRecord[], campaignId: string, kind: CharacterKind,
  status: CampaignStatus, search: string, sort: CharacterSort): CharacterRecord[] {
  const query = search.trim().toLocaleLowerCase()
  return records.filter(r => r.campaignId === campaignId && r.kind === kind && r.status === status &&
    (!query || [r.name, r.playerName, r.species, r.className, r.notes].some(v => v.toLocaleLowerCase().includes(query))))
    .sort((a,b) => (sort === 'name' ? a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) :
      sort === 'modified' ? b.updatedAt.localeCompare(a.updatedAt) : b.createdAt.localeCompare(a.createdAt)) || a.id.localeCompare(b.id))
}
