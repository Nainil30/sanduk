import { z } from 'zod'
import { DEFAULT_PROFILE, Profile, Trip, type DayWeather, type PlanInput } from './schema.ts'
import { parseTypedLine, typedToGarment } from './typed.ts'

/** Compact, readable scenario format used by tests and the command line. */
export const Fixture = z.object({
  trip: Trip.partial({ style: true, slotEdits: true, lockedIds: true, bannedIds: true }),
  profile: Profile.partial().optional(),
  closet: z.array(z.string()),
  weather: z.array(z.object({ low: z.number(), high: z.number(), rain: z.number().default(0), uv: z.number().nullable().default(3), wind: z.number().default(10), source: z.enum(['forecast', 'climate', 'manual']).default('forecast'), spread: z.number().default(1.5) })),
})
export type Fixture = z.infer<typeof Fixture>

const DAY_MS = 86_400_000
export function dayFrom(date: string, w: Fixture['weather'][number]): DayWeather {
  return { date, source: w.source, hours: Array.from({ length: 24 }, (_, h) => {
    // Coldest near 6am, warmest near 3pm.
    const f = h < 6 ? 0.12 : h <= 15 ? (1 - Math.cos((Math.PI * (h - 6)) / 9)) / 2 : (1 + Math.cos((Math.PI * (h - 15)) / 15)) / 2
    const feels = Math.round((w.low + (w.high - w.low) * f) * 10) / 10
    return { feels, feelsLow: feels - w.spread, feelsHigh: feels + w.spread, rainChance: w.rain, wind: w.wind, uv: w.uv === null ? null : h > 8 && h < 17 ? w.uv : 0 }
  }) }
}
export function fixtureToInput(raw: unknown): PlanInput {
  const f = Fixture.parse(raw)
  const closet = f.closet.map((line, i) => {
    const g = typedToGarment(parseTypedLine(line), `g${String(i + 1).padStart(3, '0')}`, '2026-01-01T00:00:00Z')
    if (!g) throw new Error(`Could not read closet item: ${line}`)
    return g
  })
  const start = Date.parse(`${f.trip.startDate}T00:00:00Z`)
  return {
    trip: { style: 'balanced', slotEdits: {}, lockedIds: [], bannedIds: [], ...f.trip }, profile: { ...DEFAULT_PROFILE, ...f.profile }, closet,
    weather: f.weather.map((w, i) => dayFrom(new Date(start + i * DAY_MS).toISOString().slice(0, 10), w)),
  }
}
