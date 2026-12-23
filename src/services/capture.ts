import { zip, type Zippable } from 'fflate'
import { makeGarment, namedColour } from '../model/garment.ts'
import type { Garment } from '../model/schema.ts'
import { mask } from './cutout.ts'
import { db, newId } from './db.ts'
import { cropToJpeg, decode, hashDistance, processCrop, type Rect } from './image.ts'
import { refName } from './labels.ts'

const nextRef = async (): Promise<number> => (await db.garments.toArray()).reduce((m, g) => Math.max(m, g.ref ?? 0), 0) + 1
export interface Added { garment: Garment; warnings: string[] }

async function store(img: ImageBitmap, rect: Rect, sourceFile: string | null): Promise<Added> {
  const p = await processCrop(img, rect, mask)
  const twin = (await db.photos.toArray()).find((x) => hashDistance(x.hash, p.hash) <= 3)
  const twinName = twin ? (await db.garments.where('id').above('').filter((g) => g.photoId === twin.id).first())?.name : undefined
  const photoId = newId()
  const colours = p.colours.length > 0 ? p.colours : [namedColour('grey')]
  const g = makeGarment(newId(), 'tee', colours, new Date().toISOString(), 'default', { photoId, sourceFile, name: sourceFile ? sourceFile.replace(/\.\w+$/, '').slice(0, 100) || 'New item' : 'New item' })
  g.tags.colours = { source: 'photo', confidence: p.cutoutOk ? 0.75 : 0.4 }
  await db.transaction('rw', db.garments, db.photos, async () => { g.ref = await nextRef(); await db.photos.add({ id: photoId, crop: p.crop, cutout: p.cutout, hash: p.hash }); await db.garments.add(g) })
  const warnings = [p.quality.blurry ? 'may be blurry' : '', p.quality.dark ? 'is quite dark' : '', twinName ? `looks like "${twinName}"` : '', p.cutoutOk ? '' : 'background kept'].filter(Boolean)
  return { garment: g, warnings }
}
export async function addPhoto(file: File): Promise<Added> {
  const img = await decode(file)
  try { return await store(img, { x: 0, y: 0, w: img.width, h: img.height }, file.name) } finally { img.close() }
}
/** Crop a saved photo: replace its picture, or split off another item. */
export async function cropSaved(g: Garment, r: Rect, asNew: boolean): Promise<Garment | null> {
  const photo = g.photoId ? await db.photos.get(g.photoId) : undefined
  if (!photo) return null
  const img = await createImageBitmap(photo.crop)
  const rect = { x: r.x * img.width, y: r.y * img.height, w: r.w * img.width, h: r.h * img.height }
  if (asNew) return (await store(img, rect, null)).garment
  const p = await processCrop(img, rect, mask)
  await db.photos.put({ id: photo.id, crop: p.crop, cutout: p.cutout, hash: p.hash })
  return null
}
export async function keepBackground(g: Garment): Promise<void> { const p = g.photoId ? await db.photos.get(g.photoId) : undefined; if (p) await db.photos.update(p.id, { cutout: p.crop }) }

/** Small copies with the item number stamped on them: EXIF-free and safe to match even if filenames are lost. */
export async function stampedCopies(garments: readonly Garment[], batch: number): Promise<Blob> {
  const files: Zippable = {}
  for (const [i, g] of garments.entries()) {
    const photo = g.photoId ? await db.photos.get(g.photoId) : undefined
    if (!photo || !g.ref) continue
    const src = await createImageBitmap(photo.crop)
    const small = await createImageBitmap(await cropToJpeg(src, { x: 0, y: 0, w: src.width, h: src.height }, 768))
    const bar = 56, c = new OffscreenCanvas(Math.max(260, small.width), small.height + bar), x = c.getContext('2d')!
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height)
    x.drawImage(small, (c.width - small.width) / 2, bar)
    x.fillStyle = '#000'; x.font = 'bold 36px "Segoe UI", sans-serif'; x.fillText(refName(g.ref), 12, 41)
    const jpg = await c.convertToBlob({ type: 'image/jpeg', quality: 0.86 })
    files[`batch-${String(Math.floor(i / batch) + 1).padStart(2, '0')}/${refName(g.ref)}.jpg`] = [new Uint8Array(await jpg.arrayBuffer()), { level: 0 }]
  }
  const bytes = await new Promise<Uint8Array>((res, rej) => zip(files, (e, d) => (e ? rej(e) : res(d))))
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
}
export async function removeGarment(g: Garment): Promise<void> {
  await db.transaction('rw', db.garments, db.photos, async () => { await db.garments.delete(g.id); if (g.photoId) await db.photos.delete(g.photoId) })
}
