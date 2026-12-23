import { useEffect, useState } from 'react'
import { checkFolder, loadFolder, type Waiting } from '../services/folder.ts'
import { message } from './hooks.ts'

/** Appears only when the my-data folder has something the app has not loaded yet. */
export function FolderNote() {
  const [found, setFound] = useState<Waiting | null>(null), [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { let live = true; void checkFolder().then((w) => { if (live) setFound(w) }); return () => { live = false } }, [])
  const load = async (): Promise<void> => {
    if (!found) return
    setBusy(true)
    try { const done = await loadFolder(found, setNote); setFound(await checkFolder()); setNote(done) } catch (e) { setNote(message(e)) } finally { setBusy(false) }
  }
  const parts = [found?.items.length ? `${found.items.length} listed ${found.items.length === 1 ? 'item' : 'items'}` : '', found?.photos.length ? `${found.photos.length} ${found.photos.length === 1 ? 'photo' : 'photos'}` : ''].filter(Boolean)
  if (!note && parts.length === 0 && !found?.unread.length) return null
  return <div className="note grid gap-3 max-w-prose" role="status">
    {parts.length > 0 && <><p>Your my-data folder has {parts.join(' and ')} to add.</p><button className="btn btn-main justify-self-start" disabled={busy} onClick={() => void load()}>{busy ? 'Adding…' : 'Add them to my closet'}</button></>}
    {!!found?.unread.length && <p>These lines in clothes.txt were not recognised: {found.unread.slice(0, 8).join(', ')}.</p>}
    {note && <p>{note} {!busy && <a className="underline font-semibold" href="#/closet">See your closet</a>}</p>}
  </div>
}
