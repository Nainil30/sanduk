import { BAG_TIGHTNESS, SEARCH, TRIP_COST } from '../config/engine.ts'
import type { Trip } from '../model/schema.ts'
import { cmp } from './candidates.ts'
import type { Candidate, Item, PlanSlot } from './types.ts'

export interface Limits { shoes: number; litres: number; laundry: Trip['laundry']; days: number; bag: Trip['bag']; style: { items: number; repeats: number }; ignoreChange?: boolean }
export interface Solution { picks: (Candidate | null)[]; packed: Set<number>; cost: number }

interface State {
  cost: number
  picks: (Candidate | null)[]
  packed: Set<number>
  volume: number
  shoes: number
  /** Days worn since the last wash, keyed by garment index. */
  worn: Map<number, number>
  lastDay: Map<number, number>
  sweaty: Set<number>
  lastEvening: Candidate | null
  key: string
}

export const isSkinLayer = (i: Item): boolean => i.slot === 'base' || i.slot === 'under' || i.slot === 'full'
export const washDay = (days: number): number => Math.floor(days / 2)
export const wearLimit = (i: Item): number => i.g.wearsBeforeWash * i.g.quantity
/** Hard exercise uses up everything worn against the skin. Turmeric at a haldi uses up every piece of clothing. */
export const soils = (i: Item, slot: PlanSlot): boolean => (slot.occasion.exertion === 'sport' && isSkinLayer(i)) || (slot.occasion.id === 'haldi' && ['base', 'mid', 'bottom', 'full', 'drape'].includes(i.slot))
export const wearCost = (i: Item, slot: PlanSlot): number => (soils(i, slot) ? i.g.wearsBeforeWash : 1)
export const sameLook = (a: Candidate, b: Candidate): boolean => a.top === b.top && a.bottom === b.bottom && a.full === b.full
export const coreIds = (c: Candidate): (number | undefined)[] => [c.top?.ix, c.bottom?.ix, c.full?.ix, c.shoe.ix]

/** What travels on your body: the outfit for that leg, plus the bulkiest coat you packed. */
export function bodyVolume(outfit: Candidate | null, packed: Iterable<Item>): number {
  const on = new Set(outfit?.items ?? [])
  let v = 0
  for (const i of on) v += i.g.bulk
  let coat = 0
  let wearingOuter = false
  for (const i of on) if (i.slot === 'outer') wearingOuter = true
  if (!wearingOuter) for (const i of packed) if (i.slot === 'outer') coat = Math.max(coat, i.g.bulk)
  return v + coat
}

function itemCost(i: Item, l: Limits): number {
  return l.style.items * BAG_TIGHTNESS[l.bag] * (TRIP_COST.perItem * (i.slot === 'accessory' || i.slot === 'under' ? 0.4 : i.slot === 'jewellery' || i.slot === 'drape' ? 0.2 : 1) + TRIP_COST.perLitre * i.g.bulk + (i.slot === 'footwear' ? TRIP_COST.perShoe : 0))
}

export function beam(slots: readonly PlanSlot[], cands: readonly (readonly Candidate[])[], items: readonly Item[], locked: ReadonlySet<number>, limits: Limits, width = SEARCH.beamWidth): Solution {
  const lockedItems = [...locked].map((ix) => items[ix]!)
  let states: State[] = [{
    cost: 0, picks: [], packed: new Set(locked), volume: lockedItems.reduce((s, i) => s + i.g.bulk, 0),
    shoes: lockedItems.filter((i) => i.slot === 'footwear').length,
    worn: new Map(), lastDay: new Map(), sweaty: new Set(), lastEvening: null, key: '',
  }]
  slots.forEach((slot, si) => {
    const prevSlot = slots[si - 1]
    const newDay = !prevSlot || prevSlot.dayIndex !== slot.dayIndex
    const washed = newDay && (limits.laundry === 'daily' || (limits.laundry === 'midtrip' && slot.dayIndex === washDay(limits.days) && slot.dayIndex > 0))
    const next: { from: State; pick: Candidate | null; cost: number; volume: number; shoes: number; key: string }[] = []
    for (const st of states) {
      const prev = st.picks[si - 1] ?? null
      const worn = washed ? new Map<number, number>() : st.worn
      for (const c of cands[si]!) {
        let cost = st.cost + c.cost + c.unmet.length * TRIP_COST.compromise
        let volume = st.volume, shoes = st.shoes, ok = true
        const linked = !slot.canChangeBefore && !newDay && !limits.ignoreChange
        if (linked && prev && !(sameLook(prev, c) && prev.shoe === c.shoe)) continue
        for (const i of c.items) {
          if (!st.packed.has(i.ix)) { cost += itemCost(i, limits); volume += i.g.bulk; if (i.slot === 'footwear') shoes++ }
          const today = st.lastDay.get(i.ix) === slot.dayIndex
          if (today) { if (st.sweaty.has(i.ix) && !linked && i.g.quantity === 1) { ok = false; break } } else if ((worn.get(i.ix) ?? 0) + wearCost(i, slot) > wearLimit(i)) { ok = false; break }
        }
        if (!ok || shoes > limits.shoes) continue
        // Quick volume check; the exact two-way check happens at the end.
        if (volume - bodyVolume(st.picks[0] ?? c, si === 0 ? c.items : [...st.packed].map((ix) => items[ix]!)) > limits.litres + 0.001) continue
        if (!newDay && prev) {
          const a = coreIds(prev), b = coreIds(c)
          for (let n = 0; n < 4; n++) if (a[n] !== b[n] && !(prevSlot.occasion.id === 'haldi' || (n === 0 && prevSlot.occasion.exertion === 'sport'))) cost += TRIP_COST.changeCoreItem
          if (prev.outer !== c.outer && prev.outer && c.outer) cost += 0.4
          if (prev.mid !== c.mid && prev.mid && c.mid) cost += 0.4
        }
        if (slot.part === 'evening' && st.lastEvening && sameLook(st.lastEvening, c)) cost += TRIP_COST.sameEveningLook * limits.style.repeats
        const topItem = c.top ?? c.full
        if (topItem && st.lastDay.get(topItem.ix) === slot.dayIndex - 1) cost += (topItem.g.quantity > 1 ? 0.2 : TRIP_COST.sameTopNextDay) * limits.style.repeats
        if (newDay && prev && sameLook(prev, c)) cost += TRIP_COST.sameLookNextDay * limits.style.repeats
        next.push({ from: st, pick: c, cost, volume, shoes, key: st.key + '/' + c.key })
      }
      next.push({ from: st, pick: null, cost: st.cost + TRIP_COST.empty, volume: st.volume, shoes: st.shoes, key: st.key + '/' })
    }
    next.sort((a, b) => a.cost - b.cost || cmp(a.key, b.key))
    const seen = new Map<string, number>()
    const out: State[] = []
    for (const n of next) {
      if (out.length >= width) break
      const packedKey = n.pick ? n.pick.items.map((i) => i.ix).filter((ix) => !n.from.packed.has(ix)).concat([...n.from.packed]).sort((a, b) => a - b).join() : [...n.from.packed].sort((a, b) => a - b).join()
      // A few paths per packed set is enough; more would crowd out genuinely different bags.
      const same = seen.get(packedKey) ?? 0
      if (same >= 5) continue
      if (si === slots.length - 1) {
        const packedItems = new Set([...n.from.packed].map((ix) => items[ix]!))
        for (const i of n.pick?.items ?? []) packedItems.add(i)
        const first = n.from.picks[0] ?? (si === 0 ? n.pick : null)
        const total = [...packedItems].reduce((s, i) => s + i.g.bulk, 0)
        if (n.pick && total - Math.min(bodyVolume(first, packedItems), bodyVolume(n.pick, packedItems)) > limits.litres + 0.001) continue
      }
      seen.set(packedKey, same + 1)
      const packed = new Set(n.from.packed), worn = new Map(washed ? [] : n.from.worn), lastDay = new Map(n.from.lastDay), sweaty = newDay ? new Set<number>() : new Set(n.from.sweaty)
      for (const i of n.pick?.items ?? []) {
        packed.add(i.ix)
        if (lastDay.get(i.ix) !== slot.dayIndex) worn.set(i.ix, (worn.get(i.ix) ?? 0) + wearCost(i, slot))
        lastDay.set(i.ix, slot.dayIndex)
        if (soils(i, slot)) sweaty.add(i.ix)
      }
      out.push({ cost: n.cost, picks: [...n.from.picks, n.pick], packed, volume: n.volume, shoes: n.shoes, worn, lastDay, sweaty, lastEvening: slot.part === 'evening' ? n.pick : n.from.lastEvening, key: n.key })
    }
    states = out
  })
  const best = states[0]!
  return { picks: best.picks, packed: best.packed, cost: best.cost }
}

/** Shoes dominate bag space, so try the most promising combinations explicitly instead of hoping the beam finds them. */
export function shoeSubsets(cands: readonly (readonly Candidate[])[], locked: ReadonlySet<number>, items: readonly Item[], limits: Limits): (Set<number> | null)[] {
  const limit = limits.shoes
  const shoes = [...new Set(cands.flatMap((list) => list.map((c) => c.shoe.ix)))].sort((a, b) => a - b)
  const lockedShoes = [...locked].filter((ix) => items[ix]!.slot === 'footwear')
  const room = limit - lockedShoes.length
  if (shoes.length <= limit && lockedShoes.length === 0) return [null]
  const bestCost = cands.map((list) => { const m = new Map<number, number>(); for (const c of list) { const v = c.cost + c.unmet.length * TRIP_COST.compromise; if (v < (m.get(c.shoe.ix) ?? Infinity)) m.set(c.shoe.ix, v) } return m })
  const free = shoes.filter((s) => !lockedShoes.includes(s))
  const scored: { set: number[]; cost: number }[] = []
  const visit = (start: number, chosen: number[]): void => {
    if (scored.length > 4000) return
    if (chosen.length > 0 || room <= 0) {
      const all = [...lockedShoes, ...chosen]
      const cost = bestCost.reduce((s, m) => s + Math.min(TRIP_COST.empty, ...all.map((ix) => m.get(ix) ?? TRIP_COST.empty)), 0) + chosen.reduce((s, ix) => s + itemCost(items[ix]!, limits), 0)
      scored.push({ set: all, cost })
    }
    if (chosen.length >= room) return
    for (let i = start; i < free.length; i++) visit(i + 1, [...chosen, free[i]!])
  }
  visit(0, [])
  scored.sort((a, b) => a.cost - b.cost || cmp(a.set.join(), b.set.join()))
  if (scored.length === 0) return [null]
  return scored.slice(0, SEARCH.shoeSubsets).map((s) => new Set(s.set))
}
