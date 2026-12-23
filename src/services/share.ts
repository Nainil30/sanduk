import { APP_NAME } from '../config/app.ts'
import { typeOf } from '../data/taxonomy.ts'
import { explain, tempRange, weekday, type Units } from '../engine/explain.ts'
import type { Plan } from '../engine/types.ts'
import type { Garment, Trip } from '../model/schema.ts'
import { garmentSvg } from '../ui/art.ts'
import { db } from './db.ts'
import { toBase64 } from './image.ts'

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
/** One self-contained file: open it on a phone with no signal and no app. */
export async function planHtml(trip: Trip, plan: Plan, byId: ReadonlyMap<string, Garment>, units: Units): Promise<Blob> {
  const pics = new Map<string, string>()
  for (const { id } of plan.packing.items) {
    const g = byId.get(id)
    if (!g) continue
    const photo = g.photoId ? await db.photos.get(g.photoId) : undefined
    if (photo) {
      const b = await createImageBitmap(photo.cutout), k = Math.min(1, 260 / Math.max(b.width, b.height))
      const c = new OffscreenCanvas(Math.round(b.width * k), Math.round(b.height * k)); c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height)
      const small = await c.convertToBlob({ type: 'image/webp', quality: 0.8 })
      pics.set(id, `<img alt="" src="data:${small.type};base64,${await toBase64(small)}">`)
    } else pics.set(id, garmentSvg(typeOf(g.type).shape, g.colours.map((x) => x.hex), g.pattern))
  }
  const name = (id: string): string => byId.get(id)?.name ?? ''
  const slots = plan.slots.map((s, i) => `${i === 0 || plan.slots[i - 1]!.date !== s.date ? `<h2>${weekday(s.date)}, ${esc(s.date.slice(5))}</h2>` : ''}<h3>${s.part[0]!.toUpperCase() + s.part.slice(1)}: ${esc(s.label)} <small>${tempRange(s.need.coldC, s.need.warmC, units)}</small></h3>${s.outfit ? `<p>${esc(explain(s, name, units).headline)}</p><div class="b">${s.outfit.itemIds.map((id) => `<figure>${pics.get(id) ?? ''}<figcaption>${esc(name(id))}</figcaption></figure>`).join('')}</div>${s.backup ? `<p><b>If ${s.backup.reason === 'rain' ? 'it rains' : 'it turns cold'}:</b> ${esc(s.backup.addItemIds.map(name).join(', '))}</p>` : ''}` : '<p>No suitable outfit in the closet.</p>'}`).join('')
  const list = [...plan.packing.items.map((i) => `${name(i.id)}${i.count > 1 ? ` × ${i.count}` : ''}${i.wearOnTravel ? ' (wear to travel)' : ''}`), ...plan.packing.reminders.map((r) => `${r.label} × ${r.count}`)].map((t) => `<li><label><input type="checkbox"> ${esc(t)}</label></li>`).join('')
  return new Blob([`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(trip.name)}</title><style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui;max-width:640px;margin:auto;padding:20px}h1,h2,h3{font-family:Georgia,serif;line-height:1.2}h2{margin-top:2em;border-top:1px solid #8886;padding-top:.6em}small{font:14px system-ui;opacity:.75}.b{display:flex;flex-wrap:wrap;gap:8px;background:#8882;border-radius:10px;padding:10px}figure{margin:0;width:92px;text-align:center;font-size:13px;line-height:1.2}figure img,figure svg{width:88px;height:96px;object-fit:contain}ul{list-style:none;padding:0}li{padding:8px 0;border-bottom:1px solid #8883}input{width:20px;height:20px;vertical-align:middle;margin-right:8px}</style><h1>${esc(trip.name)}</h1><h2>Packing list</h2><ul>${list}</ul>${slots}<p><small>Made with ${APP_NAME}. Weather: Open-Meteo, CC BY 4.0.</small></p></html>`], { type: 'text/html' })
}
