// Records docs/demo.mp4 and docs/demo.gif from the real app, using only made-up demo data.
// Run "pnpm build", then "pnpm record". Uses the installed Microsoft Edge, so there is nothing extra to download.
import { spawn } from 'node:child_process'
import { statSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const URL_ = 'http://127.0.0.1:5180', W = 1200, H = 800
const root = new URL('../', import.meta.url)
if (await fetch(URL_).then(() => true, () => false)) throw new Error('Close the running app first.')
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview'], { cwd: root, stdio: 'ignore' })
for (let i = 0; i < 60 && !(await fetch(URL_).then(() => true, () => false)); i++) await new Promise((r) => setTimeout(r, 250))
const browser = await chromium.launch({ channel: 'msedge' })
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, colorScheme: 'light' })
  // Never show private files. San Diego uses live weather, so captions must not claim a specific forecast.
  await page.route('**/my-data/**', (r) => r.fulfill({ json: { clothes: '', photos: [] } }))
  /** Each frame is a real screenshot with how long to show it. */
  const frames = []
  const shot = async (ms) => { frames.push({ ms, png: (await page.screenshot({ type: 'png' })).toString('base64') }) }
  await page.goto(URL_)
  await page.evaluate(() => {
    const css = (el, s) => Object.assign(el.style, s)
    const cap = document.createElement('div'); cap.id = 'cap'
    css(cap, { position: 'fixed', left: '0', right: '0', bottom: '0', padding: '18px 32px', background: '#13201e', color: '#fff', font: '600 23px "Segoe UI", sans-serif', zIndex: '99', minHeight: '72px', boxSizing: 'border-box' })
    const dot = document.createElement('div'); dot.id = 'dot'
    css(dot, { position: 'fixed', width: '30px', height: '30px', margin: '-15px 0 0 -15px', borderRadius: '50%', background: 'rgba(214,120,20,.55)', border: '3px solid #b45309', boxSizing: 'border-box', zIndex: '100', pointerEvents: 'none', display: 'none' })
    document.body.append(cap, dot)
  })
  const say = (text) => page.evaluate((t) => { document.getElementById('cap').textContent = t; document.getElementById('dot').style.display = 'none' }, text)
  /** Place the target where it can be seen above the caption. */
  const reveal = async (loc, top = 130) => {
    const from = await page.evaluate(() => scrollY)
    const to = Math.max(0, from + (await loc.boundingBox()).y - top)
    for (let i = 1; i <= 5 && Math.abs(to - from) > 40; i++) { const f = i / 5; await page.evaluate((y) => scrollTo(0, y), from + (to - from) * (1 - (1 - f) ** 3)); await shot(70) }
    await page.evaluate((y) => scrollTo(0, y), to)
  }
  const click = async (loc) => {
    const b = await loc.boundingBox(), x = b.x + Math.min(b.width / 2, 120), y = b.y + b.height / 2
    await page.evaluate(([l, t]) => Object.assign(document.getElementById('dot').style, { left: `${l}px`, top: `${t}px`, display: 'block' }), [x, y]); await shot(750)
    await loc.click(); await page.evaluate(() => { document.getElementById('dot').style.display = 'none' })
  }
  const button = (name, scope = page) => scope.getByRole('button', { name }).first()
  const settle = () => page.waitForFunction(() => !document.body.innerText.includes('Planning the whole trip'), null, { timeout: 60_000 })

  await page.getByRole('heading', { name: 'What should I pack?' }).waitFor()
  await say('Sanduk plans what to pack and wear, using only clothes you own.'); await shot(3200)
  await click(button('See an example')); await page.getByRole('tab').first().waitFor({ timeout: 60_000 }); await settle()
  await say('Four days in San Diego from one small bag. Every part of each day gets an outfit.'); await shot(4200)
  await click(page.getByRole('tab').nth(2)); await say('Day 3 starts with a hike, so it picks shoes with grip and layers for that morning.'); await reveal(page.getByRole('region', { name: /hike/ }), 60); await shot(4000)
  const hike = page.getByRole('region', { name: /hike/ })
  await click(hike.getByText('Why this, and other options')); await say('Every choice comes with plain reasons and other options. No LLM decides this.'); await reveal(hike.locator('details').first(), 60); await shot(4600)
  await page.evaluate(() => scrollTo(0, 0)); await click(page.getByRole('tab').first())
  const beach = page.getByRole('region', { name: 'Day: Beach walk' })
  await say('Do not like something? Swap it.'); await reveal(beach, 60); await shot(1600)
  await click(beach.locator('.piece').filter({ hasText: /jeans|chinos|joggers|shorts/i }).first()); await reveal(beach, 60); await click(button('Swap it', beach)); await reveal(beach, 60); await shot(1800)
  await click(beach.locator('.note .piece').first()); await page.getByText(/Updated|Nothing else changed/).waitFor({ timeout: 60_000 }); await settle()
  await page.evaluate(() => scrollTo(0, 0)); await say('The whole trip is replanned around that change, and it says what moved.'); await shot(3800)
  await click(page.getByRole('link', { name: 'Packing list' })); await page.getByRole('checkbox').first().waitFor(); await say('The packing list shows how often each item is used, and what to wear on the travel day.'); await shot(3800)
  await click(page.getByRole('link', { name: 'Back to outfits' })); await page.getByRole('tab').first().waitFor()
  await click(button('Wedding in Pune')); await page.getByRole('heading', { name: 'Wedding in Pune (example)' }).waitFor(); await page.getByRole('tab').first().waitFor({ timeout: 60_000 }); await settle()
  await say('Indian and Western events are equals. Haldi, sangeet and ceremony each have their own rules.'); await reveal(page.getByRole('region', { name: /Haldi/ }), 60); await shot(4000)
  await reveal(page.getByRole('region', { name: /Sangeet/ }), 60); await shot(3200)
  await page.evaluate(() => scrollTo(0, 0)); await click(button('Quebec in January')); await page.getByRole('heading', { name: 'Your closet does not cover this trip' }).waitFor({ timeout: 60_000 }); await settle()
  await say('If nothing works, it says so and names what is missing. It never invents clothes.'); await shot(4200)
  await page.goto(`${URL_}/#/check/demo`); await page.getByText(/situations are fully covered/).waitFor({ timeout: 90_000 })
  await say('The closet check shows which events and weather your clothes cover.'); await shot(3600)
  await reveal(page.getByRole('heading', { name: 'What would help most' }), 300); await say('It also tests which single item would help most.'); await shot(3600)
  await page.goto(`${URL_}/#/`); await say('Free, private and local. Photos stay on your laptop unless you share them.'); await shot(3400)
  console.log(`${frames.length} frames, ${(frames.reduce((s, f) => s + f.ms, 0) / 1000).toFixed(0)} seconds`)

  const studio = await browser.newPage(); await studio.setContent('<canvas></canvas>')
  await studio.evaluate(async (list) => {
    globalThis.images = await Promise.all(list.map(async (f) => ({ ms: f.ms, img: await createImageBitmap(await (await fetch(`data:image/png;base64,${f.png}`)).blob()) })))
    globalThis.b64 = async (blob) => { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s) }
  }, frames)
  // GIF: one shared palette, and only changed pixels in each frame, which keeps text sharp and the file small.
  const makeGif = studio.evaluate(async (w) => {
    const h = Math.round((w * images[0].img.height) / images[0].img.width), cv = new OffscreenCanvas(w, h), x = cv.getContext('2d', { willReadFrequently: true })
    x.imageSmoothingQuality = 'high'
    const pics = images.map((f) => { x.drawImage(f.img, 0, 0, w, h); return x.getImageData(0, 0, w, h).data })
    const hist = new Map(), key = (d, i) => ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)
    for (const d of pics) for (let i = 0; i < d.length; i += 4) { const k = key(d, i), e = hist.get(k) ?? [0, 0, 0, 0]; e[0]++; e[1] += d[i]; e[2] += d[i + 1]; e[3] += d[i + 2]; hist.set(k, e) }
    const mean = ([n, r, g, b]) => [r / n, g / n, b / n], dist = (a, b) => 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2
    const colours = [...hist].sort((a, b) => b[1][0] - a[1][0]).map(([k, e]) => ({ k, n: e[0], c: mean(e) }))
    // Start with the commonest colour, then add whichever colour is common and badly served so far.
    const pal = [colours[0].c], err = colours.map((c) => dist(c.c, pal[0]))
    while (pal.length < 255 && pal.length < colours.length) { let best = 0, top = -1; for (let i = 0; i < colours.length; i++) { const s = err[i] * Math.sqrt(colours[i].n); if (s > top) { top = s; best = i } } pal.push(colours[best].c); for (let i = 0; i < colours.length; i++) err[i] = Math.min(err[i], dist(colours[i].c, colours[best].c)) }
    const near = new Uint8Array(32768)
    for (const c of colours) { let b = 0, bd = Infinity; pal.forEach((p, i) => { const d = dist(p, c.c); if (d < bd) { bd = d; b = i } }); near[c.k] = b }
    const out = [], u16 = (n) => out.push(n & 255, n >> 8)
    out.push(...new TextEncoder().encode('GIF89a')); u16(w); u16(h); out.push(0xf7, 0, 0)
    for (let i = 0; i < 256; i++) out.push(...(pal[i] ?? [0, 0, 0]).map((v) => Math.round(v)))
    out.push(0x21, 0xff, 11, ...new TextEncoder().encode('NETSCAPE2.0'), 3, 1, 0, 0, 0)
    const lzw = (px) => {
      const bytes = []; let cur = 0, bits = 0, size = 9, next = 258, dict = new Map()
      const put = (c) => { cur |= c << bits; bits += size; while (bits >= 8) { bytes.push(cur & 255); cur >>>= 8; bits -= 8 } }
      put(256); let p = px[0]
      for (let i = 1; i < px.length; i++) { const k = (p << 8) | px[i], hit = dict.get(k); if (hit !== undefined) { p = hit; continue } put(p); if (next === 4096) { put(256); dict = new Map(); next = 258; size = 9 } else { if (next === 1 << size) size++; dict.set(k, next++) } p = px[i] }
      put(p); put(257); if (bits > 0) bytes.push(cur & 255)
      return bytes
    }
    let prev = null
    pics.forEach((d, n) => {
      const ix = new Uint8Array(w * h); for (let i = 0; i < ix.length; i++) ix[i] = near[key(d, i * 4)]
      let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1
      if (prev) { x0 = w; y0 = h; x1 = 0; y1 = 0; for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) if (ix[y * w + q] !== prev[y * w + q]) { x0 = Math.min(x0, q); x1 = Math.max(x1, q); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } if (x1 < x0) { x0 = y0 = x1 = y1 = 0 } }
      const fw = x1 - x0 + 1, fh = y1 - y0 + 1, px = new Uint8Array(fw * fh)
      for (let y = 0; y < fh; y++) for (let q = 0; q < fw; q++) { const i = (y + y0) * w + q + x0; px[y * fw + q] = prev && prev[i] === ix[i] ? 255 : ix[i] }
      out.push(0x21, 0xf9, 4, 0x05); u16(Math.round(images[n].ms / 10)); out.push(255, 0, 0x2c); u16(x0); u16(y0); u16(fw); u16(fh); out.push(0, 8)
      const data = lzw(px); for (let i = 0; i < data.length; i += 255) { const part = data.slice(i, i + 255); out.push(part.length, ...part) } out.push(0)
      prev = ix
    })
    out.push(0x3b)
    return b64(new Blob([new Uint8Array(out)]))
  }, 900)
  writeFileSync(new URL('docs/demo.gif', root), Buffer.from(await makeGif, 'base64'))
  const mp4 = await studio.evaluate(async ([w, h]) => {
    const type = 'video/mp4;codecs=avc1.640028'
    if (!MediaRecorder.isTypeSupported(type)) throw new Error('This browser cannot write MP4.')
    const cv = document.querySelector('canvas'); cv.width = w; cv.height = h
    const x = cv.getContext('2d'); x.drawImage(images[0].img, 0, 0)
    const rec = new MediaRecorder(cv.captureStream(15), { mimeType: type, videoBitsPerSecond: 3_000_000 }), parts = []
    rec.ondataavailable = (e) => parts.push(e.data)
    const done = new Promise((r) => { rec.onstop = r }); rec.start()
    // Redraw steadily so a still picture still produces video frames.
    for (const f of images) { const end = performance.now() + f.ms; do { x.drawImage(f.img, 0, 0); await new Promise((r) => setTimeout(r, Math.max(1, Math.min(66, end - performance.now())))) } while (performance.now() < end) }
    rec.stop(); await done
    return b64(new Blob(parts, { type: 'video/mp4' }))
  }, [W, H])
  writeFileSync(new URL('docs/demo.mp4', root), Buffer.from(mp4, 'base64'))
  for (const f of ['docs/demo.gif', 'docs/demo.mp4']) console.log(f, (statSync(new URL(f, root)).size / 1e6).toFixed(1), 'MB')
} finally { await browser.close(); server.kill() }
