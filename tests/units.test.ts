import { describe, expect, it } from 'vitest'
import { OCCASIONS } from '../src/data/occasions.ts'
import { hasType, TAXONOMY } from '../src/data/taxonomy.ts'
import { colourName, harmony, hexToOklab, NAMED_COLOURS, oklabToHex } from '../src/engine/colour.ts'
import { warmthTarget } from '../src/engine/need.ts'
import { applyMachineTags, editGarment, makeGarment, namedColour } from '../src/model/garment.ts'
import { parseTyped, typedToGarment } from '../src/model/typed.ts'

describe('data files', () => {
  it('have unique IDs and valid references', () => {
    expect(new Set(TAXONOMY.map((t) => t.id)).size).toBe(TAXONOMY.length)
    expect(new Set(OCCASIONS.map((o) => o.id)).size).toBe(OCCASIONS.length)
    for (const t of TAXONOMY) for (const n of t.needs) expect(hasType(n)).toBe(true)
  })
  it('never make a cultural rule mandatory', () => {
    for (const o of OCCASIONS.filter((x) => x.group === 'Celebrations' || x.group === 'Places of worship')) expect(o.rules.every((r) => r.strength === 'nudge')).toBe(true)
  })
  it('include the Indian wear the brief asks for', () => {
    for (const id of ['kurta', 'pajama', 'churidar', 'dhoti', 'sherwani', 'bandhgala', 'nehrujacket', 'saree', 'sareeblouse', 'lehenga', 'salwarkameez', 'anarkali', 'dupatta', 'safa', 'mojari', 'kolhapuri', 'bangles', 'jhumka', 'maangtikka']) expect(hasType(id)).toBe(true)
  })
})
describe('warmth targets', () => {
  it('rise smoothly as it gets colder', () => { for (let c = 35; c > -30; c--) { expect(warmthTarget(c - 1)[0]).toBeGreaterThanOrEqual(warmthTarget(c)[0]); expect(warmthTarget(c - 1)[0] - warmthTarget(c)[0]).toBeLessThan(0.12) } })
})
describe('colour', () => {
  it('round-trips and names its own palette', () => {
    for (const [name, hex] of Object.entries(NAMED_COLOURS)) {
      expect(oklabToHex(hexToOklab(hex))).toBe(hex)
      if (name !== 'gold' && name !== 'silver') expect(colourName(hex)).toBe(name)
    }
  })
  it('prefers one accent over a clash', () => expect(harmony(['#f7f7f5', '#232f4f', '#c22f33'], false).score).toBeGreaterThan(harmony(['#c22f33', '#2e7d46', '#6d4094'], false).score))
})
describe('typed closet', () => {
  const first = (s: string) => parseTyped(s)[0]!
  it('reads the example from the brief', () => expect(parseTyped('navy chinos, white sneakers, olive sweater').map((x) => [x.type, x.colours[0]])).toEqual([['chinos', 'navy'], ['sneakers', 'white'], ['thinknit', 'olive']]))
  it('prefers the most specific match', () => {
    expect(first('light blue dress shirt')).toMatchObject({ type: 'dressshirt', colours: ['light blue'] })
    expect(first('black dress shoes').type).toBe('dressshoes')
    expect(first('khaki shorts')).toMatchObject({ type: 'shorts', colours: ['khaki'] })
    expect(first('maroon silk kurta')).toMatchObject({ type: 'festivekurta', material: 'silk' })
    expect(first('denim jacket').type).toBe('denimjacket')
  })
  it('reads quantities and patterns', () => { expect(first('5 white tees')).toMatchObject({ type: 'tee', quantity: 5 }); expect(first('blue striped shirt')).toMatchObject({ type: 'casualshirt', pattern: 'stripe' }) })
  it('reads "(check)" as unsure, not as a checked pattern', () => {
    expect(first('yellow cotton t-shirt (check)')).toMatchObject({ text: 'yellow cotton t-shirt', type: 'tee', pattern: 'solid', unsure: true })
    expect(first('grey white checked shorts (check)')).toMatchObject({ pattern: 'check', unsure: true })
    expect(first('blue check shirt')).toMatchObject({ pattern: 'check', unsure: false })
  })
  it('treats denim as fabric when a colour is given', () => { expect(first('navy denim jeans')).toMatchObject({ colours: ['navy'], material: 'denim' }); expect(first('denim jacket').colours).toEqual(['denim']) })
  it('admits what it cannot read', () => { expect(first('flurble').type).toBeNull(); expect(typedToGarment(first('flurble'), 'a', '')).toBeNull() })
})
describe('tags', () => {
  it('never let automatic tags overwrite the user', () => {
    const mine = editGarment(makeGarment('a', 'tee', [namedColour('white')], ''), { formality: 3.5, name: 'Lucky tee' })
    const after = applyMachineTags(mine, { type: 'blazer', formality: 4, name: 'Navy blazer', pattern: 'check' }, 'llm', 0.9)
    expect(after).toMatchObject({ formality: 3.5, name: 'Lucky tee', type: 'blazer', slot: 'mid', pattern: 'check' })
    expect(after.tags.formality!.source).toBe('user')
  })
})
