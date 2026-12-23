import { DEMOS, demoOf, demoTrip, type Demo } from '../data/demo.ts'
import { weekday } from '../engine/explain.ts'
import { db, getLastBackup, TODAY_ID } from '../services/db.ts'
import { FolderNote } from './FolderNote.tsx'
import { go, localToday, niceDate, useLive } from './hooks.ts'

export async function openDemo(d: Demo): Promise<void> { await db.trips.put(demoTrip(d, localToday())); await db.plans.delete(d.id); go(`trip/${d.id}`) }

export function Trips() {
  const trips = useLive(() => db.trips.orderBy('startDate').toArray())
  const count = useLive(() => db.garments.count())
  const backup = useLive(getLastBackup)
  if (!trips || count === undefined) return null
  const today = localToday()
  const mine = trips.filter((t) => !demoOf(t.id) && t.id !== TODAY_ID)
  const next = mine.filter((t) => t.endDate >= today), past = mine.filter((t) => t.endDate < today).reverse()
  const stale = count > 0 && (!backup || Date.now() - Date.parse(backup) > 14 * 86_400_000)
  return (
    <div className="grid gap-10">
      <header className="grid gap-4">
        <h1>{next[0] ? 'Your next trip' : 'What should I pack?'}</h1>
        {!next[0] && <p className="text-soft max-w-prose">Say where you are going and what you will do. You get outfits for each day and a short packing list, using only clothes you own.</p>}
        {next[0] && (
          <a href={`#/trip/${next[0].id}`} className="block bg-ground rounded-xl p-6 hover:outline-2 outline-accent">
            <span className="block font-display text-3xl">{next[0].name}</span>
            <span className="block text-soft mt-1">{weekday(next[0].startDate)}, {niceDate(next[0].startDate).split(', ')[1]} to {niceDate(next[0].endDate).split(', ')[1]}</span>
          </a>
        )}
        <div className="flex flex-wrap gap-3">
          <a className="btn btn-main" href="#/trip/new">Plan a trip</a>
          <button className="btn" onClick={() => void openDemo(DEMOS[0]!)}>See an example</button>
        </div>
      </header>
      <FolderNote />
      {count === 0 && <p className="note max-w-prose">Your closet is empty. <a className="underline" href="#/closet/type">Type a list of clothes</a> to start in a minute, or <a className="underline" href="#/closet/photos">add photos</a>. You only need the 15 to 20 things you might take.</p>}
      {stale && <p className="note max-w-prose">{backup ? `Your last backup was ${niceDate(backup.slice(0, 10))}.` : 'You have not backed up yet.'} Your closet lives only in this browser. <a className="underline" href="#/settings">Back it up</a></p>}
      {[['Later trips', next.slice(1)], ['Past trips', past]].map(([title, list]) => (list as typeof mine).length > 0 && (
        <section key={title as string} className="grid gap-2"><h2>{title as string}</h2>
          <ul className="divide-y divide-line border-y border-line">{(list as typeof mine).map((t) => <li key={t.id}><a className="flex justify-between gap-4 py-3 hover:underline" href={`#/trip/${t.id}`}><span className="font-semibold">{t.name}</span><span className="text-soft">{niceDate(t.startDate)} to {niceDate(t.endDate)}</span></a></li>)}</ul>
        </section>
      ))}
    </div>
  )
}
