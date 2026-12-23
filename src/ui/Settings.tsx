import { useState } from 'react'
import { DEFAULT_PROFILE, type Profile } from '../model/schema.ts'
import { deleteEverything, db, DEFAULT_AI, getAi, getLastBackup, getProfile, setSetting, type AiSettings } from '../services/db.ts'
import { download, exportBackup, importBackup } from '../services/backup.ts'
import { listModels } from '../services/gemini.ts'
import { Chips, COLOUR_NAMES } from './bits.tsx'
import { localToday, message, niceDate, useLive } from './hooks.ts'

/** Monk Skin Tone scale by Dr. Ellis Monk, CC BY 4.0. */
const MONK = ['#f6ede4', '#f3e7db', '#f7ead0', '#eadaba', '#d7bd96', '#a07e56', '#825c43', '#604134', '#3a312a', '#292420']
export function Settings() {
  const profile = useLive(getProfile) ?? DEFAULT_PROFILE, backup = useLive(getLastBackup), events = useLive(() => db.events.toArray()) ?? []
  const persisted = useLive(async () => (await navigator.storage?.persisted?.()) ?? false)
  const [note, setNote] = useState('')
  const set = (p: Partial<Profile>): void => { void setSetting('profile', { ...profile, ...p }) }
  const flip = (key: 'lovedColours' | 'avoidedColours', c: string): void => { const other = key === 'lovedColours' ? 'avoidedColours' : 'lovedColours'; set({ [key]: profile[key].includes(c) ? profile[key].filter((x) => x !== c) : [...profile[key], c], [other]: profile[other].filter((x) => x !== c) }) }
  const total = (k: string): number => events.filter((e) => e.kind === k).reduce((s, e) => s + e.count, 0)
  const accepted = total('accepted'), swapped = total('swapped'), worn = total('worn'), unworn = total('unworn')
  const save = async (): Promise<void> => { try { download(await exportBackup(), `sanduk-backup-${localToday()}.zip`); setNote('Backup saved to your Downloads folder. Keep a copy somewhere safe.') } catch (e) { setNote(message(e)) } }
  const colours = COLOUR_NAMES.map((c) => [c, c[0]!.toUpperCase() + c.slice(1)] as const)
  return (
    <div className="max-w-3xl grid gap-12"><h1>Settings</h1>
      <section className="grid gap-4"><h2>Backup</h2><p>Your closet lives only in this browser. {backup ? `Last backup: ${niceDate(backup.slice(0, 10))}.` : 'You have not backed up yet.'} {persisted ? 'The browser has agreed to keep it.' : 'The browser may clear it if space runs low, so back up regularly.'}</p><div className="flex flex-wrap gap-3"><button className="btn btn-main" onClick={() => void save()}>Save a backup</button><label className="btn cursor-pointer focus-within:outline-2 outline-accent">Restore a backup<input type="file" accept=".zip" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importBackup(f).then((r) => setNote(`Restored ${r.garments} items and ${r.trips} trips.`)).catch((x: unknown) => setNote(message(x))) }} /></label></div>{note && <p role="status" className="note">{note}</p>}</section>
      <section className="grid gap-5"><h2>About you</h2><p className="text-soft">All optional, and none of it leaves this laptop.</p>
        <div><span className="lbl">Temperature</span><Chips label="Temperature" value={profile.units} onChange={(units) => set({ units })} options={[['F', 'Fahrenheit'], ['C', 'Celsius']]} /></div>
        <div><span className="lbl">I usually feel</span><Chips label="I usually feel" value={profile.runs} onChange={(runs) => set({ runs })} options={[['hot', 'Warm'], ['normal', 'About average'], ['cold', 'Cold']]} /></div>
        <div className="flex flex-wrap gap-2"><button className="chip" aria-pressed={profile.coverShoulders} onClick={() => set({ coverShoulders: !profile.coverShoulders })}>I prefer covered shoulders</button><button className="chip" aria-pressed={profile.coverLegs} onClick={() => set({ coverLegs: !profile.coverLegs })}>I prefer covered legs</button></div>
        <details><summary className="cursor-pointer font-semibold min-h-10 py-2">Colours I love or avoid</summary><div className="grid gap-4 pt-2"><div><span className="lbl">Love</span><Chips label="Colours I love" value={profile.lovedColours} onChange={(c) => flip('lovedColours', c)} options={colours} /></div><div><span className="lbl">Avoid</span><Chips label="Colours I avoid" value={profile.avoidedColours} onChange={(c) => flip('avoidedColours', c)} options={colours} /></div></div></details>
        <details><summary className="cursor-pointer font-semibold min-h-10 py-2">Skin tone</summary><p className="py-2">Only used to break ties between outfits that score the same.</p><div className="flex flex-wrap gap-2">{MONK.map((h, i) => <button key={h} aria-label={`Tone ${i + 1} of 10`} aria-pressed={profile.skinSwatch === i + 1} onClick={() => set({ skinSwatch: profile.skinSwatch === i + 1 ? null : i + 1 })} className={`size-11 rounded-md border ${profile.skinSwatch === i + 1 ? 'outline-3 outline-accent outline-offset-2' : 'border-line'}`} style={{ background: h }} />)}</div></details></section>
      <Gemini />
      {accepted + worn > 0 && <section className="grid gap-2"><h2>How well is it working?</h2><p>{accepted + swapped > 0 && `You kept ${Math.round((100 * accepted) / (accepted + swapped))}% of suggestions without changes. `}{worn + unworn > 0 && `${Math.round((100 * unworn) / (worn + unworn))}% of packed items were never worn.`}</p></section>}
      <section className="grid gap-3 justify-items-start"><h2>Delete everything</h2><p>Removes your closet, photos, trips and key from this browser. This cannot be undone.</p><button className="btn" onClick={() => { if (confirm('Delete your whole closet, all photos and all trips? This cannot be undone. Save a backup first if you might want them.')) void deleteEverything().then(() => { location.hash = ''; location.reload() }) }}>Delete everything</button></section>
    </div>
  )
}
function Gemini() {
  const ai = useLive(getAi) ?? DEFAULT_AI
  const [key, setKey] = useState(''), [agree, setAgree] = useState(false), [models, setModels] = useState<{ id: string; label: string }[]>([]), [note, setNote] = useState('')
  const put = (p: Partial<AiSettings>): Promise<string> => setSetting('ai', { ...ai, ...p })
  const check = async (k: string): Promise<boolean> => { setNote('Checking the key…'); try { const m = await listModels(k); setModels(m); setNote(m.some((x) => x.id === ai.model) ? 'The key works.' : 'The key works. Pick a model below.'); return true } catch (e) { setNote(message(e)); return false } }
  return (
    <section className="grid gap-4"><h2>Gemini key (optional)</h2><p className="max-w-prose">You do not need this. <a className="underline" href="#/closet/label">Labelling in the Gemini app</a> gives the same result with no key. A key only makes it one click.</p>
      {ai.key ? <><p>A key is saved on this laptop, ending in {ai.key.slice(-4)}.</p><label className="block max-w-sm"><span className="lbl">Model</span><select className="field" value={ai.model} onChange={(e) => void put({ model: e.target.value })}>{[{ id: ai.model, label: ai.model }, ...models.filter((m) => m.id !== ai.model)].map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label><label className="inline-flex gap-2 items-center"><input type="checkbox" className="size-5" checked={ai.phrase} onChange={(e) => void put({ phrase: e.target.checked })} /> Let me reword outfit reasons with Gemini</label><div className="flex flex-wrap gap-3"><button className="btn" onClick={() => void check(ai.key)}>Check key and list models</button><button className="btn" onClick={() => { void setSetting('ai', DEFAULT_AI); setKey(''); setAgree(false); setNote('Key removed from this laptop.') }}>Forget key</button></div></>
        : <details><summary className="cursor-pointer font-semibold min-h-10 py-2">Add a key</summary><div className="grid gap-4 pt-2 max-w-prose"><div className="note grid gap-2"><p><b>What Google receives:</b> small copies of the garment photos you choose to send, with location data removed. Never your profile, name or trips, unless you type them into plans you send.</p><p><b>On the free tier,</b> Google may use what you send to improve its products, and human reviewers may see it. Do not send photos of people or anything private.</p><p>Google says the API is for adults, and for developers rather than consumer use. Limits change, so check them in Google AI Studio.</p></div><label className="inline-flex gap-2 items-start"><input type="checkbox" className="size-5 mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I understand, and I am 18 or older</label><label><span className="lbl">Key from Google AI Studio</span><input className="field" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /></label><button className="btn btn-main justify-self-start" disabled={!agree || key.trim().length < 20} onClick={() => { const k = key.trim(); void check(k).then((ok) => { if (ok) void put({ key: k, consent: true }) }) }}>Save key</button></div></details>}
      {note && <p role="status" className="note">{note}</p>}
    </section>
  )
}
