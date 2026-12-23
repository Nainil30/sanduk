import { DEMO_ID, demoCloset } from '../data/demo.ts'
import type { Plan } from '../engine/types.ts'
import { PlanInput, type Garment, type Trip } from '../model/schema.ts'
import { db, getCloset, getProfile, type SavedPlan } from './db.ts'
import { getWeather } from './weather.ts'

let worker: Worker | null = null
let next = 1
const waiting = new Map<number, { resolve: (p: Plan) => void; reject: (e: Error) => void }>()
function solve(input: PlanInput): Promise<Plan> {
  if (!worker) {
    worker = new Worker(new URL('./planner.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; plan?: Plan; error?: string }>) => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); if (e.data.plan) w?.resolve(e.data.plan); else w?.reject(new Error(e.data.error ?? 'Planning failed.')) }
    worker.onerror = () => { for (const w of waiting.values()) w.reject(new Error('The planner stopped. Reload the page and try again.')); waiting.clear(); worker?.terminate(); worker = null }
  }
  const id = next++
  return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); worker!.postMessage({ id, input }) })
}
/** A photo whose type nobody has confirmed is not safe to plan with. */
export const needsType = (g: Garment): boolean => (g.tags.type?.confidence ?? 0) < 0.3
export const closetFor = async (trip: Trip): Promise<Garment[]> => (trip.id === DEMO_ID ? demoCloset : getCloset())

export async function planTrip(trip: Trip, forceWeather = false): Promise<SavedPlan> {
  const old = await db.plans.get(trip.id)
  const [closet, profile, w] = await Promise.all([closetFor(trip), getProfile(), getWeather(trip.place, trip.startDate, trip.endDate, forceWeather)])
  const input = PlanInput.parse({ trip, closet: closet.filter((g) => !needsType(g)), profile, weather: w.days })
  const plan = await solve(input)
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
