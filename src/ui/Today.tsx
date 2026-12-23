import { useEffect, useState } from 'react'
import type { Place, Trip } from '../model/schema.ts'
import { db, getHome, setSetting, TODAY_ID } from '../services/db.ts'
import { Field } from './bits.tsx'
import { go, localToday, useLive } from './hooks.ts'
import { OccasionSelect, PlacePicker } from './TripForm.tsx'

export function Today() {
  const [place, setPlace] = useState<Place | null>(null), [ready, setReady] = useState(false)
  const [day, setDay] = useState('work'), [evening, setEvening] = useState('casual-evening')
  const count = useLive(() => db.garments.count())
  useEffect(() => { void Promise.all([getHome(), db.trips.get(TODAY_ID)]).then(([home, last]) => { setPlace(home); if (last) { setDay(last.defaultDay); setEvening(last.defaultEvening) } setReady(true) }) }, [])
  if (!ready || count === undefined) return <p>Loading…</p>
  const plan = async (): Promise<void> => {
    if (!place) return
    const date = localToday()
    const trip: Trip = { id: TODAY_ID, name: `Today in ${place.name}`, place, startDate: date, endDate: date, activities: [], defaultDay: day, defaultEvening: evening, bag: 'unlimited', laundry: 'daily', style: 'balanced', shoeLimit: 4, lockedIds: [], bannedIds: [], slotEdits: {} }
    await setSetting('home', place); await db.trips.put(trip); await db.plans.delete(TODAY_ID); go(`trip/${TODAY_ID}`)
  }
  return (
    <div className="max-w-xl grid gap-6">
      <header className="grid gap-2"><h1>What should I wear today?</h1><p className="text-soft">One outfit for the day and one for the evening, using today&apos;s forecast.</p></header>
      {count === 0 && <p className="note">Your closet is empty. <a className="underline" href="#/closet">Add some clothes</a> first.</p>}
      <PlacePicker label="Where are you?" place={place?.name ?? ''} onPick={setPlace} onClear={() => setPlace(null)} />
      <div className="grid sm:grid-cols-2 gap-4"><Field label="During the day"><OccasionSelect value={day} onChange={setDay} /></Field><Field label="In the evening"><OccasionSelect value={evening} onChange={setEvening} /></Field></div>
      <button className="btn btn-main justify-self-start" disabled={!place || count === 0} onClick={() => void plan()}>Pick my outfits</button>
    </div>
  )
}
