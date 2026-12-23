import { strFromU8, strToU8, unzip, zip, type Zippable } from 'fflate'
import { z } from 'zod'
import { APP_NAME, BACKUP_VERSION } from '../config/app.ts'
import { hasOccasion } from '../data/occasions.ts'
import { hasType } from '../data/taxonomy.ts'
import { Garment, Profile, Trip } from '../model/schema.ts'
import { getRota, SavedRota } from './rota.ts'
import { db, getCloset, getProfile, setSetting } from './db.ts'

const Backup = z.object({ app: z.literal('sanduk'), version: z.number().int().max(BACKUP_VERSION), exportedAt: z.string(), garments: z.array(Garment), trips: z.array(Trip), profile: Profile, rota: SavedRota.nullable().default(null), photos: z.array(z.object({ id: z.string().regex(/^[\w-]+$/), hash: z.string(), cutoutType: z.string() })) })

/** The API key is deliberately left out. */
export async function exportBackup(): Promise<Blob> {
  const photos = await db.photos.toArray()
  const data: z.infer<typeof Backup> = { app: 'sanduk', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), garments: await getCloset(), trips: await db.trips.toArray(), profile: await getProfile(), rota: await getRota(), photos: photos.map((p) => ({ id: p.id, hash: p.hash, cutoutType: p.cutout.type })) }
  const files: Zippable = { 'data.json': strToU8(JSON.stringify(data, null, 1)) }
  for (const p of photos) {
    files[`photos/${p.id}-crop`] = [new Uint8Array(await p.crop.arrayBuffer()), { level: 0 }]
    files[`photos/${p.id}-cutout`] = [new Uint8Array(await p.cutout.arrayBuffer()), { level: 0 }]
  }
  const bytes = await new Promise<Uint8Array>((res, rej) => zip(files, (e, d) => (e ? rej(e) : res(d))))
  await setSetting('lastBackup', data.exportedAt)
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
}
export async function importBackup(file: Blob): Promise<{ garments: number; trips: number }> {
  const input = new Uint8Array(await file.arrayBuffer())
  const files = await new Promise<Record<string, Uint8Array>>((res, rej) => unzip(input, (e, d) => (e ? rej(new Error('This is not a readable zip file.')) : res(d))))
  if (!files['data.json']) throw new Error(`This is not a ${APP_NAME} backup.`)
  const parsed = Backup.safeParse(JSON.parse(strFromU8(files['data.json'])))
  if (!parsed.success) throw new Error('This backup is damaged or from a newer version.')
  const b = parsed.data
  const garments = b.garments.filter((g) => hasType(g.type))
  const trips = b.trips.filter((t) => hasOccasion(t.defaultDay) && hasOccasion(t.defaultEvening) && t.activities.every((a) => hasOccasion(a.occasion)))
  const blob = (name: string, type: string): Blob | null => (files[name] ? new Blob([files[name] as Uint8Array<ArrayBuffer>], { type }) : null)
  const photos = b.photos.flatMap((p) => { const crop = blob(`photos/${p.id}-crop`, 'image/jpeg'), cutout = blob(`photos/${p.id}-cutout`, /^image\/(webp|png|jpeg)$/.test(p.cutoutType) ? p.cutoutType : 'image/jpeg'); return crop && cutout ? [{ id: p.id, hash: p.hash, crop, cutout }] : [] })
  await db.transaction('rw', db.garments, db.trips, db.photos, db.settings, async () => { await db.garments.bulkPut(garments); await db.trips.bulkPut(trips); await db.photos.bulkPut(photos); await setSetting('profile', b.profile); if (b.rota) await setSetting('rota', b.rota) })
  return { garments: garments.length, trips: trips.length }
}
export function download(blob: Blob, name: string): void {
  const a = document.createElement('a'), url = URL.createObjectURL(blob)
  a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
