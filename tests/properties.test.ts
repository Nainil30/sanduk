import * as fc from 'fast-check'
import { PACKING_STYLE } from '../src/config/engine.ts'
import { describe, expect, it } from 'vitest'
import { trim, generate, toItems } from '../src/engine/candidates.ts'
import { buildSlots, slotNeed } from '../src/engine/need.ts'
import { makePlan } from '../src/engine/plan.ts'
import { beam } from '../src/engine/solver.ts'
import { OCCASIONS } from '../src/data/occasions.ts'
import { TAXONOMY } from '../src/data/taxonomy.ts'
import { NAMED_COLOURS } from '../src/engine/colour.ts'
import { dayFrom } from '../src/model/fixture.ts'
import { makeGarment, namedColour } from '../src/model/garment.ts'
import { DEFAULT_PROFILE, type Garment, type PlanInput } from '../src/model/schema.ts'
import { load, violations } from './helpers.ts'

const garment = fc.record({ type: fc.constantFrom(...TAXONOMY.map((t) => t.id)), colour: fc.constantFrom(...Object.keys(NAMED_COLOURS)), quantity: fc.integer({ min: 1, max: 3 }), status: fc.constantFrom('available' as const, 'available' as const, 'available' as const, 'laundry' as const), fit: fc.constantFrom('unknown' as const, 'great' as const, 'tight' as const, 'does-not-fit' as const) })
const dates = ['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04']
const world: fc.Arbitrary<PlanInput> = fc.record({
  closet: fc.array(garment, { minLength: 0, maxLength: 34 }), days: fc.integer({ min: 1, max: 4 }), low: fc.integer({ min: -15, max: 28 }), span: fc.integer({ min: 0, max: 14 }), rain: fc.constantFrom(0, 0.1, 0.3, 0.7),
  acts: fc.array(fc.record({ d: fc.nat(3), part: fc.constantFrom('morning' as const, 'day' as const, 'evening' as const), occasion: fc.constantFrom(...OCCASIONS.map((o) => o.id)), canChangeBefore: fc.boolean() }), { maxLength: 5 }),
  bag: fc.constantFrom('personal' as const, 'carryon' as const, 'checked' as const), laundry: fc.constantFrom('none' as const, 'midtrip' as const, 'daily' as const), style: fc.constantFrom('light' as const, 'balanced' as const, 'variety' as const), shoeLimit: fc.integer({ min: 1, max: 3 }), ban: fc.nat(40), lock: fc.nat(40),
}).map((r) => {
  const closet: Garment[] = r.closet.map((g, i) => makeGarment(`x${String(i).padStart(2, '0')}`, g.type, [namedColour(g.colour)], '2026-01-01', 'user', { quantity: g.quantity, status: g.status, fit: g.fit }))
  const ds = dates.slice(0, r.days)
  const seen = new Set<string>()
  const activities = r.acts.filter((a) => { const k = `${a.d}${a.part}`; if (a.d >= r.days || seen.has(k)) return false; seen.add(k); return true }).map((a) => ({ id: `${a.d}${a.part}`, date: ds[a.d]!, part: a.part, occasion: a.occasion, label: '', dressLevel: null, canChangeBefore: a.canChangeBefore }))
  const banned = closet[r.ban]?.id, locked = closet[r.lock]?.id
  return {
    closet, profile: DEFAULT_PROFILE, weather: ds.map((d) => dayFrom(d, { low: r.low, high: r.low + r.span, rain: r.rain, uv: 4, wind: 5, source: 'forecast', spread: 2 })),
    trip: { id: 't', name: 'T', place: { name: 'P', lat: 0, lon: 0, timezone: 'UTC', country: '' }, startDate: ds[0]!, endDate: ds[ds.length - 1]!, activities, defaultDay: 'sightseeing', defaultEvening: 'casual-evening', bag: r.bag, laundry: r.laundry, style: r.style, shoeLimit: r.shoeLimit, lockedIds: locked && locked !== banned ? [locked] : [], bannedIds: banned ? [banned] : [], slotEdits: {} },
  }
})

describe('any closet, any trip', () => {
  it('never breaks a rule and gives the same answer twice', async () => {
    await fc.assert(fc.property(world, (input) => {
      const plan = makePlan(input)
      expect(violations(input, plan)).toEqual([])
      expect(makePlan(structuredClone(input))).toEqual(plan)
    }), { numRuns: 120, seed: 20261223 })
  }, 60_000)
  it('survives removing any single garment', () => {
    const input = load('san-diego')
    for (const g of input.closet) {
      const less = { ...input, closet: input.closet.filter((x) => x !== g) }
      expect(violations(less, makePlan(less))).toEqual([])
    }
  }, 60_000)
})

describe('solver quality', () => {
  it('matches an exhaustive search on small trips', () => {
    const input = load('san-diego')
    const keep = new Set(['tee', 'casualshirt', 'chinos', 'jeans', 'lightjacket', 'sneakers', 'loafers', 'trailshoes'])
    const seen = new Map<string, number>()
    const closet = input.closet.filter((g) => { const n = seen.get(g.type) ?? 0; seen.set(g.type, n + 1); return keep.has(g.type) && n < 2 })
    const items = toItems(closet)
    const slots = buildSlots(input.trip).slice(0, 4)
    const cands = slots.map((slot) => trim(generate({ slot, need: slotNeed(slot, input.weather, input.profile), profile: input.profile, items, pinned: new Set(), relax: {} }), 14))
    const limits = { shoes: 2, litres: 30, laundry: 'none' as const, days: 4, bag: 'carryon' as const, style: PACKING_STYLE.balanced }
    const fast = beam(slots, cands, items, new Set(), limits)
    // An effectively unlimited beam visits every combination.
    const exact = beam(slots, cands, items, new Set(), limits, 100_000)
    expect(fast.cost).toBeLessThanOrEqual(exact.cost * 1.05)
  }, 30_000)
})
