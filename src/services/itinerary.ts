import { OCCASIONS } from '../data/occasions.ts'
import type { Part, TripActivity } from '../model/schema.ts'

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const KEYS = OCCASIONS.flatMap((o) => o.keywords.map((k) => ({ k, id: o.id }))).sort((a, b) => b.k.length - a.k.length || (a.k < b.k ? -1 : 1))
const word = (text: string, k: string): boolean => new RegExp(`(^|[^a-z])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es)?(?=$|[^a-z])`).test(text)

export function findDate(line: string, dates: readonly string[]): string | null {
  const s = line.toLowerCase()
  const isoHit = /\d{4}-\d{2}-\d{2}/.exec(s)?.[0]
  if (isoHit) return dates.includes(isoHit) ? isoHit : null
  const n = /\bday\s*(\d{1,2})\b/.exec(s)
  if (n) return dates[Number(n[1]) - 1] ?? null
  const md = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/.exec(s), dm = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/.exec(s)
  const m = md ? [md[1]!, md[2]!] : dm ? [dm[2]!, dm[1]!] : null
  if (m) { const tail = `-${String(MONTHS.indexOf(m[0]!) + 1).padStart(2, '0')}-${m[1]!.padStart(2, '0')}`; return dates.find((d) => d.endsWith(tail)) ?? null }
  const wd = /\b(sun|mon|tue|wed|thu|fri|sat)(day|nesday|rsday|sday|urday|s|rs)?\b/.exec(s)
  if (wd) return dates.find((d) => new Date(`${d}T00:00:00Z`).getUTCDay() === DAYS.indexOf(wd[1]!)) ?? null
  return null
}
export function findPart(line: string): Part | null {
  const s = line.toLowerCase()
  const t = /\b(\d{1,2})(?::\d{2})?\s*(am|pm)\b/.exec(s)
  if (t) { const h = (Number(t[1]) % 12) + (t[2] === 'pm' ? 12 : 0); return h < 11 ? 'morning' : h < 17 ? 'day' : 'evening' }
  if (/\b(morning|breakfast|sunrise|dawn)\b/.test(s)) return 'morning'
  if (/\b(evening|night|dinner|sunset|tonight|eve)\b/.test(s)) return 'evening'
  if (/\b(afternoon|lunch|noon|midday)\b/.test(s)) return 'day'
  return null
}
export function findOccasion(line: string): string | null { const s = line.toLowerCase(); return KEYS.find(({ k }) => word(s, k))?.id ?? null }

/** On-device itinerary reader. Text is only matched against known words, so it cannot change how the app behaves. */
export function parseItinerary(text: string, dates: readonly string[]): TripActivity[] {
  let date = dates[0] ?? null
  const out: TripActivity[] = []
  for (const raw of text.slice(0, 20_000).split(/\n|;|(?<=[a-z])\.\s/)) {
    const line = raw.trim()
    if (!line) continue
    const found = findDate(line, dates)
    if (found) date = found
    for (const piece of line.split(/,|\bthen\b|\band\b|\+/i)) {
      const occasion = findOccasion(piece)
      if (!occasion || !date) continue
      const evening = ['nice-dinner', 'casual-evening', 'party', 'nye', 'sangeet', 'indian-reception', 'rehearsal'].includes(occasion)
      const part = findPart(piece) ?? (line.includes(',') ? null : findPart(line)) ?? (evening ? 'evening' : occasion === 'hike' ? 'morning' : 'day')
      if (out.some((a) => a.date === date && a.part === part)) continue
      out.push({ id: `${date}-${part}`, date, part, occasion, label: piece.replace(/^[\s:–-]+|[\s:–-]+$/g, '').slice(0, 60), dressLevel: null, canChangeBefore: true })
    }
  }
  return out
}
