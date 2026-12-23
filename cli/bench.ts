import { readFileSync } from 'node:fs'
import { makePlan } from '../src/engine/plan.ts'
import { fixtureToInput } from '../src/model/fixture.ts'

const input = fixtureToInput(JSON.parse(readFileSync(new URL('../fixtures/new-york.json', import.meta.url), 'utf8')))
const colours = ['black', 'navy', 'white', 'olive', 'maroon', 'grey', 'beige', 'blue']
const closet = Array.from({ length: 150 }, (_, i) => { const g = input.closet[i % input.closet.length]!; return { ...g, id: `b${String(i).padStart(3, '0')}`, colours: [{ ...input.closet[(i * 7) % input.closet.length]!.colours[0]! }], name: `${colours[i % 8]} ${g.type} ${i}` } })
const times: number[] = []
for (let i = 0; i < 5; i++) { const t = performance.now(); const p = makePlan({ ...input, closet }); times.push(performance.now() - t); if (i === 0) console.log(`${p.status}, ${p.stats.solves} solves, ${p.stats.candidates} candidates`) }
times.sort((a, b) => a - b)
console.log(`150 garments, 7 days: median ${times[2]!.toFixed(0)} ms, slowest ${times[4]!.toFixed(0)} ms (target 2000 ms)`)
