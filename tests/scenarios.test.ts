import { describe, expect, it } from 'vitest'
import { CHECK_IDEAS, CHECK_OCCASIONS, CHECK_WEATHER } from '../src/data/check.ts'
import { checkCloset, type ClosetCheck } from '../src/engine/check.ts'
import { parseTypedLine, typedToGarment } from '../src/model/typed.ts'
import { explain, gapText } from '../src/engine/explain.ts'
import { makePlan } from '../src/engine/plan.ts'
import type { Garment } from '../src/model/schema.ts'
import { itemsOf, load, slotAt, violations } from './helpers.ts'

const has = (gs: Garment[], ...types: string[]): boolean => gs.some((g) => types.includes(g.type))
const names = ['san-diego', 'new-york', 'indian-wedding', 'us-wedding', 'utah-hiking', 'sparse', 'impossible']

describe.each(names)('%s', (name) => {
  const input = load(name)
  const plan = makePlan(input)
  it('breaks no rule', () => expect(violations(input, plan)).toEqual([]))
  it('is deterministic, whatever order the closet is in', () => {
    expect(makePlan(load(name))).toEqual(plan)
    expect(makePlan({ ...input, closet: [...input.closet].reverse() })).toEqual(plan)
  })
  it('explains every outfit without internal IDs', () => {
    for (const s of plan.slots.filter((x) => x.outfit)) {
      const e = explain(s, (id) => input.closet.find((g) => g.id === id)!.name, 'F')
      expect(e.headline.length).toBeGreaterThan(10)
      expect([e.headline, ...e.details].join(' ')).not.toMatch(/undefined|NaN|\bg\d{3}\b/)
    }
  })
})

describe('San Diego (the Ram scenario)', () => {
  const input = load('san-diego'), plan = makePlan(input)
  it('covers four days in a carry-on with two pairs of shoes', () => {
    expect(plan.status).toBe('complete')
    expect(new Set(plan.slots.map((s) => s.date)).size).toBe(4)
    expect(plan.packing.shoes).toBeLessThanOrEqual(2)
    expect(plan.packing.litres).toBeLessThanOrEqual(32)
  })
  it('gives the hike grip shoes and the dinner a smart top', () => {
    expect(has(itemsOf(input, slotAt(plan, '2026-11-29:morning')), 'trailshoes')).toBe(true)
    expect(itemsOf(input, slotAt(plan, '2026-11-29:evening')).find((g) => g.slot === 'base')!.formality).toBeGreaterThanOrEqual(2.75)
  })
  it('changes at most one layer from day to evening on ordinary days', () => {
    for (const d of ['2026-11-27', '2026-11-28', '2026-11-30']) {
      const core = (k: string): string[] => itemsOf(input, slotAt(plan, k)).filter((g) => ['base', 'bottom', 'footwear', 'full'].includes(g.slot)).map((g) => g.id)
      expect(core(`${d}:evening`)).toEqual(core(`${d}:day`))
    }
  })
})
describe('New York', () => {
  const input = load('new-york'), plan = makePlan(input)
  it('is complete, warm and fits a carry-on', () => { expect(plan.status).toBe('complete'); expect(plan.packing.litres).toBeLessThanOrEqual(32) })
  it("dresses up for New Year's Eve", () => {
    const gs = itemsOf(input, slotAt(plan, '2026-12-31:evening'))
    expect(gs.find((g) => g.slot === 'footwear')!.type).not.toBe('sneakers')
    expect(gs.some((g) => g.formality >= 4)).toBe(true)
  })
  it('always has a proper coat', () => { for (const s of plan.slots) expect(itemsOf(input, s).some((g) => g.slot === 'outer' && g.warmth >= 0.55)).toBe(true) })
})
describe('Indian wedding', () => {
  const input = load('indian-wedding'), plan = makePlan(input)
  it('is complete', () => expect(plan.status).toBe('complete'))
  it('wears something yellow and washable to the haldi', () => {
    const gs = itemsOf(input, slotAt(plan, '2027-02-05:day'))
    expect(gs.find((g) => g.slot === 'base')!.colours[0]!.name).toBe('yellow')
    expect(gs.some((g) => g.material === 'silk')).toBe(false)
  })
  it('does not reuse haldi clothes that evening', () => {
    const cloth = (k: string): string[] => itemsOf(input, slotAt(plan, k)).filter((g) => ['base', 'bottom', 'mid'].includes(g.slot)).map((g) => g.id)
    const haldi = cloth('2027-02-05:day')
    expect(cloth('2027-02-05:evening').filter((id) => haldi.includes(id))).toEqual([])
  })
  it('uses Indian or fusion wear for sangeet, ceremony and reception', () => {
    for (const k of ['2027-02-05:evening', '2027-02-06:morning', '2027-02-06:evening']) expect(itemsOf(input, slotAt(plan, k)).some((g) => g.tradition === 'indian' && g.slot !== 'footwear')).toBe(true)
  })
})
describe('US wedding in summer heat', () => {
  const input = load('us-wedding'), plan = makePlan(input)
  it('dresses for cocktail attire with proper shoes, and warns about heat', () => {
    const s = slotAt(plan, '2026-07-11:evening'), gs = itemsOf(input, s)
    expect(has(gs, 'dressshoes')).toBe(true)
    expect(has(gs, 'suitjacket', 'blazer')).toBe(true)
    expect(s.need.warmC).toBeGreaterThan(30)
  })
  it('keeps daytime light', () => expect(slotAt(plan, '2026-07-11:day').outfit!.warmth).toBeLessThan(0.5))
})
describe('Utah hiking', () => {
  const input = load('utah-hiking'), plan = makePlan(input)
  it('hikes in grip shoes with no cotton next to skin on cold mornings', () => {
    expect(plan.status).toBe('complete')
    for (const s of plan.slots.filter((x) => x.occasionId === 'hike')) {
      const gs = itemsOf(input, s)
      expect(gs.find((g) => g.slot === 'footwear')!.activities).toContain('hiking')
      expect(has(gs, 'thermaltop') || gs.find((g) => g.slot === 'base')!.material !== 'cotton').toBe(true)
    }
  })
})
describe('honest failure', () => {
  it('sparse closet names rain and cold gaps', () => {
    const plan = makePlan(load('sparse'))
    expect(plan.status).not.toBe('complete')
    expect(plan.gaps.map((g) => g.constraint)).toEqual(expect.arrayContaining(['rain', 'cold', 'formality']))
    expect(plan.gaps.map((g) => gapText(g, 'F')).join(' ')).toMatch(/rain jacket or umbrella/)
  })
  it('refuses beach clothes at -10°C', () => {
    const plan = makePlan(load('impossible'))
    expect(plan.status).toBe('impossible')
    expect(plan.slots.every((s) => s.outfit === null)).toBe(true)
    expect(plan.gaps.some((g) => g.constraint === 'cold' && /coat/.test(g.fix))).toBe(true)
  })
  it('reports an empty closet', () => {
    const plan = makePlan({ ...load('san-diego'), closet: [] })
    expect(plan.status).toBe('impossible')
    expect(plan.gaps.map((g) => g.constraint)).toEqual(expect.arrayContaining(['missing-top', 'missing-bottom', 'missing-shoes']))
  })
  it('blames the shoe limit when that is the cause', () => {
    const input = load('san-diego')
    const closet = input.closet.filter((g) => g.slot !== 'footwear' || ['trailshoes', 'loafers'].includes(g.type))
    const plan = makePlan({ ...input, closet, trip: { ...input.trip, shoeLimit: 1, activities: input.trip.activities.map((a) => (a.occasion === 'nice-dinner' ? { ...a, dressLevel: 4 } : a)) } })
    expect(plan.gaps.map((g) => g.constraint)).toContain('shoe-limit')
  })
})
describe('edits', () => {
  const input = load('san-diego'), base = makePlan(input)
  it('keeps a pinned item and drops a rejected one', () => {
    const key = '2026-11-28:day'
    const jeans = input.closet.find((g) => g.type === 'jeans')!.id
    const top = itemsOf(input, slotAt(base, key)).find((g) => g.slot === 'base')!.id
    const edited = { ...input, trip: { ...input.trip, slotEdits: { [key]: { pinned: [jeans], banned: [top] } } } }
    const plan = makePlan(edited)
    expect(slotAt(plan, key).outfit!.itemIds).toContain(jeans)
    expect(slotAt(plan, key).outfit!.itemIds).not.toContain(top)
    expect(violations(edited, plan)).toEqual([])
  })
  it('keeps the same clothes when there is no time to change', () => {
    const trip = { ...input.trip, activities: input.trip.activities.map((a) => (a.occasion === 'nice-dinner' ? { ...a, canChangeBefore: false } : a)) }
    const plan = makePlan({ ...input, trip })
    const core = (k: string): string[] => itemsOf(input, slotAt(plan, k)).filter((g) => ['base', 'bottom', 'footwear', 'full'].includes(g.slot)).map((g) => g.id)
    if (slotAt(plan, '2026-11-29:evening').outfit) expect(core('2026-11-29:evening')).toEqual(core('2026-11-29:day'))
  })
})

describe('packing style', () => {
  it('packs fewer items when light and more when varied, and still obeys every rule', () => {
    const count = (name: string, style: 'light' | 'balanced' | 'variety'): number => {
      const input = load(name), at = { ...input, trip: { ...input.trip, style } }, plan = makePlan(at)
      expect(violations(at, plan)).toEqual([])
      return plan.packing.items.length
    }
    const total = (style: 'light' | 'balanced' | 'variety'): number => ['san-diego', 'us-wedding'].reduce((n, f) => n + count(f, style), 0)
    const [light, balanced, variety] = [total('light'), total('balanced'), total('variety')]
    expect(light).toBeLessThanOrEqual(balanced); expect(balanced).toBeLessThan(variety)
  })
})
describe('closet check', () => {
  const run = (name: string) => { const i = load(name); return checkCloset(i.closet, i.profile, CHECK_OCCASIONS, CHECK_WEATHER, CHECK_IDEAS.map((l, n) => typedToGarment(parseTypedLine(l), `idea-${n}`, '')!)) }
  const cell = (c: ClosetCheck, o: string, w: string) => c.cells.find((x) => x.occasion === o && x.weather === w)!
  it('answers every situation with owned items or a named fix', () => {
    for (const name of ['san-diego', 'indian-wedding', 'impossible']) {
      const ids = new Set(load(name).closet.map((g) => g.id)), c = run(name)
      expect(c.cells).toHaveLength(CHECK_OCCASIONS.length * CHECK_WEATHER.length)
      for (const x of c.cells) { expect(x.itemIds.every((i) => ids.has(i))).toBe(true); if (x.status === 'ready') expect(x.itemIds.length).toBeGreaterThan(1); else expect(x.fix).not.toBe('') }
    }
  })
  it('agrees with common sense', () => {
    expect(cell(run('san-diego'), 'sightseeing', 'mild').status).toBe('ready')
    expect(cell(run('impossible'), 'sightseeing', 'freezing')).toMatchObject({ status: 'missing', fix: 'a winter coat or puffer jacket' })
    expect(cell(run('indian-wedding'), 'sangeet', 'mild').status).toBe('ready')
  })
  it('only suggests ideas that really close a gap, and is repeatable', () => {
    const i = load('sparse'), c = run('sparse')
    expect(c.ideas.length).toBeGreaterThan(0)
    const best = c.ideas[0]!, line = CHECK_IDEAS.find((l) => l.toLowerCase() === best.name.toLowerCase())!
    const ready = (x: ClosetCheck): number => x.cells.filter((y) => y.status === 'ready').length
    expect(ready(checkCloset([...i.closet, typedToGarment(parseTypedLine(line), 'new', '')!], i.profile, CHECK_OCCASIONS, CHECK_WEATHER, [])) - ready(c)).toBe(best.covers)
    expect(run('sparse')).toEqual(c)
  })
})
it('pairs a festive kurta with Indian bottoms when they are owned', () => {
  const input = load('indian-wedding'), plan = makePlan(input)
  const worn = itemsOf(input, plan.slots.find((s) => s.occasionId === 'sangeet')!)
  if (worn.some((g) => g.slot === 'base' && g.tradition === 'indian')) expect(worn.find((g) => g.slot === 'bottom')!.tradition).toBe('indian')
})
