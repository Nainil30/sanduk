import Dexie, { type Table } from 'dexie'
import { z } from 'zod'
import { DEFAULT_GEMINI_MODEL } from '../config/app.ts'
import type { Plan } from '../engine/types.ts'
import { DEFAULT_PROFILE, Garment, Place, Profile, type DayWeather, type Trip } from '../model/schema.ts'

export interface Photo { id: string; cutout: Blob; crop: Blob; hash: string }
export interface SavedPlan { tripId: string; plan: Plan; weather: DayWeather[]; weatherAt: string; weatherNote: string; checked: string[]; feedback: Record<string, 'worn' | 'unworn'> | null }
export interface CachedWeather { key: string; days: DayWeather[]; at: number }
export interface EventRow { id?: number; at: string; kind: 'accepted' | 'swapped' | 'worn' | 'unworn'; count: number }

class SandukDb extends Dexie {
  garments!: Table<Garment, string>
  photos!: Table<Photo, string>
  trips!: Table<Trip, string>
  plans!: Table<SavedPlan, string>
  settings!: Table<{ key: string; value: unknown }, string>
  weather!: Table<CachedWeather, string>
  events!: Table<EventRow, number>
  constructor() {
    super('sanduk')
    this.version(1).stores({ garments: 'id, slot, status, createdAt', photos: 'id', trips: 'id, startDate', plans: 'tripId', settings: 'key', weather: 'key', events: '++id, kind' })
  }
}
export const db = new SandukDb()
/** The Today page reuses trip planning with a one-day trip. */
export const TODAY_ID = 'today'
export const newId = (): string => crypto.randomUUID()

export const AiSettings = z.object({ key: z.string(), model: z.string(), consent: z.boolean(), phrase: z.boolean() })
export type AiSettings = z.infer<typeof AiSettings>
export const DEFAULT_AI: AiSettings = { key: '', model: DEFAULT_GEMINI_MODEL, consent: false, phrase: false }

export async function getSetting<T>(key: string, schema: z.ZodType<T>, fallback: T): Promise<T> {
  const row = await db.settings.get(key)
  const parsed = schema.safeParse(row?.value)
  return parsed.success ? parsed.data : fallback
}
export const setSetting = (key: string, value: unknown): Promise<string> => db.settings.put({ key, value })
export const getProfile = (): Promise<Profile> => getSetting('profile', Profile, DEFAULT_PROFILE)
export const getHome = (): Promise<Place | null> => getSetting('home', Place.nullable(), null)
export const getAi = (): Promise<AiSettings> => getSetting('ai', AiSettings, DEFAULT_AI)
export const getLastBackup = (): Promise<string | null> => getSetting('lastBackup', z.string().nullable(), null)

export async function getCloset(): Promise<Garment[]> {
  const rows = await db.garments.toArray()
  return rows.flatMap((r) => { const p = Garment.safeParse(r); return p.success ? [p.data] : [] })
}
export async function deleteEverything(): Promise<void> {
  await db.delete()
  if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k)
}
