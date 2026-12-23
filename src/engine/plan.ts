import { BAGS, BASICS_LITRES, PACKING_STYLE, RAIN, SEARCH, WARMTH } from '../config/engine.ts'
import { ENGINE_VERSION } from '../config/app.ts'
import type { Garment, PlanInput } from '../model/schema.ts'
import { cmp, generate, RELAX_STEPS, scoreOutfit, breakdownCost, importance, toItems, trim, type GenContext, type Relax } from './candidates.ts'
import { harmony } from './colour.ts'
import { buildSlots, slotNeed, tripDates } from './need.ts'
import { checkRule } from './rules.ts'
import { beam, bodyVolume, sameLook, shoeSubsets, washDay, wearCost, wearLimit, soils, type Limits, type Solution } from './solver.ts'
import type { Candidate, Fact, Gap, GapConstraint, Item, PackItem, Plan, PlannedSlot, PlanSlot, SlotNeed } from './types.ts'

export const usable = (g: Garment): boolean => g.status === 'available' && g.fit !== 'does-not-fit'

export interface SlotWork { slot: PlanSlot; need: SlotNeed; pinned: Set<string>; banned: Set<string>; pinProblem: boolean }

export function makePlan(input: PlanInput): Plan {
  const { trip, profile, weather } = input
  const items = toItems(input.closet.filter((g) => usable(g) && !trip.bannedIds.includes(g.id)))
  const idSet = new Set(items.map((i) => i.g.id))
  const slots = buildSlots(trip)
  const work: SlotWork[] = slots.map((slot) => {
    const edit = trip.slotEdits[slot.key]
    const pins = edit?.pinned ?? []
    return { slot, need: slotNeed(slot, weather, profile), pinned: new Set(pins.filter((id) => idSet.has(id))), banned: new Set(edit?.banned ?? []), pinProblem: pins.some((id) => !idSet.has(id)) }
  })
  let solves = 0, generated = 0
  const gen = (w: SlotWork, allowed: ReadonlySet<number> | null, relax: Relax = {}): Candidate[] => {
    const pool = items.filter((i) => (allowed === null || allowed.has(i.ix)) && !w.banned.has(i.g.id))
    const ctx: GenContext = { slot: w.slot, need: w.need, profile, items: pool, pinned: w.pinned, relax }
    const list = generate(ctx)
    generated += list.length
    return list
  }
  const genOrRelax = (w: SlotWork, allowed: ReadonlySet<number> | null): Candidate[] => {
    const strict = gen(w, allowed)
    if (strict.length > 0) return trim(strict, SEARCH.candidatesPerSlot)
    for (const step of RELAX_STEPS) {
      const list = gen(w, allowed, step.relax)
      if (list.length > 0) return trim(list, SEARCH.candidatesPerSlot).map((c) => ({ ...c, unmet: [...step.unmet] }))
    }
    return []
  }

  const days = tripDates(trip.startDate, trip.endDate).length
  const basics = basicsNeeded(days, trip.laundry)
  const basicsLitres = basics.underwear * BASICS_LITRES.underwear + basics.socks * BASICS_LITRES.socks + BASICS_LITRES.sleepwear
  const capacity = BAGS[trip.bag].litres
  const lockedShoes = items.filter((i) => trip.lockedIds.includes(i.g.id) && i.slot === 'footwear').length
  const limits: Limits = { shoes: Math.max(trip.shoeLimit, lockedShoes), litres: Math.max(0, capacity - basicsLitres), laundry: trip.laundry, days, bag: trip.bag, style: PACKING_STYLE[trip.style] }
  const locked = new Set(items.filter((i) => trip.lockedIds.includes(i.g.id) && i.slot !== 'basic').map((i) => i.ix))
  const run = (cands: readonly (readonly Candidate[])[], lim: Limits = limits, width?: number): Solution => { solves++; return beam(slots, cands, items, locked, lim, width) }

  const base = work.map((w) => genOrRelax(w, null))
  let best: Solution | null = null
  const consider = (s: Solution): boolean => { if (!best || s.cost < best.cost - 1e-9) { best = s; return true } return false }
  for (const subset of shoeSubsets(base, locked, items, limits)) consider(run(subset ? base.map((l) => l.filter((c) => subset.has(c.shoe.ix))) : base))

  // Local search: re-plan using only what is packed, then try leaving each item at home.
  if (best) {
    const within = (allowed: Set<number>): Solution => run(work.map((w) => genOrRelax(w, allowed)), limits, 14)
    consider(within(new Set((best as Solution).packed)))
    let rounds = 0, improved = true
    while (improved && rounds < SEARCH.refineRounds) {
      improved = false
      const current = [...(best as Solution).packed].filter((ix) => !locked.has(ix)).sort((a, b) => items[b]!.g.bulk - items[a]!.g.bulk || a - b)
      for (const ix of current) {
        if (rounds++ >= SEARCH.refineRounds) break
        const allowed = new Set((best as Solution).packed)
        allowed.delete(ix)
        if (consider(within(allowed))) { improved = true; break }
      }
    }
  }
  const solution = best as unknown as Solution
  let picks = solution.picks
  const gaps: Gap[] = []
  const gap = (w: SlotWork, constraint: GapConstraint, fix: string, severity: Gap['severity']): void => {
    const same = gaps.find((g) => g.constraint === constraint && g.severity === severity && (constraint === 'cold' || constraint === 'rain' || constraint === 'heat' || g.fix === fix))
    if (same) {
      // One message per problem, described by its worst moment.
      if (constraint === 'cold' ? w.need.coldC < same.coldC : constraint === 'heat' ? w.need.warmC > same.warmC : constraint === 'rain' && w.need.rainChance > same.rainChance) { same.fix = fix; same.occasion = w.slot.label }
      same.slotKeys.push(w.slot.key); same.coldC = Math.min(same.coldC, w.need.coldC); same.warmC = Math.max(same.warmC, w.need.warmC); same.rainChance = Math.max(same.rainChance, w.need.rainChance)
      return
    }
    gaps.push({ slotKeys: [w.slot.key], constraint, fix, severity, coldC: w.need.coldC, warmC: w.need.warmC, rainChance: w.need.rainChance, occasion: w.slot.label })
  }
  picks.forEach((p, i) => {
    const w = work[i]!
    if (p) { for (const u of p.unmet) gap(w, u, fixFor(u, w, items), 'compromise'); return }
    if (base[i]!.length === 0) { for (const f of diagnose(w, items, gen)) gap(w, f, fixFor(f, w, items), 'blocked'); return }
    const lone = (extra: Partial<Limits>): boolean => run(base, { ...limits, ...extra }).picks.every((x, n) => x !== null || base[n]!.length === 0)
    const why: GapConstraint = lone({ shoes: 99 }) ? 'shoe-limit' : lone({ litres: 9999 }) ? 'bag' : lone({ laundry: 'daily' }) ? 'clean-clothes' : lone({ ignoreChange: true }) ? 'no-change' : 'combination'
    gap(w, why, fixFor(why, w, items), 'blocked')
  })
  work.forEach((w) => { if (w.pinProblem) gap(w, 'pinned', 'an available version of the item you pinned', 'note') })

  picks = finish(picks, work, items, solution, limits, profile)
  const packed = new Set([...locked, ...picks.flatMap((p) => p?.items.map((i) => i.ix) ?? [])])
  const litresOf = (set: ReadonlySet<number>): number => {
    const list = [...set].map((ix) => items[ix]!)
    const total = list.reduce((s, i) => s + i.g.bulk, 0)
    return Math.max(0, total - Math.min(bodyVolume(picks[0] ?? null, list), bodyVolume(picks[picks.length - 1] ?? null, list)))
  }
  if (litresOf(packed) > limits.litres + 0.01) gaps.push({ slotKeys: [], constraint: 'locked-bag', fix: 'a bigger bag, or fewer items marked "must bring"', severity: 'note', coldC: 0, warmC: 0, rainChance: 0, occasion: trip.name })

  // Weather backups: reuse the bag first, then add one small item if it fits.
  const justInCase = new Set<number>()
  const backups = picks.map((p, i): PlannedSlot['backup'] => {
    if (!p) return null
    const w = work[i]!, n = w.need
    const free = (it: Item): boolean => !p.items.includes(it) && !w.banned.has(it.g.id)
    const choose = (list: Item[]): Item | null => {
      const inBag = list.filter((it) => packed.has(it.ix) || justInCase.has(it.ix))
      if (inBag[0]) return inBag[0]
      return list.find((it) => litresOf(new Set([...packed, ...justInCase, it.ix])) <= limits.litres) ?? null
    }
    const dry = p.items.some((it) => (it.slot === 'outer' || it.g.type === 'umbrella') && it.g.waterResistance >= 2)
    if (!dry && n.rainChance >= RAIN.possible) {
      const it = choose(items.filter((x) => free(x) && x.g.waterResistance >= 2 && (x.g.type === 'umbrella' ? w.slot.occasion.exertion !== 'sport' : x.slot === 'outer')).sort((a, b) => a.g.bulk - b.g.bulk || a.ix - b.ix))
      if (it) { if (!packed.has(it.ix)) justInCase.add(it.ix); return { reason: 'rain', addItemIds: [it.g.id], chance: n.rainChance, coldC: n.coldestC } }
      if (n.rainChance < RAIN.likely) gap(w, 'rain', fixFor('rain', w, items), 'note')
      return null
    }
    const short = n.coldestMinWarmth - WARMTH.tolerance - p.warmth
    if (short > 0.05) {
      const slotsUsed = new Set(p.items.map((x) => x.slot))
      const types = new Set(p.items.map((x) => x.g.type))
      const warm = items.filter((x) => free(x) && x.g.warmth > 0 && ((x.slot === 'outer' && !slotsUsed.has('outer')) || (x.slot === 'mid' && !slotsUsed.has('mid') && !p.items.some((y) => y.type.precious) && ['thinknit', 'thickknit', 'fleece', 'hoodie'].includes(x.g.type)) || (['beanie', 'gloves', 'scarf'].includes(x.g.type) && !types.has(x.g.type))))
        .sort((a, b) => Math.abs(a.g.warmth - short) - Math.abs(b.g.warmth - short) || a.ix - b.ix)
      const it = choose(warm)
      if (it) { if (!packed.has(it.ix)) justInCase.add(it.ix); return { reason: 'cold', addItemIds: [it.g.id], chance: 0, coldC: n.coldestC } }
    }
    return null
  })

  const planned = picks.map((p, i): PlannedSlot => {
    const w = work[i]!, prev = i > 0 && slots[i - 1]!.dayIndex === w.slot.dayIndex ? picks[i - 1] ?? null : null
    const sameAsPrevious = Boolean(p && prev && p.key === prev.key)
    return {
      key: w.slot.key, date: w.slot.date, dayIndex: w.slot.dayIndex, part: w.slot.part, occasionId: w.slot.occasion.id, label: w.slot.label, planned: w.slot.planned, need: w.need,
      outfit: p ? toOutfit(p) : null, sameAsPrevious,
      alternatives: p ? alternatives(i, picks, base, slots, items, new Set([...packed, ...justInCase]), limits, litresOf) : [],
      backup: backups[i] ?? null,
      facts: p ? factsFor(p, prev, i, picks, work, items) : [],
    }
  })

  const all = [...new Set([...packed, ...justInCase])].sort((a, b) => a - b)
  const firstOn = new Set((picks[0]?.items ?? []).map((i) => i.ix))
  const coat = [...firstOn].some((ix) => items[ix]!.slot === 'outer') ? null : all.map((ix) => items[ix]!).filter((i) => i.slot === 'outer').sort((a, b) => b.g.bulk - a.g.bulk || a.ix - b.ix)[0] ?? null
  const packItems: PackItem[] = all.map((ix) => {
    const it = items[ix]!
    const used = picks.flatMap((p, n) => (p?.items.includes(it) ? [n] : []))
    return { id: it.g.id, count: countNeeded(it, used, slots, limits), uses: used.length, slotKeys: used.map((n) => slots[n]!.key), wearOnTravel: firstOn.has(ix) || coat?.ix === ix, justInCase: justInCase.has(ix), locked: locked.has(ix) }
  })
  const reminders: { label: string; count: number }[] = []
  for (const [type, count, label] of [['underwear', basics.underwear, 'Underwear'], ['socks', basics.socks, 'Socks (pairs)'], ['sleepwear', 1, 'Sleepwear']] as const) {
    const own = items.filter((i) => i.g.type === type)
    let left = count
    for (const o of own) { if (left <= 0) break; const n = Math.min(left, type === 'sleepwear' ? 1 : o.g.quantity); left -= n; packItems.push({ id: o.g.id, count: n, uses: n, slotKeys: [], wearOnTravel: false, justInCase: false, locked: false }) }
    if (left > 0) reminders.push({ label, count: left })
  }
  const filled = picks.filter(Boolean).length
  const status: Plan['status'] = filled === 0 ? 'impossible' : filled < picks.length ? 'partial' : picks.some((p) => p!.unmet.length > 0) ? 'compromise' : 'complete'
  const packedAll = new Set(all)
  return {
    engineVersion: ENGINE_VERSION, status, slots: planned,
    packing: { items: packItems, reminders, litres: round(litresOf(packedAll) + basicsLitres), capacity, shoes: all.filter((ix) => items[ix]!.slot === 'footwear').length, shoeLimit: trip.shoeLimit },
    gaps, cost: round(solution.cost), stats: { solves, candidates: generated },
  }
}

const round = (n: number): number => Math.round(n * 100) / 100
const toOutfit = (c: Candidate) => ({ itemIds: c.items.map((i) => i.g.id), breakdown: c.breakdown, cost: round(c.cost), warmth: round(c.warmth), unmet: c.unmet })

export function basicsNeeded(days: number, laundry: PlanInput['trip']['laundry']): { underwear: number; socks: number } {
  const n = laundry === 'daily' ? Math.min(days, 3) : laundry === 'midtrip' ? Math.ceil(days / 2) + 1 : days + 1
  return { underwear: n, socks: n }
}
function countNeeded(it: Item, used: readonly number[], slots: readonly PlanSlot[], limits: Limits): number {
  if (it.g.quantity === 1) return 1
  let worn = 0, peak = 0, last = -1, washed = false
  for (const n of used) {
    const s = slots[n]!
    if (limits.laundry === 'daily' && s.dayIndex !== last) worn = 0
    if (limits.laundry === 'midtrip' && !washed && s.dayIndex >= washDay(limits.days)) { worn = 0; washed = true }
    if (s.dayIndex !== last) worn += wearCost(it, s)
    last = s.dayIndex
    peak = Math.max(peak, worn)
  }
  return Math.min(it.g.quantity, Math.max(1, Math.ceil(peak / it.g.wearsBeforeWash)))
}

/** Add belts, jewellery, dupattas, sun gear and head coverings once the clothes are settled. */
function finish(picks: readonly (Candidate | null)[], work: readonly SlotWork[], items: readonly Item[], solution: Solution, limits: Limits, profile: PlanInput['profile']): (Candidate | null)[] {
  const packed = new Set(solution.packed)
  const wornOn = new Map<number, Set<number>>()
  picks.forEach((p, i) => p?.items.forEach((it) => { const s = wornOn.get(it.ix) ?? new Set<number>(); s.add(work[i]!.slot.dayIndex); wornOn.set(it.ix, s) }))
  let litres = [...packed].reduce((s, ix) => s + items[ix]!.g.bulk, 0) - Math.min(...[picks[0], picks[picks.length - 1]].map((p) => bodyVolume(p ?? null, [...packed].map((ix) => items[ix]!))))
  return picks.map((p, i) => {
    if (!p) return p
    const { slot, need, banned, pinned } = work[i]!
    const add: Item[] = []
    const linked = slot.dayIndex
    const has = (type: string): boolean => [...p.items, ...add].some((x) => x.g.type === type)
    const pickType = (types: readonly string[], fits: (x: Item) => boolean = () => true): void => {
      if (types.some(has)) return
      const options = items.filter((x) => types.includes(x.g.type) && !banned.has(x.g.id) && x.hi >= slot.formality[0] - 0.25 && x.lo <= slot.formality[1] + 0.25 && fits(x) && ((wornOn.get(x.ix)?.has(linked) ?? false) || (wornOn.get(x.ix)?.size ?? 0) < wearLimit(x)))
        .sort((a, b) => Number(packed.has(b.ix)) - Number(packed.has(a.ix)) || Number(b.g.favourite) - Number(a.g.favourite) || types.indexOf(a.g.type) - types.indexOf(b.g.type) || a.ix - b.ix)
      const it = options[0]
      if (!it) return
      if (!packed.has(it.ix)) { if (litres + it.g.bulk > limits.litres) return; litres += it.g.bulk; packed.add(it.ix) }
      const s = wornOn.get(it.ix) ?? new Set<number>(); s.add(linked); wornOn.set(it.ix, s)
      add.push(it)
    }
    const trousers = p.bottom !== null && ['jeans', 'chinos', 'dresstrousers'].includes(p.bottom.g.type)
    const mean = p.items.filter((x) => ['base', 'bottom', 'full', 'mid'].includes(x.slot))
    const dress = mean.reduce((s, x) => s + x.g.formality, 0) / Math.max(1, mean.length)
    const indian = mean.some((x) => x.g.tradition === 'indian')
    if (trousers && dress >= 2.75 && slot.occasion.exertion !== 'sport') pickType(['belt'])
    if (p.top?.g.type === 'dressshirt' && p.mid && ['suitjacket', 'blazer'].includes(p.mid.g.type) && slot.formality[1] >= 4.5) pickType(['tie'])
    if (slot.occasion.id !== 'haldi') {
      if (p.bottom?.g.type === 'lehenga' || p.full?.g.type === 'anarkali' || p.full?.g.type === 'salwarkameez') { pickType(['dupatta']); pickType(['jhumka', 'earrings']); if (dress >= 4) pickType(['bangles']); if (p.bottom && slot.formality[1] >= 4.75) pickType(['maangtikka']) }
      if (p.bottom?.g.type === 'saree') { pickType(['jhumka', 'earrings']); pickType(['bangles']) }
      if (p.top?.g.type === 'sherwani') pickType(['safa'])
      if (p.full && !indian && dress >= 3) { pickType(['earrings']); pickType(['necklace']) }
    }
    if (dress >= 3 && !indian && slot.occasion.exertion === 'rest') pickType(['watch'])
    const daylight = slot.part !== 'evening' && !slot.occasion.indoor && need.rainChance < 0.6
    if (daylight && (need.uv === null ? need.warmC >= 22 : need.uv >= 3)) { pickType(['sunglasses']); if ((need.uv ?? 5) >= 5 && slot.occasion.group !== 'Celebrations' && !has('beanie')) pickType(['cap']) }
    if (slot.occasion.rules.some((r) => r.check === 'head-cover') && !p.items.some((x) => x.type.headCover)) pickType(['dupatta', 'scarf', 'safa', 'cap', 'beanie'], (x) => !pinned.has(x.g.id))
    if (add.length === 0) return p
    const all = [...p.items, ...add]
    const { breakdown, missed } = scoreOutfit(all, slot, need, profile, p.warmth, p.coreWarmth)
    return { ...p, items: all, key: all.map((x) => x.g.id).join('+'), breakdown, missedRules: missed, cost: breakdownCost(breakdown) * importance(slot), warmth: all.reduce((s, x) => s + x.g.warmth, 0) }
  })
}

/** Would the whole trip still respect wear counts, shoes, bag and no-change links? */
export function tripHolds(picks: readonly (Candidate | null)[], slots: readonly PlanSlot[], limits: Limits, litresOf: (s: ReadonlySet<number>) => number, extra: ReadonlySet<number>): boolean {
  const worn = new Map<number, number>(), last = new Map<number, number>()
  let sweaty = new Set<number>()
  const packed = new Set(extra)
  const shoes = new Set<number>()
  for (let i = 0; i < picks.length; i++) {
    const s = slots[i]!, c = picks[i], prev = slots[i - 1]
    const newDay = !prev || prev.dayIndex !== s.dayIndex
    if (newDay) { sweaty = new Set(); if (limits.laundry === 'daily' || (limits.laundry === 'midtrip' && s.dayIndex === washDay(limits.days) && s.dayIndex > 0)) worn.clear() }
    if (!c) continue
    const before = picks[i - 1]
    const linked = !s.canChangeBefore && !newDay
    if (linked && before && !(sameLook(before, c) && before.shoe === c.shoe)) return false
    shoes.add(c.shoe.ix)
    for (const it of c.items) {
      packed.add(it.ix)
      if (last.get(it.ix) === s.dayIndex) { if (sweaty.has(it.ix) && !linked && it.g.quantity === 1) return false } else {
        const n = (worn.get(it.ix) ?? 0) + wearCost(it, s)
        if (n > wearLimit(it)) return false
        worn.set(it.ix, n)
      }
      last.set(it.ix, s.dayIndex)
      if (soils(it, s)) sweaty.add(it.ix)
    }
  }
  return shoes.size <= limits.shoes && litresOf(packed) <= limits.litres + 0.01
}

function alternatives(at: number, picks: readonly (Candidate | null)[], base: readonly (readonly Candidate[])[], slots: readonly PlanSlot[], items: readonly Item[], packed: ReadonlySet<number>, limits: Limits, litresOf: (s: ReadonlySet<number>) => number): PlannedSlot['alternatives'] {
  const chosen = picks[at]!
  const look = (c: Candidate): string => [c.top ?? c.full, c.bottom, c.mid, c.outer].map((i) => (i ? `${i.g.type}:${i.g.colours[0]!.name}:${i.g.pattern}` : '-')).join('|')
  const differs = (a: Candidate, b: Candidate): boolean => {
    const x = look(a).split('|'), y = look(b).split('|')
    return x[0] !== y[0] || x[1] !== y[1] || (x[2] !== y[2] && x[2] !== '-' && y[2] !== '-')
  }
  const bagShoes = new Set([...packed].filter((ix) => items[ix]!.slot === 'footwear'))
  const ranked = base[at]!.map((c) => {
    const fresh = c.items.filter((i) => !packed.has(i.ix))
    return { c, fresh, cost: c.cost + fresh.length * 1.6 + fresh.reduce((s, i) => s + i.g.bulk * 0.1, 0) }
  }).sort((a, b) => a.cost - b.cost || cmp(a.c.key, b.c.key))
  const out: { c: Candidate; fresh: Item[] }[] = []
  let checks = 0
  for (const r of ranked) {
    if (out.length >= 2 || checks > 60) break
    if (!differs(r.c, chosen) || out.some((o) => !differs(o.c, r.c)) || r.c.unmet.length > chosen.unmet.length) continue
    if (!bagShoes.has(r.c.shoe.ix) && bagShoes.size >= limits.shoes) continue
    checks++
    const trial = picks.map((p, i) => (i === at ? r.c : p))
    if (tripHolds(trial, slots, limits, litresOf, packed)) out.push(r)
  }
  return out.map((o) => ({ ...toOutfit(o.c), newItemIds: o.fresh.map((i) => i.g.id) }))
}

function factsFor(p: Candidate, prev: Candidate | null, at: number, picks: readonly (Candidate | null)[], work: readonly SlotWork[], items: readonly Item[]): Fact[] {
  const { slot, need } = work[at]!
  const f: Fact[] = [{ kind: 'weather', coldC: need.coldC, warmC: need.warmC, source: need.source }]
  for (const u of p.unmet) f.push({ kind: 'compromise', unmet: u })
  if (prev && p.key === prev.key) f.push({ kind: 'same-outfit' })
  else if (prev && sameLook(prev, p) && prev.shoe === p.shoe) {
    const added = p.items.filter((i) => !prev.items.includes(i) && (i.slot === 'mid' || i.slot === 'outer' || i.g.warmth > 0))
    if (added.length > 0) f.push({ kind: 'add-layer', itemIds: added.map((i) => i.g.id), insteadOf: prev.items.filter((i) => (i.slot === 'mid' || i.slot === 'outer') && !p.items.includes(i)).map((i) => i.g.id), coldC: need.coldC })
  }
  const rainItem = p.items.find((i) => i.g.waterResistance >= 2 && (i.slot === 'outer' || i.g.type === 'umbrella'))
  if (need.rainChance >= RAIN.possible && rainItem) f.push({ kind: 'rain', chance: need.rainChance, itemId: rainItem.g.id })
  const warmest = [p.outer, p.mid].find((i): i is Item => i !== null)
  if (warmest && need.coldC < 18 && !(warmest === rainItem && need.rainChance >= RAIN.possible) && !f.some((x) => x.kind === 'add-layer')) f.push({ kind: 'layer', itemId: warmest.g.id, coldC: need.coldC })
  if (slot.occasion.footwear && p.shoe.g.activities.includes(slot.occasion.footwear)) f.push({ kind: 'shoes', itemId: p.shoe.g.id, activity: slot.occasion.footwear })
  if (slot.planned || slot.formality[0] >= 3) f.push({ kind: 'dress', label: slot.label })
  for (const r of slot.occasion.rules) {
    const ok = checkRule(r.check, p.items, slot, need)
    if (ok) f.push({ kind: 'rule', check: r.check, reason: r.reason }); else f.push({ kind: 'missed-rule', check: r.check, reason: r.reason })
  }
  for (const it of p.items) {
    if (!['bottom', 'mid', 'outer', 'base'].includes(it.slot)) continue
    const earlier = picks.findIndex((x, i) => i < at && work[i]!.slot.dayIndex < slot.dayIndex && x?.items.includes(it))
    if (earlier >= 0) { f.push({ kind: 'reuse', itemId: it.g.id, date: work[earlier]!.slot.date }); break }
  }
  f.push({ kind: 'colour', harmony: harmony(p.items.filter((i) => ['base', 'mid', 'outer', 'bottom', 'full', 'footwear'].includes(i.slot)).map((i) => i.g.colours[0]!.hex), slot.occasion.group === 'Celebrations').kind })
  if (p.coreWarmth > need.maxWarmth + 0.08) f.push({ kind: 'warm-side' })
  void items
  return f
}

export function diagnose(w: SlotWork, items: readonly Item[], gen: (w: SlotWork, a: null, r: Relax) => Candidate[]): GapConstraint[] {
  const own = (s: string): boolean => items.some((i) => i.slot === s && !w.banned.has(i.g.id))
  const missing: GapConstraint[] = []
  if (!own('full')) { if (!own('base')) missing.push('missing-top'); if (!own('bottom')) missing.push('missing-bottom') }
  if (!own('footwear')) missing.push('missing-shoes')
  if (missing.length > 0) return missing
  const trials: readonly (readonly [GapConstraint, Relax])[] = [['rain', { rain: true }], ['cold', { cold: 9 }], ['heat', { heat: 9 }], ['footwear', { footwear: true, rules: true }], ['rule', { rules: true }], ['formality', { formality: 5 }]]
  const single = trials.find(([, r]) => gen(w, null, r).length > 0)
  if (single) return [single[0]]
  // More than one thing is wrong: drop each constraint from a fully relaxed search and report the ones that matter.
  const all: Relax = { rain: true, cold: 9, heat: 9, footwear: true, rules: true, formality: 5 }
  if (gen(w, null, all).length === 0) return ['combination']
  const needed = trials.filter(([name, r]) => {
    const without: Relax = { ...all }
    for (const k of Object.keys(r) as (keyof Relax)[]) if (!(name === 'footwear' && k === 'rules')) delete without[k]
    return gen(w, null, without).length === 0
  }).map(([n]) => n)
  return needed.length > 0 ? needed : ['combination']
}

export function fixFor(c: GapConstraint, w: SlotWork, items: readonly Item[]): string {
  const { slot, need } = w
  const inRange = (s: string): boolean => items.some((i) => i.slot === s && i.hi >= slot.formality[0] && i.lo <= slot.formality[1])
  switch (c) {
    case 'missing-top': return 'any top'
    case 'missing-bottom': return 'any trousers, shorts or skirt'
    case 'missing-shoes': return 'any shoes'
    case 'rain': return slot.occasion.exertion === 'sport' ? 'a waterproof jacket' : 'a rain jacket or umbrella'
    case 'cold': {
      const outer = Math.max(0, ...items.filter((i) => i.slot === 'outer').map((i) => i.g.warmth))
      if (need.minWarmth > 1.1 && outer < 0.55) return 'a winter coat or puffer jacket'
      if (!items.some((i) => i.slot === 'mid' && i.g.warmth >= 0.25)) return 'a sweater or fleece'
      return 'a thermal base layer, plus a hat, scarf and gloves'
    }
    case 'heat': return 'a light, breathable top and shorts or linen trousers'
    case 'formality': {
      const indian = slot.occasion.rules.some((r) => r.check === 'traditional')
      if (slot.formality[0] >= 2.75) {
        if (!inRange('footwear')) return 'a smarter pair of shoes'
        if (!inRange('bottom') && !inRange('full')) return 'a smarter pair of trousers'
        return indian ? 'a festive kurta, saree or lehenga' : slot.formality[0] >= 3.75 ? 'a dress shirt and blazer, or a cocktail dress' : 'a smart shirt or dressy top'
      }
      return 'something more relaxed'
    }
    case 'footwear': case 'rule': return slot.occasion.footwear === 'hiking' ? (items.some((i) => i.slot === 'footwear' && i.g.activities.includes('hiking')) ? 'a quick-drying synthetic or wool top' : 'hiking or trail shoes') : slot.occasion.footwear === 'snow' ? 'snow boots' : slot.occasion.footwear === 'gym' ? 'running shoes' : slot.occasion.footwear === 'dancing' ? 'shoes you can dance in' : 'comfortable walking shoes'
    case 'shoe-limit': return 'room for one more pair of shoes'
    case 'bag': case 'locked-bag': return 'a bigger bag'
    case 'clean-clothes': return 'one more top or a chance to do laundry'
    case 'no-change': return 'time to change beforehand'
    case 'pinned': return 'a different pinned item'
    case 'combination': return 'an outfit in which all the pieces work together'
  }
}
export { bodyVolume }
