import { typeOf } from '../data/taxonomy.ts'
import { colourName, NAMED_COLOURS } from '../engine/colour.ts'
import type { Garment, GarmentColour, TagSource } from './schema.ts'

const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1)
export const namedColour = (name: string): GarmentColour => ({ hex: NAMED_COLOURS[name] ?? NAMED_COLOURS.grey!, name: NAMED_COLOURS[name] ? name : 'grey', share: 1 })
export const defaultName = (type: string, colours: readonly GarmentColour[]): string => `${cap(colours[0]?.name ?? 'grey')} ${typeOf(type).label.toLowerCase()}`

/** Everything the engine needs that follows from the type. */
export function typeDefaults(type: string): Pick<Garment, 'type' | 'slot' | 'material' | 'formality' | 'warmth' | 'waterResistance' | 'breathability' | 'activities' | 'tradition' | 'bulk' | 'wearsBeforeWash'> {
  const t = typeOf(type)
  return { type, slot: t.slot, material: t.material, formality: t.formality, warmth: t.warmth, waterResistance: t.water, breathability: t.breath, activities: [...t.activities], tradition: t.tradition, bulk: t.bulk, wearsBeforeWash: t.wears }
}

export function makeGarment(id: string, type: string, colours: GarmentColour[], createdAt: string, source: TagSource = 'default', extra: Partial<Garment> = {}): Garment {
  const cs = colours.length > 0 ? colours : [namedColour('grey')]
  return {
    id, ...typeDefaults(type), name: defaultName(type, cs), colours: cs, pattern: 'solid', quantity: 1, fit: 'unknown', fitNote: '', favourite: false, status: 'available', affinity: 0,
    tags: { type: { source, confidence: source === 'default' ? 0.2 : 0.9 }, colours: { source, confidence: 0.8 } }, photoId: null, sourceFile: null, ref: null, createdAt, ...extra,
  }
}

const isUser = (g: Garment, field: string): boolean => g.tags[field]?.source === 'user'
const DERIVED = ['material', 'formality', 'warmth', 'waterResistance', 'breathability', 'activities', 'tradition', 'bulk', 'wearsBeforeWash'] as const

/** Apply a user edit. Changing the type refreshes its defaults, except for anything the user has already set. */
export function editGarment(g: Garment, patch: Partial<Garment>): Garment {
  const tags = { ...g.tags }
  let next: Garment = { ...g }
  if (patch.type && patch.type !== g.type) {
    const d = typeDefaults(patch.type)
    next = { ...next, type: patch.type, slot: d.slot }
    for (const f of DERIVED) if (!isUser(g, f)) next = { ...next, [f]: d[f] }
    if (!isUser(g, 'name')) next.name = defaultName(patch.type, patch.colours ?? g.colours)
  } else if (patch.colours && !isUser(g, 'name')) next.name = defaultName(g.type, patch.colours)
  for (const key of Object.keys(patch)) tags[key] = { source: 'user', confidence: 1 }
  return { ...next, ...patch, slot: next.slot, tags }
}

export interface MachineTags { type?: string | undefined; name?: string | undefined; colours?: GarmentColour[] | undefined; pattern?: Garment['pattern'] | undefined; material?: Garment['material'] | undefined; formality?: number | undefined; warmth?: number | undefined; waterResistance?: number | undefined }
/** Apply automatic tags. Anything the user has edited always wins. */
export function applyMachineTags(g: Garment, m: MachineTags, source: 'llm' | 'photo', confidence: number): Garment {
  let next: Garment = { ...g, tags: { ...g.tags } }
  if (m.type && !isUser(g, 'type')) {
    const d = typeDefaults(m.type)
    next.type = m.type; next.slot = d.slot
    for (const f of DERIVED) if (!isUser(g, f)) next = { ...next, [f]: d[f] }
  }
  const set = (field: keyof MachineTags & keyof Garment): void => {
    if (m[field] === undefined || isUser(g, field)) return
    next = { ...next, [field]: m[field] }
    next.tags[field] = { source, confidence }
  }
  if (m.type && !isUser(g, 'type')) next.tags.type = { source, confidence }
  set('colours'); set('pattern'); set('material'); set('formality'); set('warmth'); set('waterResistance')
  if (!isUser(g, 'name')) next.name = m.name?.trim().slice(0, 80) || defaultName(next.type, next.colours)
  return next
}
export { colourName }
