import type { PackItem } from '../engine/types.ts'
import type { Garment, Trip } from '../model/schema.ts'
import { typeOf } from '../data/taxonomy.ts'
import { gapText, weekday } from '../engine/explain.ts'
import { db, type SavedPlan } from '../services/db.ts'
import { useState } from 'react'
import { GarmentPic } from './bits.tsx'
import { usePlan } from './usePlan.ts'

const GROUPS: readonly (readonly [string, readonly string[]])[] = [['Tops', ['base', 'full']], ['Layers', ['mid', 'outer']], ['Bottoms', ['bottom']], ['Shoes', ['footwear']], ['Accessories and jewellery', ['accessory', 'jewellery', 'drape']], ['Basics', ['under', 'basic']]]

export function Packing({ id }: { id: string }) {
  const { trip, saved, byId, closet, busy, error, edit } = usePlan(id)
  const [adding, setAdding] = useState(false)
  if (!trip || !saved) return error ? <div className="grid gap-4 justify-items-start"><p className="note note-warn">{error}</p><a className="btn" href={`#/trip/${id}`}>Back to the plan</a></div> : <p>Loading…</p>
  const p = saved.plan.packing
  const total = p.items.length + p.reminders.length
  const toggle = (key: string): void => { void db.plans.update(id, { checked: saved.checked.includes(key) ? saved.checked.filter((c) => c !== key) : [...saved.checked, key] }) }
  const daysUsed = (i: PackItem): number => new Set(i.slotKeys.map((k) => k.slice(0, 10))).size
  const note = (i: PackItem, g: Garment): string => [i.count > 1 ? `take ${i.count}` : '', i.wearOnTravel ? 'wear on travel day' : '', i.justInCase ? 'just in case' : '', i.locked && i.uses === 0 ? 'you asked to bring it' : '', daysUsed(i) === 1 && !i.wearOnTravel && g.slot !== 'basic' ? `used one day, ${weekday(i.slotKeys[0]?.slice(0, 10) ?? trip.startDate)}` : daysUsed(i) > 1 ? `used on ${daysUsed(i)} days` : ''].filter(Boolean).join(', ')
  return (
    <div className="grid gap-8 max-w-3xl">
      <header className="grid gap-3"><h1>Packing for {trip.name}</h1><p className="text-soft">{saved.checked.length} of {total} packed. About {Math.round(p.litres)}{p.capacity < 500 ? ` of ${p.capacity}` : ''} litres, not counting what you wear to travel.</p>
        <div className="flex flex-wrap gap-3 noprint"><a className="btn" href={`#/trip/${id}`}>Back to outfits</a><button className="btn" onClick={() => print()}>Print</button><button className="btn" onClick={() => setAdding(!adding)} aria-expanded={adding}>Must bring something?</button></div></header>
      {saved.plan.gaps.some((g) => g.constraint === 'locked-bag') && <p className="note note-warn">{gapText(saved.plan.gaps.find((g) => g.constraint === 'locked-bag')!, 'F')}</p>}
      {adding && <div className="note noprint grid gap-3"><p>Pick anything that has to come. The plan will be rebuilt around it.</p><div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2 max-h-96 overflow-y-auto">{closet.filter((g) => g.status === 'available' && g.slot !== 'basic').map((g) => <button key={g.id} className="piece small" disabled={busy} aria-pressed={trip.lockedIds.includes(g.id)} onClick={() => void edit({ ...trip, bannedIds: trip.bannedIds.filter((b) => b !== g.id), lockedIds: trip.lockedIds.includes(g.id) ? trip.lockedIds.filter((l) => l !== g.id) : [...trip.lockedIds, g.id] })}><span className="pic block"><GarmentPic g={g} /></span><span className="block text-sm leading-tight">{g.name}{trip.lockedIds.includes(g.id) && <b className="block">Must bring</b>}</span></button>)}</div></div>}
      {GROUPS.map(([title, slots]) => {
        const list = p.items.filter((i) => slots.includes(byId.get(i.id)?.slot ?? ''))
        const extra = title === 'Basics' ? p.reminders : []
        if (list.length + extra.length === 0) return null
        return <section key={title}><h2 className="mb-1">{title}</h2><ul className="divide-y divide-line border-y border-line">
          {list.map((i) => { const g = byId.get(i.id)!; return <li key={i.id}><label className="flex items-center gap-4 py-2 cursor-pointer"><input type="checkbox" className="size-6" checked={saved.checked.includes(i.id)} onChange={() => toggle(i.id)} /><span className="size-14 shrink-0"><GarmentPic g={g} /></span><span><span className={`block font-semibold ${saved.checked.includes(i.id) ? 'line-through opacity-60' : ''}`}>{g.name}</span><span className="block text-sm text-soft">{note(i, g) || typeOf(g.type).label}</span></span></label></li> })}
          {extra.map((r) => <li key={r.label}><label className="flex items-center gap-4 py-3 cursor-pointer"><input type="checkbox" className="size-6" checked={saved.checked.includes(`r:${r.label}`)} onChange={() => toggle(`r:${r.label}`)} /><span><b>{r.label}: {r.count}</b><span className="block text-sm text-soft">Reminder, not in your closet</span></span></label></li>)}
        </ul></section>
      })}
    </div>
  )
}

export function Feedback({ trip, saved, byId }: { trip: Trip; saved: SavedPlan; byId: Map<string, Garment> }) {
  const [unworn, setUnworn] = useState<string[]>([])
  if (saved.feedback) return <p className="note">Thanks. Your feedback is saved and will shape the next plan.</p>
  const items = saved.plan.packing.items.filter((i) => byId.has(i.id) && byId.get(i.id)!.slot !== 'basic')
  const save = async (): Promise<void> => {
    const feedback: SavedPlan['feedback'] = Object.fromEntries(items.map((i) => [i.id, unworn.includes(i.id) ? 'unworn' : 'worn'] as const))
    const at = new Date().toISOString(), edited = Object.values(trip.slotEdits).filter((e) => e.pinned.length + e.banned.length > 0).length
    await db.transaction('rw', db.garments, db.plans, db.events, async () => {
      for (const i of items) await db.garments.where('id').equals(i.id).modify((g) => { g.affinity = Math.max(-1, Math.min(1, g.affinity + (unworn.includes(i.id) ? -0.25 : 0.1))) })
      await db.plans.update(trip.id, { feedback })
      await db.events.bulkAdd([{ at, kind: 'accepted', count: Math.max(0, saved.plan.slots.length - edited) }, { at, kind: 'worn', count: items.length - unworn.length }, { at, kind: 'unworn', count: unworn.length }])
    })
  }
  return <section className="note grid gap-3"><h2>What did you not wear?</h2><p>Tap anything that stayed in the bag. Future plans will suggest it a little less.</p><div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">{items.map((i) => { const on = unworn.includes(i.id); return <button key={i.id} className="piece small" aria-pressed={on} onClick={() => setUnworn(on ? unworn.filter((x) => x !== i.id) : [...unworn, i.id])}><span className={`pic block ${on ? 'opacity-30' : ''}`}><GarmentPic g={byId.get(i.id)!} /></span><span className="block text-sm leading-tight">{byId.get(i.id)!.name}{on && <b className="block">Not worn</b>}</span></button> })}</div><button className="btn btn-main justify-self-start" onClick={() => void save()}>{unworn.length === 0 ? 'I wore everything' : 'Save'}</button></section>
}
