import { useEffect, useState } from 'react'
import { CHECK_IDEAS, CHECK_OCCASIONS, CHECK_WEATHER } from '../data/check.ts'
import { demoCloset, DEMOS } from '../data/demo.ts'
import { occasionOf } from '../data/occasions.ts'
import type { CheckCell, ClosetCheck } from '../engine/check.ts'
import { tempRange } from '../engine/explain.ts'
import { DEFAULT_PROFILE, type Garment } from '../model/schema.ts'
import { getCloset, getProfile } from '../services/db.ts'
import { runCheck } from '../services/planner.ts'
import { GarmentPic } from './bits.tsx'
import { message, useLive } from './hooks.ts'

const WORD = { ready: 'Ready', close: 'Close', missing: 'Gap' } as const
export function Check({ demo }: { demo: boolean }) {
  const [closet, setCloset] = useState<Garment[] | null>(null), [result, setResult] = useState<ClosetCheck | null>(null), [error, setError] = useState('')
  const [open, setOpen] = useState<CheckCell | null>(null)
  const units = (useLive(getProfile) ?? DEFAULT_PROFILE).units
  useEffect(() => {
    let live = true
    setResult(null); setOpen(null)
    void (async () => {
      try { const c = demo ? demoCloset(DEMOS[0]!) : await getCloset(); if (!live) return; setCloset(c); if (c.length === 0) return; const r = await runCheck(c); if (live) setResult(r) } catch (e) { if (live) setError(message(e)) }
    })()
    return () => { live = false }
  }, [demo])
  const ready = result?.cells.filter((c) => c.status === 'ready').length ?? 0
  const at = (o: string, w: string): CheckCell => result!.cells.find((c) => c.occasion === o && c.weather === w)!
  return (
    <div className="grid gap-8">
      <header className="grid gap-2"><h1>What your closet covers</h1><p className="text-soft max-w-prose">{demo ? 'This is the made-up example closet. ' : ''}Each square is one kind of plan in one kind of weather, checked with the same rules as your trips.</p></header>
      {error && <p role="alert" className="note note-warn">{error}</p>}
      {closet?.length === 0 && <p className="note">Your closet is empty. <a className="underline" href="#/closet">Add some clothes</a>, or <a className="underline" href="#/check/demo">try the example closet</a>.</p>}
      {!result && !error && closet?.length !== 0 && <p className="note" role="status">Checking {CHECK_OCCASIONS.length * CHECK_WEATHER.length} situations…</p>}
      {result && closet && <>
        <p className="text-lg"><b>{ready} of {result.cells.length}</b> situations are fully covered.</p>
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] border-separate border-spacing-1"><thead><tr><th scope="col" className="text-left font-normal text-soft">Plan</th>{CHECK_WEATHER.map((w) => <th key={w.id} scope="col" className="text-left font-semibold px-2">{w.label}<span className="block text-sm font-normal text-soft">{tempRange(w.low, w.high, units)}</span></th>)}</tr></thead>
          <tbody>{CHECK_OCCASIONS.map((o) => <tr key={o}><th scope="row" className="text-left font-semibold pr-3">{occasionOf(o).label}</th>{CHECK_WEATHER.map((w) => { const c = at(o, w.id); return <td key={w.id}><button aria-pressed={open === c} onClick={() => setOpen(open === c ? null : c)} className={`w-full text-left px-3 py-2.5 rounded-md border ${open === c ? 'border-ink' : 'border-transparent'} ${c.status === 'ready' ? 'bg-ground' : 'note-warn font-semibold'}`}>{WORD[c.status]}</button></td> })}</tr>)}</tbody></table></div>
        <p className="text-sm text-soft">Ready means an outfit passes every rule. Close means the best one misses slightly. Gap means nothing works. Choose a square to see why.</p>
        {open && <section className="note grid gap-3" aria-live="polite"><h2>{occasionOf(open.occasion).label}, {CHECK_WEATHER.find((w) => w.id === open.weather)!.label.toLowerCase()}</h2>
          {open.itemIds.length > 0 && <div className="board">{open.itemIds.flatMap((id) => { const g = closet.find((x) => x.id === id); return g ? [<div key={id} className="piece small"><span className="pic block"><GarmentPic g={g} /></span><span className="block text-sm leading-tight mt-1">{g.name}</span></div>] : [] })}</div>}
          {open.fix && <p>What would help: {open.fix}.</p>}</section>}
        {result.ideas.length > 0 && <section className="grid gap-3"><h2>What would help most</h2><p className="text-soft max-w-prose">Each piece was tested on its own, out of {CHECK_IDEAS.length} common ones. Borrowing counts. You may not need any of them.</p><ol className="divide-y divide-line border-y border-line max-w-xl">{result.ideas.map((i) => <li key={i.name} className="flex justify-between gap-4 py-2.5"><b>{i.name}</b><span className="text-soft">covers {i.covers} more {i.covers === 1 ? 'situation' : 'situations'}</span></li>)}</ol></section>}
      </>}
    </div>
  )
}
