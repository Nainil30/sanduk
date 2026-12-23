import { useMemo, useState } from 'react'
import { TYPE_GROUPS, typeOf } from '../data/taxonomy.ts'
import { STATUSES, type Garment } from '../model/schema.ts'
import { parseTyped, typedToGarment, type TypedItem } from '../model/typed.ts'
import { applyMachineTags } from '../model/garment.ts'
import { addPhoto, stampedCopies } from '../services/capture.ts'
import { download } from '../services/backup.ts'
import { db, getAi, getCloset, newId } from '../services/db.ts'
import { BATCH, tagGarments } from '../services/gemini.ts'
import { applyLabel, CHAT_BATCH, chatPrompt, matchLabels, parseLabels, refName, type LabelMatch } from '../services/labels.ts'
import { needsType } from '../services/planner.ts'
import { Chips, GarmentPic, Swatch } from './bits.tsx'
import { Editor, TypeSelect } from './Editor.tsx'
import { FolderNote } from './FolderNote.tsx'
import { go, message, useLive } from './hooks.ts'

export function Closet({ view }: { view: string }) {
  const closet = useLive(getCloset)
  if (!closet) return <p>Loading…</p>
  if (view === 'type') return <TypeIn />
  if (view === 'photos') return <Photos closet={closet} />
  if (view === 'label') return <LabelInChat closet={closet} />
  if (view === 'review') return <Review closet={closet} />
  const one = view ? closet.find((g) => g.id === view) : undefined
  if (one) return <div className="max-w-3xl grid gap-6"><h1>{one.name}</h1><Editor key={one.id} g={one} done={() => go('closet')} /></div>
  return <Grid closet={closet} />
}

function Grid({ closet }: { closet: Garment[] }) {
  const [group, setGroup] = useState('All'), [find, setFind] = useState(''), [status, setStatus] = useState('any')
  const drawn = closet.filter((g) => !g.photoId && g.slot !== 'basic')
  const todo = closet.filter(needsType).length
  const shown = closet.filter((g) => (group === 'All' || typeOf(g.type).group === group) && (status === 'any' || g.status === status) && g.name.toLowerCase().includes(find.toLowerCase())).sort((a, b) => TYPE_GROUPS.indexOf(typeOf(a.type).group) - TYPE_GROUPS.indexOf(typeOf(b.type).group) || (a.name < b.name ? -1 : 1))
  const groups = TYPE_GROUPS.filter((x) => closet.some((g) => typeOf(g.type).group === x))
  const basics = async (): Promise<void> => {
    const now = new Date().toISOString()
    await db.garments.bulkAdd(['8 grey underwear', '8 grey socks', 'grey sleepwear'].flatMap((l) => { const g = typedToGarment(parseTyped(l)[0]!, newId(), now); return g && !closet.some((c) => c.type === g.type) ? [g] : [] }))
  }
  return (
    <div className="grid gap-7">
      <header className="grid gap-3"><h1>Closet</h1><p className="text-soft">{closet.length === 0 ? 'Nothing here yet. Start with the 15 to 20 things you might take on your next trip.' : `${closet.length} ${closet.length === 1 ? "item" : "items"}`}</p>
        <div className="flex flex-wrap gap-3"><a className="btn btn-main" href="#/closet/photos">Add photos</a><a className="btn" href="#/closet/type">Type a list</a>{!closet.some((g) => g.slot === 'basic') && <button className="btn" onClick={() => void basics()}>Add socks and underwear</button>}{closet.length > 0 && <a className="btn" href="#/check">Check what it covers</a>}{closet.some((g) => g.photoId) && <a className="btn" href="#/closet/label">Label with Gemini</a>}</div></header>
      <FolderNote />
      {drawn.length > 0 && drawn.length < closet.length && closet.some((g) => g.photoId) && <details className="note"><summary className="cursor-pointer">{drawn.length} items have no photo</summary><p className="py-2">If you have now photographed these, remove the old text versions so nothing appears twice. Their fit marks go too.</p><button className="btn" onClick={() => { if (confirm(`Remove all ${drawn.length} items without a photo? This cannot be undone. Save a backup first if you are unsure.`)) void db.garments.bulkDelete(drawn.map((g) => g.id)) }}>Remove {drawn.length} items without photos</button></details>}
      {todo > 0 && <p className="note note-warn">{todo} {todo === 1 ? 'photo needs' : 'photos need'} a type before {todo === 1 ? 'it' : 'they'} can be used in a plan. <a className="underline font-semibold" href="#/closet/label">Label with Gemini</a> or <a className="underline font-semibold" href="#/closet/review">do it by hand</a></p>}
      {closet.length > 0 && <>
        <div className="grid gap-3"><Chips label="Type" value={group} onChange={setGroup} options={['All', ...groups].map((x) => [x, x] as const)} /><div className="flex flex-wrap gap-3"><input className="field !w-56" type="search" aria-label="Search closet" placeholder="Search" value={find} onChange={(e) => setFind(e.target.value)} /><select className="field !w-44" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="any">Any status</option>{STATUSES.map((s) => <option key={s} value={s}>{{ available: 'Available', laundry: 'In laundry', lent: 'Lent out', retired: 'Retired' }[s]}</option>)}</select></div></div>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-3">{shown.map((g) => <li key={g.id}><a href={`#/closet/${g.id}`} className="block rounded-xl bg-ground p-3 h-full hover:outline-2 outline-accent"><span className={`block h-32 ${g.status === 'available' ? '' : 'opacity-40'}`}><GarmentPic g={g} /></span><span className="block font-semibold leading-tight mt-2 break-words">{g.name}</span><span className="block text-sm text-soft">{needsType(g) ? 'Needs a type' : typeOf(g.type).label}{!needsType(g) && (g.tags.type?.confidence ?? 1) < 0.6 ? ', check this' : ''}{g.quantity > 1 ? `, ${g.quantity}` : ''}{g.status !== 'available' ? `, ${{ laundry: 'in laundry', lent: 'lent out', retired: 'retired' }[g.status]}` : ''}</span></a></li>)}</ul>
        {shown.length === 0 && <p>No items match.</p>}
      </>}
    </div>
  )
}

function TypeIn() {
  const [text, setText] = useState(''), [items, setItems] = useState<TypedItem[] | null>(null)
  const save = async (): Promise<void> => { const now = new Date().toISOString(); await db.garments.bulkAdd((items ?? []).flatMap((i) => { const g = typedToGarment(i, newId(), now); return g ? [g] : [] })); go('closet') }
  const good = (items ?? []).filter((i) => i.type).length
  return (
    <div className="max-w-2xl grid gap-6"><header className="grid gap-2"><h1>Type a list</h1><p className="text-soft">Separate items with commas or new lines. You can add photos to them later.</p></header>
      <textarea className="field" aria-label="Your clothes" rows={7} value={text} onChange={(e) => { setText(e.target.value); setItems(null) }} placeholder={'navy chinos, white sneakers, olive sweater\n3 white tees\nmaroon silk kurta'} />
      <button className="btn btn-main justify-self-start" disabled={!text.trim()} onClick={() => setItems(parseTyped(text))}>Read my list</button>
      {items && <><ul className="divide-y divide-line border-y border-line">{items.map((it, i) => { const g = typedToGarment(it, String(i), ''); return <li key={i} className="flex flex-wrap items-center gap-3 py-2"><span className="size-14">{g && <GarmentPic g={g} />}</span><span className="flex-1 min-w-36"><b className="block">{it.text}</b><span className="text-sm text-soft">{it.type ? (g?.colours ?? []).map((c) => c.name).join(', ') + (it.quantity > 1 ? `, ${it.quantity} of these` : '') : 'Not recognised. Pick a type.'}</span>{it.unsure && <span className="block text-sm text-warn font-semibold">Not certain. Compare it with your photo.</span>}</span><div className="w-52"><TypeSelect value={it.type ?? ''} onChange={(type) => setItems(items.map((x, n) => (n === i ? { ...x, type } : x)))} /></div><button className="btn-text" onClick={() => setItems(items.filter((_, n) => n !== i))}>Remove</button></li> })}</ul><button className="btn btn-main justify-self-start" disabled={good === 0} onClick={() => void save()}>Add {good} {good === 1 ? 'item' : 'items'}</button></>}
    </div>
  )
}

function Photos({ closet }: { closet: Garment[] }) {
  const [log, setLog] = useState<{ name: string; id: string | null; text: string }[]>([])
  const [left, setLeft] = useState(0), [note, setNote] = useState('')
  const ai = useLive(getAi)
  const add = async (files: File[]): Promise<void> => {
    setLeft(files.length)
    for (const f of files) {
      let row: (typeof log)[number]
      try { const a = await addPhoto(f); row = { name: f.name, id: a.garment.id, text: a.warnings.length ? `Added, but it ${a.warnings.join(' and ')}` : 'Added' } } catch (e) { row = { name: f.name, id: null, text: message(e) } }
      setLog((l) => [row, ...l]); setLeft((n) => n - 1)
    }
  }
  const waiting = closet.filter((g) => g.photoId && needsType(g))
  const tag = async (): Promise<void> => {
    if (!ai) return
    let done = 0
    try {
      for (let i = 0; i < waiting.length; i += BATCH) {
        const batch = waiting.slice(i, i + BATCH)
        setNote(`Labelling ${i + 1} to ${i + batch.length} of ${waiting.length}…`)
        const crops = await Promise.all(batch.map(async (g) => (await db.photos.get(g.photoId!))!.crop))
        for (const r of await tagGarments(ai, crops, setNote)) { const g = await db.garments.get(batch[r.index]!.id); if (g) { await db.garments.put(applyMachineTags(g, r.tags, 'llm', Math.max(0.31, r.confidence))); done++ } }
      }
      setNote(`Labelled ${done} of ${waiting.length}.`)
    } catch (e) { setNote(`${message(e)} Labelled ${done} so far.`) }
  }
  return (
    <div className="max-w-3xl grid gap-7"><header className="grid gap-2"><h1>Add photos</h1><p className="text-soft">One item per photo works best. Choose as many as you like. They stay on this laptop, and location data is removed. <a className="underline" href="#/guide">How to take them</a></p></header>
      <label className="note block text-center py-12 border-2 border-dashed border-line cursor-pointer hover:border-accent focus-within:outline-2 outline-accent" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void add([...e.dataTransfer.files]) }}><b className="text-lg">Choose photos or drop them here</b><input type="file" accept="image/*,.heic,.heif" multiple className="sr-only" disabled={left > 0} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void add(f) }} /></label>
      <div aria-live="polite">{left > 0 && <p className="note">Cutting out backgrounds. {left} to go.</p>}</div>
      {waiting.length > 0 && left === 0 && <section className="grid gap-3"><h2>Next: say what they are</h2><p>{waiting.length} {waiting.length === 1 ? 'photo needs' : 'photos need'} a type.</p><div className="flex flex-wrap gap-3"><a className="btn btn-main" href="#/closet/label">Label with the Gemini app</a>{ai?.key && ai.consent && <button className="btn" onClick={() => void tag()}>Send {waiting.length} to Gemini with my key</button>}<a className="btn" href="#/closet/review">Do it by hand</a></div>{note && <p role="status" className="note">{note}</p>}</section>}
      {log.length > 0 && <ul className="divide-y divide-line border-y border-line">{log.map((l, i) => { const g = l.id ? closet.find((x) => x.id === l.id) : undefined; return <li key={i} className="flex items-center gap-4 py-2"><span className="size-16 shrink-0">{g && <GarmentPic g={g} />}</span><span className="flex-1 min-w-0"><b className="block truncate">{l.name}</b><span className={`text-sm ${l.id ? 'text-soft' : 'text-warn font-semibold'}`}>{l.text}</span></span>{g && <a className="btn" href={`#/closet/${g.id}`}>Edit</a>}</li> })}</ul>}
    </div>
  )
}

function LabelInChat({ closet }: { closet: Garment[] }) {
  const withPhoto = closet.filter((g) => g.photoId).sort((a, b) => (a.ref ?? 0) - (b.ref ?? 0)), waiting = withPhoto.filter(needsType)
  const [text, setText] = useState(''), [skip, setSkip] = useState<string[]>([]), [note, setNote] = useState(''), [all, setAll] = useState(false)
  const target = all || waiting.length === 0 ? withPhoto : waiting
  const result = useMemo(() => { if (!text.trim()) return null; const p = parseLabels(text); return { ...p, ...matchLabels(p.labels, closet) } }, [text, closet])
  const use = (result?.matches ?? []).filter((m) => !skip.includes(m.garment.id))
  const save = async (list: LabelMatch[]): Promise<void> => { await db.garments.bulkPut(list.map(applyLabel)); setText(''); setSkip([]); setNote(`Saved ${list.length} ${list.length === 1 ? 'label' : 'labels'}. Anything you had edited yourself was kept.`) }
  if (withPhoto.length === 0) return <div className="grid gap-4 justify-items-start"><h1>Label with Gemini</h1><p>Add your photos first, so the labels have something to attach to.</p><a className="btn btn-main" href="#/closet/photos">Add photos</a></div>
  return (
    <div className="max-w-3xl grid gap-9"><header className="grid gap-2"><h1>Label with Gemini</h1><p className="text-soft max-w-prose">Use the Gemini app you already have. No key is needed, and the labels are saved here for good.</p></header>
      <section className="grid gap-3"><h2>1. Get numbered copies</h2><p className="max-w-prose">Gemini may not see filenames, so each copy has its number printed on it. They come in folders of {CHAT_BATCH}, with location data removed.</p>{waiting.length > 0 && waiting.length < withPhoto.length && <label className="inline-flex items-center gap-2 min-h-10"><input type="checkbox" className="size-5" checked={all} onChange={(e) => setAll(e.target.checked)} /> Include photos that already have labels</label>}<button className="btn btn-main justify-self-start" onClick={() => { setNote('Making copies…'); stampedCopies(target, CHAT_BATCH).then((b) => { download(b, 'sanduk-for-gemini.zip'); setNote(`Saved ${target.length} copies to your Downloads folder. Right-click the zip and choose Extract All.`) }).catch((e: unknown) => setNote(message(e))) }}>Download {target.length} numbered {target.length === 1 ? 'copy' : 'copies'}</button></section>
      <section className="grid gap-3"><h2>2. Ask Gemini</h2><p className="max-w-prose">Start a new chat, paste the prompt, and attach the first folder. For the next folder, stay in the same chat and just attach the photos. Leave out any photo with a person in it: chats can be used to improve Google's products, depending on your Gemini activity settings.</p><button className="btn justify-self-start" onClick={() => { navigator.clipboard.writeText(chatPrompt()).then(() => setNote('Prompt copied.')).catch(() => setNote('Could not copy. Open the prompt below and copy it by hand.')) }}>Copy the prompt</button><details><summary className="cursor-pointer min-h-10 py-2">Show the prompt</summary><textarea readOnly aria-label="Prompt" className="field text-sm" rows={12} value={chatPrompt()} /></details></section>
      <section className="grid gap-3"><h2>3. Paste the answer</h2><p>Paste one reply, or several together.</p><textarea className="field font-mono text-sm" aria-label="Gemini's answer" rows={7} value={text} onChange={(e) => { setText(e.target.value); setNote('') }} />
        {result && <>
          {result.problems.length > 0 && <div className="note note-warn"><b>Some entries could not be read</b><ul className="list-disc pl-5">{result.problems.slice(0, 12).map((p, i) => <li key={i}>{p}</li>)}</ul></div>}
          {result.unmatched.length > 0 && <div className="note note-warn"><b>{result.unmatched.length} {result.unmatched.length === 1 ? 'label does' : 'labels do'} not match one photo</b><p>{result.unmatched.slice(0, 8).map((l) => `${l.name} (${l.file})`).join(', ')}. Use the numbered copies, or label these by hand.</p></div>}
          {result.matches.length > 0 && <><p>Check that each label fits its photo. Tap any that are wrong to leave them out.</p><div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3">{result.matches.map(({ label, garment }) => { const off = skip.includes(garment.id); return <button key={garment.id} aria-pressed={!off} onClick={() => setSkip(off ? skip.filter((s) => s !== garment.id) : [...skip, garment.id])} className={`rounded-xl bg-ground p-3 text-left ${off ? 'opacity-40' : ''}`}><span className="block h-28"><GarmentPic g={garment} /></span><b className="block leading-tight mt-2">{label.name}</b><span className="block text-sm text-soft">{typeOf(label.type).label}{off ? ', left out' : ''}{garment.ref ? `, ${refName(garment.ref)}` : ''}</span><span className="flex flex-wrap gap-x-2 text-sm">{label.colours.map((c) => <Swatch key={c.hex} hex={c.hex} name={c.name} />)}</span></button> })}</div><button className="btn btn-main justify-self-start" disabled={use.length === 0} onClick={() => void save(use)}>Save {use.length} {use.length === 1 ? 'label' : 'labels'}</button></>}
        </>}
      </section>
      <p role="status" className={note ? 'note' : 'hidden'}>{note} {waiting.length === 0 && note.startsWith('Saved') && !note.includes('copies') && <a className="underline font-semibold" href="#/closet">See your closet</a>}</p>
    </div>
  )
}

function Review({ closet }: { closet: Garment[] }) {
  const [ids] = useState(() => closet.filter((g) => needsType(g) || (g.photoId && (g.tags.type?.confidence ?? 0) < 0.6)).map((g) => g.id))
  const [at, setAt] = useState(0)
  const g = closet.find((x) => x.id === ids[at])
  if (!g) return <div className="grid gap-4 justify-items-start"><h1>All done</h1><p>Every photo has a type.</p><a className="btn btn-main" href="#/trip/new">Plan a trip</a><a className="btn" href="#/closet">See your closet</a></div>
  return <div className="max-w-3xl grid gap-6"><header><p className="text-soft">{at + 1} of {ids.length}</p><h1>What is this?</h1></header><Editor key={g.id} g={g} done={() => setAt(at + 1)} doneLabel="Save and next" confirmType /></div>
}
