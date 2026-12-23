import type { Shape } from '../data/taxonomy.ts'
import { hexToOklab, oklabToHex } from '../engine/colour.ts'

/** Original placeholder drawings on a 100x100 board: outline path, then inner detail lines. */
const SHAPES: Record<Shape, readonly [string, string?]> = {
  tee: ['M34 14 L18 22 L8 42 L22 49 L27 41 L27 88 L73 88 L73 41 L78 49 L92 42 L82 22 L66 14 Q50 28 34 14Z', 'M34 14 Q50 34 66 14'],
  shirt: ['M36 12 L20 19 L9 66 L20 69 L28 42 L28 90 L72 90 L72 42 L80 69 L91 66 L80 19 L64 12 L50 22Z', 'M50 22 V90 M36 12 L42 28 L50 22 L58 28 L64 12 M56 42 h9 v9 h-9z'],
  polo: ['M36 14 L20 21 L9 41 L22 48 L28 40 L28 88 L72 88 L72 40 L78 48 L91 41 L80 21 L64 14 L50 24Z', 'M50 24 V42 M36 14 L42 28 L50 24 L58 28 L64 14'],
  knit: ['M35 13 L20 20 L8 70 L20 74 L28 46 L28 88 L72 88 L72 46 L80 74 L92 70 L80 20 L65 13 Q50 23 35 13Z', 'M28 82 H72 M35 13 Q50 30 65 13 M10 66 l12 3 M90 66 l-12 3'],
  hoodie: ['M34 20 Q34 6 50 6 Q66 6 66 20 L80 25 L92 72 L80 76 L72 50 L72 90 L28 90 L28 50 L20 76 L8 72 L20 25Z', 'M34 20 Q50 40 66 20 M46 30 V42 M54 30 V42 M37 62 H63 L67 78 H33Z'],
  jacket: ['M36 12 L20 19 L8 70 L20 74 L27 46 L27 86 L73 86 L73 46 L80 74 L92 70 L80 19 L64 12 L50 18Z', 'M50 18 V86 M27 79 H73 M34 58 l9 6 M66 58 l-9 6'],
  blazer: ['M38 10 L21 18 L9 74 L21 77 L28 48 L25 92 L49 92 L50 86 L51 92 L75 92 L72 48 L79 77 L91 74 L79 18 L62 10 L50 14Z', 'M38 10 L34 30 L50 56 L66 30 L62 10 M50 56 V86 M31 66 h11 M58 66 h11'],
  coat: ['M38 8 L22 15 L11 68 L22 71 L29 44 L24 96 L76 96 L71 44 L78 71 L89 68 L78 15 L62 8 L50 12Z', 'M38 8 L33 26 L50 44 L67 26 L62 8 M50 44 V96 M32 62 h10 M58 62 h10'],
  vest: ['M38 12 L28 17 Q34 34 27 46 L26 88 L74 88 L73 46 Q66 34 72 17 L62 12 Q50 18 38 12Z', 'M50 16 V88 M33 60 h9 M58 60 h9'],
  trousers: ['M32 8 H68 L74 94 H56 L50 34 L44 94 H26Z', 'M32 14 H68 M50 14 V34'],
  shorts: ['M28 22 H72 L80 72 H54 L50 44 L46 72 H20Z', 'M28 29 H72 M50 29 V44'],
  skirt: ['M36 18 H64 L80 82 Q50 90 20 82Z', 'M36 24 H64 M44 24 L38 84 M56 24 L62 84'],
  dress: ['M38 8 L42 8 Q50 20 58 8 L62 8 L66 26 L61 42 L80 92 Q50 98 20 92 L39 42 L34 26Z', 'M39 42 H61 M46 42 L38 93 M54 42 L62 93'],
  sneaker: ['M8 62 L10 38 L28 36 Q38 52 56 52 L82 58 Q94 62 93 74 L8 74Z M8 74 H93 Q93 82 86 82 H12 Q8 82 8 74Z', 'M30 40 l8 -4 M36 46 l8 -5 M43 50 l7 -5'],
  boot: ['M24 12 H54 L55 48 Q58 58 78 60 Q92 63 92 78 L22 78Z M22 78 H92 V86 H22Z', 'M24 20 H54 M47 28 h8 M47 36 h8'],
  loafer: ['M8 66 Q8 46 20 42 L36 46 Q50 54 66 54 Q92 56 93 72 L8 72Z M8 72 H93 V78 H28 V82 H8Z', 'M38 47 Q46 40 56 54'],
  sandal: ['M8 70 Q30 62 50 68 Q74 74 93 68 Q94 78 84 80 H16 Q8 79 8 70Z', 'M22 66 Q30 38 44 67 M56 69 Q66 44 82 70 M30 50 L64 54'],
  heel: ['M12 34 Q22 32 30 42 Q48 64 74 66 Q92 68 92 78 H58 Q34 74 22 56 L20 84 H14Z'],
  hat: ['M22 58 Q22 28 50 28 Q76 28 76 56 Q90 58 95 66 Q74 60 22 62Z', 'M50 28 V58'],
  beanie: ['M22 66 Q20 24 50 24 Q80 24 78 66Z M18 64 H82 V80 H18Z', 'M30 66 V80 M42 66 V80 M54 66 V80 M66 66 V80'],
  scarf: ['M30 12 Q50 24 70 12 Q78 24 66 32 L68 88 H52 L50 38 L44 74 H30 L36 34 Q22 26 30 12Z', 'M53 82 H67 M31 68 H45'],
  gloves: ['M26 88 V54 L16 44 Q14 34 22 36 L28 42 V20 Q32 14 35 20 V16 Q39 10 42 16 V20 Q46 16 48 22 V88Z M56 88 V26 Q58 18 62 24 V18 Q66 12 69 18 V22 Q73 16 76 24 V46 L82 40 Q90 38 86 48 L76 58 V88Z'],
  belt: ['M8 44 H92 V56 H8Z', 'M16 40 H34 V60 H16Z M25 50 H36 M60 50 h1 M68 50 h1 M76 50 h1'],
  bag: ['M20 40 H80 L86 86 H14Z', 'M34 40 Q34 16 50 16 Q66 16 66 40'],
  umbrella: ['M8 50 Q12 14 50 12 Q88 14 92 50 Q84 42 76 50 Q64 42 50 50 Q36 42 24 50 Q16 42 8 50Z', 'M50 12 V82 Q50 92 42 90 Q38 88 38 82'],
  glasses: ['M8 42 H44 Q46 64 28 64 Q10 64 8 42Z M56 42 H92 Q90 64 72 64 Q54 64 56 42Z', 'M44 46 Q50 42 56 46'],
  watch: ['M40 8 H60 L62 32 H38Z M38 68 H62 L60 92 H40Z M50 30 a20 20 0 1 0 .1 0Z', 'M50 40 V50 L57 54'],
  necklace: ['M46 72 L50 66 L54 72 L50 84Z', 'M18 14 Q22 60 50 66 Q78 60 82 14'],
  bangle: ['M50 24 a30 26 0 1 0 .1 0Z M50 34 a21 17 0 1 1 -.1 0Z'],
  earring: ['M18 48 Q32 30 46 48 L48 62 H16Z M54 48 Q68 30 82 48 L84 62 H52Z', 'M32 38 V22 M68 38 V22 M20 62 v8 M32 62 v10 M44 62 v8 M56 62 v8 M68 62 v10 M80 62 v8'],
  tikka: ['M50 56 a13 13 0 1 0 .1 0Z', 'M50 10 V56 M50 82 V92'],
  kurta: ['M37 8 L23 15 L10 62 L21 65 L30 38 L25 95 H75 L70 38 L79 65 L90 62 L77 15 L63 8 Q50 16 37 8Z', 'M50 13 V44 M37 8 Q50 22 63 8 M46 20 h1 M46 28 h1 M46 36 h1 M27 78 V95 M73 78 V95'],
  sherwani: ['M38 6 L23 13 L11 66 L22 69 L30 40 L24 96 H76 L70 40 L78 69 L89 66 L77 13 L62 6Z', 'M50 8 V96 M38 6 V13 H62 V6 M46 22 h1 M46 32 h1 M46 42 h1 M46 52 h1 M54 22 L62 40 M12 60 l11 3 M88 60 l-11 3'],
  dhoti: ['M30 12 H70 Q80 52 68 92 L54 90 Q52 60 50 44 Q48 60 46 90 L32 92 Q20 52 30 12Z', 'M40 12 Q46 40 34 88 M60 12 Q54 40 66 88 M50 12 V44'],
  saree: ['M40 10 L62 10 L68 34 L80 92 Q50 98 20 92 L34 40Z', 'M62 10 Q36 30 32 48 M66 20 Q42 40 26 74 M50 50 L46 94 M56 50 L56 94 M62 48 L66 93'],
  lehenga: ['M38 16 H62 L92 86 Q50 98 8 86Z', 'M37 21 H63 M44 21 L30 90 M50 21 V93 M56 21 L70 90 M12 79 Q50 91 88 79'],
  blouse: ['M34 26 L18 32 L12 54 L26 58 L30 48 L30 76 H70 L70 48 L74 58 L88 54 L82 32 L66 26 Q50 48 34 26Z', 'M30 70 H70'],
  dupatta: ['M22 10 Q36 50 24 92 H42 Q52 52 40 10Z M58 10 Q70 50 60 92 H78 Q88 50 76 10Z', 'M25 84 H41 M61 84 H77'],
  safa: ['M16 60 Q18 24 50 20 Q82 24 84 60 Q50 74 16 60Z M72 26 Q86 8 80 34Z', 'M18 52 Q48 24 80 44 M22 60 Q50 34 84 56 M30 34 Q56 40 70 64'],
  jutti: ['M8 62 Q12 48 24 48 L44 52 Q66 64 86 54 Q96 46 94 58 Q92 76 76 76 H10Z', 'M44 52 Q54 62 72 62'],
  socks: ['M34 10 H56 V54 Q58 60 74 68 Q82 82 66 86 Q44 86 34 66Z', 'M34 19 H56'],
  underwear: ['M18 30 H82 L78 68 H56 L50 58 L44 68 H22Z', 'M18 37 H82'],
  tie: ['M42 10 H58 L55 24 L64 74 L50 92 L36 74 L45 24Z', 'M45 24 H55'],
}
const shade = (hex: string, by: number): string => { const c = hexToOklab(hex); return oklabToHex({ ...c, l: Math.min(0.99, Math.max(0.03, c.l + by)) }) }
const safeHex = (h: string): string => (/^#[0-9a-f]{6}$/i.test(h) ? h : '#8c8f94')

export function garmentSvg(shape: Shape, colours: readonly string[], pattern: string): string {
  const base = safeHex(colours[0] ?? '#8c8f94'), light = hexToOklab(base).l > 0.55
  const line = shade(base, light ? -0.2 : 0.2), second = colours[1] ? safeHex(colours[1]) : shade(base, light ? -0.14 : 0.16)
  const [d, detail] = SHAPES[shape]
  const id = `p${shape}${base.slice(1)}${second.slice(1)}${pattern}`
  const pat = pattern === 'stripe' ? `<pattern id="${id}" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="${base}"/><rect width="9" height="3" fill="${second}"/></pattern>`
    : pattern === 'check' ? `<pattern id="${id}" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${base}"/><rect width="14" height="4" fill="${second}" opacity=".6"/><rect width="4" height="14" fill="${second}" opacity=".6"/></pattern>`
    : pattern === 'print' ? `<pattern id="${id}" width="15" height="15" patternUnits="userSpaceOnUse"><rect width="15" height="15" fill="${base}"/><circle cx="4" cy="4" r="2.4" fill="${second}"/><circle cx="11" cy="11" r="1.7" fill="${second}"/></pattern>`
    : pattern === 'embroidered' ? `<pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="${base}"/><path d="M6 2 L8 6 L6 10 L4 6Z" fill="#c9a13b" opacity=".75"/></pattern>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-hidden="true">${pat ? `<defs>${pat}</defs>` : ''}<path d="${d}" fill="${pat ? `url(#${id})` : base}" stroke="${line}" stroke-width="1.4" stroke-linejoin="round" fill-rule="evenodd"/>${detail ? `<path d="${detail}" fill="none" stroke="${line}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>` : ''}</svg>`
}
