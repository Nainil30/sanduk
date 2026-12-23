import wedding from '../../fixtures/indian-wedding.json'
import quebec from '../../fixtures/impossible.json'
import { fixtureToInput } from '../model/fixture.ts'
import type { DayWeather, Garment, Trip } from '../model/schema.ts'

const DAY_MS = 86_400_000
const shift = (date: string, days: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
const LINES = ['white tee', 'grey tee', 'navy striped tee', 'olive long sleeve tee', 'light blue oxford shirt', 'white linen shirt', 'blue checked flannel shirt', 'navy polo', 'grey sports top', 'olive light sweater', 'grey hoodie', 'navy blazer', 'tan light jacket', 'denim jacket', 'black rain jacket', 'dark blue jeans', 'beige chinos', 'navy chinos', 'khaki shorts', 'black joggers', 'white sneakers', 'black running shoes', 'grey trail shoes', 'brown loafers', 'brown sandals', 'brown belt', 'black sunglasses', 'navy cap', 'maroon scarf', 'teal kurta', 'gold nehru jacket']
const act = (date: string, part: 'morning' | 'day' | 'evening', occasion: string, label: string) => ({ id: `${date}-${part}`, date, part, occasion, label, dressLevel: null, canChangeBefore: true })
const START = '2026-12-01'
const sanDiego = {
  trip: {
    id: 'demo', name: 'San Diego (example)', place: { name: 'San Diego', lat: 32.71571, lon: -117.16472, timezone: 'America/Los_Angeles', country: 'United States' }, startDate: START, endDate: shift(START, 3),
    activities: [act(START, 'day', 'beach', 'Beach walk'), act(shift(START, 1), 'day', 'zoo', 'San Diego Zoo'), act(shift(START, 2), 'morning', 'hike', 'Torrey Pines hike'), act(shift(START, 2), 'evening', 'nice-dinner', 'Nice dinner')],
    defaultDay: 'sightseeing', defaultEvening: 'casual-evening', bag: 'carryon', laundry: 'none', shoeLimit: 2,
  },
  closet: LINES, weather: [{ low: 11, high: 19 }, { low: 11, high: 20, rain: 0.05 }, { low: 10, high: 18, rain: 0.3 }, { low: 11, high: 19 }],
}
export const DEMO_ID = 'demo'
export interface Demo { id: string; title: string; shows: string; live: boolean; raw: unknown; inDays: number }
/** Everything here is made up, so it is safe to show to anyone. */
export const DEMOS: readonly Demo[] = [
  { id: DEMO_ID, title: 'San Diego', shows: 'live weather, a hike and a nice dinner from one small bag', live: true, raw: sanDiego, inDays: 5 },
  { id: 'demo-wedding', title: 'Wedding in Pune', shows: 'haldi, sangeet, ceremony and reception', live: false, raw: wedding, inDays: 30 },
  { id: 'demo-gaps', title: 'Quebec in January', shows: 'what happens when the closet has nothing warm enough', live: false, raw: quebec, inDays: 30 },
]
export const demoOf = (id: string): Demo | undefined => DEMOS.find((d) => d.id === id)
export const demoCloset = (d: Demo): Garment[] => fixtureToInput(d.raw).closet.map((g) => ({ ...g, id: `${d.id}-${g.id}` }))
/** The scenario moved to start a few days from today. */
export function demoTrip(d: Demo, today: string): Trip {
  const t = fixtureToInput(d.raw).trip, by = Math.round((Date.parse(today) - Date.parse(t.startDate)) / DAY_MS) + d.inDays
  return { ...t, id: d.id, name: t.name.includes('example') ? t.name : `${t.name} (example)`, startDate: shift(t.startDate, by), endDate: shift(t.endDate, by), activities: t.activities.map((a) => ({ ...a, date: shift(a.date, by), id: `${shift(a.date, by)}-${a.part}` })) }
}
/** Saved weather, so a demo never depends on the network. */
export const demoWeather = (d: Demo, startDate: string): DayWeather[] => fixtureToInput(d.raw).weather.map((w, i) => ({ ...w, date: shift(startDate, i) }))
