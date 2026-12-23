import { readdirSync, readFileSync, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

const PHOTO = /\.(jpe?g|png|webp|avif|hei[cf])$/i
/** Case-insensitive but otherwise fixed order, so numbering follows the filenames. */
const listPhotos = (dir: URL): string[] => { try { return readdirSync(new URL('photos/', dir)).filter((f) => PHOTO.test(f)).sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1)) } catch { return [] } }

/** Answers only this laptop's own page. Files are looked up in the folder listing, so a crafted path cannot reach anything else. */
export function localData(req: Pick<IncomingMessage, 'url' | 'method' | 'headers'>, dir: URL): { status: number; type: string; body: string | Buffer } | null {
  const path = (req.url ?? '').split('?')[0]!
  if (!path.startsWith('/my-data/')) return null
  const no = { status: 404, type: 'text/plain', body: 'Not found' }
  const site = req.headers['sec-fetch-site']
  if (req.method !== 'GET' || !/^(127\.0\.0\.1|localhost):5180$/.test(req.headers.host ?? '') || (site && site !== 'same-origin')) return { ...no, status: 403, body: 'Not allowed' }
  if (path === '/my-data/index.json') {
    let clothes = ''
    try { clothes = readFileSync(new URL('clothes.txt', dir), 'utf8') } catch { /* The file is optional. */ }
    return { status: 200, type: 'application/json', body: JSON.stringify({ clothes, photos: listPhotos(dir) }) }
  }
  let name: string
  try { name = decodeURIComponent(path.slice('/my-data/photos/'.length)) } catch { return no }
  if (!path.startsWith('/my-data/photos/') || !listPhotos(dir).includes(name)) return no
  const file = new URL(`photos/${encodeURIComponent(name)}`, dir)
  return statSync(file).isFile() ? { status: 200, type: 'application/octet-stream', body: readFileSync(file) } : no
}
/** Lets the page read the private my-data folder, which is never committed or built into the app. */
export function localDataPlugin(): Plugin {
  const dir = new URL('./my-data/', import.meta.url)
  const handle = (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const out = localData(req, dir)
    if (!out) return next()
    res.writeHead(out.status, { 'Content-Type': out.type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(out.body)
  }
  return { name: 'local-data', configureServer: (s) => { s.middlewares.use(handle) }, configurePreviewServer: (s) => { s.middlewares.use(handle) } }
}
