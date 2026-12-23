import { useState } from 'react'
import { DEMOS, demoOf } from '../data/demo.ts'
import { explain, gapText, lower, temp, tempRange, weekday } from '../engine/explain.ts'
import { typeOf } from '../data/taxonomy.ts'
import type { PlannedSlot } from '../engine/types.ts'
import { dayFrom } from '../model/fixture.ts'
import { tripDates } from '../engine/need.ts'
import type { Garment, SlotEdit, Trip } from '../model/schema.ts'
import { download } from '../services/backup.ts'
import { db, getAi, getProfile, TODAY_ID } from '../services/db.ts'
import { phrase } from '../services/gemini.ts'
import { planHtml } from '../services/share.ts'
import { GarmentPic } from './bits.tsx'
import { go, localToday, message, niceDate, useLive } from './hooks.ts'
import { Feedback } from './Packing.tsx'
import { openDemo } from './Trips.tsx'
import { usePlan } from './usePlan.ts'

const SMALL = new Set(['accessory', 'jewellery', 'drape', 'under'])
const ORDER = ['outer', 'mid', 'base', 'full', 'bottom', 'footwear', 'drape', 'under', 'accessory', 'jewellery']
const PART = { morning: 'Morning', day: 'Day', evening: 'Evening' } as const

export function PlanView({ id }: { id: string }) {
  const { trip, saved, byId, closet, busy, error, changed, run, edit } = usePlan(id)
  const profile = useLive(getProfile), ai = useLive(getAi)
  const [day, setDay] = useState<string | null>(null)
  const [phrases, setPhrases] = useState<Record<string, string>>({})
  const [note, setNote] = useState('')
  if (trip === undefined || saved === undefined || !profile) return <p>Loading…</p>
  if (trip === null) return <div className="grid gap-4 justify-items-start"><h1>Trip not found</h1><a className="btn" href="#/">See all trips</a></div>
  const u = profile.units
  const demo = demoOf(trip.id), isToday = trip.id === TODAY_ID
  const nameOf = (gid: string): string => byId.get(gid)?.name ?? 'Removed item'
  const plan = saved?.plan
  const dates = tripDates(trip.startDate, trip.endDate)
  const today = day && dates.includes(day) ? day : dates[0]!
  const climate = saved?.weather.some((w) => w.source === 'climate') ?? false
  const until = (Date.parse(trip.startDate) - Date.parse(localToday())) / 86_400_000
  const setSlot = (key: string, f: (e: SlotEdit) => SlotEdit): void => { void db.events.add({ at: new Date().toISOString(), kind: 'swapped', count: 1 }); void edit({ ...trip, slotEdits: { ...trip.slotEdits, [key]: f(trip.slotEdits[key] ?? { pinned: [], banned: [] }) } }) }
  const reword = async (): Promise<void> => {
    if (!ai || !plan) return
    setNote('Asking Gemini to reword the reasons…')
    try {
      const slots = plan.slots.filter((s) => s.outfit).map((s) => { const e = explain(s, nameOf, u); return { slot: s, text: [e.headline, ...e.details].join(' '), names: s.outfit!.itemIds.map(nameOf) } })
      const out = await phrase(ai, slots, closet.map((g) => g.name)); setPhrases(out)
      setNote(`Reworded ${Object.keys(out).length} of ${slots.length}. The rest keep the built-in wording.`)
    } catch (e) { setNote(message(e)) }
  }
  return (
    <div className="grid gap-8">
      <header className="grid gap-3">
        <h1>{trip.name}</h1>
        <p className="text-soft">{isToday ? niceDate(trip.startDate, true) : `${niceDate(trip.startDate, true)} to ${niceDate(trip.endDate, true)}`}{plan && !isToday ? `. ${plan.packing.items.length} items, ${plan.packing.shoes} ${plan.packing.shoes === 1 ? 'pair' : 'pairs'} of shoes, ${Math.round(plan.packing.litres)} of ${plan.packing.capacity >= 500 ? 'unlimited' : plan.packing.capacity} litres.` : ''}</p>
        <div className="flex flex-wrap gap-3 noprint">
          {plan && !isToday && <a className="btn btn-main" href={`#/trip/${id}/pack`}>Packing list</a>}
          <a className="btn" href={isToday ? '#/today' : `#/trip/${id}/edit`}>{isToday ? 'Change plans' : 'Edit trip'}</a>
          <button className="btn" disabled={busy} onClick={() => void run(trip, true, saved)}>{until >= 0 && until <= 2 ? 'Re-check weather' : 'Update plan'}</button>
          {plan && <button className="btn" onClick={() => { void planHtml(trip, plan, byId, u).then((b) => download(b, `${trip.name.replace(/[^\w-]+/g, '-')}-plan.html`)) }}>Save for phone</button>}
          {plan && ai?.key && ai.consent && ai.phrase && <button className="btn" onClick={() => void reword()}>Reword with Gemini</button>}
        </div>
        {demo && <div className="note noprint grid gap-2"><p>This example uses a made-up closet{demo.live ? '' : ' and sample weather'}. It shows {demo.shows}.</p><p>See another: {DEMOS.filter((d) => d.id !== demo.id).map((d, i) => <span key={d.id}>{i > 0 && ', '}<button className="underline font-semibold" onClick={() => void openDemo(d)}>{d.title}</button></span>)}. Or <a className="underline" href="#/closet">add your own clothes</a>.</p></div>}
      </header>
      <div aria-live="polite" className="grid gap-3 empty:hidden">
        {busy && <p className="note">Planning the whole trip…</p>}
        {note && <p className="note">{note}</p>}
        {!busy && changed && <p className="note">{changed.length === 0 ? 'Nothing else changed.' : changed.length > 4 ? `Updated ${changed.length} outfits across ${new Set(changed.map((k) => k.slice(0, 10))).size} days.` : `Updated: ${changed.map((k) => `${weekday(k.slice(0, 10))} ${k.slice(11)}`).join(', ')}.`}</p>}
        {saved?.weatherNote && <p className="note note-warn">{saved.weatherNote}</p>}
      </div>
      {error && <Trouble message={error} trip={trip} units={u} retry={() => void run(trip, true)} plan={() => void run(trip)} />}
      {plan && plan.gaps.length > 0 && (
        <section className="note note-warn grid gap-2"><h2>{plan.status === 'impossible' ? 'Your closet does not cover this trip' : 'What your closet is missing'}</h2><ul className="grid gap-1.5 list-disc pl-5">{plan.gaps.map((g, i) => <li key={i}>{gapText(g, u)}</li>)}</ul></section>
      )}
      {plan && trip.endDate < localToday() && !demo && !isToday && <Feedback trip={trip} saved={saved} byId={byId} />}
      {plan && <>
        {dates.length > 1 && <div role="tablist" aria-label="Days" className="flex gap-2 overflow-x-auto noprint pb-1">{dates.map((d) => { const s = plan.slots.filter((x) => x.date === d); return <button key={d} role="tab" aria-selected={d === today} onClick={() => setDay(d)} className={`shrink-0 text-left px-4 py-2 rounded-md border ${d === today ? 'bg-ink text-paper border-ink' : 'border-line hover:border-ink'}`}><span className="block font-semibold">{niceDate(d)}</span><span className="block text-sm opacity-80">{s.length > 0 && tempRange(Math.min(...s.map((x) => x.need.coldC)), Math.max(...s.map((x) => x.need.warmC)), u)}</span></button> })}</div>}
        <div className="grid gap-12">{plan.slots.filter((s) => s.date === today).map((s) => <SlotCard key={s.key} s={s} trip={trip} byId={byId} closet={closet} units={u} busy={busy} phrase={phrases[s.key]} setSlot={(f) => setSlot(s.key, f)} banTrip={(gid) => void edit({ ...trip, bannedIds: [...trip.bannedIds, gid] })} />)}</div>
        {(trip.bannedIds.length > 0 || Object.values(trip.slotEdits).some((e) => e.pinned.length + e.banned.length > 0)) && <button className="btn justify-self-start noprint" onClick={() => void edit({ ...trip, bannedIds: [], slotEdits: {} })}>Undo all my changes</button>}
        <p className="text-sm text-soft">{demo && !demo.live ? 'Sample weather, not a forecast.' : <>Weather: <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>, CC BY 4.0, simplified. {climate && 'Days marked "estimate" use the last 10 years, not a forecast.'}</>}</p>
        {!demo && !isToday && <button className="btn-text justify-self-start noprint" onClick={() => { if (confirm(`Delete ${trip.name}? This cannot be undone.`)) void db.trips.delete(id).then(() => db.plans.delete(id)).then(() => go('')) }}>Delete this trip</button>}
      </>}
    </div>
  )
}

function SlotCard({ s, trip, byId, closet, units, busy, phrase: reworded, setSlot, banTrip }: { s: PlannedSlot; trip: Trip; byId: Map<string, Garment>; closet: Garment[]; units: 'C' | 'F'; busy: boolean; phrase: string | undefined; setSlot: (f: (e: SlotEdit) => SlotEdit) => void; banTrip: (id: string) => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const [swap, setSwap] = useState(false)
  const nameOf = (id: string): string => byId.get(id)?.name ?? 'Removed item'
  const e = explain(s, nameOf, units)
  const pinned = trip.slotEdits[s.key]?.pinned ?? []
  const items = (s.outfit?.itemIds ?? []).flatMap((id) => { const g = byId.get(id); return g ? [g] : [] }).sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot))
  const sel = items.find((g) => g.id === open)
  const est = s.need.source === 'climate' ? ' estimate' : s.need.source === 'manual' ? ' entered by you' : ''
  const act = (f: (x: SlotEdit) => SlotEdit): void => { setOpen(null); setSwap(false); setSlot(f) }
  return (
    <section className="grid gap-3" aria-labelledby={`h-${s.key}`}>
      <div className="flex flex-wrap items-baseline gap-x-4"><h2 id={`h-${s.key}`}>{PART[s.part]}: {s.label}</h2><p className="text-soft">{tempRange(s.need.coldC, s.need.warmC, units)}{est}{s.need.rainChance >= 0.15 ? `, ${Math.round(s.need.rainChance * 100)}% chance of rain` : ''}</p></div>
      {s.outfit ? <>
        <p className="max-w-prose">{reworded ?? e.headline}</p>
        <div className="board">{items.map((g) => <button key={g.id} className={`piece ${SMALL.has(g.slot) ? 'small' : ''}`} aria-expanded={open === g.id} onClick={() => { setOpen(open === g.id ? null : g.id); setSwap(false) }}><span className="pic block"><GarmentPic g={g} /></span><span className="block text-sm leading-tight mt-1">{g.name}{pinned.includes(g.id) && <b className="block">Kept</b>}</span></button>)}</div>
        {sel && <div className="note grid gap-3 noprint">
          <p><b>{sel.name}</b></p>
          <div className="flex flex-wrap gap-2">
            {pinned.includes(sel.id) ? <button className="btn" disabled={busy} onClick={() => act((x) => ({ ...x, pinned: x.pinned.filter((p) => p !== sel.id) }))}>Stop keeping it</button> : <button className="btn" disabled={busy} onClick={() => act((x) => ({ ...x, pinned: [...x.pinned, sel.id] }))}>Keep this</button>}
            <button className="btn" disabled={busy} onClick={() => setSwap(!swap)} aria-expanded={swap}>Swap it</button>
            <button className="btn" disabled={busy} onClick={() => act((x) => ({ pinned: x.pinned.filter((p) => p !== sel.id), banned: [...x.banned, sel.id] }))}>Not for this</button>
            <button className="btn" disabled={busy} onClick={() => { setOpen(null); banTrip(sel.id) }}>Leave it at home</button>
          </div>
          {swap && <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2 max-h-80 overflow-y-auto">{closet.filter((g) => g.id !== sel.id && g.status === 'available' && g.fit !== 'does-not-fit' && (SMALL.has(sel.slot) ? g.type === sel.type : g.slot === sel.slot)).map((g) => <button key={g.id} className="piece small" onClick={() => act((x) => ({ pinned: [...x.pinned.filter((p) => p !== sel.id), g.id], banned: [...x.banned.filter((b) => b !== g.id), sel.id] }))}><span className="pic block"><GarmentPic g={g} /></span><span className="block text-sm leading-tight">{g.name}</span></button>)}</div>}
        </div>}
        {s.backup && <p><b>{s.backup.reason === 'rain' ? 'If it rains:' : `If it drops to ${temp(s.backup.coldC, units)}:`}</b> add the {s.backup.addItemIds.map(nameOf).map(lower).join(' and ')}.</p>}
        <details className="max-w-prose"><summary className="cursor-pointer font-semibold min-h-10 py-2">Why this, and other options</summary>
          <ul className="list-disc pl-5 grid gap-1 mb-4">{e.details.map((d, i) => <li key={i}>{d}</li>)}</ul>
          {s.alternatives.map((a, i) => <div key={i} className="border-t border-line py-3 flex items-center gap-3 flex-wrap">
            <div className="flex">{a.itemIds.flatMap((id) => { const g = byId.get(id); return g && !SMALL.has(g.slot) ? [<span key={id} className="size-14"><GarmentPic g={g} /></span>] : [] })}</div>
            <p className="flex-1 min-w-40 text-sm">{a.itemIds.filter((x) => !SMALL.has(byId.get(x)?.slot ?? '')).map(nameOf).join(', ')}{a.newItemIds.length > 0 && <span className="block text-soft">Adds to your bag: {a.newItemIds.map(nameOf).join(', ')}</span>}</p>
            <button className="btn noprint" disabled={busy} onClick={() => act((x) => ({ pinned: a.itemIds.filter((n) => !SMALL.has(byId.get(n)?.slot ?? '')), banned: x.banned.filter((b) => !a.itemIds.includes(b)) }))}>Wear this</button>
          </div>)}
          <Scores s={s} />
        </details>
      </> : <p className="note">No outfit here. Nothing in your closet suits this safely, so the app is not guessing. See what is missing above.</p>}
    </section>
  )
}
function Scores({ s }: { s: PlannedSlot }) {
  const b = s.outfit!.breakdown
  const rows = [['Colours', b.colour], ['Patterns', b.pattern], ['Dress level', b.formality], ['Your preferences', b.preference], ['Comfort', b.comfort], ['Warmth', b.warmthFit], ['Occasion', b.occasion]] as const
  return <details className="border-t border-line"><summary className="cursor-pointer text-soft py-2">Score details</summary><table className="text-sm"><tbody>{rows.map(([n, v]) => <tr key={n}><th scope="row" className="text-left font-normal pr-6 py-0.5">{n}</th><td className="tabular-nums">{Math.round(v * 100)}</td></tr>)}<tr><th scope="row" className="text-left font-normal pr-6 py-0.5">Warmth total</th><td className="tabular-nums">{s.outfit!.warmth.toFixed(2)} (needs {s.need.minWarmth.toFixed(2)})</td></tr></tbody></table></details>
}
function Trouble({ message: text, trip, units, retry, plan }: { message: string; trip: Trip; units: 'C' | 'F'; retry: () => void; plan: () => void }) {
  const [low, setLow] = useState(''), [high, setHigh] = useState(''), [rain, setRain] = useState(false)
  const toC = (v: string): number => (units === 'F' ? ((Number(v) - 32) * 5) / 9 : Number(v))
  const ready = low !== '' && high !== '' && Number(low) <= Number(high)
  const use = async (): Promise<void> => {
    const days = tripDates(trip.startDate, trip.endDate).map((d) => dayFrom(d, { low: toC(low), high: toC(high), rain: rain ? 0.5 : 0.05, uv: null, wind: 10, source: 'manual', spread: 3 }))
    await db.weather.put({ key: `${trip.place.lat.toFixed(2)},${trip.place.lon.toFixed(2)}:${trip.startDate}:${trip.endDate}`, days, at: Date.now() }); plan()
  }
  return <section role="alert" className="note note-warn grid gap-4"><p>{text}</p><button className="btn justify-self-start" onClick={retry}>Try again</button><div className="grid gap-3"><b>Or enter the temperatures yourself</b><div className="flex flex-wrap gap-3 items-center"><label>Low °{units} <input inputMode="numeric" type="number" className="field !w-24" value={low} onChange={(e) => setLow(e.target.value)} /></label><label>High °{units} <input inputMode="numeric" type="number" className="field !w-24" value={high} onChange={(e) => setHigh(e.target.value)} /></label><label className="inline-flex gap-2 items-center"><input type="checkbox" className="size-5" checked={rain} onChange={(e) => setRain(e.target.checked)} /> Rain is likely</label><button className="btn btn-main" disabled={!ready} onClick={() => void use()}>Use these</button></div></div></section>
}
export const typeLabel = (g: Garment): string => typeOf(g.type).label
