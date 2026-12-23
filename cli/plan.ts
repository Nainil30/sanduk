import { readFileSync } from 'node:fs'
import { explain, gapText, tempRange, weekday } from '../src/engine/explain.ts'
import { makePlan } from '../src/engine/plan.ts'
import { fixtureToInput } from '../src/model/fixture.ts'

const path = process.argv[2]
if (!path) { console.error('Usage: pnpm plan fixtures/san-diego.json'); process.exit(1) }
const input = fixtureToInput(JSON.parse(readFileSync(path, 'utf8')))
const t = performance.now()
const plan = makePlan(input)
const ms = performance.now() - t
const name = (id: string): string => input.closet.find((g) => g.id === id)?.name ?? id
const u = input.profile.units
console.log(`\n${input.trip.name}: ${plan.status} (${ms.toFixed(0)} ms, ${plan.stats.solves} solves, cost ${plan.cost})`)
for (const s of plan.slots) {
  console.log(`\n${weekday(s.date)} ${s.part} · ${s.label} · ${tempRange(s.need.coldC, s.need.warmC, u)}  [need ${s.need.minWarmth.toFixed(2)}-${s.need.maxWarmth.toFixed(2)}]`)
  if (!s.outfit) { console.log('  No suitable outfit'); continue }
  console.log(`  ${s.outfit.itemIds.map(name).join(', ')}  (warmth ${s.outfit.warmth}, cost ${s.outfit.cost})`)
  const e = explain(s, name, u)
  console.log(`  ${e.headline}`)
  if (process.argv.includes('--verbose')) { for (const d of e.details) console.log(`   - ${d}`); console.log('   ', JSON.stringify(s.outfit.breakdown)) }
  for (const a of s.alternatives) console.log(`  or: ${a.itemIds.map(name).join(', ')}${a.newItemIds.length ? ` (adds ${a.newItemIds.map(name).join(', ')})` : ''}`)
  if (s.backup) console.log(`  if ${s.backup.reason === 'rain' ? 'it rains' : 'it turns cold'}: ${s.backup.addItemIds.map(name).join(', ')}`)
}
const p = plan.packing
console.log(`\nPack ${p.items.length} items · ${p.litres}/${p.capacity} L · ${p.shoes}/${p.shoeLimit} shoes`)
console.log('  ' + p.items.map((i) => `${name(i.id)}${i.count > 1 ? ` x${i.count}` : ''}${i.wearOnTravel ? ' (wear)' : ''}${i.justInCase ? ' (just in case)' : ''} [${i.uses}]`).join('\n  '))
if (p.reminders.length) console.log('  Also: ' + p.reminders.map((r) => `${r.label} x${r.count}`).join(', '))
for (const g of plan.gaps) console.log(`! ${g.severity}: ${gapText(g, u)}`)
