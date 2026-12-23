import { ROTA } from '../config/engine.ts'
import { occasionOf } from '../data/occasions.ts'
import type { DayWeather, Garment, Profile } from '../model/schema.ts'
import { cmp, generate, RELAX_STEPS, toItems, type Relax } from './candidates.ts'
import { slotNeed } from './need.ts'
import { diagnose, fixFor, usable, type SlotWork } from './plan.ts'
import type { Candidate, Item, PlanSlot, Unmet } from './types.ts'

/** You still have to go to work on a freezing day, so the last resort is the warmest version of each look, always marked as cold. */
const COLD_STEPS: readonly { unmet: Unmet[]; relax: Relax }[] = [
  { unmet: ['cold'], relax: { cold: 9 } },
  { unmet: ['cold', 'rain'], relax: { cold: 9, rain: true } },
  { unmet: ['cold', 'formality'], relax: { cold: 9, formality: 0.8 } },
  { unmet: ['cold', 'rain', 'formality'], relax: { cold: 9, rain: true, formality: 0.8 } },
]

export interface RotaInput {
  /** Workdays in order. */
  dates: readonly string[]
  closet: readonly Garment[]; profile: Profile; weather: readonly DayWeather[]
  formality: readonly [number, number] | null
  /** Looks already promised, by date. They stay unless the weather or closet rules them out. */
  keep: Readonly<Record<string, string>>
  /** Looks the user turned down. */
  avoid: readonly string[]
}
export interface RotaDay { date: string; look: string; itemIds: string[]; repeatOf: string | null; unmet: Unmet[]; fix: string; coldC: number; warmC: number; rainChance: number; source: DayWeather['source'] }
export interface RotaWeek { monday: string; wash: { id: string; count: number }[]; midweek: string[] }
export interface Rota { days: RotaDay[]; weeks: RotaWeek[]; stats: { looks: number; tops: number; bottoms: number; washes: number; irons: number } }

const DAY_MS = 86_400_000
export const mondayOf = (date: string): string => { const t = Date.parse(`${date}T00:00:00Z`); return new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY_MS).toISOString().slice(0, 10) }
/** The next `count` weekdays, starting from the given date. */
export function workdays(from: string, count: number): string[] {
  const out: string[] = []
  for (let t = Date.parse(`${from}T00:00:00Z`); out.length < count; t += DAY_MS) { const d = new Date(t).getUTCDay(); if (d !== 0 && d !== 6) out.push(new Date(t).toISOString().slice(0, 10)) }
  return out
}
/** A look is what people notice: top, bottom and shoes. Layers can change with the weather. */
const core = (c: Candidate): Item[] => [c.top, c.bottom, c.full, c.shoe].filter((i): i is Item => i !== null)
export const lookOf = (c: Candidate): string => core(c).map((i) => i.g.id).sort(cmp).join('+')

const WASHED = new Set(['under', 'base', 'mid', 'bottom', 'full'])
const washable = (c: Candidate): Item[] => c.items.filter((i) => WASHED.has(i.slot))

/** Laundry happens at the weekend: fully used pieces, plus anything that would run out next week. */
function laundry(picks: readonly (Candidate | null)[], weekOf: readonly number[], weekCount: number): { wash: Map<Item, number>; over: Item[] }[] {
  const uses = new Map<Item, number[]>()
  picks.forEach((c, d) => { if (c) for (const i of washable(c)) { const u = uses.get(i) ?? new Array<number>(weekCount).fill(0); u[weekOf[d]!]!++; uses.set(i, u) } })
  const weeks = Array.from({ length: weekCount }, () => ({ wash: new Map<Item, number>(), over: [] as Item[] }))
  for (const [i, u] of [...uses].sort((a, b) => a[0].ix - b[0].ix)) {
    const each = i.g.wearsBeforeWash, cap = each * i.g.quantity
    let worn = 0
    for (let w = 0; w < weekCount; w++) {
      worn += u[w]!
      if (u[w]! > cap) weeks[w]!.over.push(i)
      let pieces = Math.floor(worn / each)
      worn -= pieces * each
      if (worn > 0 && w + 1 < weekCount && worn + u[w + 1]! > cap) { pieces++; worn = 0 }
      if (pieces > 0) weeks[w]!.wash.set(i, pieces)
    }
  }
  return weeks
}

export function makeRota(input: RotaInput): Rota {
  const { dates, profile } = input, { gap } = ROTA
  const items = toItems(input.closet.filter(usable)), byId = new Map(items.map((i) => [i.g.id, i]))
  const occasion = occasionOf('work'), avoid = new Set(input.avoid)
  const mondays = [...new Set(dates.map(mondayOf))], weekOf = dates.map((d) => mondays.indexOf(mondayOf(d)))
  const works: SlotWork[] = dates.map((date, dayIndex) => {
    const slot: PlanSlot = { key: `${date}:day`, date, dayIndex, part: 'day', occasion, label: occasion.label, formality: input.formality ?? occasion.formality, hours: ROTA.hours, canChangeBefore: true, planned: true }
    return { slot, need: slotNeed(slot, input.weather, profile), pinned: new Set(), banned: new Set(), pinProblem: false }
  })
  const gen = (w: SlotWork, _: null, relax: Relax = {}, pinned: ReadonlySet<string> = w.pinned): Candidate[] => generate({ slot: w.slot, need: w.need, profile, items, pinned, relax })
  /** On a day nothing is warm enough for, each missing bit of warmth costs more than style. */
  const ranked = (w: SlotWork, relax: Relax, list: Candidate[]): Candidate[] => (relax.cold !== 9 ? list : list.map((c) => ({ ...c, cost: c.cost + Math.max(0, w.need.minWarmth - c.warmth) * ROTA.cost.perMissingWarmth })).sort((a, b) => a.cost - b.cost || cmp(a.key, b.key)))
  const pools = works.map((w) => {
    for (const s of [{ unmet: [] as Unmet[], relax: {} as Relax }, ...RELAX_STEPS, ...COLD_STEPS]) {
      const list = ranked(w, s.relax, gen(w, null, s.relax)).filter((c) => !avoid.has(lookOf(c)))
      if (list.length > 0) return { ...s, list }
    }
    return { unmet: [] as Unmet[], relax: {} as Relax, list: [] as Candidate[] }
  })
  /** The best way to wear one look on one day, or null if the weather rules it out. */
  const memo = pools.map((p) => { const m = new Map<string, Candidate | null>(); for (const c of p.list) if (!m.has(lookOf(c))) m.set(lookOf(c), c); return m })
  const wear = (d: number, look: string): Candidate | null => {
    const known = memo[d]!.get(look)
    if (known !== undefined) return known
    const ids = look.split('+')
    const c = avoid.has(look) || pools[d]!.list.length === 0 || ids.some((id) => !byId.has(id)) ? null : ranked(works[d]!, pools[d]!.relax, gen(works[d]!, null, pools[d]!.relax, new Set(ids))).find((x) => lookOf(x) === look) ?? null
    memo[d]!.set(look, c)
    return c
  }

  interface Option { look: string; picks: (Candidate | null)[]; cost: number }
  const baseDays = Math.min(gap, dates.length)
  const chain = (b: number): number[] => { const out: number[] = []; for (let d = b; d < dates.length; d += gap) out.push(d); return out }
  const options: Option[][] = Array.from({ length: baseDays }, (_, b) => {
    const days = chain(b)
    const make = (look: string): Option => { const picks = days.map((d) => wear(d, look)); return { look, picks, cost: picks.reduce((s, c) => s + (c ? c.cost : ROTA.cost.brokenRepeat), 0) } }
    const kept = input.keep[dates[b]!]
    if (kept !== undefined && wear(b, kept)) return [make(kept)]
    const looks = new Set<string>(), perTop = new Map<number, number>()
    for (const d of days) { let n = 0; for (const look of memo[d]!.keys()) {
      const c = memo[d]!.get(look)
      if (!c || n >= ROTA.looksPerDay) continue
      const top = (c.top ?? c.full)!.ix, seen = perTop.get(top) ?? 0
      if (seen >= ROTA.looksPerTop || looks.has(look)) continue
      perTop.set(top, seen + 1); looks.add(look); n++
    } }
    return [...looks].map(make).filter((o) => o.picks[0] !== null).sort((x, y) => x.cost - y.cost || cmp(x.look, y.look))
  })

  const spread = (chosen: readonly (Option | null)[]): (Candidate | null)[] => { const out = new Array<Candidate | null>(dates.length).fill(null); chosen.forEach((o, b) => { if (o) chain(b).forEach((d, n) => { out[d] = o.picks[n]! }) }); return out }
  const K = ROTA.cost
  const irons = (i: Item): boolean => ROTA.ironTypes.includes(i.g.type)
  const price = (picks: readonly (Candidate | null)[], base: number): number => {
    let cost = base
    const seen = new Set<Item>()
    picks.forEach((c, d) => {
      if (!c) return
      for (const i of core(c)) seen.add(i)
      const look = lookOf(c), top = c.top ?? c.full
      for (let back = 1; back < gap && back <= d; back++) {
        const p = picks[d - back]
        if (!p) continue
        if (lookOf(p) === look) cost += K.sameLookSooner
        else if ((p.top ?? p.full) === top && back <= ROTA.topRestDays) cost += K.sameTopSoon
        if (back === 1 && p.bottom && p.bottom === c.bottom) cost += K.sameBottomNextDay
      }
    })
    cost += seen.size * K.perItem
    for (const w of laundry(picks, weekOf, mondays.length)) { cost += w.over.length * K.midweekWash; for (const [i, n] of w.wash) cost += n * (K.wash + (irons(i) ? K.iron : 0)) }
    return cost
  }
  const total = (chosen: readonly (Option | null)[]): number => price(spread(chosen), chosen.reduce((s, o) => s + (o ? o.cost : 0), 0))

  // Fill the days in order, then keep improving one or two days at a time.
  const chosen: (Option | null)[] = options.map(() => null)
  const improve = (b: number): boolean => {
    let best = chosen[b]!, cost = best ? total(chosen) : Infinity, moved = false
    for (const o of options[b]!) { chosen[b] = o; const c = total(chosen); if (c < cost - 1e-9) { cost = c; best = o; moved = true } }
    chosen[b] = best
    return moved
  }
  options.forEach((_, b) => improve(b))
  for (let round = 0; round < ROTA.rounds; round++) {
    let moved = false
    options.forEach((_, b) => { if (improve(b)) moved = true })
    for (let a = 0; a < baseDays; a++) for (let b = a + 1; b < baseDays; b++) {
      const x = chosen[a], y = chosen[b]
      if (!x || !y || x.look === y.look) continue
      const nx = options[a]!.find((o) => o.look === y.look), ny = options[b]!.find((o) => o.look === x.look)
      if (!nx || !ny) continue
      const before = total(chosen)
      chosen[a] = nx; chosen[b] = ny
      if (total(chosen) < before - 1e-9) moved = true; else { chosen[a] = x; chosen[b] = y }
    }
    if (!moved) break
  }

  // Where the weather broke a repeat, use what was promised before, or the best look that is not a near repeat.
  const picks = spread(chosen)
  picks.forEach((c, d) => {
    if (c) return
    const kept = input.keep[dates[d]!], old = kept === undefined ? null : wear(d, kept)
    if (old) { picks[d] = old; return }
    let best: Candidate | null = null, cost = Infinity
    for (const look of [...memo[d]!.keys()]) { const o = memo[d]!.get(look); if (!o) continue; picks[d] = o; const p = price(picks, o.cost); if (p < cost - 1e-9) { cost = p; best = o } }
    picks[d] = best
  })

  const days = picks.map((c, d): RotaDay => {
    const w = works[d]!, before = picks[d - gap] ?? null, { need } = w
    const problems = c ? pools[d]!.unmet : diagnose(w, items, gen)
    return { date: dates[d]!, look: c ? lookOf(c) : '', itemIds: c ? c.items.map((i) => i.g.id) : [], repeatOf: c && before && lookOf(before) === lookOf(c) ? dates[d - gap]! : null, unmet: c ? [...pools[d]!.unmet] : [], fix: problems.map((p) => fixFor(p, w, items)).join(', and '), coldC: need.coldC, warmC: need.warmC, rainChance: need.rainChance, source: need.source }
  })
  const wash = laundry(picks, weekOf, mondays.length)
  const worn = (f: (c: Candidate) => Item | null): number => new Set(picks.flatMap((c) => (c ? [f(c)] : [])).filter((i) => i !== null)).size
  const count = (f: (i: Item) => boolean): number => wash.reduce((s, w) => s + [...w.wash].reduce((n, [i, k]) => n + (f(i) ? k : 0), 0), 0)
  return {
    days,
    weeks: wash.map((w, n) => ({ monday: mondays[n]!, wash: [...w.wash].map(([i, k]) => ({ id: i.g.id, count: k })), midweek: w.over.map((i) => i.g.id) })),
    stats: { looks: new Set(days.map((d) => d.look).filter(Boolean)).size, tops: worn((c) => c.top ?? c.full), bottoms: worn((c) => c.bottom), washes: count(() => true), irons: count(irons) },
  }
}
