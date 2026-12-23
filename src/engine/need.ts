import { WARMTH, WARMTH_TARGETS } from '../config/engine.ts'
import { occasionOf, PART_HOURS } from '../data/occasions.ts'
import { PARTS, type DayWeather, type Profile, type Trip } from '../model/schema.ts'
import type { PlanSlot, SlotNeed } from './types.ts'

const DAY_MS = 86_400_000
const toUtc = (iso: string): number => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))
export function tripDates(start: string, end: string): string[] {
  const out: string[] = []
  for (let t = toUtc(start); t <= toUtc(end) && out.length < 60; t += DAY_MS) out.push(new Date(t).toISOString().slice(0, 10))
  return out
}

export function buildSlots(trip: Trip): PlanSlot[] {
  const dates = tripDates(trip.startDate, trip.endDate)
  const slots: PlanSlot[] = []
  dates.forEach((date, dayIndex) => {
    const acts = trip.activities.filter((a) => a.date === date)
    const at = (part: string) => acts.find((a) => a.part === part)
    const hasTravel = acts.some((a) => a.occasion === 'travel' || a.occasion === 'roadtrip')
    for (const part of PARTS) {
      const act = at(part)
      let occasionId = act?.occasion ?? null
      if (!occasionId && !hasTravel && dates.length > 1) {
        if (dayIndex === 0 && part === 'morning') occasionId = 'travel'
        if (dayIndex === dates.length - 1 && part === 'evening') occasionId = 'travel'
      }
      if (!occasionId && part === 'day') occasionId = trip.defaultDay
      if (!occasionId && part === 'evening') occasionId = trip.defaultEvening
      if (!occasionId) continue
      const occasion = occasionOf(occasionId)
      const level = act?.dressLevel ?? null
      const base = PART_HOURS[part]
      const startsDay = part === 'day' && !slots.some((s) => s.date === date)
      slots.push({
        key: `${date}:${part}`, date, dayIndex, part, occasion,
        label: act?.label || occasion.label,
        formality: level === null ? occasion.formality : [Math.max(0, level - 0.6), Math.min(5, level + 0.75)],
        hours: occasion.hours[part] ?? (startsDay ? [9, base[1]] : base),
        canChangeBefore: act?.canChangeBefore ?? true,
        planned: Boolean(act),
      })
    }
  })
  return slots
}

export function warmthTarget(tempC: number): readonly [number, number] {
  const rows = WARMTH_TARGETS
  const first = rows[0]!, last = rows[rows.length - 1]!
  if (tempC <= first[0]) return [first[1] + (first[0] - tempC) * 0.045, first[2] + (first[0] - tempC) * 0.06]
  if (tempC >= last[0]) return [last[1], last[2]]
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]!, b = rows[i]!
    if (tempC <= b[0]) {
      const f = (tempC - a[0]) / (b[0] - a[0])
      return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
    }
  }
  return [last[1], last[2]]
}

export function slotNeed(slot: PlanSlot, weather: readonly DayWeather[], profile: Profile): SlotNeed {
  const day = weather.find((w) => w.date === slot.date)
  if (!day) throw new Error(`No weather for ${slot.date}`)
  const hours = day.hours.slice(slot.hours[0], slot.hours[1])
  // Climate ranges are wide, so plan part-way toward the extremes and leave the rest to the backup.
  const pull = day.source === 'climate' ? 0.35 : 0
  const coldC = Math.min(...hours.map((h) => h.feels - pull * (h.feels - h.feelsLow)))
  const warmC = Math.max(...hours.map((h) => h.feels + pull * (h.feelsHigh - h.feels)))
  const coldestC = Math.min(...hours.map((h) => h.feelsLow))
  const { exertion, indoor } = slot.occasion
  const person = profile.runs === 'hot' ? WARMTH.runsHot : profile.runs === 'cold' ? WARMTH.runsCold : 0
  const minAt = (c: number): number => {
    const outside = warmthTarget(c)[0] + WARMTH.activeShift[exertion]
    if (!indoor) return Math.max(0, outside + person)
    return Math.max(0, Math.max(outside + WARMTH.indoorTransitShift, warmthTarget(WARMTH.indoorTempC)[0]) + person)
  }
  const hotRef = indoor ? WARMTH.indoorTempC : warmC
  return {
    coldC, warmC, coldestC,
    minWarmth: minAt(coldC),
    coldestMinWarmth: minAt(coldestC),
    maxWarmth: Math.max(0.2, warmthTarget(hotRef)[1] + (exertion === 'sport' ? -0.05 : 0) + person),
    rainChance: Math.max(...hours.map((h) => h.rainChance)),
    wind: Math.max(...hours.map((h) => h.wind)),
    uv: hours.some((h) => h.uv !== null) ? Math.max(...hours.map((h) => h.uv ?? 0)) : null,
    source: day.source,
  }
}
