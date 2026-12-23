import { useMemo, type ReactNode } from 'react'
import { typeOf } from '../data/taxonomy.ts'
import { NAMED_COLOURS } from '../engine/colour.ts'
import type { Garment } from '../model/schema.ts'
import { garmentSvg } from './art.ts'
import { usePhoto } from './hooks.ts'

export const altFor = (g: Garment): string => [g.colours.map((c) => c.name).join(' and '), g.pattern === 'solid' ? '' : g.pattern, typeOf(g.type).label.toLowerCase()].filter(Boolean).join(' ')
export function GarmentPic({ g }: { g: Garment }) {
  const url = usePhoto(g.photoId)
  const svg = useMemo(() => garmentSvg(typeOf(g.type).shape, g.colours.map((c) => c.hex), g.pattern), [g])
  if (g.photoId && url) return <span className="art"><img src={url} alt={altFor(g)} /></span>
  return <span className="art" role="img" aria-label={altFor(g)} dangerouslySetInnerHTML={{ __html: svg }} />
}
export function Chips<T extends string>({ options, value, onChange, label }: { options: readonly (readonly [T, string])[]; value: T | readonly T[]; onChange: (v: T) => void; label: string }) {
  const on = (v: T): boolean => (Array.isArray(value) ? value.includes(v) : value === v)
  return <div role="group" aria-label={label} className="flex flex-wrap gap-2">{options.map(([v, text]) => <button type="button" key={v} className="chip" aria-pressed={on(v)} onClick={() => onChange(v)}>{text}</button>)}</div>
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block"><span className="lbl">{label}</span>{children}{hint && <span className="block text-sm text-soft mt-1">{hint}</span>}</label>
}
export const Swatch = ({ hex, name }: { hex: string; name: string }) => <span className="inline-flex items-center gap-1.5"><span className="inline-block size-4 rounded-sm border border-line" style={{ background: hex }} aria-hidden="true" />{name}</span>
export const COLOUR_NAMES = Object.keys(NAMED_COLOURS)
