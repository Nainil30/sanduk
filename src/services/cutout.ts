import { CUTOUT_MODEL } from '../config/app.ts'

export interface MaskResult { alpha: Uint8Array; size: number; x: number; y: number; w: number; h: number }
type Reply = ({ id: number; ok: true } & MaskResult) | { id: number; ok: false; error: string }
let worker: Worker | null = null
let next = 1
const waiting = new Map<number, { resolve: (m: MaskResult) => void; reject: (e: Error) => void }>()

export function mask(bitmap: ImageBitmap): Promise<MaskResult> {
  if (!worker) {
    worker = new Worker(new URL('./cutout.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<Reply>) => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); if (!w) return; if (e.data.ok) w.resolve(e.data); else w.reject(new Error(e.data.error)) }
    worker.onerror = () => { for (const w of waiting.values()) w.reject(new Error('The cutout tool stopped.')); waiting.clear(); worker?.terminate(); worker = null }
  }
  const id = next++
  return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); worker!.postMessage({ id, bitmap, model: new URL(CUTOUT_MODEL.url, location.href).href }) })
}
