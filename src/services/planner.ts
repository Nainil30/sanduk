import { demoCloset, demoOf, demoWeather } from '../data/demo.ts'
import type { ClosetCheck } from '../engine/check.ts'
import type { Rota, RotaInput } from '../engine/rota.ts'
import type { Job } from './planner.worker.ts'
import type { Plan } from '../engine/types.ts'
import { PlanInput, type Garment, type Trip } from '../model/schema.ts'
import { db, getCloset, getProfile, type SavedPlan } from './db.ts'
import { getWeather, type WeatherResult } from './weather.ts'

let worker: Worker | null = null
let next = 1
const waiting = new Map<number, { resolve: (p: never) => void; reject: (e: Error) => void }>()
function solve<T extends Plan | ClosetCheck | Rota>(job: Job): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./planner.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; result?: Plan | ClosetCheck | Rota; error?: string }>) => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); if (e.data.result) w?.resolve(e.data.result as never); else w?.reject(new Error(e.data.error ?? 'Planning failed.')) }
    worker.onerror = () => { for (const w of waiting.values()) w.reject(new Error('The planner stopped. Reload the page and try again.')); waiting.clear(); worker?.terminate(); worker = null }
  }
  const id = next++
  return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); worker!.postMessage({ id, job }) })
}
/** A photo whose type nobody has confirmed is not safe to plan with. */
export const needsType = (g: Garment): boolean => (g.tags.type?.confidence ?? 0) < 0.3
export const closetFor = async (trip: Trip): Promise<Garment[]> => { const d = demoOf(trip.id); return d ? demoCloset(d) : getCloset() }

async function weatherFor(trip: Trip, force: boolean): Promise<WeatherResult> {
  const d = demoOf(trip.id)
  const sample = (note: string): WeatherResult => ({ days: demoWeather(d!, trip.startDate), note, at: new Date().toISOString() })
  const moved = d && demoWeather(d, trip.startDate).at(-1)?.date !== trip.endDate
  if (d && !d.live && !moved) return sample('')
  try { return await getWeather(trip.place, trip.startDate, trip.endDate, force) } catch (e) { if (d && !moved) return sample('Could not reach the weather service, so this example uses sample weather.'); throw e }
}
export const solveRota = (rota: RotaInput): Promise<Rota> => solve<Rota>({ rota })
export const runCheck = async (closet: Garment[]): Promise<ClosetCheck> => solve<ClosetCheck>({ check: { closet: closet.filter((g) => !needsType(g)), profile: await getProfile() } })

export async function planTrip(trip: Trip, forceWeather = false): Promise<SavedPlan> {
  const old = await db.plans.get(trip.id)
  const [closet, profile, w] = await Promise.all([closetFor(trip), getProfile(), weatherFor(trip, forceWeather)])
  const input = PlanInput.parse({ trip, closet: closet.filter((g) => !needsType(g)), profile, weather: w.days })
  const plan = await solve<Plan>({ plan: input })
  const ids = new Set(plan.packing.items.map((i) => i.id))
  const saved: SavedPlan = { tripId: trip.id, plan, weather: w.days, weatherAt: w.at, weatherNote: w.note, checked: (old?.checked ?? []).filter((c) => ids.has(c) || c.startsWith('r:')), feedback: old?.feedback ?? null }
  await db.plans.put(saved)
  return saved
}

/** Which other parts of the trip moved after an edit or a weather update. */
export function changedSlots(before: Plan, after: Plan): string[] {
  const key = (p: Plan, k: string): string => (p.slots.find((s) => s.key === k)?.outfit?.itemIds ?? []).slice().sort().join()
  return after.slots.filter((s) => before.slots.some((b) => b.key === s.key) && key(before, s.key) !== key(after, s.key)).map((s) => s.key)
}
