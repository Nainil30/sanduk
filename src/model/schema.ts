import { z } from 'zod'

export const SLOTS = ['under', 'base', 'mid', 'outer', 'bottom', 'full', 'footwear', 'drape', 'accessory', 'jewellery', 'basic'] as const
export const Slot = z.enum(SLOTS)
export type Slot = z.infer<typeof Slot>

export const ACTIVITIES = ['walking', 'hiking', 'beach', 'gym', 'dancing', 'snow'] as const
export const Activity = z.enum(ACTIVITIES)
export type Activity = z.infer<typeof Activity>

export const PATTERNS = ['solid', 'stripe', 'check', 'print', 'embroidered'] as const
export const Pattern = z.enum(PATTERNS)
export const TRADITIONS = ['western', 'indian', 'fusion', 'neutral'] as const
export const Tradition = z.enum(TRADITIONS)
export const MATERIALS = ['cotton', 'linen', 'wool', 'silk', 'denim', 'leather', 'synthetic', 'down', 'other'] as const
export const Material = z.enum(MATERIALS)
export const FITS = ['unknown', 'great', 'loose', 'tight', 'does-not-fit'] as const
export const Fit = z.enum(FITS)
export const STATUSES = ['available', 'laundry', 'lent', 'retired'] as const
export const Status = z.enum(STATUSES)

export const TagSource = z.enum(['user', 'llm', 'photo', 'typed', 'default'])
export type TagSource = z.infer<typeof TagSource>
export const TagMeta = z.object({ source: TagSource, confidence: z.number().min(0).max(1) })

const Hex = z.string().regex(/^#[0-9a-f]{6}$/i)
export const GarmentColour = z.object({ hex: Hex, name: z.string(), share: z.number().min(0).max(1) })
export type GarmentColour = z.infer<typeof GarmentColour>

export const Garment = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  type: z.string(),
  slot: Slot,
  colours: z.array(GarmentColour).min(1),
  pattern: Pattern,
  material: Material,
  formality: z.number().min(0).max(5),
  warmth: z.number().min(0).max(2),
  waterResistance: z.number().min(0).max(3),
  breathability: z.number().min(0).max(3),
  activities: z.array(Activity),
  tradition: Tradition,
  bulk: z.number().min(0).max(40),
  wearsBeforeWash: z.number().int().min(1).max(50),
  quantity: z.number().int().min(1).max(50),
  fit: Fit,
  fitNote: z.string().max(400),
  favourite: z.boolean(),
  status: Status,
  /** Learned after trips: positive when worn, negative when packed and ignored. */
  affinity: z.number().min(-1).max(1),
  tags: z.record(z.string(), TagMeta),
  photoId: z.string().nullable(),
  /** Original photo filename and item number, used to match labels made outside the app. */
  sourceFile: z.string().max(260).nullable().default(null),
  ref: z.number().int().positive().nullable().default(null),
  createdAt: z.string(),
})
export type Garment = z.infer<typeof Garment>

export const Profile = z.object({
  runs: z.enum(['hot', 'normal', 'cold']),
  units: z.enum(['C', 'F']),
  lovedColours: z.array(z.string()),
  avoidedColours: z.array(z.string()),
  coverShoulders: z.boolean(),
  coverLegs: z.boolean(),
  skinSwatch: z.number().int().min(1).max(10).nullable(),
})
export type Profile = z.infer<typeof Profile>
export const DEFAULT_PROFILE: Profile = { runs: 'normal', units: 'F', lovedColours: [], avoidedColours: [], coverShoulders: false, coverLegs: false, skinSwatch: null }

const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
export const PARTS = ['morning', 'day', 'evening'] as const
export const Part = z.enum(PARTS)
export type Part = z.infer<typeof Part>

export const Place = z.object({ name: z.string().min(1), lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180), timezone: z.string(), country: z.string() })
export type Place = z.infer<typeof Place>

export const TripActivity = z.object({
  id: z.string(),
  date: IsoDate,
  part: Part,
  occasion: z.string(),
  label: z.string().max(120),
  /** Overrides the occasion's dress level when an invitation states one. */
  dressLevel: z.number().min(0).max(5).nullable(),
  canChangeBefore: z.boolean(),
})
export type TripActivity = z.infer<typeof TripActivity>

export const SlotEdit = z.object({ pinned: z.array(z.string()), banned: z.array(z.string()) })
export type SlotEdit = z.infer<typeof SlotEdit>

export const Trip = z.object({
  id: z.string(),
  name: z.string().min(1),
  place: Place,
  startDate: IsoDate,
  endDate: IsoDate,
  activities: z.array(TripActivity),
  defaultDay: z.string(),
  defaultEvening: z.string(),
  bag: z.enum(['personal', 'carryon', 'carryonplus', 'checked', 'unlimited']),
  laundry: z.enum(['none', 'midtrip', 'daily']),
  style: z.enum(['light', 'balanced', 'variety']).default('balanced'),
  shoeLimit: z.number().int().min(1).max(8),
  lockedIds: z.array(z.string()),
  bannedIds: z.array(z.string()),
  slotEdits: z.record(z.string(), SlotEdit),
})
export type Trip = z.infer<typeof Trip>

export const HourWeather = z.object({
  feels: z.number(), feelsLow: z.number(), feelsHigh: z.number(),
  rainChance: z.number().min(0).max(1), wind: z.number().min(0), uv: z.number().min(0).nullable(),
})
export type HourWeather = z.infer<typeof HourWeather>
export const DayWeather = z.object({ date: IsoDate, source: z.enum(['forecast', 'climate', 'manual']), hours: z.array(HourWeather).length(24) })
export type DayWeather = z.infer<typeof DayWeather>

export const PlanInput = z.object({ trip: Trip, closet: z.array(Garment), profile: Profile, weather: z.array(DayWeather) })
export type PlanInput = z.infer<typeof PlanInput>
