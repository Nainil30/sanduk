import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { db } from '../services/db.ts'

export function useLive<T>(query: () => Promise<T>, deps: readonly unknown[] = []): T | undefined {
  const [value, setValue] = useState<T>()
  useEffect(() => {
    const sub = liveQuery(query).subscribe({ next: setValue, error: (e: unknown) => console.error(e) })
    return () => sub.unsubscribe()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return value
}
export function useRoute(): string[] {
  const read = (): string[] => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  const [route, set] = useState(read)
  useEffect(() => { const on = (): void => { set(read()); window.scrollTo(0, 0) }; addEventListener('hashchange', on); return () => removeEventListener('hashchange', on) }, [])
  return route
}
export const go = (path: string): void => { location.hash = `#/${path}` }
export function usePhoto(photoId: string | null, kind: 'cutout' | 'crop' = 'cutout'): string | null {
  const [url, setUrl] = useState<string | null>(null)
  const photo = useLive(async () => (photoId ? await db.photos.get(photoId) : undefined), [photoId])
  useEffect(() => {
    if (!photo) { setUrl(null); return }
    const u = URL.createObjectURL(photo[kind]); setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [photo, kind])
  return url
}
export const localToday = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const niceDate = (iso: string, long = false): string => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: long ? 'long' : 'short', month: 'short', day: 'numeric' })
export const message = (e: unknown): string => (e instanceof Error ? e.message : 'Something went wrong.')
