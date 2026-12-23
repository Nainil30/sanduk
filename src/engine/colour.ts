export interface Oklch { l: number; c: number; h: number }
export interface Oklab { l: number; a: number; b: number }

const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const toGamma = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)

export function rgbToOklab(r255: number, g255: number, b255: number): Oklab {
  const r = toLinear(r255 / 255), g = toLinear(g255 / 255), b = toLinear(b255 / 255)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  }
}
export function oklabToHex({ l, a, b }: Oklab): string {
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  const ch = [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S]
  return '#' + ch.map((v) => Math.round(Math.min(1, Math.max(0, toGamma(Math.max(0, v)))) * 255).toString(16).padStart(2, '0')).join('')
}
export function hexToOklab(hex: string): Oklab {
  const n = Number.parseInt(hex.slice(1), 16)
  return rgbToOklab((n >> 16) & 255, (n >> 8) & 255, n & 255)
}
const lchCache = new Map<string, Oklch>()
/** Cached because scoring asks for the same few garment colours thousands of times. */
export function hexToOklch(hex: string): Oklch {
  const hit = lchCache.get(hex)
  if (hit) return hit
  const { l, a, b } = hexToOklab(hex)
  const out: Oklch = { l, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 }
  lchCache.set(hex, out)
  return out
}
export const hueGap = (a: number, b: number): number => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d }

/** Greys, navy, denim, browns and beiges go with almost everything. */
export function isNeutral({ l, c, h }: Oklch): boolean {
  if (c < 0.04) return true
  if (h > 235 && h < 290 && c < 0.1 && l < 0.5) return true
  if (h > 35 && h < 105 && c < 0.085) return true
  return h > 110 && h < 135 && c < 0.06
}

export const NAMED_COLOURS: Readonly<Record<string, string>> = {
  black: '#1c1c1e', charcoal: '#3b3d42', grey: '#8c8f94', 'light grey': '#c9cbce', white: '#f7f7f5', cream: '#f1e8d3', beige: '#d9c6a5', tan: '#c19a6b', khaki: '#b5a27a', camel: '#b98748', brown: '#6b4630', navy: '#232f4f', blue: '#2f62b5', 'light blue': '#a9c8e8', denim: '#48658a', teal: '#1f7a7a', turquoise: '#3dbfbf', green: '#2e7d46', olive: '#6b6b3a', mint: '#b4dfc4', yellow: '#f0c52c', mustard: '#cf9b22', orange: '#e27a2c', rust: '#a9502c', red: '#c22f33', maroon: '#6d1f2c', pink: '#ec9dbb', magenta: '#c2307f', purple: '#6d4094', lavender: '#bfaee0', gold: '#c9a13b', silver: '#b9bcc2',
}
export function colourName(hex: string): string {
  const x = hexToOklab(hex)
  let best = 'grey', bestD = Infinity
  for (const [name, value] of Object.entries(NAMED_COLOURS)) {
    if (name === 'silver' || name === 'gold') continue
    const y = hexToOklab(value)
    const d = (x.l - y.l) ** 2 + 3 * ((x.a - y.a) ** 2 + (x.b - y.b) ** 2)
    if (d < bestD) { best = name; bestD = d }
  }
  return best
}

export interface Harmony { score: number; kind: 'neutral' | 'accent' | 'tonal' | 'analogous' | 'contrast' | 'busy' }
export function harmony(hexes: readonly string[], festive: boolean): Harmony {
  const all = hexes.map(hexToOklch)
  const bright = all.filter((x) => !isNeutral(x))
  if (bright.length === 0) {
    const ls = all.map((x) => x.l)
    const spread = Math.max(...ls) - Math.min(...ls)
    return { score: spread > 0.18 ? 0.9 : 0.74, kind: 'neutral' }
  }
  const hues: number[] = []
  for (const x of bright) if (!hues.some((h) => hueGap(h, x.h) < 25)) hues.push(x.h)
  if (hues.length === 1) return bright.length === 1 ? { score: 1, kind: 'accent' } : { score: 0.88, kind: 'tonal' }
  if (hues.length === 2) {
    const gap = hueGap(hues[0]!, hues[1]!)
    if (gap <= 60) return { score: 0.85, kind: 'analogous' }
    const loud = bright.filter((x) => x.c > 0.12).length
    const base = gap >= 140 ? 0.74 : 0.55
    return { score: Math.max(loud > 1 ? base - 0.1 : base, festive ? 0.85 : 0), kind: 'contrast' }
  }
  return { score: festive ? 0.72 : 0.32, kind: 'busy' }
}
