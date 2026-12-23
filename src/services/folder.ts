import { z } from 'zod'
import { parseTyped, typedToGarment, type TypedItem } from '../model/typed.ts'
import { addPhoto } from './capture.ts'
import { db, getCloset, getSetting, newId, setSetting } from './db.ts'

const Index = z.object({ clothes: z.string(), photos: z.array(z.string()) })
const Seen = z.object({ lines: z.array(z.string()), photos: z.array(z.string()) })
const NONE: z.infer<typeof Seen> = { lines: [], photos: [] }
export interface Waiting { items: TypedItem[]; unread: string[]; photos: string[] }

/** Lines not loaded before and not already in the closet. Two identical lines mean two items. */
export function newLines(text: string, seen: readonly string[], names: readonly string[]): { items: TypedItem[]; unread: string[] } {
  const have = new Map<string, number>(), had = new Map<string, number>()
  const count = (m: Map<string, number>, k: string): void => { m.set(k, (m.get(k) ?? 0) + 1) }
  for (const s of seen) count(had, s)
  for (const n of names) count(have, n.toLowerCase())
  const items: TypedItem[] = [], unread: string[] = []
  for (const i of parseTyped(text.split(/\r?\n/).filter((l) => !l.trim().startsWith('#')).join('\n'))) {
    const key = i.text.toLowerCase(), name = typedToGarment(i, 'x', '')?.name.toLowerCase() ?? key
    const left = Math.max(had.get(key) ?? 0, have.get(name) ?? 0)
    if (left > 0) { had.set(key, (had.get(key) ?? 0) - 1); have.set(name, (have.get(name) ?? 0) - 1) }
    else if (i.type) items.push(i)
    else unread.push(i.text)
  }
  return { items, unread }
}
/** What is in the my-data folder that the app has not loaded yet. Null when the app is not run from its folder. */
export async function checkFolder(): Promise<Waiting | null> {
  try {
    const res = await fetch('/my-data/index.json', { cache: 'no-store' })
    if (!res.ok) return null
    const index = Index.parse(await res.json()), seen = await getSetting('folderSeen', Seen, NONE), closet = await getCloset()
    const files = new Set([...seen.photos, ...closet.map((g) => g.sourceFile)])
    return { ...newLines(index.clothes, seen.lines, closet.filter((g) => !g.photoId).map((g) => g.name)), photos: index.photos.filter((p) => !files.has(p)) }
  } catch { return null }
}
export async function loadFolder(w: Waiting, progress: (text: string) => void): Promise<string> {
  const now = new Date().toISOString(), problems: string[] = []
  const remember = async (p: Partial<z.infer<typeof Seen>>): Promise<void> => { const s = await getSetting('folderSeen', Seen, NONE); await setSetting('folderSeen', { lines: [...s.lines, ...(p.lines ?? [])], photos: [...s.photos, ...(p.photos ?? [])] }) }
  await db.garments.bulkAdd(w.items.flatMap((i) => { const g = typedToGarment(i, newId(), now); return g ? [g] : [] }))
  await remember({ lines: w.items.map((i) => i.text.toLowerCase()) })
  let added = 0
  for (const [i, name] of w.photos.entries()) {
    progress(`Adding photo ${i + 1} of ${w.photos.length}…`)
    try {
      const res = await fetch(`/my-data/photos/${encodeURIComponent(name)}`)
      if (!res.ok) throw new Error('could not be read')
      await addPhoto(new File([await res.blob()], name)); await remember({ photos: [name] }); added++
    } catch (e) { problems.push(`${name}: ${e instanceof Error ? e.message : 'could not be added'}`) }
  }
  return [w.items.length ? `Added ${w.items.length} ${w.items.length === 1 ? "item" : "items"} from your list.` : '', added ? `Added ${added} ${added === 1 ? "photo" : "photos"}.` : '', ...problems].filter(Boolean).join(' ')
}
