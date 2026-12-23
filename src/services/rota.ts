import { z } from 'zod'
import { ROTA } from '../config/engine.ts'
import { workdays, type Rota } from '../engine/rota.ts'
import { DayWeather, Place } from '../model/schema.ts'
import { db, getCloset, getProfile, getSetting, setSetting } from './db.ts'
import { needsType, solveRota } from './planner.ts'
import { getWeather } from './weather.ts'

const Day = z.object({ date: z.string(), look: z.string(), itemIds: z.array(z.string()), repeatOf: z.string().nullable(), unmet: z.array(z.enum(['rain', 'formality', 'cold', 'heat', 'footwear'])), fix: z.string(), coldC: z.number(), warmC: z.number(), rainChance: z.number(), source: z.enum(['forecast', 'climate', 'manual']) })
const RotaShape: z.ZodType<Rota> = z.object({
  days: z.array(Day),
  weeks: z.array(z.object({ monday: z.string(), wash: z.array(z.object({ id: z.string(), count: z.number() })), midweek: z.array(z.string()) })),
  stats: z.object({ looks: z.number(), tops: z.number(), bottoms: z.number(), washes: z.number(), irons: z.number() }),
})
export const SavedRota = z.object({
  place: Place, level: z.number().nullable(), start: z.string(), avoid: z.array(z.string()),
  /** Looks from the 12 workdays before this plan, so the cycle carries on. */
  before: z.array(z.object({ date: z.string(), look: z.string() })),
  weather: z.array(DayWeather), weatherAt: z.string(), note: z.string(), rota: RotaShape,
})
export type SavedRota = z.infer<typeof SavedRota>
export const getRota = (): Promise<SavedRota | null> => getSetting('rota', SavedRota.nullable(), null)

type Setup = Pick<SavedRota, 'place' | 'level' | 'start' | 'avoid' | 'before'>
async function build(s: Setup, old: SavedRota | null, today: string): Promise<SavedRota> {
  const dates = workdays(s.start, ROTA.days), last = dates[dates.length - 1]!
  const past = (old?.weather ?? []).filter((w) => w.date < today)
  const from = past.length > 0 && today > s.start ? today : s.start
  let weather = old?.weather ?? [], weatherAt = old?.weatherAt ?? '', note = ''
  try { if (from <= last) { const w = await getWeather(s.place, from, last); weather = [...past.filter((p) => p.date < from), ...w.days]; weatherAt = w.at; note = w.note } }
  catch (e) { if (!old) throw e; note = 'Could not refresh the weather, so this uses the last saved version.' }
  const keep: Record<string, string> = {}
  s.before.forEach((b, k) => { if (dates[k] && b.look) keep[dates[k]] = b.look })
  for (const d of old?.rota.days ?? []) if (d.look) keep[d.date] = d.look
  const [closet, profile] = await Promise.all([getCloset(), getProfile()])
  const made = await solveRota({ dates, closet: closet.filter((g) => !needsType(g)), profile, weather, formality: s.level === null ? null : [s.level - 0.6, s.level + 0.75], keep, avoid: s.avoid })
  // Days that have already happened never change.
  const gone = new Map((old?.rota.days ?? []).filter((d) => d.date < today).map((d) => [d.date, d]))
  const days = made.days.map((d) => gone.get(d.date) ?? d).map((d, n, all) => {
    const b = n >= ROTA.gap ? all[n - ROTA.gap] : s.before[n]
    return { ...d, repeatOf: b && d.look && b.look === d.look ? b.date : null }
  })
  const saved: SavedRota = { place: s.place, level: s.level, start: s.start, avoid: s.avoid, before: s.before, weather, weatherAt, note, rota: { ...made, days } }
  await db.transaction('rw', db.settings, async () => { await setSetting('rota', saved); await setSetting('home', s.place) })
  return saved
}
export const newRota = (place: SavedRota['place'], level: number | null, today: string): Promise<SavedRota> => build({ place, level, start: workdays(today, 1)[0]!, avoid: [], before: [] }, null, today)
export const refreshRota = (r: SavedRota, today: string): Promise<SavedRota> => build(r, r, today)
export const rejectLook = (r: SavedRota, look: string, today: string): Promise<SavedRota> => build({ ...r, avoid: [...r.avoid, look] }, r, today)
/** Carry the same cycle on, so the 12-workday pattern is unbroken. */
export function nextRota(r: SavedRota, today: string): Promise<SavedRota> {
  const days = r.rota.days, after = new Date(Date.parse(`${days[days.length - 1]!.date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  return build({ ...r, start: workdays(after > today ? after : today, 1)[0]!, before: days.slice(-ROTA.gap).map((d) => ({ date: d.date, look: d.look })) }, null, today)
}
