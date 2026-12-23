import type { RuleCheck } from '../data/occasions.ts'
import { hexToOklch, isNeutral } from './colour.ts'
import type { Item, PlanSlot, SlotNeed } from './types.ts'

const main = (i: Item): string => i.g.colours[0]!.hex
const isWhite = (hex: string): boolean => { const c = hexToOklch(hex); return c.l > 0.9 && c.c < 0.045 }
const isBlack = (hex: string): boolean => { const c = hexToOklch(hex); return c.l < 0.3 && c.c < 0.03 }
const isBright = (hex: string): boolean => { const c = hexToOklch(hex); return !isNeutral(c) && c.c > 0.09 && c.l > 0.45 }
const isYellowish = (hex: string): boolean => { const c = hexToOklch(hex); return c.h > 60 && c.h < 115 && c.c > 0.09 && c.l > 0.6 }

const clothing = (items: readonly Item[]): Item[] => items.filter((i) => ['base', 'mid', 'bottom', 'full'].includes(i.slot))
const find = (items: readonly Item[], slot: string): Item | undefined => items.find((i) => i.slot === slot)

export const isSlowDry = (i: Item): boolean => i.g.material === 'cotton' || i.g.material === 'denim'

/** True when the rule is satisfied, or does not apply to this outfit and weather. */
export function checkRule(check: RuleCheck, items: readonly Item[], slot: PlanSlot, need: SlotNeed): boolean {
  const top = find(items, 'base') ?? find(items, 'full')
  const shoe = find(items, 'footwear')
  const wear = clothing(items)
  switch (check) {
    case 'covered-shoulders': return items.some((i) => ['base', 'mid', 'full', 'drape'].includes(i.slot) && i.type.coversShoulders)
    case 'covered-legs': return items.some((i) => (i.slot === 'bottom' || i.slot === 'full') && i.type.coversLegs)
    case 'easy-off-shoes': return shoe?.type.easyOff ?? false
    case 'head-cover': return items.some((i) => i.type.headCover)
    case 'washable': return !wear.some((i) => i.type.precious || i.g.material === 'silk' || (i.g.material === 'wool' && i.slot !== 'mid'))
    case 'grip-footwear': return shoe?.g.activities.includes('hiking') ?? false
    case 'danceable-shoes': return shoe?.g.activities.includes('dancing') ?? false
    case 'comfortable-shoes': return shoe !== undefined && shoe.g.fit !== 'tight' && ['sneakers', 'runners', 'trailshoes', 'hikingboots', 'snowboots'].includes(shoe.g.type)
    case 'bright-colour': return wear.some((i) => isBright(main(i)))
    case 'haldi-colour': return top !== undefined && isYellowish(main(top))
    case 'not-white': return !wear.filter((i) => i.slot !== 'mid').every((i) => isWhite(main(i))) && !(items.some((i) => i.slot === 'full' && isWhite(main(i))))
    case 'not-all-black': return !wear.every((i) => isBlack(main(i)))
    case 'not-all-white': return !wear.every((i) => isWhite(main(i)))
    case 'traditional': return wear.some((i) => i.g.tradition === 'indian' || i.g.tradition === 'fusion')
    case 'festive': return wear.some((i) => i.g.formality >= 4) && (wear.some((i) => i.g.tradition === 'indian' || i.g.tradition === 'fusion' || i.g.pattern === 'embroidered') || wear.some((i) => i.slot === 'mid' && i.g.formality >= 3.75) || wear.some((i) => i.slot === 'full'))
    case 'no-slow-dry-cotton': {
      if (need.coldC > 10 && need.rainChance < 0.4) return true
      const skin = items.find((i) => i.slot === 'under' && i.g.type === 'thermaltop') ?? top
      return skin !== undefined && !isSlowDry(skin)
    }
    case 'has-layer': return need.warmC > 27 && slot.occasion.id === 'hike' ? true : items.some((i) => i.slot === 'mid' || i.slot === 'outer')
    case 'relaxed-fit': return !wear.some((i) => i.g.fit === 'tight') && !wear.some((i) => i.type.precious)
    case 'jacket-or-equivalent': return wear.some((i) => (i.slot === 'mid' && i.g.formality >= 3.75) || (i.slot === 'full' && i.g.formality >= 3.75) || ['sherwani', 'festivekurta', 'saree', 'lehenga'].includes(i.g.type))
    case 'swim': return items.some((i) => i.g.type === 'swim')
  }
}
