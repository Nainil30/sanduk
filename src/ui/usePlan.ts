import { useCallback, useEffect, useRef, useState } from 'react'
import type { Garment, Trip } from '../model/schema.ts'
import { db, type SavedPlan } from '../services/db.ts'
import { changedSlots, closetFor, planTrip } from '../services/planner.ts'
import { message, useLive } from './hooks.ts'

export function usePlan(id: string) {
  const trip = useLive(async () => (await db.trips.get(id)) ?? null, [id])
  const saved = useLive(async () => (await db.plans.get(id)) ?? null, [id])
  const closet = useLive(async () => (trip ? await closetFor(trip) : []), [trip?.id])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [changed, setChanged] = useState<string[] | null>(null)
  const started = useRef(false)
  const run = useCallback(async (t: Trip, force = false, before?: SavedPlan | null): Promise<void> => {
    setBusy(true); setError('')
    try { const s = await planTrip(t, force); setChanged(before ? changedSlots(before.plan, s.plan) : null) } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }, [])
  useEffect(() => { if (trip && saved === null && !started.current) { started.current = true; void run(trip) } }, [trip, saved, run])
  const edit = async (next: Trip): Promise<void> => { await db.trips.put(next); await run(next, false, saved) }
  const byId = new Map<string, Garment>((closet ?? []).map((g) => [g.id, g]))
  return { trip, saved, byId, closet: closet ?? [], busy, error, changed, run, edit }
}
