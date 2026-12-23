import type { Activity } from '../model/schema.ts'

/** Conditions a rule can check. Each one is implemented in engine/occasion-rules.ts. */
export type RuleCheck =
  | 'covered-shoulders' | 'covered-legs' | 'easy-off-shoes' | 'head-cover' | 'washable'
  | 'grip-footwear' | 'danceable-shoes' | 'comfortable-shoes' | 'bright-colour' | 'haldi-colour' | 'not-white' | 'not-all-black'
  | 'not-all-white' | 'traditional' | 'festive' | 'no-slow-dry-cotton' | 'has-layer' | 'relaxed-fit' | 'jacket-or-equivalent' | 'swim'

export interface OccasionRule { check: RuleCheck; strength: 'block' | 'nudge'; reason: string }
export interface Occasion {
  id: string
  label: string
  group: 'Everyday' | 'Outdoors' | 'Going out' | 'Celebrations' | 'Places of worship' | 'Travel'
  /** Accepted dress level, 0 gym to 5 ceremonial. */
  formality: readonly [number, number]
  exertion: 'rest' | 'walk' | 'sport'
  indoor: boolean
  footwear: Activity | null
  hours: Partial<Record<'morning' | 'day' | 'evening', readonly [number, number]>>
  rules: readonly OccasionRule[]
  keywords: readonly string[]
}
const block = (check: RuleCheck, reason: string): OccasionRule => ({ check, strength: 'block', reason })
const nudge = (check: RuleCheck, reason: string): OccasionRule => ({ check, strength: 'nudge', reason })
const worship: readonly OccasionRule[] = [
  nudge('covered-shoulders', 'Covered shoulders are usually expected.'),
  nudge('covered-legs', 'Covered legs are usually expected.'),
  nudge('easy-off-shoes', 'You will probably take your shoes off at the door.'),
]
const k = (s: string): string[] => s.split(',')

/** Cultural rules are always nudges, because families and venues differ. */
export const OCCASIONS: readonly Occasion[] = [
  { id: 'travel', label: 'Flight or travel', group: 'Travel', formality: [1, 3.25], exertion: 'rest', indoor: true, footwear: 'walking', hours: {}, keywords: k('flight,airport,fly,travel day,train,check out,checkout'), rules: [nudge('has-layer', 'Planes and trains run cold, so keep a layer with you.'), nudge('relaxed-fit', 'You will be sitting for a while.')] },
  { id: 'roadtrip', label: 'Road trip', group: 'Travel', formality: [1, 3.25], exertion: 'rest', indoor: false, footwear: 'walking', hours: {}, keywords: k('road trip,drive to,driving,long drive'), rules: [nudge('has-layer', 'Car air conditioning can feel cold.'), nudge('relaxed-fit', 'You will be sitting for a while.')] },
  { id: 'sightseeing', label: 'Sightseeing', group: 'Everyday', formality: [1.5, 3.5], exertion: 'walk', indoor: false, footwear: 'walking', hours: {}, keywords: k('sightseeing,explore,walking tour,walk around,tour,downtown,old town,city,market,shopping'), rules: [nudge('comfortable-shoes', 'Expect a lot of walking.')] },
  { id: 'museum', label: 'Museum or gallery', group: 'Everyday', formality: [2, 3.75], exertion: 'walk', indoor: true, footwear: 'walking', hours: {}, keywords: k('museum,gallery,exhibition,aquarium'), rules: [nudge('comfortable-shoes', 'Expect a lot of standing.')] },
  { id: 'zoo', label: 'Zoo or theme park', group: 'Everyday', formality: [1, 3.25], exertion: 'walk', indoor: false, footwear: 'walking', hours: {}, keywords: k('zoo,theme park,disneyland,amusement park,safari park'), rules: [nudge('comfortable-shoes', 'Expect a full day on your feet.')] },
  { id: 'work', label: 'Work or conference', group: 'Everyday', formality: [3, 4.5], exertion: 'rest', indoor: true, footwear: null, hours: {}, keywords: k('work,meeting,conference,office,interview,client'), rules: [] },
  { id: 'relax', label: 'Relaxing', group: 'Everyday', formality: [0, 3], exertion: 'rest', indoor: false, footwear: null, hours: {}, keywords: k('relax,chill,lounge,spa,rest day,free time'), rules: [] },
  { id: 'gym', label: 'Gym or run', group: 'Outdoors', formality: [0, 1.75], exertion: 'sport', indoor: true, footwear: 'gym', hours: { morning: [6, 9] }, keywords: k('gym,workout,run,yoga,jog'), rules: [] },
  { id: 'beach', label: 'Beach walk', group: 'Outdoors', formality: [0.5, 3], exertion: 'walk', indoor: false, footwear: 'walking', hours: {}, keywords: k('beach walk,beach,seaside,boardwalk,coast'), rules: [] },
  { id: 'swim', label: 'Swimming or beach day', group: 'Outdoors', formality: [0, 2], exertion: 'rest', indoor: false, footwear: 'beach', hours: {}, keywords: k('swim,pool,surf,snorkel,beach day'), rules: [nudge('swim', 'Swimwear makes sense here.')] },
  { id: 'hike', label: 'Hike', group: 'Outdoors', formality: [0, 2.75], exertion: 'sport', indoor: false, footwear: 'hiking', hours: { morning: [7, 12] }, keywords: k('hike,hiking,trek,trail,torrey pines,summit,national park,canyon'), rules: [block('grip-footwear', 'Trails need shoes with grip.'), block('no-slow-dry-cotton', 'A quick-drying top matters in cold or wet weather, because cotton stays damp.'), nudge('has-layer', 'Conditions change on a trail, so a layer helps.')] },
  { id: 'snow', label: 'Snow day', group: 'Outdoors', formality: [0, 2.75], exertion: 'walk', indoor: false, footwear: 'snow', hours: {}, keywords: k('snow,ski,skiing,snowboard,sledding'), rules: [block('no-slow-dry-cotton', 'A quick-drying top matters in the snow, because cotton stays damp.')] },
  { id: 'casual-evening', label: 'Casual evening', group: 'Going out', formality: [2, 3.75], exertion: 'rest', indoor: false, footwear: null, hours: {}, keywords: k('casual dinner,food,tacos,street food,brewery,pub,movie'), rules: [] },
  { id: 'nice-dinner', label: 'Nice dinner', group: 'Going out', formality: [3, 4.5], exertion: 'rest', indoor: true, footwear: null, hours: {}, keywords: k('nice dinner,fancy dinner,fine dining,dinner,restaurant,date night,anniversary,theatre,theater,opera'), rules: [] },
  { id: 'party', label: 'Party or club', group: 'Going out', formality: [2.75, 4.5], exertion: 'walk', indoor: true, footwear: 'dancing', hours: { evening: [20, 24] }, keywords: k('party,club,bar,dancing,concert,nightlife'), rules: [nudge('danceable-shoes', 'Shoes you can dance in.')] },
  { id: 'nye', label: "New Year's Eve", group: 'Going out', formality: [3.5, 5], exertion: 'rest', indoor: true, footwear: null, hours: { evening: [18, 24] }, keywords: k("new year's eve,new years eve,new year eve,nye"), rules: [nudge('festive', 'A dressier look suits the night.')] },
  { id: 'us-wedding', label: 'US wedding guest', group: 'Celebrations', formality: [3.75, 5], exertion: 'rest', indoor: false, footwear: null, hours: {}, keywords: k('us wedding,wedding ceremony,cocktail attire,wedding'), rules: [nudge('not-white', 'White and ivory are usually left to the couple.'), nudge('jacket-or-equivalent', 'Cocktail attire usually means a jacket, dress or festive outfit.')] },
  { id: 'rehearsal', label: 'Rehearsal or welcome dinner', group: 'Celebrations', formality: [3, 4.5], exertion: 'rest', indoor: false, footwear: null, hours: {}, keywords: k('rehearsal dinner,welcome dinner,welcome drinks'), rules: [nudge('not-white', 'White and ivory are usually left to the couple.')] },
  { id: 'haldi', label: 'Haldi', group: 'Celebrations', formality: [2, 4.25], exertion: 'rest', indoor: false, footwear: null, hours: {}, keywords: k('haldi,pithi,mangal snan'), rules: [nudge('washable', 'Turmeric stains, so avoid anything precious.'), nudge('haldi-colour', 'Yellow and other bright colours are traditional.')] },
  { id: 'mehndi', label: 'Mehndi', group: 'Celebrations', formality: [2.5, 4.5], exertion: 'rest', indoor: false, footwear: null, hours: {}, keywords: k('mehndi,mehendi,henna'), rules: [nudge('bright-colour', 'Bright colours suit a mehndi.'), nudge('relaxed-fit', 'Easy sleeves help if you are having henna done.')] },
  { id: 'sangeet', label: 'Sangeet', group: 'Celebrations', formality: [3.5, 5], exertion: 'walk', indoor: true, footwear: 'dancing', hours: { evening: [18, 24] }, keywords: k('sangeet,garba,dandiya'), rules: [nudge('festive', 'Sangeets are festive.'), nudge('traditional', 'Indian or fusion wear fits in well.'), nudge('danceable-shoes', 'You will be dancing.')] },
  { id: 'baraat', label: 'Baraat', group: 'Celebrations', formality: [3.75, 5], exertion: 'walk', indoor: false, footwear: 'dancing', hours: {}, keywords: k('baraat,barat,procession'), rules: [nudge('traditional', 'Traditional wear is common.'), nudge('danceable-shoes', 'You will be walking and dancing.')] },
  { id: 'hindu-ceremony', label: 'Hindu wedding ceremony', group: 'Celebrations', formality: [3.5, 5], exertion: 'rest', indoor: false, footwear: null, hours: {}, keywords: k('hindu ceremony,wedding ceremony indian,pheras,phera,muhurat,indian wedding,shaadi'), rules: [nudge('traditional', 'Traditional wear or rich colour is common.'), nudge('not-all-black', 'Many guests avoid all black.'), nudge('not-all-white', 'Many guests avoid all white.'), nudge('easy-off-shoes', 'Shoes usually come off near the mandap.')] },
  { id: 'indian-reception', label: 'Indian reception', group: 'Celebrations', formality: [4, 5], exertion: 'rest', indoor: true, footwear: null, hours: { evening: [18, 23] }, keywords: k('indian reception,reception'), rules: [nudge('festive', 'Receptions are the dressiest evening.'), nudge('jacket-or-equivalent', 'A bandhgala, suit, saree, gown or lehenga suits this.')] },
  { id: 'puja', label: 'Puja or festival at home', group: 'Celebrations', formality: [2.75, 4.75], exertion: 'rest', indoor: true, footwear: null, hours: {}, keywords: k('puja,pooja,diwali,navratri,ganesh,festival'), rules: [nudge('traditional', 'Traditional wear is common.'), nudge('easy-off-shoes', 'Shoes usually come off indoors.')] },
  { id: 'temple', label: 'Temple', group: 'Places of worship', formality: [2, 4.5], exertion: 'walk', indoor: false, footwear: null, hours: {}, keywords: k('temple,mandir'), rules: worship },
  { id: 'gurdwara', label: 'Gurdwara', group: 'Places of worship', formality: [2, 4.5], exertion: 'walk', indoor: false, footwear: null, hours: {}, keywords: k('gurdwara,gurudwara,golden temple'), rules: [...worship, nudge('head-cover', 'Everyone covers their head. Coverings are often available there.')] },
  { id: 'mosque', label: 'Mosque', group: 'Places of worship', formality: [2, 4.5], exertion: 'walk', indoor: false, footwear: null, hours: {}, keywords: k('mosque,masjid'), rules: [...worship, nudge('head-cover', 'Women are often asked to cover their head.')] },
  { id: 'church', label: 'Church service', group: 'Places of worship', formality: [2.5, 4.5], exertion: 'rest', indoor: true, footwear: null, hours: {}, keywords: k('church,mass,cathedral'), rules: [worship[0]!] },
]
const byId = new Map(OCCASIONS.map((o) => [o.id, o]))
export function occasionOf(id: string): Occasion {
  const o = byId.get(id)
  if (!o) throw new Error(`Unknown occasion: ${id}`)
  return o
}
export const hasOccasion = (id: string): boolean => byId.has(id)
export const PART_HOURS = { morning: [7, 11], day: [11, 17], evening: [17, 23] } as const
