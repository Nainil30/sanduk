import { useEffect, useMemo, useState } from 'react'
import { BAGS, PACKING_STYLE } from '../config/engine.ts'
import { OCCASIONS, occasionOf } from '../data/occasions.ts'
import { tripDates } from '../engine/need.ts'
import { PARTS, type Place, type Trip, type TripActivity } from '../model/schema.ts'
import { db, getAi, newId } from '../services/db.ts'
import { readItinerary } from '../services/gemini.ts'
import { parseItinerary } from '../services/itinerary.ts'
import { searchPlaces } from '../services/weather.ts'
import { Chips, Field } from './bits.tsx'
import { go, localToday, message, niceDate, useLive } from './hooks.ts'

const GROUPS = [...new Set(OCCASIONS.map((o) => o.group))]
const LEVELS = [['', 'Usual for this'], ['1.5', 'Very casual'], ['2.5', 'Casual'], ['3.25', 'Smart casual'], ['4.25', 'Cocktail or formal'], ['5', 'Black tie or ceremonial']] as const
const blank = (): Trip => ({ id: newId(), name: '', place: { name: '', lat: 0, lon: 0, timezone: 'UTC', country: '' }, startDate: '', endDate: '', activities: [], defaultDay: 'sightseeing', defaultEvening: 'casual-evening', bag: 'carryon', laundry: 'none', style: 'balanced', shoeLimit: 2, lockedIds: [], bannedIds: [], slotEdits: {} })

export function TripForm({ id }: { id: string | null }) {
  const [trip, setTrip] = useState<Trip | null>(id ? null : blank)
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')
  useEffect(() => { if (id) void db.trips.get(id).then((t) => setTrip(t ?? null)) }, [id])
  if (!trip) return <p>Loading…</p>
  const set = (p: Partial<Trip>): void => { setTrip({ ...trip, ...p }); setError('') }
  const days = trip.startDate && trip.endDate && trip.endDate >= trip.startDate ? tripDates(trip.startDate, trip.endDate) : []
  const next = (): void => {
    if (step === 0) {
      if (!trip.place.name) return setError('Pick a destination from the search results.')
      if (days.length === 0) return setError('Pick a start date and an end date.')
      if (days.length > 30) return setError('Trips can be up to 30 days long.')
      set({ name: trip.name || trip.place.name, activities: trip.activities.filter((a) => days.includes(a.date)) })
    }
    setStep(step + 1)
  }
  const save = async (): Promise<void> => {
    const slotEdits = Object.fromEntries(Object.entries(trip.slotEdits).filter(([k]) => days.includes(k.slice(0, 10))))
    await db.trips.put({ ...trip, slotEdits }); await db.plans.delete(trip.id); go(`trip/${trip.id}`)
  }
  return (
    <div className="max-w-2xl grid gap-7">
      <header><p className="text-soft">Step {step + 1} of 3</p><h1>{['Where and when?', 'What will you be doing?', 'What are you taking it in?'][step]}</h1></header>
      {step === 0 && <Where trip={trip} set={set} />}
      {step === 1 && <Doing trip={trip} set={set} days={days} />}
      {step === 2 && (
        <div className="grid gap-6">
          <div><span className="lbl">Bag</span><Chips label="Bag" value={trip.bag} onChange={(bag) => set({ bag })} options={Object.entries(BAGS).map(([k, b]) => [k as Trip['bag'], b.label] as const)} /></div>
          <div><span className="lbl">Packing style</span><Chips label="Packing style" value={trip.style ?? 'balanced'} onChange={(style) => set({ style })} options={Object.entries(PACKING_STYLE).map(([k, s]) => [k as Trip['style'], s.label] as const)} /></div>
          <div><span className="lbl">Laundry</span><Chips label="Laundry" value={trip.laundry} onChange={(laundry) => set({ laundry })} options={[['none', 'None'], ['midtrip', 'Once, mid-trip'], ['daily', 'Any time']]} /></div>
          <div><span className="lbl">Pairs of shoes, including the pair you travel in</span><Chips label="Pairs of shoes" value={String(trip.shoeLimit)} onChange={(n) => set({ shoeLimit: Number(n) })} options={['1', '2', '3', '4'].map((n) => [n, n] as const)} /></div>
        </div>
      )}
      {error && <p role="alert" className="note note-warn">{error}</p>}
      <div className="flex gap-3">{step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Back</button>}{step < 2 ? <button className="btn btn-main" onClick={next}>Next</button> : <button className="btn btn-main" onClick={() => void save()}>Plan my outfits</button>}</div>
    </div>
  )
}

export function PlacePicker({ label, place, onPick, onClear }: { label: string; place: string; onPick: (p: Place) => void; onClear: () => void }) {
  const [q, setQ] = useState(place)
  const [found, setFound] = useState<(Place & { region: string })[]>([])
  const [state, setState] = useState('')
  useEffect(() => {
    if (q.trim().length < 2 || q === place) { setFound([]); setState(''); return }
    let live = true
    const t = setTimeout(() => { searchPlaces(q).then((r) => { if (live) { setFound(r); setState(r.length ? '' : 'No places found. Try the nearest city.') } }).catch((e: unknown) => { if (live) setState(message(e)) }) }, 300)
    return () => { live = false; clearTimeout(t) }
  }, [q, place])
  return (
    <div>
      <Field label={label}><input className="field" value={q} autoComplete="off" placeholder="City or town" onChange={(e) => { setQ(e.target.value); if (place) onClear() }} /></Field>
      {found.length > 0 && <ul className="border border-line rounded-md mt-1 divide-y divide-line">{found.map((p) => <li key={`${p.lat},${p.lon}`}><button className="w-full text-left px-3 py-2.5 hover:bg-ground" onClick={() => { const { region: _, ...picked } = p; void _; onPick(picked); setQ(p.name) }}><b>{p.name}</b> <span className="text-soft">{p.region}</span></button></li>)}</ul>}
      {state && <p className="text-soft mt-1">{state}</p>}
    </div>
  )
}
function Where({ trip, set }: { trip: Trip; set: (p: Partial<Trip>) => void }) {
  return (
    <div className="grid gap-5">
      <PlacePicker label="Destination" place={trip.place.name} onPick={(place) => set({ place, name: place.name })} onClear={() => set({ place: { ...trip.place, name: '' } })} />
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="First day"><input type="date" className="field" min={trip.id ? undefined : localToday()} value={trip.startDate} onChange={(e) => set({ startDate: e.target.value, endDate: !trip.endDate || trip.endDate < e.target.value ? e.target.value : trip.endDate })} /></Field>
        <Field label="Last day"><input type="date" className="field" min={trip.startDate} value={trip.endDate} onChange={(e) => set({ endDate: e.target.value })} /></Field>
      </div>
      <Field label="Trip name"><input className="field" value={trip.name} onChange={(e) => set({ name: e.target.value })} /></Field>
    </div>
  )
}

function Doing({ trip, set, days }: { trip: Trip; set: (p: Partial<Trip>) => void; days: string[] }) {
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const ai = useLive(getAi)
  const sorted = useMemo(() => [...trip.activities].sort((a, b) => (a.date + PARTS.indexOf(a.part) < b.date + PARTS.indexOf(b.part) ? -1 : 1)), [trip.activities])
  const merge = (found: TripActivity[]): void => {
    const keys = new Set(found.map((f) => f.id))
    set({ activities: [...trip.activities.filter((a) => !keys.has(a.id)), ...found] })
    setNote(found.length ? `Added ${found.length} ${found.length === 1 ? 'activity' : 'activities'}. Check them below.` : 'No activities recognised. Try words like "hike", "dinner" or "sangeet", or add them below.')
  }
  const update = (a: TripActivity, p: Partial<TripActivity>): void => {
    const n = { ...a, ...p }; n.id = `${n.date}-${n.part}`
    set({ activities: [...trip.activities.filter((x) => x.id !== a.id && x.id !== n.id), n] })
  }
  const add = (occasion: string): void => {
    const evening = ['Going out'].includes(occasionOf(occasion).group) || ['sangeet', 'indian-reception', 'rehearsal'].includes(occasion)
    const order = evening ? (['evening', 'day', 'morning'] as const) : (['day', 'morning', 'evening'] as const)
    for (const part of order) for (const date of days) if (!trip.activities.some((a) => a.date === date && a.part === part)) return set({ activities: [...trip.activities, { id: `${date}-${part}`, date, part, occasion, label: '', dressLevel: null, canChangeBefore: true }] })
    setNote('Every part of every day already has an activity.')
  }
  return (
    <div className="grid gap-7">
      <div className="grid gap-2">
        <Field label="Paste or type your plans" hint="For example: Friday beach walk. Sunday morning Torrey Pines hike, nice dinner."><textarea className="field" rows={4} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <div className="flex flex-wrap gap-3">
          <button className="btn" disabled={!text.trim()} onClick={() => merge(parseItinerary(text, days))}>Read my plans</button>
          {ai?.key && ai.consent && <button className="btn" disabled={!text.trim()} onClick={() => { setNote('Asking Gemini…'); readItinerary(ai, text, days).then(merge).catch((e: unknown) => { merge(parseItinerary(text, days)); setNote(`${message(e)} Used the built-in reader instead.`) }) }}>Read with Gemini</button>}
        </div>
        {ai?.key && ai.consent && <p className="text-sm text-soft">Gemini receives exactly the text above. Remove names, addresses and booking numbers first.</p>}
        {note && <p role="status" className="note">{note}</p>}
      </div>
      {sorted.length > 0 && <ul className="divide-y divide-line border-y border-line">{sorted.map((a) => (
        <li key={a.id} className="py-4 grid gap-3">
          <div className="grid sm:grid-cols-[1fr_1fr_1.6fr] gap-2">
            <select aria-label="Day" className="field" value={a.date} onChange={(e) => update(a, { date: e.target.value })}>{days.map((d) => <option key={d} value={d}>{niceDate(d)}</option>)}</select>
            <select aria-label="Time of day" className="field" value={a.part} onChange={(e) => update(a, { part: e.target.value as TripActivity['part'] })}>{PARTS.map((p) => <option key={p} value={p}>{p[0]!.toUpperCase() + p.slice(1)}</option>)}</select>
            <OccasionSelect value={a.occasion} onChange={(occasion) => update(a, { occasion })} />
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            <input aria-label="Your name for this" className="field" placeholder="Your name for this (optional)" value={a.label} maxLength={80} onChange={(e) => update(a, { label: e.target.value })} />
            <select aria-label="Dress level" className="field" value={a.dressLevel === null ? '' : String(a.dressLevel)} onChange={(e) => update(a, { dressLevel: e.target.value ? Number(e.target.value) : null })}>{LEVELS.map(([v, l]) => <option key={v} value={v}>{v ? l : 'Dress level: usual for this'}</option>)}</select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {a.part !== 'morning' ? <label className="inline-flex items-center gap-2 min-h-10"><input type="checkbox" className="size-5" checked={!a.canChangeBefore} onChange={(e) => update(a, { canChangeBefore: !e.target.checked })} /> No time to change clothes before this</label> : <span />}
            <button className="btn-text" onClick={() => set({ activities: trip.activities.filter((x) => x.id !== a.id) })}>Remove</button>
          </div>
        </li>))}</ul>}
      <div className="grid gap-3"><h2>Add an activity</h2>{GROUPS.map((g) => <div key={g}><span className="lbl">{g}</span><div className="flex flex-wrap gap-2">{OCCASIONS.filter((o) => o.group === g).map((o) => <button key={o.id} className="chip" onClick={() => add(o.id)}>{o.label}</button>)}</div></div>)}</div>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Other days are mostly"><OccasionSelect value={trip.defaultDay} onChange={(defaultDay) => set({ defaultDay })} /></Field>
        <Field label="Other evenings are mostly"><OccasionSelect value={trip.defaultEvening} onChange={(defaultEvening) => set({ defaultEvening })} /></Field>
      </div>
    </div>
  )
}
export const OccasionSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <select aria-label="Activity" className="field" value={value} onChange={(e) => onChange(e.target.value)}>{GROUPS.map((g) => <optgroup key={g} label={g}>{OCCASIONS.filter((o) => o.group === g).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</optgroup>)}</select>
