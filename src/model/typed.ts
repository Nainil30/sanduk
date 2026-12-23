import { TAXONOMY, typeOf } from '../data/taxonomy.ts'
import { NAMED_COLOURS } from '../engine/colour.ts'
import { makeGarment, namedColour } from './garment.ts'
import type { Garment } from './schema.ts'

const COLOUR_ALIASES: Readonly<Record<string, string>> = { gray: 'grey', 'light gray': 'light grey', 'dark grey': 'charcoal', 'dark gray': 'charcoal', 'dark blue': 'navy', 'sky blue': 'light blue', 'pale blue': 'light blue', 'royal blue': 'blue', 'dark green': 'green', ivory: 'cream', 'off-white': 'cream', 'off white': 'cream', burgundy: 'maroon', wine: 'maroon', 'dark brown': 'brown', sand: 'beige', stone: 'beige', golden: 'gold', violet: 'purple', peach: 'orange', coral: 'orange', lilac: 'lavender', fuchsia: 'magenta' }
const PATTERN_WORDS: readonly (readonly [string, Garment['pattern']])[] = [['striped', 'stripe'], ['stripe', 'stripe'], ['checked', 'check'], ['check', 'check'], ['plaid', 'check'], ['tartan', 'check'], ['floral', 'print'], ['printed', 'print'], ['graphic', 'print'], ['patterned', 'print'], ['embroidered', 'embroidered'], ['zari', 'embroidered']]
const MATERIAL_WORDS: readonly (readonly [string, Garment['material']])[] = [['merino', 'wool'], ['wool', 'wool'], ['linen', 'linen'], ['silk', 'silk'], ['leather', 'leather'], ['suede', 'leather'], ['polyester', 'synthetic'], ['nylon', 'synthetic'], ['synthetic', 'synthetic'], ['cotton', 'cotton'], ['denim', 'denim'], ['down', 'down']]
const NUMBER_WORDS: Readonly<Record<string, number>> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }

const KEYWORDS = TAXONOMY.flatMap((t) => t.keywords.map((k) => ({ k, id: t.id }))).sort((a, b) => b.k.length - a.k.length || (a.k < b.k ? -1 : 1))
const COLOURS = [...Object.keys(NAMED_COLOURS), ...Object.keys(COLOUR_ALIASES)].sort((a, b) => b.length - a.length || (a < b ? -1 : 1))
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const hasWord = (text: string, word: string): boolean => new RegExp(`(^|[^a-z])${escape(word)}s?(?=$|[^a-z])`).test(text)

export interface TypedItem { text: string; type: string | null; colours: string[]; pattern: Garment['pattern']; material: Garment['material'] | null; quantity: number; unsure: boolean }

export function parseTypedLine(raw: string): TypedItem {
  // "(check)" at the end means "not sure", not a checked pattern.
  const text = raw.trim().replace(/\s*\(\s*check\s*\)$/i, '')
  const unsure = text !== raw.trim()
  let s = ` ${text.toLowerCase()} `
  let quantity = 1
  const num = /^\s*(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\s*(x|pairs? of|pairs?)?\s+/.exec(s)
  if (num) { quantity = Math.min(50, Math.max(1, NUMBER_WORDS[num[1]!] ?? Number(num[1]))); s = ' ' + s.slice(num[0].length) }
  const type = KEYWORDS.find(({ k }) => hasWord(s, k))?.id ?? null
  const colours: string[] = []
  let rest = s
  for (const c of COLOURS) if (hasWord(rest, c)) {
    const name = COLOUR_ALIASES[c] ?? c
    if (!colours.includes(name)) colours.push(name)
    rest = rest.replace(c, ' ')
  }
  colours.sort((a, b) => { const at = (n: string): number => Math.min(...[n, ...Object.keys(COLOUR_ALIASES).filter((k) => COLOUR_ALIASES[k] === n)].map((k) => { const i = s.indexOf(k); return i < 0 ? 9999 : i })); return at(a) - at(b) })
  // In "navy denim jeans", denim is the fabric. On its own it is also the colour.
  if (colours.length > 1 && colours.includes('denim')) colours.splice(colours.indexOf('denim'), 1)
  return { text, unsure, type, colours, quantity, pattern: PATTERN_WORDS.find(([w]) => hasWord(s, w))?.[1] ?? 'solid', material: MATERIAL_WORDS.find(([w]) => hasWord(s, w))?.[1] ?? null }
}
export const parseTyped = (text: string): TypedItem[] => text.split(/[\n,;]+|\s+and\s+(?=[a-z])/i).map((x) => x.trim()).filter(Boolean).slice(0, 300).map(parseTypedLine)

const DEFAULT_COLOUR: Readonly<Record<string, string>> = { jeans: 'denim', denimjacket: 'denim', hikingpants: 'khaki', umbrella: 'black', sunglasses: 'black', belt: 'brown', dressshoes: 'black', loafers: 'brown', boots: 'brown', hikingboots: 'brown', socks: 'grey', underwear: 'grey', kolhapuri: 'tan', mojari: 'gold', jhumka: 'gold', bangles: 'gold', maangtikka: 'gold', necklace: 'gold', earrings: 'gold', watch: 'silver' }
export function typedToGarment(item: TypedItem, id: string, createdAt: string): Garment | null {
  if (!item.type) return null
  const colours = item.colours.length > 0 ? item.colours : [DEFAULT_COLOUR[item.type] ?? 'grey']
  const cs = colours.slice(0, 3).map((c, i, all) => ({ ...namedColour(c), share: i === 0 ? 1 - 0.2 * (all.length - 1) : 0.2 }))
  const clean = item.text.replace(/^\s*(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\s*(x|pairs? of|pairs?)?\s+/i, '')
  const g = makeGarment(id, item.type, cs, createdAt, 'typed', { quantity: item.quantity, pattern: item.pattern, name: (clean[0]?.toUpperCase() ?? '') + clean.slice(1, 100) })
  if (item.unsure) g.tags.type = { source: 'typed', confidence: 0.5 }
  if (item.material) g.material = item.material
  g.tags.colours = { source: 'typed', confidence: item.colours.length > 0 ? 0.95 : 0.3 }
  if (/flannel/i.test(item.text)) { g.warmth = 0.27; g.formality = 2.6; g.breathability = 1 }
  if (item.material === 'linen') g.warmth = Math.max(0.05, Math.round((typeOf(item.type).warmth - 0.05) * 100) / 100)
  return g
}
