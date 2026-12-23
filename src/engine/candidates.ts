import { FESTIVE_MIX_PENALTY, IMPORTANCE, RAIN, SEARCH, WARMTH, WEIGHTS } from '../config/engine.ts'
import type { Garment, Profile } from '../model/schema.ts'
import { typeOf } from '../data/taxonomy.ts'
import { harmony, hexToOklch } from './colour.ts'
import { checkRule } from './rules.ts'
import type { Breakdown, Candidate, Item, PlanSlot, SlotNeed, Unmet } from './types.ts'

export const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
const SKIN_L = [0.945, 0.925, 0.94, 0.89, 0.8, 0.62, 0.51, 0.4, 0.31, 0.26]

export function toItems(closet: readonly Garment[]): Item[] {
  return [...closet].sort((a, b) => cmp(a.id, b.id)).map((g, ix) => {
    const type = typeOf(g.type)
    return { ix, g, type, slot: type.slot, lo: g.formality - type.range, hi: g.formality + type.range }
  })
}

export interface Relax { rain?: boolean; formality?: number; cold?: number; heat?: number; footwear?: boolean; rules?: boolean }
export interface GenContext { slot: PlanSlot; need: SlotNeed; profile: Profile; items: readonly Item[]; pinned: ReadonlySet<string>; relax: Relax }

const INDIAN_BOTTOMS = new Set(['pajama', 'churidar', 'dhoti'])
const SHIRTS = new Set(['dressshirt', 'casualshirt', 'top'])
const TAILORED = new Set(['blazer', 'suitjacket', 'bandhgala', 'nehrujacket'])
const RELAXED_BOTTOMS = new Set(['shorts', 'sportshorts', 'swim', 'joggers', 'leggings'])

export function topWithBottom(top: Item, bottom: Item): boolean {
  const t = top.g.type, b = bottom.g.type
  if (bottom.type.needs.length > 0) return bottom.type.needs.includes(t)
  if (t === 'sareeblouse') return b === 'maxiskirt'
  if (t === 'sherwani' ) return INDIAN_BOTTOMS.has(b)
  if (INDIAN_BOTTOMS.has(b)) return top.type.tradition === 'indian'
  if ((t === 'kurta' || t === 'festivekurta') && RELAXED_BOTTOMS.has(b)) return b === 'leggings'
  if (t === 'dressshirt' && RELAXED_BOTTOMS.has(b)) return false
  return true
}
export function midWorks(mid: Item, top: Item | null, bottom: Item | null, full: Item | null): boolean {
  const m = mid.g.type
  if (full) return full.g.tradition === 'indian' ? m === 'thinknit' : !['bandhgala', 'nehrujacket', 'suitjacket'].includes(m)
  if (!top || !bottom) return false
  if (top.g.type === 'sherwani' || bottom.type.needs.length > 0) return false
  if (TAILORED.has(m)) {
    if (RELAXED_BOTTOMS.has(bottom.g.type) || bottom.g.type === 'hikingpants') return false
    if (m === 'nehrujacket' || m === 'bandhgala') return ['kurta', 'festivekurta', 'dressshirt', 'casualshirt'].includes(top.g.type)
    if (m === 'suitjacket') return SHIRTS.has(top.g.type) && bottom.g.formality >= 3.25
    return SHIRTS.has(top.g.type) || ['tee', 'longsleeve', 'polo'].includes(top.g.type)
  }
  if (top.type.tradition === 'indian') return m === 'thinknit'
  return true
}
function outerWorks(outer: Item, mid: Item | null, top: Item | null): boolean {
  const coat = ['wintercoat', 'trench', 'rainjacket', 'parka', 'puffer'].includes(outer.g.type)
  if (top?.g.type === 'sherwani') return ['wintercoat', 'trench'].includes(outer.g.type)
  if (mid && TAILORED.has(mid.g.type)) return coat
  return true
}

const visibleColours = (items: readonly Item[]): string[] => items.filter((i) => ['base', 'mid', 'outer', 'bottom', 'full', 'footwear', 'drape'].includes(i.slot)).map((i) => i.g.colours[0]!.hex)

export function scoreOutfit(items: readonly Item[], slot: PlanSlot, need: SlotNeed, profile: Profile, total: number, core: number): { breakdown: Breakdown; missed: Candidate['missedRules'] } {
  const wear = items.filter((i) => i.slot !== 'under' && i.slot !== 'accessory' && i.slot !== 'jewellery')
  const festive = slot.occasion.group === 'Celebrations'
  const patterned = wear.filter((i) => i.slot !== 'footwear' && i.g.pattern !== 'solid' && i.g.pattern !== 'embroidered').length

  const [lo, hi] = slot.formality
  const target = (lo + hi) / 2
  const main = wear.filter((i) => i.slot !== 'outer')
  const mean = main.reduce((s, i) => s + i.g.formality, 0) / Math.max(1, main.length)
  const fs = main.map((i) => i.g.formality)
  const spread = Math.max(...fs) - Math.min(...fs)
  const formality = Math.max(0, 1 - Math.abs(mean - target) / 1.7 - Math.max(0, spread - 1.25) * 0.35)

  let pref = 0.5
  for (const i of wear) {
    if (i.g.favourite) pref += 0.12
    pref += i.g.affinity * 0.1
    for (const c of i.g.colours.slice(0, 1)) {
      if (profile.lovedColours.includes(c.name)) pref += 0.08
      if (profile.avoidedColours.includes(c.name)) pref -= 0.2
    }
    if (i.g.fit === 'great') pref += 0.05
    if (i.g.fit === 'tight' || i.g.fit === 'loose') pref -= 0.07
  }
  const topItem = items.find((i) => i.slot === 'base' || i.slot === 'full')
  if (profile.skinSwatch !== null && topItem) pref += 0.03 * Math.min(1, Math.abs(SKIN_L[profile.skinSwatch - 1]! - hexToOklch(topItem.g.colours[0]!.hex).l) * 2)
  if (profile.coverShoulders && !checkRule('covered-shoulders', items, slot, need)) pref -= 0.6
  if (profile.coverLegs && !checkRule('covered-legs', items, slot, need)) pref -= 0.6

  const shoe = items.find((i) => i.slot === 'footwear')
  let comfort = 0.85
  if (slot.occasion.exertion !== 'rest') {
    if (shoe && (['sneakers', 'runners', 'trailshoes'].includes(shoe.g.type))) comfort += 0.15
    if (shoe && shoe.g.type === 'heels') comfort -= 0.4
    if (slot.occasion.exertion === 'sport') {
      for (const i of items) if ((i.slot === 'bottom' || i.slot === 'base' || i.slot === 'mid') && !i.g.activities.some((a) => a === 'hiking' || a === 'gym')) comfort -= 0.2
    }
    // Denim is heavy, stiff and slow to dry on a trail.
    if (slot.occasion.exertion === 'sport' && items.some((i) => i.slot === 'bottom' && i.g.material === 'denim')) comfort -= 0.8
    if (items.some((i) => i.g.fit === 'tight')) comfort -= 0.2
  }
  if (need.warmC >= 26 && !slot.occasion.indoor) comfort -= 0.12 * items.filter((i) => ['base', 'bottom', 'full'].includes(i.slot) && i.g.breathability <= 1).length
  if (need.warmC < 17 && !slot.occasion.indoor && slot.occasion.exertion !== 'sport' && items.some((i) => i.slot === 'bottom' && i.type.shape === 'shorts')) comfort -= 0.4
  if (need.coldC < 12 && shoe?.type.shape === 'sandal') comfort -= 0.6
  if (need.coldC < 6 && shoe?.g.type === 'sneakers') comfort -= 0.25
  if (need.coldC < 6 && ['heels', 'flats', 'mojari'].includes(shoe?.g.type ?? '') && !slot.occasion.indoor) comfort -= 0.4
  if (need.warmC < 10) comfort -= 0.15 * items.filter((i) => i.g.material === 'linen').length
  if (items.some((i) => i.g.type === 'swim') && slot.occasion.id !== 'swim') comfort -= 0.5
  if (items.some((i) => i.g.type === 'denimjacket') && items.some((i) => i.g.type === 'jeans')) comfort -= 0.15

  const mid = (need.minWarmth + Math.max(need.minWarmth + 0.3, 0)) / 2
  const over = Math.max(0, core - need.maxWarmth)
  const warmthFit = Math.max(0, 1 - Math.max(0, total - mid - 0.1) * 0.9 - over * 2.5)

  const nudges = slot.occasion.rules.filter((r) => r.strength === 'nudge')
  const missed = nudges.filter((r) => !checkRule(r.check, items, slot, need)).map((r) => r.check)
  const bottomItem = items.find((i) => i.slot === 'bottom')
  const mixed = slot.occasion.rules.some((r) => r.check === 'traditional' || r.check === 'festive') && bottomItem !== undefined && bottomItem.type.tradition !== 'indian'
  const occasion = Math.max(0, (nudges.length === 0 ? 1 : 1 - missed.length / nudges.length) - (mixed ? FESTIVE_MIX_PENALTY : 0))
  const clamp = (x: number): number => Math.min(1, Math.max(0, x))
  return {
    breakdown: { colour: harmony(visibleColours(items), festive).score, pattern: patterned >= 2 ? 0.25 : 1, formality, preference: clamp(pref), comfort: clamp(comfort), warmthFit, occasion },
    missed,
  }
}
export const breakdownCost = (b: Breakdown): number =>
  WEIGHTS.colour * (1 - b.colour) + WEIGHTS.pattern * (1 - b.pattern) + WEIGHTS.formality * (1 - b.formality) + WEIGHTS.preference * (1 - b.preference) + WEIGHTS.comfort * (1 - b.comfort) + WEIGHTS.warmthFit * (1 - b.warmthFit) + WEIGHTS.occasion * (1 - b.occasion)

export const importance = (slot: PlanSlot): number => IMPORTANCE[slot.occasion.id] ?? IMPORTANCE[slot.occasion.group] ?? 1

const sum = (items: readonly (Item | null)[]): number => items.reduce((s, i) => s + (i?.g.warmth ?? 0), 0)

export interface LayerSet { under: Item[]; mid: Item | null; outer: Item | null; extras: Item[]; quick: number }

export function generate(ctx: GenContext): Candidate[] {
  const { slot, need, profile, relax, pinned } = ctx
  const slack = relax.formality ?? 0
  const [fLo, fHi] = [slot.formality[0] - slack, slot.formality[1] + slack]
  const ok = (i: Item, extra = 0): boolean => pinned.has(i.g.id) || (i.hi >= fLo - extra && i.lo <= fHi + extra)
  const swimOk = slot.occasion.id === 'swim' || slot.occasion.id === 'beach'
  const pool = (s: string, extra = 0): Item[] => ctx.items.filter((i) => i.slot === s && ok(i, extra))
  const pinsFor = (list: Item[]): Item[] => { const p = list.filter((i) => pinned.has(i.g.id)); return p.length > 0 ? p : list }

  let tops = pool('base'), bottoms = pool('bottom').filter((i) => i.g.type !== 'swim' || swimOk || pinned.has(i.g.id)), fulls = pool('full')
  const pinnedFull = fulls.filter((i) => pinned.has(i.g.id))
  const pinnedSplit = [...tops, ...bottoms].some((i) => pinned.has(i.g.id))
  if (pinnedFull.length > 0) { fulls = pinnedFull; tops = []; bottoms = [] } else if (pinnedSplit) fulls = []
  tops = pinsFor(tops); bottoms = pinsFor(bottoms)
  const wants = slot.occasion.footwear
  const shoes = pinsFor(pool('footwear')).filter((s) => wants === null || relax.footwear || s.g.activities.includes(wants))
  const mids = pinsFor(pool('mid')), outers = pinsFor(pool('outer', 0.75))
  const pinnedMid = mids.some((i) => pinned.has(i.g.id)), pinnedOuter = outers.some((i) => pinned.has(i.g.id))
  if (shoes.length === 0) return []

  const under = ctx.items.filter((i) => i.slot === 'under')
  const uTop = under.find((i) => i.g.type === 'thermaltop') ?? null, uBottom = under.find((i) => i.g.type === 'thermalbottom') ?? null
  const accessories = ctx.items.filter((i) => i.slot === 'accessory')
  const pickWarm = (type: string): Item | null => accessories.filter((i) => i.g.type === type && ok(i, 0.5)).sort((a, b) => Number(pinned.has(b.g.id)) - Number(pinned.has(a.g.id)) || Number(b.g.favourite) - Number(a.g.favourite) || a.ix - b.ix)[0] ?? null
  const warmSet = ['beanie', 'gloves', 'scarf'].map(pickWarm).filter((i): i is Item => i !== null)
  const extraPins = ctx.items.filter((i) => pinned.has(i.g.id) && ['accessory', 'jewellery', 'drape'].includes(i.slot))
  const umbrella = accessories.find((i) => i.g.type === 'umbrella') ?? null
  const rainNeeded = need.rainChance >= RAIN.likely && !relax.rain
  const minW = need.minWarmth - WARMTH.tolerance - (relax.cold ?? 0)
  const maxCore = need.maxWarmth + WARMTH.tolerance + (relax.heat ?? 0)
  const heatHard = slot.occasion.exertion !== 'rest' && !slot.occasion.indoor

  interface Core { top: Item | null; bottom: Item | null; full: Item | null; warmth: number; quick: number }
  const cores: Core[] = []
  const addCore = (top: Item | null, bottom: Item | null, full: Item | null): void => {
    const parts = [top, bottom, full].filter((i): i is Item => i !== null)
    const warmth = sum(parts)
    if (heatHard && warmth > maxCore) return
    const { breakdown } = scoreOutfit(parts, slot, need, profile, need.minWarmth, warmth)
    cores.push({ top, bottom, full, warmth, quick: breakdownCost(breakdown) })
  }
  for (const f of fulls) addCore(null, null, f)
  for (const a of tops) for (const b of bottoms) if (topWithBottom(a, b)) addCore(a, b, null)
  const coreKey = (c: Core): string => `${c.top?.g.id ?? c.full?.g.id}|${c.bottom?.g.id ?? ''}`
  cores.sort((a, b) => a.quick - b.quick || cmp(coreKey(a), coreKey(b)))
  const perTop = new Map<number, number>()
  const kept: Core[] = []
  for (const c of cores) {
    const id = (c.top ?? c.full)!.ix
    const n = perTop.get(id) ?? 0
    if (n >= SEARCH.perTopCap) continue
    perTop.set(id, n + 1)
    kept.push(c)
    if (kept.length >= SEARCH.coresPerSlot) break
  }

  const out: Candidate[] = []
  for (const core of kept) {
    const midOpts: (Item | null)[] = pinnedMid ? mids.filter((m) => midWorks(m, core.top, core.bottom, core.full)) : [null, ...mids.filter((m) => midWorks(m, core.top, core.bottom, core.full))]
    const layers: LayerSet[] = []
    const underOpts: Item[][] = [[]]
    if (core.top && uTop) underOpts.push([uTop])
    if (uTop && uBottom && (core.bottom ? core.bottom.type.coversLegs : core.full?.type.coversLegs)) underOpts.push([uTop, uBottom])
    const shoeWarmth = Math.max(...shoes.map((s) => s.g.warmth))
    for (const mid of midOpts) {
      const outerOpts: (Item | null)[] = pinnedOuter ? outers.filter((o) => outerWorks(o, mid, core.top)) : [null, ...outers.filter((o) => outerWorks(o, mid, core.top))]
      for (const outer of outerOpts) {
        const proof = (outer?.g.waterResistance ?? 0) >= 2
        const rainExtra: Item[] = rainNeeded && !proof && umbrella && slot.occasion.exertion !== 'sport' ? [umbrella] : []
        if (rainNeeded && !proof && rainExtra.length === 0) continue
        for (const u of underOpts) {
          const w0 = core.warmth + sum(u) + sum([mid, outer])
          let extras: Item[] = []
          if (w0 + shoeWarmth < minW || need.coldC < 3) for (const a of warmSet) { extras = [...extras, a]; if (w0 + sum(extras) + shoeWarmth >= Math.max(minW, need.minWarmth) && need.coldC >= 3) break }
          const total = w0 + sum(extras) + shoeWarmth
          if (total < minW) continue
          const pieces = u.length + (mid ? 1 : 0) + (outer ? 1 : 0) + extras.length * 0.3
          const clashF = (mid ? Math.abs(mid.g.formality - (slot.formality[0] + slot.formality[1]) / 2) : 0) * 0.25
          const fav = (mid?.g.favourite ? -0.2 : 0) + (outer?.g.favourite ? -0.2 : 0)
          layers.push({ under: u, mid, outer, extras: [...rainExtra, ...extras], quick: Math.abs(total - need.minWarmth - 0.12) * 1.5 + pieces * 0.35 + clashF + fav + rainExtra.length * 0.2 })
        }
      }
    }
    layers.sort((a, b) => a.quick - b.quick || (a.mid?.ix ?? -1) - (b.mid?.ix ?? -1) || (a.outer?.ix ?? -1) - (b.outer?.ix ?? -1) || a.under.length - b.under.length)
    // Keep variety: the best few overall, plus the best use of each mid and outer layer.
    const chosen = new Set<LayerSet>(layers.slice(0, 4))
    const seen = new Set<string>()
    for (const l of layers) {
      const tag = `${l.mid?.ix ?? '-'}`, tagO = `o${l.outer?.ix ?? '-'}`
      if (!seen.has(tag) || !seen.has(tagO)) { chosen.add(l); seen.add(tag); seen.add(tagO) }
      if (chosen.size >= 9) break
    }
    // Try every shoe with the best layers, then only the shoes that suited this outfit.
    const shoeCost = new Map<number, number>()
    let layerNo = 0
    for (const l of chosen) { layerNo++
     const tryShoes = layerNo <= 2 || shoes.length <= SEARCH.shoesPerCore ? shoes : [...shoes].sort((a, b) => (shoeCost.get(a.ix) ?? 99) - (shoeCost.get(b.ix) ?? 99) || a.ix - b.ix).slice(0, SEARCH.shoesPerCore)
     for (const shoe of tryShoes) {
      const coreItems = [core.top, core.bottom, core.full].filter((i): i is Item => i !== null)
      const items = [...new Set([...l.under, ...coreItems, ...(l.mid ? [l.mid] : []), ...(l.outer ? [l.outer] : []), shoe, ...l.extras, ...extraPins])]
      if ([...pinned].some((id) => ctx.items.some((i) => i.g.id === id && i.slot !== 'basic') && !items.some((i) => i.g.id === id))) continue
      const total = sum(items), coreW = core.warmth + sum(l.under) + shoe.g.warmth
      if (total < minW || (heatHard && coreW > maxCore)) continue
      const fs = [...coreItems, shoe]
      if (!fs.every((i) => pinned.has(i.g.id)) && Math.max(...fs.map((i) => i.lo)) - Math.min(...fs.map((i) => i.hi)) > 0.4 + slack) continue
      if (!relax.rules && slot.occasion.rules.some((r) => r.strength === 'block' && !checkRule(r.check, items, slot, need))) continue
      const { breakdown, missed } = scoreOutfit(items, slot, need, profile, total, coreW)
      out.push({ key: items.map((i) => i.g.id).join('+'), items, top: core.top, bottom: core.bottom, full: core.full, shoe, mid: l.mid, outer: l.outer, warmth: total, coreWarmth: coreW, breakdown, missedRules: missed, cost: breakdownCost(breakdown) * importance(slot), unmet: [] })
      if (layerNo <= 2) shoeCost.set(shoe.ix, Math.min(shoeCost.get(shoe.ix) ?? 99, breakdownCost(breakdown)))
    } }
  }
  out.sort((a, b) => a.cost - b.cost || cmp(a.key, b.key))
  return out
}

/** Trim a sorted list while keeping options for every shoe, layer and top, so the trip solver can still reuse items. */
export function trim(sorted: readonly Candidate[], limit: number): Candidate[] {
  const keep = new Set<Candidate>(sorted.slice(0, Math.floor(limit / 2)))
  const count = new Map<string, number>()
  for (const c of sorted) {
    if (keep.size >= limit) break
    const tags = [`s${c.shoe.ix}`, `t${(c.top ?? c.full)!.ix}`, `b${c.bottom?.ix ?? '-'}`, `m${c.mid?.ix ?? '-'}`, `o${c.outer?.ix ?? '-'}`]
    if (tags.some((t) => (count.get(t) ?? 0) < 4)) { keep.add(c); for (const t of tags) count.set(t, (count.get(t) ?? 0) + 1) }
  }
  return sorted.filter((c) => keep.has(c))
}

export const RELAX_STEPS: readonly { unmet: Unmet[]; relax: Relax }[] = [
  { unmet: ['rain'], relax: { rain: true } },
  { unmet: ['formality'], relax: { formality: 0.8 } },
  { unmet: ['cold'], relax: { cold: WARMTH.compromiseShortfall } },
  { unmet: ['heat'], relax: { heat: 0.15 } },
  { unmet: ['footwear'], relax: { footwear: true } },
  { unmet: ['rain', 'cold'], relax: { rain: true, cold: WARMTH.compromiseShortfall } },
  { unmet: ['rain', 'formality'], relax: { rain: true, formality: 0.8 } },
  { unmet: ['formality', 'cold'], relax: { formality: 0.8, cold: WARMTH.compromiseShortfall } },
]
