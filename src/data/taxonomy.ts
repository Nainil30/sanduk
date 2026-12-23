import type { Activity, Slot } from '../model/schema.ts'

export type Shape = 'tee' | 'shirt' | 'polo' | 'knit' | 'hoodie' | 'jacket' | 'blazer' | 'coat' | 'vest' | 'trousers' | 'shorts' | 'skirt' | 'dress' | 'sneaker' | 'boot' | 'loafer' | 'sandal' | 'heel' | 'hat' | 'beanie' | 'scarf' | 'gloves' | 'belt' | 'bag' | 'umbrella' | 'glasses' | 'watch' | 'necklace' | 'bangle' | 'earring' | 'tikka' | 'kurta' | 'sherwani' | 'dhoti' | 'saree' | 'lehenga' | 'blouse' | 'dupatta' | 'safa' | 'jutti' | 'socks' | 'underwear' | 'tie'

export interface GarmentType {
  id: string
  label: string
  group: string
  slot: Slot
  shape: Shape
  formality: number
  /** How far the type can stretch either side of its formality. */
  range: number
  warmth: number
  bulk: number
  water: number
  breath: number
  wears: number
  tradition: 'western' | 'indian' | 'fusion' | 'neutral'
  activities: readonly Activity[]
  material: 'cotton' | 'linen' | 'wool' | 'silk' | 'denim' | 'leather' | 'synthetic' | 'down' | 'other'
  coversShoulders: boolean
  coversLegs: boolean
  easyOff: boolean
  headCover: boolean
  /** Ceremonial fabrics that a turmeric stain or a hike would ruin. */
  precious: boolean
  needs: readonly string[]
  keywords: readonly string[]
}

type Opt = Partial<Omit<GarmentType, 'id' | 'label' | 'group' | 'slot' | 'shape' | 'formality' | 'warmth' | 'bulk' | 'keywords'>>
const t = (group: string, id: string, label: string, slot: Slot, shape: Shape, formality: number, warmth: number, bulk: number, keywords: string, o: Opt = {}): GarmentType => ({
  id, label, group, slot, shape, formality, warmth, bulk,
  keywords: keywords.split(',').map((k) => k.trim()).filter(Boolean),
  range: 0.75, water: 0, breath: 2, wears: 2, tradition: 'western', activities: [], material: 'cotton',
  coversShoulders: true, coversLegs: slot === 'bottom' || slot === 'full', easyOff: false, headCover: false, precious: false, needs: [], ...o,
})
const ind: Opt = { tradition: 'indian' }

export const TAXONOMY: readonly GarmentType[] = [
  // Tops
  t('Tops', 'tee', 'T-shirt', 'base', 'tee', 2, 0.1, 0.8, 't-shirt,tshirt,t shirt,tee,tees', { wears: 1, breath: 3, activities: ['walking', 'beach', 'dancing'] }),
  t('Tops', 'longsleeve', 'Long-sleeve tee', 'base', 'tee', 2, 0.18, 1, 'long sleeve tee,long-sleeve tee,longsleeve,henley,long sleeve', { wears: 1, activities: ['walking'] }),
  t('Tops', 'sporttop', 'Sports top', 'base', 'tee', 1, 0.1, 0.6, 'gym tee,sports top,sports tee,running top,workout top,dri-fit,dry fit,athletic top,jersey', { wears: 1, breath: 3, material: 'synthetic', range: 1, activities: ['walking', 'hiking', 'gym', 'beach', 'snow'] }),
  t('Tops', 'tank', 'Tank top', 'base', 'tee', 1, 0.06, 0.5, 'tank top,tank,vest top,sleeveless top,camisole', { wears: 1, breath: 3, range: 1, coversShoulders: false, activities: ['walking', 'beach', 'gym'] }),
  t('Tops', 'polo', 'Polo shirt', 'base', 'polo', 2.75, 0.14, 0.9, 'polo shirt,polo', { wears: 1, breath: 3, activities: ['walking', 'dancing'] }),
  t('Tops', 'casualshirt', 'Casual shirt', 'base', 'shirt', 3, 0.2, 1, 'casual shirt,button down,button-down,button up,flannel shirt,flannel,denim shirt,linen shirt,short sleeve shirt,shirt', { activities: ['walking', 'dancing'] }),
  t('Tops', 'dressshirt', 'Dress shirt', 'base', 'shirt', 4, 0.22, 1, 'dress shirt,formal shirt,oxford shirt,white shirt,office shirt', { activities: ['dancing'] }),
  t('Tops', 'top', 'Dressy top', 'base', 'blouse', 3.25, 0.15, 0.7, 'dressy top,silk top,blouse,crop top,crop-top,top', { activities: ['dancing', 'walking'] }),
  // Layers
  t('Layers', 'thinknit', 'Light sweater', 'mid', 'knit', 3, 0.25, 1.6, 'light sweater,thin sweater,cardigan,thin knit,merino sweater,sweater,jumper,pullover', { wears: 4, material: 'wool', activities: ['walking', 'dancing'] }),
  t('Layers', 'thickknit', 'Thick sweater', 'mid', 'knit', 3, 0.35, 3, 'thick sweater,chunky sweater,wool sweater,cable knit,thick knit,turtleneck', { wears: 4, material: 'wool', activities: ['walking', 'snow'] }),
  t('Layers', 'hoodie', 'Hoodie or sweatshirt', 'mid', 'hoodie', 1.75, 0.3, 2.6, 'hoodie,sweatshirt,hooded sweatshirt,crewneck', { wears: 3, activities: ['walking', 'beach', 'gym'] }),
  t('Layers', 'fleece', 'Fleece', 'mid', 'jacket', 1.75, 0.35, 2.4, 'fleece jacket,fleece,quarter zip,quarter-zip', { wears: 4, material: 'synthetic', activities: ['walking', 'hiking', 'snow'] }),
  t('Layers', 'blazer', 'Blazer', 'mid', 'blazer', 4, 0.3, 2.6, 'sport coat,sports jacket,blazer', { wears: 6, range: 1, material: 'wool', activities: ['dancing', 'walking'] }),
  t('Layers', 'suitjacket', 'Suit jacket', 'mid', 'blazer', 4.5, 0.32, 2.8, 'suit jacket,tuxedo jacket,dinner jacket,tuxedo', { wears: 6, material: 'wool', activities: ['dancing'] }),
  // Outerwear
  t('Outerwear', 'lightjacket', 'Light jacket', 'outer', 'jacket', 2.75, 0.3, 2.4, 'light jacket,bomber jacket,bomber,windbreaker,harrington,jacket', { wears: 12, range: 1, water: 1, material: 'synthetic', activities: ['walking', 'hiking', 'beach'] }),
  t('Outerwear', 'denimjacket', 'Denim jacket', 'outer', 'jacket', 2.5, 0.3, 2.8, 'denim jacket,jean jacket,jeans jacket', { wears: 12, material: 'denim', activities: ['walking', 'dancing'] }),
  t('Outerwear', 'leatherjacket', 'Leather jacket', 'outer', 'jacket', 3, 0.38, 4, 'leather jacket,biker jacket,suede jacket', { wears: 20, range: 1, water: 1, breath: 1, material: 'leather', activities: ['walking', 'dancing'] }),
  t('Outerwear', 'rainjacket', 'Rain jacket', 'outer', 'jacket', 2, 0.22, 1.6, 'rain jacket,raincoat,rain coat,waterproof jacket,shell jacket,waterproof shell,gore-tex', { wears: 20, range: 1.25, water: 3, material: 'synthetic', activities: ['walking', 'hiking', 'beach', 'snow'] }),
  t('Outerwear', 'trench', 'Trench coat', 'outer', 'coat', 4, 0.35, 3.5, 'trench coat,trench,mac coat', { wears: 20, range: 1.25, water: 2, activities: ['walking'] }),
  t('Outerwear', 'puffer', 'Puffer jacket', 'outer', 'jacket', 2.25, 0.6, 4, 'puffer jacket,puffer,down jacket,padded jacket', { wears: 20, range: 1, water: 1, material: 'down', activities: ['walking', 'hiking', 'snow'] }),
  t('Outerwear', 'wintercoat', 'Winter coat', 'outer', 'coat', 4, 0.65, 7, 'winter coat,wool coat,overcoat,peacoat,pea coat,long coat,coat', { wears: 20, range: 1.5, water: 1, material: 'wool', activities: ['walking'] }),
  t('Outerwear', 'parka', 'Parka', 'outer', 'coat', 2.25, 0.9, 9, 'parka,ski jacket,snow jacket,heavy coat', { wears: 20, range: 1.25, water: 2, material: 'down', activities: ['walking', 'hiking', 'snow'] }),
  // Bottoms
  t('Bottoms', 'jeans', 'Jeans', 'bottom', 'trousers', 2.5, 0.27, 2, 'jeans,denim pants,denims', { wears: 4, range: 0.9, breath: 1, material: 'denim', activities: ['walking', 'dancing'] }),
  t('Bottoms', 'chinos', 'Chinos', 'bottom', 'trousers', 3, 0.24, 1.6, 'chinos,chino,khakis,khaki pants,casual pants,pants,trousers', { wears: 3, range: 1, activities: ['walking', 'dancing'] }),
  t('Bottoms', 'dresstrousers', 'Dress trousers', 'bottom', 'trousers', 4.25, 0.25, 1.6, 'dress trousers,dress pants,formal pants,formal trousers,suit pants,suit trousers,slacks', { wears: 4, material: 'wool', activities: ['dancing'] }),
  t('Bottoms', 'hikingpants', 'Hiking or travel pants', 'bottom', 'trousers', 1.75, 0.22, 1.2, 'hiking pants,hiking trousers,travel pants,cargo pants,cargos,trekking pants', { wears: 3, range: 1, water: 1, material: 'synthetic', activities: ['walking', 'hiking', 'snow'] }),
  t('Bottoms', 'joggers', 'Joggers', 'bottom', 'trousers', 1.25, 0.24, 1.6, 'joggers,sweatpants,track pants,trackpants,sweats', { wears: 2, activities: ['walking', 'gym', 'hiking'] }),
  t('Bottoms', 'leggings', 'Leggings', 'bottom', 'trousers', 1.25, 0.2, 0.7, 'leggings,tights,yoga pants', { wears: 1, material: 'synthetic', activities: ['walking', 'gym', 'hiking', 'snow'] }),
  t('Bottoms', 'shorts', 'Shorts', 'bottom', 'shorts', 1.9, 0.08, 0.9, 'chino shorts,shorts,short pants,bermudas', { wears: 2, breath: 3, coversLegs: false, activities: ['walking', 'hiking', 'beach'] }),
  t('Bottoms', 'sportshorts', 'Sports shorts', 'bottom', 'shorts', 1, 0.06, 0.5, 'gym shorts,sports shorts,running shorts,athletic shorts', { wears: 1, breath: 3, coversLegs: false, material: 'synthetic', activities: ['walking', 'hiking', 'beach', 'gym'] }),
  t('Bottoms', 'swim', 'Swimwear', 'bottom', 'shorts', 1, 0.05, 0.4, 'swim shorts,swim trunks,swimsuit,swimwear,board shorts,trunks,bikini', { wears: 1, breath: 3, coversLegs: false, material: 'synthetic', activities: ['beach'] }),
  t('Bottoms', 'skirt', 'Skirt', 'bottom', 'skirt', 3, 0.14, 1, 'midi skirt,mini skirt,skirt', { wears: 2, range: 1, coversLegs: false, activities: ['walking', 'dancing'] }),
  t('Bottoms', 'maxiskirt', 'Long skirt', 'bottom', 'skirt', 3.25, 0.2, 1.4, 'maxi skirt,long skirt', { wears: 2, range: 1, activities: ['walking', 'dancing'] }),
  // One-piece
  t('One-piece', 'sundress', 'Casual dress', 'full', 'dress', 2.75, 0.2, 1.2, 'casual dress,sun dress,sundress,summer dress,dress', { wears: 1, range: 0.9, breath: 3, coversLegs: false, coversShoulders: false, activities: ['walking', 'dancing', 'beach'] }),
  t('One-piece', 'cocktaildress', 'Cocktail dress', 'full', 'dress', 4, 0.22, 1.3, 'cocktail dress,party dress,evening dress', { wears: 1, coversLegs: false, coversShoulders: false, activities: ['dancing'] }),
  t('One-piece', 'gown', 'Gown', 'full', 'dress', 5, 0.3, 3.5, 'evening gown,gown,ball gown', { wears: 1, precious: true, coversShoulders: false, activities: ['dancing'] }),
  t('One-piece', 'jumpsuit', 'Jumpsuit', 'full', 'dress', 3.25, 0.3, 1.6, 'jumpsuit,romper,playsuit', { wears: 1, range: 1, activities: ['walking', 'dancing'] }),
  // Footwear
  t('Footwear', 'sneakers', 'Sneakers', 'footwear', 'sneaker', 2.4, 0.04, 4, 'sneakers,sneaker,canvas shoes,converse,white shoes,casual shoes,shoes', { wears: 30, range: 0.9, activities: ['walking', 'dancing'] }),
  t('Footwear', 'runners', 'Running shoes', 'footwear', 'sneaker', 1.25, 0.04, 4, 'running shoes,runners,trainers,gym shoes,sports shoes,tennis shoes', { wears: 30, range: 1.15, breath: 3, material: 'synthetic', activities: ['walking', 'gym'] }),
  t('Footwear', 'trailshoes', 'Trail or hiking shoes', 'footwear', 'sneaker', 1.5, 0.06, 4.6, 'hiking shoes,trail shoes,trail runners,trail running shoes,trekking shoes', { wears: 30, range: 1, water: 1, material: 'synthetic', activities: ['walking', 'hiking', 'gym'] }),
  t('Footwear', 'hikingboots', 'Hiking boots', 'footwear', 'boot', 1.5, 0.1, 6.5, 'hiking boots,trekking boots,walking boots', { wears: 30, range: 1, water: 2, material: 'leather', activities: ['walking', 'hiking', 'snow'] }),
  t('Footwear', 'boots', 'Boots', 'footwear', 'boot', 3.25, 0.1, 6, 'chelsea boots,ankle boots,leather boots,desert boots,chukka boots,chukkas,boots', { wears: 30, range: 1, water: 1, material: 'leather', activities: ['walking', 'dancing'] }),
  t('Footwear', 'snowboots', 'Snow boots', 'footwear', 'boot', 1.5, 0.16, 8, 'snow boots,winter boots', { wears: 30, range: 1.25, water: 3, activities: ['walking', 'snow', 'hiking'] }),
  t('Footwear', 'loafers', 'Loafers', 'footwear', 'loafer', 3.5, 0.04, 3.6, 'loafers,loafer,moccasins,boat shoes,driving shoes', { wears: 30, range: 0.9, easyOff: true, material: 'leather', activities: ['walking', 'dancing'] }),
  t('Footwear', 'dressshoes', 'Dress shoes', 'footwear', 'loafer', 4.4, 0.05, 4, 'dress shoes,formal shoes,oxfords,brogues,derby shoes,derbies,leather shoes', { wears: 30, material: 'leather', activities: ['dancing'] }),
  t('Footwear', 'heels', 'Heels', 'footwear', 'heel', 4.25, 0.02, 3, 'high heels,heels,pumps,stilettos,wedges', { wears: 30, range: 1, activities: ['dancing'] }),
  t('Footwear', 'flats', 'Flats', 'footwear', 'loafer', 3.5, 0.02, 2, 'ballet flats,flats,ballerinas', { wears: 30, range: 1, easyOff: true, activities: ['walking', 'dancing'] }),
  t('Footwear', 'sandals', 'Sandals', 'footwear', 'sandal', 1.75, 0.01, 2.4, 'sandals,sandal,birkenstocks', { wears: 30, range: 1, breath: 3, easyOff: true, activities: ['walking', 'beach'] }),
  t('Footwear', 'flipflops', 'Flip-flops', 'footwear', 'sandal', 0.75, 0, 1.4, 'flip flops,flip-flops,slides,slippers', { wears: 30, range: 1, breath: 3, easyOff: true, activities: ['beach'] }),
  // Indian wear
  t('Indian wear', 'kurta', 'Kurta', 'base', 'kurta', 3.25, 0.2, 1.2, 'cotton kurta,kurta,kurti', { ...ind, wears: 1, range: 1, breath: 3, activities: ['walking', 'dancing'] }),
  t('Indian wear', 'festivekurta', 'Festive kurta', 'base', 'kurta', 4.25, 0.25, 1.5, 'silk kurta,festive kurta,embroidered kurta', { ...ind, wears: 1, range: 0.9, material: 'silk', precious: true, activities: ['dancing'] }),
  t('Indian wear', 'sherwani', 'Sherwani', 'base', 'sherwani', 5, 0.5, 5, 'sherwani,achkan', { ...ind, wears: 2, precious: true, material: 'silk', activities: [] }),
  t('Indian wear', 'bandhgala', 'Bandhgala', 'mid', 'blazer', 4.75, 0.35, 2.8, 'bandhgala,jodhpuri jacket,jodhpuri', { ...ind, wears: 4, precious: true, material: 'wool', activities: ['dancing'] }),
  t('Indian wear', 'nehrujacket', 'Nehru jacket', 'mid', 'vest', 4, 0.15, 1.4, 'nehru jacket,nehru vest,modi jacket,waistcoat', { ...ind, tradition: 'fusion', wears: 4, range: 1, activities: ['dancing', 'walking'] }),
  t('Indian wear', 'pajama', 'Kurta pajama bottoms', 'bottom', 'trousers', 3.5, 0.15, 0.9, 'kurta pajama bottoms,pajama,pyjama,pajamas,payjama', { ...ind, wears: 2, range: 1.5, breath: 3, activities: ['walking', 'dancing'] }),
  t('Indian wear', 'churidar', 'Churidar', 'bottom', 'trousers', 4, 0.16, 0.8, 'churidar,chudidar', { ...ind, wears: 2, range: 1.5, activities: ['dancing', 'walking'] }),
  t('Indian wear', 'dhoti', 'Dhoti', 'bottom', 'dhoti', 4.25, 0.14, 1, 'dhoti,veshti,mundu,lungi', { ...ind, wears: 1, range: 1.25, breath: 3, activities: [] }),
  t('Indian wear', 'salwarkameez', 'Salwar kameez', 'full', 'kurta', 3.5, 0.3, 2, 'salwar kameez,salwar suit,salwar,punjabi suit,churidar suit', { ...ind, wears: 1, range: 1, activities: ['walking', 'dancing'] }),
  t('Indian wear', 'anarkali', 'Anarkali', 'full', 'dress', 4.25, 0.35, 3.5, 'anarkali suit,anarkali', { ...ind, wears: 1, range: 0.9, precious: true, activities: ['dancing'] }),
  t('Indian wear', 'sareeblouse', 'Saree blouse or choli', 'base', 'blouse', 4.25, 0.08, 0.4, 'saree blouse,sari blouse,choli', { ...ind, wears: 2, range: 1.5, activities: ['dancing'] }),
  t('Indian wear', 'saree', 'Saree', 'bottom', 'saree', 4.5, 0.28, 2, 'saree,sari', { ...ind, wears: 1, range: 1, precious: true, material: 'silk', needs: ['sareeblouse', 'top'], activities: [] }),
  t('Indian wear', 'lehenga', 'Lehenga skirt', 'bottom', 'lehenga', 4.75, 0.35, 7, 'lehenga skirt,lehenga,lehnga,ghagra,chaniya', { ...ind, wears: 1, range: 1, precious: true, needs: ['sareeblouse', 'top'], activities: ['dancing'] }),
  t('Indian wear', 'dupatta', 'Dupatta', 'drape', 'dupatta', 3.75, 0.05, 0.4, 'dupatta,chunni,stole', { ...ind, wears: 5, range: 1.5, headCover: true }),
  t('Indian wear', 'safa', 'Safa or turban', 'accessory', 'safa', 5, 0.05, 1, 'safa,pagdi,pagri,turban', { ...ind, wears: 5, range: 1, headCover: true }),
  t('Indian wear', 'mojari', 'Mojari or jutti', 'footwear', 'jutti', 4.25, 0.02, 1.8, 'mojari,mojaris,jutti,juttis,jutis', { ...ind, wears: 30, range: 1.25, easyOff: true, activities: ['dancing'] }),
  t('Indian wear', 'kolhapuri', 'Kolhapuri chappal', 'footwear', 'sandal', 3.25, 0.01, 1.8, 'kolhapuri chappals,kolhapuri chappal,kolhapuris,kolhapuri,chappals,chappal', { ...ind, wears: 30, range: 1.25, easyOff: true, breath: 3, material: 'leather', activities: ['walking'] }),
  // Accessories
  t('Accessories', 'beanie', 'Beanie', 'accessory', 'beanie', 2, 0.08, 0.3, 'beanie,wool hat,winter hat,knit cap', { wears: 20, range: 1.5, headCover: true, activities: ['snow'] }),
  t('Accessories', 'gloves', 'Gloves', 'accessory', 'gloves', 2.5, 0.07, 0.3, 'gloves,mittens', { wears: 20, range: 2, activities: ['snow'] }),
  t('Accessories', 'scarf', 'Scarf', 'accessory', 'scarf', 3, 0.1, 0.6, 'scarf,muffler,shawl', { wears: 15, range: 2, headCover: true }),
  t('Accessories', 'cap', 'Cap or sun hat', 'accessory', 'hat', 1.75, 0, 0.6, 'baseball cap,sun hat,cap,hat,bucket hat', { wears: 15, range: 1.25, headCover: true, activities: ['hiking', 'beach', 'walking'] }),
  t('Accessories', 'sunglasses', 'Sunglasses', 'accessory', 'glasses', 2.5, 0, 0.3, 'sunglasses,shades,sunnies', { wears: 50, range: 2 }),
  t('Accessories', 'umbrella', 'Umbrella', 'accessory', 'umbrella', 3, 0, 0.8, 'umbrella', { wears: 50, range: 2, water: 3 }),
  t('Accessories', 'belt', 'Belt', 'accessory', 'belt', 3.5, 0, 0.3, 'leather belt,belt', { wears: 50, range: 1.5, material: 'leather' }),
  t('Accessories', 'tie', 'Tie or pocket square', 'accessory', 'tie', 4.75, 0, 0.1, 'necktie,bow tie,pocket square,tie', { wears: 10, range: 0.75 }),
  t('Accessories', 'watch', 'Watch', 'accessory', 'watch', 3.5, 0, 0.1, 'wristwatch,watch', { wears: 50, range: 2 }),
  t('Accessories', 'bag', 'Bag', 'accessory', 'bag', 3, 0, 1.5, 'tote bag,crossbody,handbag,clutch,sling bag,purse,bag', { wears: 50, range: 1.5 }),
  t('Jewellery', 'necklace', 'Necklace', 'jewellery', 'necklace', 4, 0, 0.1, 'necklace,chain,pendant,mala', { wears: 50, range: 1.5, tradition: 'neutral' }),
  t('Jewellery', 'earrings', 'Earrings', 'jewellery', 'earring', 3.5, 0, 0.05, 'earrings,studs,hoops', { wears: 50, range: 1.75, tradition: 'neutral' }),
  t('Jewellery', 'bangles', 'Bangles', 'jewellery', 'bangle', 4.25, 0, 0.2, 'bangles,kada,bracelet,bangle', { ...ind, wears: 50, range: 1.25 }),
  t('Jewellery', 'jhumka', 'Jhumka', 'jewellery', 'earring', 4.25, 0, 0.1, 'jhumkas,jhumka,jhumki', { ...ind, wears: 50, range: 1.25 }),
  t('Jewellery', 'maangtikka', 'Maang tikka', 'jewellery', 'tikka', 4.75, 0, 0.05, 'maang tikka,tikka', { ...ind, wears: 50, range: 0.75 }),
  // Thermals and basics
  t('Basics', 'thermaltop', 'Thermal top', 'under', 'tee', 2, 0.2, 0.7, 'thermal top,base layer top,heattech top,thermal shirt,base layer,thermals', { wears: 2, range: 3, material: 'synthetic', activities: ['walking', 'hiking', 'snow'] }),
  t('Basics', 'thermalbottom', 'Thermal bottoms', 'under', 'trousers', 2, 0.15, 0.6, 'thermal bottoms,thermal bottom,thermal leggings,long johns,base layer bottoms', { wears: 2, range: 3, material: 'synthetic', activities: ['walking', 'hiking', 'snow'] }),
  t('Basics', 'underwear', 'Underwear', 'basic', 'underwear', 2, 0, 0.12, 'underwear,boxers,briefs,undies,panties,bras', { wears: 1 }),
  t('Basics', 'socks', 'Socks', 'basic', 'socks', 2, 0, 0.12, 'socks,sock', { wears: 1 }),
  t('Basics', 'sleepwear', 'Sleepwear', 'basic', 'tee', 0, 0, 0.9, 'sleepwear,night suit,nightwear,pyjama set,pjs', { wears: 4 }),
]

const byId = new Map(TAXONOMY.map((x) => [x.id, x]))
export function typeOf(id: string): GarmentType {
  const found = byId.get(id)
  if (!found) throw new Error(`Unknown garment type: ${id}`)
  return found
}
export const hasType = (id: string): boolean => byId.has(id)
export const TYPE_GROUPS: readonly string[] = [...new Set(TAXONOMY.map((x) => x.group))]
