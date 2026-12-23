import { readFileSync } from 'node:fs'
import { BAGS } from '../src/config/engine.ts'
import type { Plan, PlannedSlot } from '../src/engine/types.ts'
import { occasionOf } from '../src/data/occasions.ts'
import { fixtureToInput } from '../src/model/fixture.ts'
import type { Garment, PlanInput } from '../src/model/schema.ts'

export const load = (name: string): PlanInput => fixtureToInput(JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8')))
export const itemsOf = (input: PlanInput, s: PlannedSlot): Garment[] => (s.outfit?.itemIds ?? []).map((id) => input.closet.find((g) => g.id === id)!)
export const slotAt = (plan: Plan, key: string): PlannedSlot => plan.slots.find((s) => s.key === key)!

/** Independent re-check of a finished plan, written separately from the solver on purpose. */
export function violations(input: PlanInput, plan: Plan): string[] {
  const bad: string[] = []
  const byId = new Map(input.closet.map((g) => [g.id, g]))
  const packed = new Set(plan.packing.items.map((i) => i.id))
  const outfits = plan.slots.flatMap((s) => [
    ...(s.outfit ? [{ s, ids: s.outfit.itemIds, unmet: s.outfit.unmet, what: 'outfit' }] : []),
    ...s.alternatives.map((a) => ({ s, ids: a.itemIds, unmet: a.unmet, what: 'alternative' })),
  ])
  for (const { s, ids, unmet, what } of outfits) {
    const tag = `${what} ${s.key}`
    if (new Set(ids).size !== ids.length) bad.push(`${tag}: duplicate item`)
    for (const id of ids) {
      const g = byId.get(id)
      if (!g) { bad.push(`${tag}: ${id} is not in the closet`); continue }
      if (g.status !== 'available') bad.push(`${tag}: ${id} is unavailable`)
      if (g.fit === 'does-not-fit') bad.push(`${tag}: ${id} does not fit`)
      if (input.trip.bannedIds.includes(id) || input.trip.slotEdits[s.key]?.banned.includes(id)) bad.push(`${tag}: ${id} is banned`)
      if (what === 'outfit' && !packed.has(id)) bad.push(`${tag}: ${id} is not packed`)
    }
    const gs = ids.map((id) => byId.get(id)!).filter(Boolean)
    const n = (slot: string): number => gs.filter((g) => g.slot === slot).length
    if (n('footwear') !== 1) bad.push(`${tag}: needs exactly one pair of shoes`)
    if (!((n('full') === 1 && n('base') + n('bottom') === 0) || (n('full') === 0 && n('base') === 1 && n('bottom') === 1))) bad.push(`${tag}: not a complete outfit`)
    if (n('mid') > 1 || n('outer') > 1) bad.push(`${tag}: doubled layer`)
    const warmth = gs.reduce((t, g) => t + g.warmth, 0)
    if (!unmet.includes('cold') && warmth < s.need.minWarmth - 0.061) bad.push(`${tag}: too cold (${warmth} < ${s.need.minWarmth})`)
    if (!unmet.includes('rain') && s.need.rainChance >= 0.4 && !gs.some((g) => g.waterResistance >= 2 && (g.slot === 'outer' || g.type === 'umbrella'))) bad.push(`${tag}: no rain cover`)
    const wants = occasionOf(s.occasionId).footwear
    if (wants && !unmet.includes('footwear') && !gs.find((g) => g.slot === 'footwear')!.activities.includes(wants)) bad.push(`${tag}: wrong shoes for ${wants}`)
    for (const pin of input.trip.slotEdits[s.key]?.pinned ?? []) if (what === 'outfit' && byId.get(pin)?.status === 'available' && !ids.includes(pin)) bad.push(`${tag}: pinned ${pin} missing`)
  }
  for (const s of plan.slots) for (const id of s.backup?.addItemIds ?? []) if (!packed.has(id)) bad.push(`backup ${s.key}: ${id} is not packed`)
  // Wear counts, counted per day.
  const last = Math.max(...plan.slots.map((s) => s.dayIndex)) + 1
  for (const g of input.closet) {
    let worn = 0
    let washed = false
    const seen = new Set<number>()
    for (const s of plan.slots) {
      if (input.trip.laundry === 'midtrip' && !washed && s.dayIndex >= Math.floor(last / 2) && s.dayIndex > 0) { worn = 0; washed = true }
      if (!s.outfit?.itemIds.includes(g.id) || seen.has(s.dayIndex)) continue
      if (input.trip.laundry === 'daily') worn = 0
      seen.add(s.dayIndex)
      worn++
      if (worn > g.wearsBeforeWash * g.quantity) bad.push(`${g.id} worn ${worn} days, limit ${g.wearsBeforeWash * g.quantity}`)
    }
  }
  const shoes = plan.packing.items.filter((i) => byId.get(i.id)!.slot === 'footwear').length
  const lockedShoes = input.trip.lockedIds.filter((id) => byId.get(id)?.slot === 'footwear').length
  if (shoes > Math.max(input.trip.shoeLimit, lockedShoes)) bad.push(`${shoes} pairs of shoes, limit ${input.trip.shoeLimit}`)
  if (plan.packing.litres > BAGS[input.trip.bag].litres + 0.02 && !plan.gaps.some((g) => g.constraint === 'locked-bag')) bad.push(`bag ${plan.packing.litres} L over ${BAGS[input.trip.bag].litres} L`)
  for (const s of plan.slots) if (!s.outfit && !plan.gaps.some((g) => g.slotKeys.includes(s.key))) bad.push(`${s.key}: empty with no explanation`)
  for (const s of plan.slots) if (s.outfit?.unmet.length && !plan.gaps.some((g) => g.slotKeys.includes(s.key) && g.severity === 'compromise')) bad.push(`${s.key}: silent compromise`)
  return bad
}
