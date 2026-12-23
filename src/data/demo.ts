import { parseTypedLine, typedToGarment } from '../model/typed.ts'
import type { Garment, Trip } from '../model/schema.ts'

const LINES = ['white tee', 'grey tee', 'navy striped tee', 'olive long sleeve tee', 'light blue oxford shirt', 'white linen shirt', 'blue checked flannel shirt', 'navy polo', 'grey sports top', 'olive light sweater', 'grey hoodie', 'navy blazer', 'tan light jacket', 'denim jacket', 'black rain jacket', 'dark blue jeans', 'beige chinos', 'navy chinos', 'khaki shorts', 'black joggers', 'white sneakers', 'black running shoes', 'grey trail shoes', 'brown loafers', 'brown sandals', 'brown belt', 'black sunglasses', 'navy cap', 'maroon scarf', 'teal kurta', 'gold nehru jacket']
export const DEMO_ID = 'demo'
export const demoCloset: Garment[] = LINES.map((l, i) => typedToGarment(parseTypedLine(l), `demo-${String(i).padStart(2, '0')}`, '2026-01-01T00:00:00Z')!)
export function demoTrip(today: string): Trip {
  const at = (n: number): string => new Date(Date.parse(`${today}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
  const act = (n: number, part: 'morning' | 'day' | 'evening', occasion: string, label: string) => ({ id: `${at(n)}-${part}`, date: at(n), part, occasion, label, dressLevel: null, canChangeBefore: true })
  return {
    id: DEMO_ID, name: 'San Diego (example)', place: { name: 'San Diego', lat: 32.71571, lon: -117.16472, timezone: 'America/Los_Angeles', country: 'United States' }, startDate: at(5), endDate: at(8),
    activities: [act(5, 'day', 'beach', 'Beach walk'), act(6, 'day', 'zoo', 'San Diego Zoo'), act(7, 'morning', 'hike', 'Torrey Pines hike'), act(7, 'evening', 'nice-dinner', 'Nice dinner')],
    defaultDay: 'sightseeing', defaultEvening: 'casual-evening', bag: 'carryon', laundry: 'none', shoeLimit: 2, lockedIds: [], bannedIds: [], slotEdits: {},
  }
}
