import { useCallback, useEffect, useState } from 'react'
import { mondayOf, type RotaDay } from '../engine/rota.ts'
import { lower, tempRange, weekday } from '../engine/explain.ts'
import { DEFAULT_PROFILE, type Garment, type Place } from '../model/schema.ts'
import { getCloset, getHome, getProfile } from '../services/db.ts'
import { getRota, newRota, nextRota, refreshRota, rejectLook, type SavedRota } from '../services/rota.ts'
import { Chips, Field, GarmentPic } from './bits.tsx'
import { localToday, message, niceDate, useLive } from './hooks.ts'
import { PlacePicker } from './TripForm.tsx'

const LEVELS = [['', 'Usual office wear'], ['2.5', 'Casual'], ['3.25', 'Smart casual'], ['4.25', 'Formal']] as const
type Level = (typeof LEVELS)[number][0]
const COLUMN = ['lg:col-start-1', 'lg:col-start-2', 'lg:col-start-3', 'lg:col-start-4', 'lg:col-start-5']
const STALE_MS = 6 * 3_600_000

export function Work() {
  const [saved, setSaved] = useState<SavedRota | null>(null), [ready, setReady] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [place, setPlace] = useState<Place | null>(null), [level, setLevel] = useState<Level>(''), [setup, setSetup] = useState(false), [open, setOpen] = useState('')
  const closet = useLive(getCloset), units = (useLive(getProfile) ?? DEFAULT_PROFILE).units, today = localToday()
  const run = useCallback(async (job: () => Promise<SavedRota>): Promise<void> => {
    setBusy(true); setError('')
    try { setSaved(await job()); setSetup(false) } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }, [])
  useEffect(() => { void (async () => {
    const [r, home] = await Promise.all([getRota(), getHome()])
    setSaved(r); setPlace(r?.place ?? home); setReady(true)
    if (r) setLevel(LEVELS.find(([v]) => v === String(r.level ?? ''))?.[0] ?? '')
    if (r && r.rota.days.at(-1)!.date >= localToday() && Date.now() - Date.parse(r.weatherAt) > STALE_MS) await run(() => refreshRota(r, localToday()))
  })() }, [run])
  if (!ready || !closet) return <p>Loading…</p>

  const form = (
    <section className="max-w-xl grid gap-5">
      <PlacePicker label="Where do you work?" place={place?.name ?? ''} onPick={setPlace} onClear={() => setPlace(null)} />
      <Field label="How dressy is your office?"><Chips label="How dressy is your office?" value={level} onChange={setLevel} options={LEVELS} /></Field>
      <div className="flex flex-wrap gap-2"><button className="btn btn-main" disabled={!place || closet.length === 0 || busy} onClick={() => void run(() => newRota(place!, level === '' ? null : Number(level), today))}>{busy ? 'Planning…' : 'Plan 4 weeks'}</button>{saved && <button className="btn" onClick={() => setSetup(false)}>Cancel</button>}</div>
      {saved && <p className="text-soft">This replaces your current work plan.</p>}
    </section>
  )
  const intro = <header className="grid gap-2"><h1>What to wear to work</h1><p className="text-soft max-w-prose">Monday to Friday for four weeks. Each outfit comes back 12 workdays later, so Monday&apos;s look returns on a Wednesday. Layers change with the weather.</p></header>
  const alert = error && <p role="alert" className="note note-warn">{error}</p>
  if (!saved || setup) return <div className="grid gap-6">{intro}{closet.length === 0 && <p className="note">Your closet is empty. <a className="underline" href="#/closet">Add some clothes</a> first.</p>}{alert}{form}</div>

  const { rota } = saved, find = (id: string): Garment | undefined => closet.find((g) => g.id === id)
  const shown = rota.days.find((d) => d.date === open) ?? rota.days.find((d) => d.date >= today) ?? rota.days.at(-1)!
  const pics = (d: RotaDay): Garment[] => d.itemIds.flatMap((id) => find(id) ?? [])
  const names = (list: { id: string; count: number }[]): string => list.flatMap(({ id, count }) => { const g = find(id); return g ? [lower(g.name) + (count > 1 ? ` (${count})` : '')] : [] }).join(', ')
  const again = rota.days.find((d) => d.repeatOf === shown.date), gaps = [...new Set(rota.days.flatMap((d) => (d.fix ? [d.fix] : [])))]
  return (
    <div className="grid gap-8">
      {intro}
      <div className="flex flex-wrap gap-2"><button className="btn" disabled={busy} onClick={() => void run(() => refreshRota(saved, today))}>{busy ? 'Updating…' : 'Update for weather'}</button><button className="btn" disabled={busy} onClick={() => void run(() => nextRota(saved, today))}>Plan the next 4 weeks</button><button className="btn" onClick={() => setSetup(true)}>Change place or dress level</button></div>
      {alert}{saved.note && <p className="note note-warn">{saved.note}</p>}
      <p className="text-lg max-w-prose"><b>{rota.stats.looks} outfits for {rota.days.filter((d) => d.look).length} workdays in {saved.place.name}</b>, from {rota.stats.tops} tops and {rota.stats.bottoms} bottoms. About {rota.stats.washes} pieces to wash and {rota.stats.irons} to iron.</p>
      {gaps.length > 0 && <p className="note note-warn">Some days are not fully covered. What would help: {gaps.join('; ')}.</p>}
      <section className="note grid gap-3" aria-live="polite" aria-label="Chosen day">
        <h2>{shown.date === today ? 'Today' : niceDate(shown.date, true)}</h2>
        <p className="text-soft">Feels like {tempRange(shown.coldC, shown.warmC, units)}, {Math.round(shown.rainChance * 100)}% chance of rain{shown.source === 'climate' ? '. This is an estimate from past years, not a forecast' : ''}.</p>
        {shown.itemIds.length > 0 ? <div className="board">{pics(shown).map((g) => <div key={g.id} className="piece small"><span className="pic block"><GarmentPic g={g} /></span><span className="block text-sm leading-tight mt-1">{g.name}</span></div>)}</div> : <p>Nothing in your closet works for this day.</p>}
        {shown.repeatOf && <p>Same look as {niceDate(shown.repeatOf, true)}.</p>}{again && <p>This look comes back on {niceDate(again.date, true)}.</p>}
        {shown.fix && <p>{shown.unmet.includes('cold') ? 'This is the warmest sensible outfit you own, but it is not warm enough for time outdoors. ' : shown.unmet.length > 0 ? 'This is the closest match. ' : ''}What would help: {shown.fix}.</p>}
        {shown.look && shown.date >= today && <button className="btn justify-self-start" disabled={busy} onClick={() => void run(() => rejectLook(saved, shown.look, today))}>Choose a different outfit</button>}
      </section>
      {rota.weeks.map((w) => (
        <section key={w.monday} className="grid gap-3">
          <h2>Week of {niceDate(w.monday).replace(/^\w+, /, '')}</h2>
          <div className="grid gap-2 lg:grid-cols-5">{rota.days.filter((d) => mondayOf(d.date) === w.monday).map((d) => (
            <button key={d.date} aria-pressed={shown.date === d.date} aria-label={`${niceDate(d.date, true)}: ${pics(d).map((g) => g.name).join(', ') || 'no outfit'}`} onClick={() => { setOpen(d.date); window.scrollTo({ top: 0 }) }} className={`${COLUMN[new Date(`${d.date}T00:00:00Z`).getUTCDay() - 1]} text-left p-3 rounded-md border grid gap-2 content-start ${shown.date === d.date ? 'border-ink' : 'border-line'} ${d.date < today ? 'opacity-60' : ''}`}>
              <span><b>{weekday(d.date)}</b> <span className="text-soft text-sm">{niceDate(d.date).replace(/^\w+, /, '')}, {tempRange(d.coldC, d.warmC, units)}</span></span>
              <span className="flex flex-wrap gap-1">{pics(d).filter((g) => g.slot !== 'accessory').map((g) => <span key={g.id} className="block w-12"><GarmentPic g={g} /></span>)}</span>
              {d.repeatOf && <span className="text-sm">Repeats {niceDate(d.repeatOf)}</span>}{d.fix && <span className="text-sm font-semibold">{!d.look ? 'No outfit' : d.unmet.includes('cold') ? 'Not warm enough' : d.unmet.includes('rain') ? 'No rain cover' : 'Close match'}</span>}
            </button>))}</div>
          {w.wash.length > 0 && <p><b>Wash that weekend:</b> {names(w.wash)}.</p>}
          {w.midweek.length > 0 && <p className="note note-warn">Needs a midweek wash: {names(w.midweek.map((id) => ({ id, count: 1 })))}.</p>}
        </section>))}
      <p className="text-sm text-soft max-w-prose">Washing follows <b>Days worn before washing</b> on each item. Shirts and trousers start at 2 to 4 days. Open an item in your closet to change it.</p>
    </div>
  )
}
