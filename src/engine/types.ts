import type { Occasion, RuleCheck } from '../data/occasions.ts'
import type { GarmentType } from '../data/taxonomy.ts'
import type { Garment, Part, PlanInput, Slot } from '../model/schema.ts'

export interface PlanSlot {
  key: string
  date: string
  dayIndex: number
  part: Part
  occasion: Occasion
  label: string
  formality: readonly [number, number]
  hours: readonly [number, number]
  canChangeBefore: boolean
  planned: boolean
}
export interface SlotNeed {
  coldC: number; warmC: number; coldestC: number
  minWarmth: number; maxWarmth: number; coldestMinWarmth: number
  rainChance: number; wind: number; uv: number | null
  source: 'forecast' | 'climate' | 'manual'
}
export interface Item { ix: number; g: Garment; type: GarmentType; slot: Slot; lo: number; hi: number }

export type Unmet = 'rain' | 'formality' | 'cold' | 'heat' | 'footwear'
export interface Breakdown { colour: number; pattern: number; formality: number; preference: number; comfort: number; warmthFit: number; occasion: number }
export interface Candidate {
  key: string
  items: Item[]
  top: Item | null; bottom: Item | null; full: Item | null; shoe: Item; mid: Item | null; outer: Item | null
  warmth: number; coreWarmth: number
  breakdown: Breakdown
  missedRules: RuleCheck[]
  cost: number
  unmet: Unmet[]
}

export type Fact =
  | { kind: 'weather'; coldC: number; warmC: number; source: SlotNeed['source'] }
  | { kind: 'rain'; chance: number; itemId: string }
  | { kind: 'layer'; itemId: string; coldC: number }
  | { kind: 'same-outfit' }
  | { kind: 'add-layer'; itemIds: string[]; insteadOf: string[]; coldC: number }
  | { kind: 'reuse'; itemId: string; date: string }
  | { kind: 'shoes'; itemId: string; activity: string }
  | { kind: 'dress'; label: string }
  | { kind: 'rule'; check: RuleCheck; reason: string }
  | { kind: 'missed-rule'; check: RuleCheck; reason: string }
  | { kind: 'colour'; harmony: string }
  | { kind: 'warm-side' }
  | { kind: 'compromise'; unmet: Unmet }

export interface Outfit { itemIds: string[]; breakdown: Breakdown; cost: number; warmth: number; unmet: Unmet[] }
export interface PlannedSlot {
  key: string; date: string; dayIndex: number; part: Part; occasionId: string; label: string; planned: boolean
  need: SlotNeed
  outfit: Outfit | null
  sameAsPrevious: boolean
  alternatives: (Outfit & { newItemIds: string[] })[]
  backup: { reason: 'rain' | 'cold'; addItemIds: string[]; chance: number; coldC: number } | null
  facts: Fact[]
}
export type GapConstraint = 'missing-top' | 'missing-bottom' | 'missing-shoes' | 'cold' | 'heat' | 'rain' | 'formality' | 'footwear' | 'rule' | 'pinned' | 'combination' | 'shoe-limit' | 'bag' | 'clean-clothes' | 'no-change' | 'locked-bag'
export interface Gap { slotKeys: string[]; constraint: GapConstraint; fix: string; coldC: number; warmC: number; rainChance: number; occasion: string; severity: 'blocked' | 'compromise' | 'note' }
export interface PackItem { id: string; count: number; uses: number; slotKeys: string[]; wearOnTravel: boolean; justInCase: boolean; locked: boolean }
export interface Plan {
  engineVersion: string
  status: 'complete' | 'compromise' | 'partial' | 'impossible'
  slots: PlannedSlot[]
  packing: { items: PackItem[]; reminders: { label: string; count: number }[]; litres: number; capacity: number; shoes: number; shoeLimit: number }
  gaps: Gap[]
  cost: number
  stats: { solves: number; candidates: number }
}
export type { PlanInput }
