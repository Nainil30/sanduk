// Compares the planner with two simpler ones on repeatable, made-up trips. Writes docs/evaluation.md.
import { readFileSync, writeFileSync } from 'node:fs'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { BAGS, PACKING_STYLE, WEIGHTS } from '../src/config/engine.ts'
import { generate, RELAX_STEPS, toItems, trim } from '../src/engine/candidates.ts'
import { buildSlots, slotNeed, tripDates } from '../src/engine/need.ts'
import { makePlan, usable } from '../src/engine/plan.ts'
import { beam, bodyVolume, type Limits } from '../src/engine/solver.ts'
import type { Breakdown, Candidate, Item } from '../src/engine/types.ts'
import { dayFrom, fixtureToInput } from '../src/model/fixture.ts'
import type { PlanInput } from '../src/model/schema.ts'

const TRIPS = 60, WORKERS = 6
let seed = 20261223
const rand = (): number => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!
const load = (n: string): PlanInput => fixtureToInput(JSON.parse(readFileSync(new URL(`../fixtures/${n}.json`, import.meta.url), 'utf8')))
const ny = load('new-york'), utah = load('utah-hiking')
const names = new Set(ny.closet.map((g) => g.name))
const wardrobe = [...ny.closet, ...utah.closet.filter((g) => !names.has(g.name))].map((g, i) => ({ ...g, id: `w${String(i).padStart(3, '0')}` }))

function randomTrip(n: number): PlanInput {
  const days = 3 + Math.floor(rand() * 5), dates = tripDates('2027-04-01', `2027-04-0${days}`)
  const base = 2 + rand() * 24
  const activities = dates.flatMap((date) => (['day', 'evening'] as const).flatMap((part) => (rand() < 0.45 ? [{ id: `${date}-${part}`, date, part, occasion: part === 'day' ? pick(['hike', 'museum', 'work', 'beach', 'zoo']) : pick(['nice-dinner', 'party', 'casual-evening']), label: '', dressLevel: null, canChangeBefore: true }] : [])))
  // Every closet keeps at least a few shoes, so trips are possible.
  const closet = wardrobe.filter((g) => g.slot === 'footwear' || rand() < 0.7)
  return { ...ny, closet, trip: { ...ny.trip, id: `r${n}`, startDate: dates[0]!, endDate: dates[dates.length - 1]!, activities, bag: 'carryon', shoeLimit: 2 }, weather: dates.map((d) => { const low = base + rand() * 4 - 2; return dayFrom(d, { low, high: low + 5 + rand() * 6, rain: rand() < 0.25 ? 0.6 : 0.05, uv: 3, wind: 10, source: 'forecast', spread: 1.5 }) }) }
}
const CORE = new Set(['base', 'bottom', 'full', 'mid', 'outer', 'footwear'])
const total = Object.values(WEIGHTS).reduce((a, b) => a + b, 0)
const score = (b: Breakdown): number => (100 * (Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]).reduce((s, k) => s + WEIGHTS[k] * b[k], 0)) / total
interface Result { items: number; litres: number; shoes: number; score: number; filled: number; slots: number; overLimit: boolean }
function measure(picks: readonly { items: Item[]; b: Breakdown }[], slots: number, input: PlanInput): Result {
  const packed = [...new Set(picks.flatMap((p) => p.items.filter((i) => CORE.has(i.slot))))]
  const bulk = packed.reduce((s, i) => s + i.g.bulk, 0)
  const first = picks[0] ? ({ items: picks[0].items.filter((i) => CORE.has(i.slot)) } as Candidate) : null
  const litres = Math.max(0, bulk - bodyVolume(first, packed)), shoes = packed.filter((i) => i.slot === 'footwear').length
  return { items: packed.length, litres, shoes, score: picks.reduce((s, p) => s + score(p.b), 0) / Math.max(1, picks.length), filled: picks.length, slots, overLimit: shoes > input.trip.shoeLimit || litres > BAGS[input.trip.bag].litres }
}
function simple(input: PlanInput, reuse: boolean): Result {
  const items = toItems(input.closet.filter(usable)), slots = buildSlots(input.trip)
  const cands = slots.map((slot) => { const need = slotNeed(slot, input.weather, input.profile); for (const s of [{ unmet: [], relax: {} }, ...RELAX_STEPS]) { const l = generate({ slot, need, profile: input.profile, items, pinned: new Set(), relax: s.relax }); if (l.length) return trim(l, 110).map((c) => ({ ...c, unmet: [...s.unmet] })) } return [] })
  const limits: Limits = { shoes: reuse ? input.trip.shoeLimit : 99, litres: reuse ? BAGS[input.trip.bag].litres : 9999, laundry: input.trip.laundry, days: tripDates(input.trip.startDate, input.trip.endDate).length, bag: input.trip.bag, style: reuse ? PACKING_STYLE.balanced : { items: 0, repeats: 1 } }
  const picks = beam(slots, cands, items, new Set(), limits, 1).picks.filter((p): p is Candidate => p !== null)
  return measure(picks.map((p) => ({ items: p.items, b: p.breakdown })), slots.length, input)
}
function full(input: PlanInput): Result {
  const plan = makePlan(input), byId = new Map(toItems(input.closet.filter(usable)).map((i) => [i.g.id, i]))
  return measure(plan.slots.flatMap((s) => (s.outfit ? [{ items: s.outfit.itemIds.map((id) => byId.get(id)!), b: s.outfit.breakdown }] : [])), plan.slots.length, input)
}
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length
const row = (name: string, rs: Result[]): string => `| ${name} | ${mean(rs.map((r) => r.items)).toFixed(1)} | ${mean(rs.map((r) => r.litres)).toFixed(1)} | ${mean(rs.map((r) => r.shoes)).toFixed(1)} | ${rs.filter((r) => r.overLimit).length} of ${rs.length} | ${((100 * rs.reduce((s, r) => s + r.filled, 0)) / rs.reduce((s, r) => s + r.slots, 0)).toFixed(1)}% | ${mean(rs.map((r) => r.score)).toFixed(1)} |`

const trips = Array.from({ length: TRIPS }, (_, i) => randomTrip(i))
type Row = { n: number; separate: Result; greedy: Result; light: Result; balanced: Result; variety: Result }
const solve = (t: PlanInput, n: number): Row => { const as = (style: PlanInput['trip']['style']): Result => full({ ...t, trip: { ...t.trip, style } }); return { n, separate: simple(t, false), greedy: simple(t, true), light: as('light'), balanced: as('balanced'), variety: as('variety') } }

if (!isMainThread) {
  parentPort!.postMessage(trips.flatMap((t, n) => (n % WORKERS === workerData ? [solve(t, n)] : [])))
} else {
const started = performance.now()
const rows = (await Promise.all(Array.from({ length: WORKERS }, (_, k) => new Promise<Row[]>((resolve, reject) => { const w = new Worker(new URL(import.meta.url), { workerData: k }); w.once('message', resolve); w.once('error', reject) })))).flat().sort((a, b) => a.n - b.n)
const separate = rows.map((r) => r.separate), greedy = rows.map((r) => r.greedy), whole = rows.map((r) => r.balanced)
const styles = [[PACKING_STYLE.light.label, rows.map((r) => r.light)], [PACKING_STYLE.variety.label, rows.map((r) => r.variety)]] as const
const head = '| Planner | Items | Litres | Pairs of shoes | Over the bag or shoe limit | Activities dressed | Outfit score (0–100) |\n|---|---|---|---|---|---|---|'
const doc = `# Does planning the whole trip help?

Measured by \`pnpm evaluate\` on ${TRIPS} made-up trips of 3 to 7 days, with random weather, plans and closets of about ${Math.round(mean(trips.map((t) => t.closet.length)))} items. The same seed always gives the same trips. Each allows a carry-on and 2 pairs of shoes. Numbers are averages and count clothes and shoes, not accessories or basics.

${head}
${row('Best outfit each time, ignoring the bag', separate)}
${row('One step at a time, respecting the bag', greedy)}
${row('**This app: whole trip together**', whole)}

- **Best outfit each time** picks the top-scoring outfit for each activity. This is what planning day by day does.
- **One step at a time** knows the limits and the cost of packing, but never looks ahead.
- All three use the same hard rules and the same outfit scores, so the difference comes from the planning.

## Packing style

${head}
${row(styles[0]![0], styles[0]![1])}
${row('Balanced', whole)}
${row(styles[1]![0], styles[1]![1])}

## What this does not show

The outfit score is the app's own, so it measures how well the planner meets its own goals, not whether a person likes the clothes. That needs feedback from real trips.
`
writeFileSync(new URL('../docs/evaluation.md', import.meta.url), doc)
console.log(doc, `\n${((performance.now() - started) / 1000).toFixed(1)} s`)
}
