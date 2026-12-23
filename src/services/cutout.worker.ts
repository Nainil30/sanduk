import * as ort from 'onnxruntime-web/wasm'
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import mjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'

ort.env.wasm.wasmPaths = { wasm: wasmUrl, mjs: mjsUrl }
ort.env.wasm.numThreads = 1
const SIZE = 320
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225]
let session: Promise<ort.InferenceSession> | null = null

self.onmessage = async (e: MessageEvent<{ id: number; bitmap: ImageBitmap; model: string }>) => {
  const { id, bitmap, model } = e.data
  try {
    session ??= ort.InferenceSession.create(model, { executionProviders: ['wasm'] })
    const s = await session
    const scale = SIZE / Math.max(bitmap.width, bitmap.height)
    const w = Math.round(bitmap.width * scale), h = Math.round(bitmap.height * scale)
    const x = 0, y = 0
    const c = new OffscreenCanvas(SIZE, SIZE), g = c.getContext('2d', { willReadFrequently: true })!
    g.drawImage(bitmap, x, y, w, h)
    const px = g.getImageData(0, 0, SIZE, SIZE).data
    const input = new Float32Array(3 * SIZE * SIZE)
    for (let i = 0; i < SIZE * SIZE; i++) for (let ch = 0; ch < 3; ch++) input[ch * SIZE * SIZE + i] = (px[i * 4 + ch]! / 255 - MEAN[ch]!) / STD[ch]!
    const out = await s.run({ [s.inputNames[0]!]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) })
    const t = out[s.outputNames[0]!]!
    const raw = t.data as Uint8Array | Float32Array
    const alpha = new Uint8Array(SIZE * SIZE)
    const isFloat = raw instanceof Float32Array
    for (let i = 0; i < alpha.length; i++) alpha[i] = isFloat ? Math.max(0, Math.min(255, raw[i]! * 255)) : raw[i]!
    // Ignore anything the model marks in the padding.
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) if (i >= w || j >= h) alpha[j * SIZE + i] = 0
    self.postMessage({ id, ok: true, alpha, size: SIZE, x, y, w, h })
  } catch (err) { session = null; self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) }) }
}
