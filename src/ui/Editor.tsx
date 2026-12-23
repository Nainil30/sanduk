import { useRef, useState, type PointerEvent } from 'react'
import { TAXONOMY, TYPE_GROUPS } from '../data/taxonomy.ts'
import { editGarment, namedColour } from '../model/garment.ts'
import { MATERIALS, PATTERNS, type Garment } from '../model/schema.ts'
import { cropSaved, keepBackground, removeGarment } from '../services/capture.ts'
import { db } from '../services/db.ts'
import { Chips, COLOUR_NAMES, Field, GarmentPic, Swatch } from './bits.tsx'
import { go, message, usePhoto } from './hooks.ts'

const nice = (s: string): string => s[0]!.toUpperCase() + s.slice(1)
export const TypeSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <select aria-label="Type" className="field" value={value} onChange={(e) => onChange(e.target.value)}>{value === '' && <option value="">Pick a type</option>}{TYPE_GROUPS.map((g) => <optgroup key={g} label={g}>{TAXONOMY.filter((t) => t.group === g).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</optgroup>)}</select>

export function Editor({ g, done, doneLabel = 'Done', confirmType = false }: { g: Garment; done: () => void; doneLabel?: string; confirmType?: boolean }) {
  const [crop, setCrop] = useState<'replace' | 'new' | null>(null), [note, setNote] = useState('')
  const unsure = (g.tags.type?.confidence ?? 0) < 0.6
  const [picked, setPicked] = useState(!confirmType || !unsure)
  const edit = (p: Partial<Garment>): void => { void db.transaction('rw', db.garments, async () => { const now = await db.garments.get(g.id); if (now) await db.garments.put(editGarment(now, p)) }) }
  const setColour = (i: number, name: string): void => { const cs = [...g.colours]; if (name === '') cs.splice(i, 1); else cs[i] = { ...namedColour(name), share: cs[i]?.share ?? 0.2 }; if (cs.length > 0) edit({ colours: cs }) }
  return (
    <div className="grid md:grid-cols-[280px_1fr] gap-8 items-start">
      <div className="grid gap-3"><div className="bg-ground rounded-xl p-4 h-72"><GarmentPic g={g} /></div>
        {g.photoId && <div className="flex flex-wrap gap-x-5"><button className="btn-text" onClick={() => setCrop('replace')}>Crop</button><button className="btn-text" onClick={() => setCrop('new')}>Split off another item</button><button className="btn-text" onClick={() => void keepBackground(g)}>Keep background</button></div>}
        {note && <p role="status" className="note">{note}</p>}</div>
      <div className="grid gap-5">
        {crop && g.photoId ? <Cropper g={g} asNew={crop === 'new'} close={() => setCrop(null)} say={setNote} /> : <>
        <div className={unsure ? 'note note-warn' : ''}><Field label={unsure ? 'What is it?' : 'Type'}><TypeSelect value={picked || !unsure ? g.type : ''} onChange={(type) => { setPicked(true); edit({ type }) }} /></Field></div>
        <Field label="Name"><input className="field" key={g.name} defaultValue={g.name} maxLength={100} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== g.name) edit({ name: v }) }} /></Field>
        <div><span className="lbl">Colours</span><div className="grid sm:grid-cols-3 gap-2">{[...g.colours, ...(g.colours.length < 3 ? [null] : [])].map((c, i) => <div key={i}><select aria-label={`Colour ${i + 1}`} className="field" value={c?.name ?? ''} onChange={(e) => setColour(i, e.target.value)}><option value="">{c ? 'Remove' : 'Add a colour'}</option>{COLOUR_NAMES.map((n) => <option key={n} value={n}>{nice(n)}</option>)}</select>{c && <span className="text-sm text-soft"><Swatch hex={c.hex} name={c.name} /></span>}</div>)}</div></div>
        <div><span className="lbl">How does it fit you?</span><Chips label="Fit" value={g.fit} onChange={(fit) => edit({ fit })} options={[['great', 'Fits well'], ['loose', 'A bit loose'], ['tight', 'A bit tight'], ['does-not-fit', 'Does not fit'], ['unknown', 'Not sure']]} /></div>
        <div><span className="lbl">How dressy is it?</span><Chips label="Dress level" value={String(Math.round(g.formality))} onChange={(v) => edit({ formality: Number(v) })} options={[['0', 'Gym'], ['1', 'Lounge'], ['2', 'Casual'], ['3', 'Smart casual'], ['4', 'Formal'], ['5', 'Ceremonial']]} /></div>
        <div className="flex flex-wrap gap-3 items-center"><button className="chip" aria-pressed={g.favourite} onClick={() => edit({ favourite: !g.favourite })}>Favourite</button><Chips label="Status" value={g.status} onChange={(status) => edit({ status })} options={[['available', 'Available'], ['laundry', 'In laundry'], ['lent', 'Lent out'], ['retired', 'Retired']]} /></div>
        <details><summary className="cursor-pointer font-semibold min-h-10 py-2">More details</summary><div className="grid sm:grid-cols-2 gap-4 pt-2">
          <Field label="Pattern"><select className="field" value={g.pattern} onChange={(e) => edit({ pattern: e.target.value as Garment['pattern'] })}>{PATTERNS.map((p) => <option key={p} value={p}>{nice(p)}</option>)}</select></Field>
          <Field label="Fabric"><select className="field" value={g.material} onChange={(e) => edit({ material: e.target.value as Garment['material'] })}>{MATERIALS.map((p) => <option key={p} value={p}>{nice(p)}</option>)}</select></Field>
          <Field label="Warmth" hint="T-shirt 0.1, sweater 0.3, winter coat 0.65"><input className="field" type="number" min={0} max={2} step={0.05} value={g.warmth} onChange={(e) => edit({ warmth: Math.min(2, Math.max(0, Number(e.target.value))) })} /></Field>
          <Field label="Rain protection"><select className="field" value={Math.round(g.waterResistance)} onChange={(e) => edit({ waterResistance: Number(e.target.value) })}><option value={0}>None</option><option value={1}>Light drizzle</option><option value={2}>Rain</option><option value={3}>Fully waterproof</option></select></Field>
          <Field label="How many you own"><input className="field" type="number" min={1} max={50} value={g.quantity} onChange={(e) => edit({ quantity: Math.min(50, Math.max(1, Math.round(Number(e.target.value)))) })} /></Field>
          <Field label="Days worn before washing"><input className="field" type="number" min={1} max={50} value={g.wearsBeforeWash} onChange={(e) => edit({ wearsBeforeWash: Math.min(50, Math.max(1, Math.round(Number(e.target.value)))) })} /></Field>
          <div className="sm:col-span-2"><span className="lbl">Good for</span><Chips label="Good for" value={g.activities} onChange={(a) => edit({ activities: g.activities.includes(a) ? g.activities.filter((x) => x !== a) : [...g.activities, a] })} options={[['walking', 'Lots of walking'], ['hiking', 'Hiking'], ['beach', 'Beach'], ['gym', 'Gym'], ['dancing', 'Dancing'], ['snow', 'Snow']]} /></div>
          <div className="sm:col-span-2"><Field label="Fit notes"><input className="field" key={g.fitNote} defaultValue={g.fitNote} maxLength={300} placeholder="Sleeves are short, needs a belt" onBlur={(e) => { if (e.target.value !== g.fitNote) edit({ fitNote: e.target.value }) }} /></Field></div>
        </div></details>
        <div className="flex flex-wrap gap-3 pt-2"><button className="btn btn-main" disabled={!picked} onClick={() => { if (confirmType || unsure) edit({ type: g.type }); done() }}>{doneLabel}</button><button className="btn" onClick={() => { if (confirm(`Delete ${g.name}? This cannot be undone.`)) void removeGarment(g).then(() => (confirmType ? done() : go('closet'))) }}>Delete</button></div>
        </>}
      </div>
    </div>
  )
}

function Cropper({ g, asNew, close, say }: { g: Garment; asNew: boolean; close: () => void; say: (s: string) => void }) {
  const url = usePhoto(g.photoId, 'crop'), box = useRef<HTMLDivElement>(null)
  const [r, setR] = useState({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 }), [busy, setBusy] = useState(false)
  const start = useRef<{ x: number; y: number } | null>(null)
  const at = (e: PointerEvent): { x: number; y: number } => { const b = box.current!.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y: Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)) } }
  const save = async (): Promise<void> => { setBusy(true); try { await cropSaved(g, r, asNew); say(asNew ? 'Added as a separate item. It needs a type.' : 'Cropped.'); close() } catch (e) { say(message(e)) } finally { setBusy(false) } }
  const side = (label: string, value: number, set: (n: number) => void) => <label className="text-sm">{label}<input type="range" min={0} max={100} value={Math.round(value * 100)} className="w-full" onChange={(e) => set(Number(e.target.value) / 100)} /></label>
  return <div className="grid gap-4"><p>Drag a box around {asNew ? 'the other item' : 'the item'}.</p>
    <div ref={box} className="relative select-none touch-none cursor-crosshair justify-self-start" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start.current = at(e) }} onPointerMove={(e) => { const s = start.current; if (!s) return; const p = at(e); setR({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) }) }} onPointerUp={() => { start.current = null }}>{url && <img src={url} alt="Full photo" draggable={false} className="max-h-96 block" />}<div className="absolute border-2 border-white outline-2 outline-black pointer-events-none" style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }} /></div>
    <div className="grid grid-cols-2 gap-3">{side('Left', r.x, (x) => setR({ ...r, x: Math.min(x, 0.95), w: Math.min(r.w, 1 - Math.min(x, 0.95)) }))}{side('Top', r.y, (y) => setR({ ...r, y: Math.min(y, 0.95), h: Math.min(r.h, 1 - Math.min(y, 0.95)) }))}{side('Width', r.w, (w) => setR({ ...r, w: Math.min(w, 1 - r.x) }))}{side('Height', r.h, (h) => setR({ ...r, h: Math.min(h, 1 - r.y) }))}</div>
    <div className="flex gap-3"><button className="btn btn-main" disabled={busy || r.w < 0.05 || r.h < 0.05} onClick={() => void save()}>{busy ? 'Saving…' : asNew ? 'Add as new item' : 'Save crop'}</button><button className="btn" onClick={close}>Cancel</button></div></div>
}
