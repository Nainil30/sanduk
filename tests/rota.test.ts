import { describe, expect, it } from 'vitest'
import { ROTA } from '../src/config/engine.ts'
import { makeRota, mondayOf, workdays, type RotaInput } from '../src/engine/rota.ts'
import { tripDates } from '../src/engine/need.ts'
import { dayFrom } from '../src/model/fixture.ts'
import { DEFAULT_PROFILE } from '../src/model/schema.ts'
import { parseTypedLine, typedToGarment } from '../src/model/typed.ts'

const LIST = ['navy chinos', 'grey chinos', 'charcoal dress trousers', 'brown loafers', 'black dress shoes', 'light blue oxford shirt', 'white dress shirt', 'navy polo', 'olive casual shirt', 'burgundy casual shirt', 'grey sweater', 'navy blazer', 'tan light jacket', 'black winter coat', 'black umbrella']
const closet = (lines = LIST) => lines.map((l, i) => typedToGarment(parseTypedLine(l), `g${String(i).padStart(2, '0')}`, '')!)
const dates = workdays('2027-03-01', 20)
const input = (low: (i: number) => number = () => 12, over: Partial<RotaInput> = {}): RotaInput => ({ dates, closet: closet(), profile: DEFAULT_PROFILE, formality: null, keep: {}, avoid: [], weather: tripDates(dates[0]!, dates[19]!).map((d, i) => dayFrom(d, { low: low(i), high: low(i) + 7, rain: i % 9 === 4 ? 0.7 : 0.05, uv: 2, wind: 10, source: 'forecast', spread: 1.5 })), ...over })

describe('work rotation', () => {
  it('skips weekends', () => { expect(workdays('2027-03-06', 2)).toEqual(['2027-03-08', '2027-03-09']); expect(mondayOf('2027-03-07')).toBe('2027-03-01') })
  it('follows the pattern: week 1 Monday to week 3 Wednesday, week 2 Tuesday to week 4 Thursday', () => {
    const at = Object.fromEntries(makeRota(input()).days.map((d) => [d.date, d]))
    expect(at['2027-03-17']!.repeatOf).toBe('2027-03-01')
    expect(at['2027-03-25']!.repeatOf).toBe('2027-03-09')
    expect(at['2027-03-25']!.look).toBe(at['2027-03-09']!.look)
  })
  it('never repeats a look sooner when there are enough clothes', () => {
    const { days, stats } = makeRota(input())
    expect(stats.looks).toBe(ROTA.gap)
    days.forEach((d, i) => { for (let j = Math.max(0, i - ROTA.gap + 1); j < i; j++) expect(days[j]!.look).not.toBe(d.look) })
  })
  it('keeps the look but changes layers when the weather turns', () => {
    const { days } = makeRota(input((i) => (i < 14 ? 16 : 2))), g = new Map(closet().map((x) => [x.id, x]))
    for (const d of days.filter((x) => x.repeatOf)) {
      const first = days.find((x) => x.date === d.repeatOf)!, warmth = (ids: string[]) => ids.reduce((s, id) => s + g.get(id)!.warmth, 0)
      expect(warmth(d.itemIds)).toBeGreaterThan(warmth(first.itemIds))
    }
    expect(days.filter((x) => x.repeatOf).length).toBeGreaterThan(5)
  })
  it('uses only owned, clean clothes and lists enough washing', () => {
    const { days, weeks } = makeRota(input()), g = new Map(closet().map((x) => [x.id, x])), dirty = new Map<string, number>()
    for (const w of weeks) {
      for (const d of days.filter((x) => mondayOf(x.date) === w.monday)) for (const id of d.itemIds) { expect(g.has(id)).toBe(true); if (['base', 'bottom', 'mid'].includes(g.get(id)!.slot)) dirty.set(id, (dirty.get(id) ?? 0) + 1) }
      for (const [id, n] of dirty) if (!w.midweek.includes(id)) expect(n).toBeLessThanOrEqual(g.get(id)!.wearsBeforeWash * g.get(id)!.quantity)
      for (const x of w.wash) dirty.set(x.id, Math.max(0, dirty.get(x.id)! - x.count * g.get(x.id)!.wearsBeforeWash))
    }
  })
  it('is repeatable, keeps promised looks, and respects a rejected one', () => {
    const a = makeRota(input()), keep = Object.fromEntries(a.days.map((d) => [d.date, d.look]))
    expect(makeRota(input(undefined, { closet: closet().reverse() }))).toEqual(a)
    expect(makeRota(input(() => 9, { keep })).days.map((d) => d.look)).toEqual(a.days.map((d) => d.look))
    const b = makeRota(input(undefined, { keep, avoid: [a.days[2]!.look] }))
    expect(b.days.some((d) => d.look === a.days[2]!.look)).toBe(false)
    expect(b.days.filter((d, i) => d.look !== a.days[i]!.look).map((d) => d.date)).toEqual([dates[2], dates[14]])
  })
  it('still gives an outfit on days nothing is warm enough for, and says so', () => {
    const { days } = makeRota(input(() => -15))
    for (const d of days) { expect(d.look).not.toBe(''); expect(d.unmet).toContain('cold'); expect(d.fix).not.toBe(''); expect(d.itemIds).toContain('g13') }
    expect(days.filter((d) => d.repeatOf)).toHaveLength(20 - ROTA.gap)
  })
  it('is honest with a tiny closet or no shoes', () => {
    const tiny = makeRota(input(undefined, { closet: closet(['white dress shirt', 'navy chinos', 'brown loafers']) }))
    expect(tiny.weeks.some((w) => w.midweek.length > 0)).toBe(true)
    const none = makeRota(input(undefined, { closet: closet(['white dress shirt', 'navy chinos']) }))
    expect(none.days.every((d) => d.itemIds.length === 0 && d.fix === 'any shoes')).toBe(true)
  })
})
