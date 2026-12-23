import { occasionOf } from '../data/occasions.ts'
import type { DayWeather, Garment, Profile } from '../model/schema.ts'
import { generate, RELAX_STEPS, toItems, type Relax } from './candidates.ts'
import { slotNeed } from './need.ts'
import { diagnose, fixFor, usable, type SlotWork } from './plan.ts'
import type { Candidate, Item, PlanSlot } from './types.ts'

export interface CheckWeather { id: string; label: string; low: number; high: number; rain: number }
export interface CheckCell { occasion: string; weather: string; status: 'ready' | 'close' | 'missing'; itemIds: string[]; fix: string }
export interface ClosetCheck { cells: CheckCell[]; ideas: { name: string; covers: number }[] }

const DATE = '2026-01-01'
function workFor(occasionId: string, w: CheckWeather, profile: Profile): SlotWork {
  const occasion = occasionOf(occasionId)
  const slot: PlanSlot = { key: `${occasionId}:${w.id}`, date: DATE, dayIndex: 0, part: 'day', occasion, label: occasion.label, formality: occasion.formality, hours: [9, 17], canChangeBefore: true, planned: true }
  const hour = (h: number) => { const feels = h < 12 ? w.low : w.high; return { feels, feelsLow: feels, feelsHigh: feels, rainChance: w.rain, wind: 10, uv: null } }
  const day: DayWeather = { date: DATE, source: 'manual', hours: Array.from({ length: 24 }, (_, h) => hour(h)) }
  return { slot, need: slotNeed(slot, [day], profile), pinned: new Set(), banned: new Set(), pinProblem: false }
}
/** Uses the same rules as trip planning, one situation at a time. */
export function checkCloset(closet: readonly Garment[], profile: Profile, occasions: readonly string[], weather: readonly CheckWeather[], ideas: readonly Garment[]): ClosetCheck {
  const items = toItems(closet.filter(usable))
  const genWith = (pool: readonly Item[]) => (w: SlotWork, _: null, relax: Relax = {}): Candidate[] => generate({ slot: w.slot, need: w.need, profile, items: pool, pinned: w.pinned, relax })
  const gen = genWith(items)
  const works = occasions.flatMap((o) => weather.map((w) => ({ o, w, work: workFor(o, w, profile) })))
  const cells = works.map(({ o, w, work }): CheckCell => {
    const cell = (status: CheckCell['status'], c: Candidate | undefined, fix: string): CheckCell => ({ occasion: o, weather: w.id, status, itemIds: c?.items.map((i) => i.g.id) ?? [], fix })
    const best = gen(work, null)[0]
    if (best) return cell('ready', best, '')
    for (const s of RELAX_STEPS) { const near = gen(work, null, s.relax)[0]; if (near) return cell('close', near, s.unmet.map((u) => fixFor(u, work, items)).join(', and ')) }
    return cell('missing', undefined, diagnose(work, items, gen).map((c) => fixFor(c, work, items)).join(', and '))
  })
  const open = works.filter((_, i) => cells[i]!.status !== 'ready')
  const scored = ideas.map((g) => { const more = genWith(toItems([...closet.filter(usable), g])); return { name: g.name, covers: open.filter(({ work }) => more(work, null).length > 0).length } })
  return { cells, ideas: scored.filter((s) => s.covers > 0).sort((a, b) => b.covers - a.covers || (a.name < b.name ? -1 : 1)).slice(0, 5) }
}
