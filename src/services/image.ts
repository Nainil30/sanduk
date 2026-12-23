import { colourName, oklabToHex, rgbToOklab, type Oklab } from '../engine/colour.ts'
import type { GarmentColour } from '../model/schema.ts'

export interface Rect { x: number; y: number; w: number; h: number }
export const MAX_SIDE = 1024

function canvasOf(w: number, h: number): [OffscreenCanvas, OffscreenCanvasRenderingContext2D] {
  const c = new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))
  const x = c.getContext('2d', { willReadFrequently: true })
  if (!x) throw new Error('This browser cannot process images.')
  return [c, x]
}

/** Decode with the correct rotation. Re-drawing to a canvas drops all EXIF, including location. */
export async function decode(file: Blob): Promise<ImageBitmap> {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch {
    const heic = /hei[cf]/i.test(file.type) || (file instanceof File && /\.hei[cf]$/i.test(file.name))
    throw new Error(heic ? 'This is a HEIC photo, which this browser cannot open. See "Moving photos to your laptop" in the photo guide.' : 'This file could not be opened as a photo.')
  }
}
export async function cropToJpeg(img: ImageBitmap, r: Rect, max = MAX_SIDE, quality = 0.9): Promise<Blob> {
  const scale = Math.min(1, max / Math.max(r.w, r.h))
  const [c, x] = canvasOf(r.w * scale, r.h * scale)
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height)
  x.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height)
  return c.convertToBlob({ type: 'image/jpeg', quality })
}
export const shrink = async (blob: Blob, max: number): Promise<Blob> => { const b = await createImageBitmap(blob); return cropToJpeg(b, { x: 0, y: 0, w: b.width, h: b.height }, max, 0.85) }
export async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Cluster garment pixels in OKLab. Starting points are chosen by distance, so results never vary. */
export function dominantColours(px: Uint8ClampedArray, k = 4): GarmentColour[] {
  const pts: Oklab[] = []
  for (let i = 0; i < px.length; i += 4) if (px[i + 3]! > 200) pts.push(rgbToOklab(px[i]!, px[i + 1]!, px[i + 2]!))
  if (pts.length === 0) return []
  const dist = (a: Oklab, b: Oklab): number => 0.6 * (a.l - b.l) ** 2 + 2.5 * ((a.a - b.a) ** 2 + (a.b - b.b) ** 2)
  const mean = (list: readonly Oklab[]): Oklab => { const s = list.reduce((t, p) => ({ l: t.l + p.l, a: t.a + p.a, b: t.b + p.b }), { l: 0, a: 0, b: 0 }); return { l: s.l / list.length, a: s.a / list.length, b: s.b / list.length } }
  const centres: Oklab[] = [mean(pts)]
  while (centres.length < k) {
    let far = pts[0]!, best = -1
    for (let i = 0; i < pts.length; i += 3) { const d = Math.min(...centres.map((c) => dist(c, pts[i]!))); if (d > best) { best = d; far = pts[i]! } }
    centres.push(far)
  }
  let groups: Oklab[][] = []
  for (let round = 0; round < 10; round++) {
    groups = centres.map(() => [])
    for (const p of pts) { let bi = 0, bd = Infinity; centres.forEach((c, i) => { const d = dist(c, p); if (d < bd) { bd = d; bi = i } }); groups[bi]!.push(p) }
    groups.forEach((g, i) => { if (g.length > 0) centres[i] = mean(g) })
  }
  const merged: { c: Oklab; n: number }[] = []
  centres.map((c, i) => ({ c, n: groups[i]!.length })).sort((a, b) => b.n - a.n).forEach((x) => {
    // Folds and shadows give the same colour at different lightness; treat those as one.
    const near = merged.find((m) => colourName(oklabToHex(m.c)) === colourName(oklabToHex(x.c)) || Math.hypot(m.c.a - x.c.a, m.c.b - x.c.b) < 0.03 && Math.abs(m.c.l - x.c.l) < 0.22)
    if (near) near.n += x.n; else merged.push({ ...x })
  })
  const out = merged.map((m) => ({ hex: oklabToHex(m.c), share: m.n / pts.length })).filter((m) => m.share >= 0.1).slice(0, 3)
  return out.map((m) => ({ hex: m.hex, name: colourName(m.hex), share: Math.round(m.share * 100) / 100 }))
}

export interface Quality { blurry: boolean; dark: boolean }
export function quality(px: Uint8ClampedArray, w: number, h: number): Quality {
  const g = new Float32Array(w * h)
  let mean = 0
  for (let i = 0; i < g.length; i++) { g[i] = 0.3 * px[i * 4]! + 0.59 * px[i * 4 + 1]! + 0.11 * px[i * 4 + 2]!; mean += g[i]! / g.length }
  const edges: number[] = []
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; edges.push(Math.abs(4 * g[i]! - g[i - 1]! - g[i + 1]! - g[i - w]! - g[i + w]!)) }
  edges.sort((a, b) => a - b)
  const peak = edges[Math.floor(edges.length * 0.995)] ?? 0
  return { blurry: peak < 14, dark: mean < 45 }
}
/** 64-bit gradient hash for spotting near-duplicate photos. */
export function gradientHash(px: Uint8ClampedArray): string {
  let bits = ''
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const i = (y * 9 + x) * 4; bits += px[i]! + px[i + 1]! + px[i + 2]! > px[i + 4]! + px[i + 5]! + px[i + 6]! ? '1' : '0' }
  return bits
}
export const hashDistance = (a: string, b: string): number => { let d = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) d++; return d }

export interface Processed { crop: Blob; cutout: Blob; colours: GarmentColour[]; quality: Quality; hash: string; cutoutOk: boolean }

export async function processCrop(img: ImageBitmap, rect: Rect, mask: ((b: ImageBitmap) => Promise<{ alpha: Uint8Array; size: number; x: number; y: number; w: number; h: number }>) | null): Promise<Processed> {
  const crop = await cropToJpeg(img, rect)
  const bmp = await createImageBitmap(crop)
  const [c, x] = canvasOf(bmp.width, bmp.height)
  x.drawImage(bmp, 0, 0)
  let cutout: Blob = crop, cutoutOk = false
  if (mask) {
    try {
      const m = await mask(bmp)
      const [mc, mx] = canvasOf(m.size, m.size)
      const md = mx.createImageData(m.size, m.size)
      let on = 0
      for (let i = 0; i < m.alpha.length; i++) { const a = m.alpha[i]!; md.data[i * 4 + 3] = a < 40 ? 0 : a > 200 ? 255 : Math.round((a - 40) * 1.594); if (a > 128) on++ }
      const cover = on / (m.w * m.h)
      if (cover > 0.05 && cover < 0.96) {
        mx.putImageData(md, 0, 0)
        x.globalCompositeOperation = 'destination-in'
        x.imageSmoothingQuality = 'high'
        x.drawImage(mc, m.x, m.y, m.w, m.h, 0, 0, c.width, c.height)
        x.globalCompositeOperation = 'source-over'
        cutout = await trimmed(c, x)
        cutoutOk = true
      }
    } catch (e) { console.warn('Cutout failed; keeping the plain crop.', e) }
  }
  const s = 110 / Math.max(c.width, c.height)
  const [sc, sx] = canvasOf(c.width * s, c.height * s)
  // Without a cutout, sample the middle, where the garment is.
  if (cutoutOk) sx.drawImage(c, 0, 0, sc.width, sc.height); else sx.drawImage(c, c.width * 0.25, c.height * 0.25, c.width * 0.5, c.height * 0.5, 0, 0, sc.width, sc.height)
  const colours = dominantColours(sx.getImageData(0, 0, sc.width, sc.height).data)
  const q = 400 / Math.max(bmp.width, bmp.height)
  const [qc, qx] = canvasOf(bmp.width * q, bmp.height * q); qx.drawImage(bmp, 0, 0, qc.width, qc.height)
  const [, hx] = canvasOf(9, 8); hx.drawImage(bmp, 0, 0, 9, 8)
  return { crop, cutout, colours, cutoutOk, quality: quality(qx.getImageData(0, 0, qc.width, qc.height).data, qc.width, qc.height), hash: gradientHash(hx.getImageData(0, 0, 9, 8).data) }
}

async function trimmed(c: OffscreenCanvas, x: OffscreenCanvasRenderingContext2D): Promise<Blob> {
  const { data, width, height } = x.getImageData(0, 0, c.width, c.height)
  let x0 = width, y0 = height, x1 = 0, y1 = 0
  for (let y = 0; y < height; y++) for (let i = 0; i < width; i++) if (data[(y * width + i) * 4 + 3]! > 30) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y }
  if (x1 <= x0 || y1 <= y0) return c.convertToBlob({ type: 'image/webp', quality: 0.88 })
  const [o, ox] = canvasOf(x1 - x0 + 1, y1 - y0 + 1)
  ox.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height)
  return o.convertToBlob({ type: 'image/webp', quality: 0.88 })
}
