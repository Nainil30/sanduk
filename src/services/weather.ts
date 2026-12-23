import { z } from 'zod'
import { RAIN } from '../config/engine.ts'
import { tripDates } from '../engine/need.ts'
import type { DayWeather, HourWeather, Place } from '../model/schema.ts'
import { db } from './db.ts'

const DAY_MS = 86_400_000
const iso = (t: number): string => new Date(t).toISOString().slice(0, 10)
const num = z.number().nullable()
const Geo = z.object({ results: z.array(z.object({ name: z.string(), latitude: z.number(), longitude: z.number(), timezone: z.string().optional(), country: z.string().optional(), admin1: z.string().optional() })).optional() })
const Forecast = z.object({ hourly: z.object({ time: z.array(z.string()), apparent_temperature: z.array(num), precipitation_probability: z.array(num), wind_speed_10m: z.array(num), uv_index: z.array(num) }) })
const Archive = z.object({ hourly: z.object({ time: z.array(z.string()), apparent_temperature: z.array(num), precipitation: z.array(num), wind_speed_10m: z.array(num) }) })

async function getJson<T>(url: string, schema: z.ZodType<T>): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(res.status === 429 ? 'The free weather service is busy. Try again in a minute.' : `Weather service error (${res.status}).`)
  return schema.parse(await res.json())
}

export async function searchPlaces(query: string): Promise<(Place & { region: string })[]> {
  if (query.trim().length < 2) return []
  const data = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=6&language=en&format=json`, Geo)
  return (data.results ?? []).map((r) => ({ name: r.name, lat: r.latitude, lon: r.longitude, timezone: r.timezone ?? 'UTC', country: r.country ?? '', region: [r.admin1, r.country].filter(Boolean).join(', ') }))
}

export function forecastToDays(raw: unknown): DayWeather[] {
  const { hourly: h } = Forecast.parse(raw)
  const byDate = new Map<string, HourWeather[]>()
  h.time.forEach((t, i) => {
    const feels = h.apparent_temperature[i]
    if (feels === null || feels === undefined) return
    const list = byDate.get(t.slice(0, 10)) ?? []
    list.push({ feels, feelsLow: feels - 1.5, feelsHigh: feels + 1.5, rainChance: Math.min(1, (h.precipitation_probability[i] ?? 0) / 100), wind: h.wind_speed_10m[i] ?? 0, uv: h.uv_index[i] ?? null })
    byDate.set(t.slice(0, 10), list)
  })
  return [...byDate].filter(([, hours]) => hours.length === 24).map(([date, hours]) => ({ date, source: 'forecast' as const, hours }))
}

const quantile = (sorted: readonly number[], q: number): number => {
  const at = (sorted.length - 1) * q, lo = Math.floor(at), hi = Math.ceil(at)
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (at - lo)
}

/** Each entry is one past year, already limited to the days around this date. */
export function climateDay(date: string, years: readonly { temp: (number | null)[]; rain: (number | null)[]; wind: (number | null)[] }[]): DayWeather | null {
  const hours: HourWeather[] = []
  for (let h = 0; h < 24; h++) {
    const temps: number[] = [], winds: number[] = []
    let wet = 0, total = 0
    for (const y of years) for (let d = 0; d * 24 + h < y.temp.length; d++) {
      const i = d * 24 + h
      const t = y.temp[i], w = y.wind[i]
      if (t !== null && t !== undefined) temps.push(t)
      if (w !== null && w !== undefined) winds.push(w)
      // Share of past days with real rain near this hour. A median would almost always be zero.
      const near = y.rain.slice(Math.max(d * 24, i - 2), Math.min(d * 24 + 24, i + 3)).filter((x): x is number => x !== null)
      if (near.length > 0) { total++; if (near.some((x) => x >= RAIN.wetHourMm)) wet++ }
    }
    if (temps.length === 0) return null
    temps.sort((a, b) => a - b); winds.sort((a, b) => a - b)
    hours.push({ feels: quantile(temps, 0.5), feelsLow: quantile(temps, 0.1), feelsHigh: quantile(temps, 0.9), rainChance: total ? wet / total : 0, wind: winds.length ? quantile(winds, 0.5) : 0, uv: null })
  }
  return { date, source: 'climate', hours }
}

async function fetchForecast(place: Place, start: string, end: string): Promise<DayWeather[]> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&hourly=apparent_temperature,precipitation_probability,wind_speed_10m,uv_index&timezone=auto&start_date=${start}&end_date=${end}`
  return forecastToDays(await getJson(url, z.unknown()))
}

const YEARS = 10, AROUND = 2
async function fetchClimate(place: Place, dates: readonly string[], now: number): Promise<DayWeather[]> {
  const first = dates[0]!, n = dates.length
  const [y, m, d] = first.split('-').map(Number) as [number, number, number]
  let back = 1
  while (Date.UTC(y - back, m - 1, d) + (n + AROUND) * DAY_MS > now - 8 * DAY_MS) back++
  const results = await Promise.allSettled(Array.from({ length: YEARS }, (_, i) => {
    const s = Date.UTC(y - back - i, m - 1, d) - AROUND * DAY_MS
    const e = s + (n - 1 + 2 * AROUND) * DAY_MS
    return getJson(`https://archive-api.open-meteo.com/v1/archive?latitude=${place.lat}&longitude=${place.lon}&start_date=${iso(s)}&end_date=${iso(e)}&hourly=apparent_temperature,precipitation,wind_speed_10m&timezone=auto`, Archive)
  }))
  const years = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value.hourly] : []))
  if (years.length < 5) throw new Error('Could not load enough past weather for an estimate.')
  return dates.flatMap((date, i) => {
    const from = i * 24, to = (i + 2 * AROUND + 1) * 24
    const day = climateDay(date, years.map((h) => ({ temp: h.apparent_temperature.slice(from, to), rain: h.precipitation.slice(from, to), wind: h.wind_speed_10m.slice(from, to) })))
    return day ? [day] : []
  })
}

export interface WeatherResult { days: DayWeather[]; note: string; at: string }

/** Forecast where one exists, otherwise a clearly labelled estimate from past years. Decided per day. */
export async function getWeather(place: Place, start: string, end: string, force = false, now = Date.now()): Promise<WeatherResult> {
  const key = `${place.lat.toFixed(2)},${place.lon.toFixed(2)}:${start}:${end}`
  const cached = await db.weather.get(key)
  if (cached && !force && now - cached.at < 3 * 3_600_000) return { days: cached.days, note: '', at: new Date(cached.at).toISOString() }
  try {
    const dates = tripDates(start, end)
    const today = iso(now - DAY_MS / 2), last = iso(now + 14 * DAY_MS)
    const near = dates.filter((x) => x >= today && x <= last)
    const forecast = near.length > 0 ? await fetchForecast(place, near[0]!, near[near.length - 1]!) : []
    const have = new Map(forecast.map((x) => [x.date, x]))
    // Missing days can sit either side of the forecast, so fetch each run separately.
    const runs: string[][] = []
    for (const x of dates.filter((q) => !have.has(q))) {
      const run = runs[runs.length - 1]
      if (run && Date.parse(x) - Date.parse(run[run.length - 1]!) === DAY_MS) run.push(x); else runs.push([x])
    }
    for (const run of runs) for (const day of await fetchClimate(place, run, now)) have.set(day.date, day)
    const days = dates.map((x) => have.get(x)).filter((x): x is DayWeather => x !== undefined)
    if (days.length !== dates.length) throw new Error('Weather data is missing for some of your dates.')
    await db.weather.put({ key, days, at: now })
    return { days, note: '', at: new Date(now).toISOString() }
  } catch (e) {
    if (cached) return { days: cached.days, note: 'Could not refresh the weather, so this uses the last saved version.', at: new Date(cached.at).toISOString() }
    throw e instanceof Error && !(e instanceof TypeError) ? e : new Error('Could not reach the weather service. You can enter temperatures yourself instead.')
  }
}
