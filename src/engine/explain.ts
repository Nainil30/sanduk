import { OCCASIONS } from '../data/occasions.ts'
import type { Gap, PlannedSlot } from './types.ts'

export type Units = 'C' | 'F'
export const temp = (c: number, u: Units): string => (u === 'F' ? `${Math.round((c * 9) / 5 + 32)}°F` : `${Math.round(c)}°C`)
export const tempRange = (a: number, b: number, u: Units): string => { const x = temp(a, u), y = temp(b, u); return x === y ? x : `${x.slice(0, -2)}–${y}` }
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const weekday = (iso: string): string => DAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]!
export const lower = (s: string): string => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s)
/** Occasion names, keeping proper nouns and anything the user typed. */
const event = (s: string): string => (/^(Hindu|Indian|US|New|Flight or|Haldi|Mehndi|Sangeet|Baraat)/.test(s) ? (s.startsWith('Flight') ? 'travel' : s) : OCCASIONS.some((o) => o.label === s) ? lower(s) : s)
const list = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]!}`)
const pct = (n: number): string => `${Math.round(n * 100)}%`

/** Template sentences built only from engine facts. */
export function explain(slot: PlannedSlot, nameOf: (id: string) => string, units: Units): { headline: string; details: string[] } {
  const name = (id: string): string => lower(nameOf(id))
  const lead: string[] = [], details: string[] = []
  for (const f of slot.facts) {
    switch (f.kind) {
      case 'compromise': lead.push({ rain: 'Closest match, but it will not keep you dry.', formality: 'Closest match, but not quite the right dress level.', cold: 'Closest match, but you may feel cold.', heat: 'Closest match, but you may feel hot.', footwear: 'Closest match, but the shoes are not ideal for this.' }[f.unmet]); break
      case 'same-outfit': lead.push('Stay in what you are already wearing.'); break
      case 'add-layer': lead.push(f.insteadOf.length > 0 ? `Same base, but swap the ${list(f.insteadOf.map(name))} for the ${list(f.itemIds.map(name))}.` : `Same outfit, plus the ${list(f.itemIds.map(name))} for a ${temp(f.coldC, units)} low.`); break
      case 'rain': lead.push(`${pct(f.chance)} chance of rain, so take the ${name(f.itemId)}.`); break
      case 'layer': lead.push(`The ${name(f.itemId)} handles a ${temp(f.coldC, units)} low.`); break
      case 'shoes': lead.push(`The ${name(f.itemId)} ${/(s|S)$/.test(nameOf(f.itemId)) ? 'suit' : 'suits'} ${{ walking: 'a lot of walking', hiking: 'the trail', beach: 'sand and water', gym: 'a workout', dancing: 'dancing', snow: 'snow' }[f.activity] ?? f.activity}.`); break
      case 'dress': lead.push(`Dressed for ${event(f.label)}.`); break
      case 'reuse': details.push(`Wears the ${name(f.itemId)} again from ${weekday(f.date)}, which keeps the bag small.`); break
      case 'rule': details.push(f.reason); break
      case 'missed-rule': details.push(`Worth knowing: ${f.reason}`); break
      case 'warm-side': details.push('This may feel warm if you are outside for long.'); break
      case 'colour': details.push({ neutral: 'Neutral colours that all work together.', accent: 'One colour stands out against neutrals.', tonal: 'Shades of one colour.', analogous: 'Colours that sit close together.', contrast: 'Two contrasting colours.', busy: 'A colourful mix.' }[f.harmony] ?? ''); break
      case 'weather': break
    }
  }
  const headline = lead.slice(0, 2).join(' ') || details.shift() || 'Comfortable and suitable for the weather.'
  return { headline, details: [...lead.slice(2), ...details].filter(Boolean) }
}

export function gapText(g: Gap, units: Units): string {
  const more = g.slotKeys.length - 1
  const forWhat = event(g.occasion) + (more > 0 ? `, and ${more} other ${more === 1 ? 'time' : 'times'}` : '')
  const problem: Record<Gap['constraint'], string> = {
    'missing-top': 'Your available closet has no top.', 'missing-bottom': 'Your available closet has nothing for your lower half.', 'missing-shoes': 'Your available closet has no shoes.',
    cold: `Nothing you own is warm enough for ${temp(g.coldC, units)} (${forWhat}).`, heat: `Nothing you own is light enough for ${temp(g.warmC, units)} (${forWhat}).`,
    rain: g.severity === 'note' ? `There is a ${pct(g.rainChance)} chance of rain and nothing waterproof to bring (${forWhat}).` : `Nothing you own covers rain at ${temp(g.coldC, units)} (${forWhat}).`,
    formality: `Nothing you own fully matches the dress level for ${forWhat}.`, footwear: `You have no suitable shoes for ${forWhat}.`, rule: `Nothing you own meets the safety needs of ${forWhat}.`,
    pinned: 'An item you pinned is no longer available.', combination: `No complete outfit works for ${forWhat}.`,
    'shoe-limit': `Your shoe limit leaves nothing suitable for ${forWhat}.`, bag: `Your bag is too small to include an outfit for ${forWhat}.`, 'clean-clothes': `You run out of clean clothes by ${forWhat}.`, 'no-change': `You said you cannot change before ${forWhat}, and nothing works for both.`, 'locked-bag': 'This does not all fit in your bag.',
  }
  return `${problem[g.constraint]} What would fix it: ${g.fix}.`
}
