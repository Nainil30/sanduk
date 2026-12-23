/** Every tunable number in the engine. These are heuristics, not science. */

/** Feels-like °C -> [lowest, highest] comfortable total warmth. Interpolated between rows. */
export const WARMTH_TARGETS: readonly (readonly [number, number, number])[] = [
  [-20, 2.7, 3.6],
  [-10, 2.25, 3.0],
  [-7, 2.05, 2.8],
  [2, 1.6, 2.1],
  [7, 1.2, 1.6],
  [13, 0.8, 1.2],
  [20, 0.4, 0.8],
  [27, 0.2, 0.5],
  [35, 0.1, 0.4],
]

export const WARMTH = {
  tolerance: 0.06,
  runsHot: -0.15,
  runsCold: 0.15,
  /** Moving generates heat, so less clothing is needed. */
  activeShift: { rest: 0, walk: -0.12, sport: -0.3 },
  indoorTempC: 21,
  /** Getting to an indoor event still needs a layer; the need is softened by this much. */
  indoorTransitShift: -0.25,
  /** Shortfall small enough to offer as a clearly labelled compromise. */
  compromiseShortfall: 0.25,
}

export const RAIN = { likely: 0.4, possible: 0.2, wetHourMm: 0.3 }

export const WEIGHTS = {
  colour: 2.4,
  pattern: 1.0,
  formality: 1.8,
  preference: 1.0,
  comfort: 1.6,
  warmthFit: 1.2,
  occasion: 2.6,
}

/** At a festive Indian event, Western trousers lose this much of the occasion mark. A nudge, never a block. */
export const FESTIVE_MIX_PENALTY = 0.3

export const TRIP_COST = {
  perItem: 1.3,
  perLitre: 0.12,
  perShoe: 1.8,
  sameEveningLook: 2.2,
  sameTopNextDay: 0.9,
  sameLookNextDay: 1.2,
  changeCoreItem: 0.7,
  compromise: 40,
  empty: 400,
}

/** Chosen per trip. Multiplies the cost of packing an item and of repeating a look. */
export const PACKING_STYLE = {
  light: { label: 'Pack light', items: 2.2, repeats: 0.4 },
  balanced: { label: 'Balanced', items: 1, repeats: 1 },
  variety: { label: 'More variety', items: 0.2, repeats: 3 },
} as const

/** Some moments matter more than saving a shirt's worth of space. Multiplies the outfit's cost. */
export const IMPORTANCE: Readonly<Record<string, number>> = { Celebrations: 2.4, 'nice-dinner': 2, nye: 2.6, work: 1.5, party: 1.4 }
/** With room to spare, an extra item costs less. */
export const BAG_TIGHTNESS = { personal: 1.25, carryon: 1, carryonplus: 0.85, checked: 0.6, unlimited: 0.5 } as const

export const SEARCH = {
  coresPerSlot: 48,
  shoesPerCore: 4,
  candidatesPerSlot: 110,
  perTopCap: 5,
  beamWidth: 28,
  shoeSubsets: 14,
  refineRounds: 14,
}

/** Usable litres for clothes, after toiletries and chargers. */
export const BAGS = {
  personal: { label: 'Backpack or personal item', litres: 15 },
  carryon: { label: 'Carry-on', litres: 32 },
  carryonplus: { label: 'Carry-on and backpack', litres: 45 },
  checked: { label: 'Checked suitcase', litres: 70 },
  unlimited: { label: 'No limit (road trip)', litres: 500 },
} as const

export const BASICS_LITRES = { underwear: 0.12, socks: 0.12, sleepwear: 0.9 }

/** The repeating work rotation. */
export const ROTA = {
  /** Workdays before a look returns. 12 is two weeks and two weekdays: Monday of week 1 comes back on Wednesday of week 3. */
  gap: 12,
  days: 20,
  /** From leaving home to getting back. */
  hours: [8, 18] as const,
  /** The same top waits this many workdays, even with different trousers. */
  topRestDays: 4,
  looksPerDay: 45,
  looksPerTop: 4,
  rounds: 8,
  cost: { perItem: 0.5, wash: 0.35, iron: 0.35, sameLookSooner: 8, sameTopSoon: 1.5, sameBottomNextDay: 0.6, midweekWash: 6, brokenRepeat: 6, perMissingWarmth: 12 },
  /** Garments most people iron after washing. */
  ironTypes: ['dressshirt', 'casualshirt', 'chinos', 'dresstrousers', 'kurta', 'festivekurta'] as readonly string[],
}
