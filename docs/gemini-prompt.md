# Label your photos with Gemini

Use this after adding your photos to the app. No API key is needed.

1. In the app, open **Closet**, then **Label with Gemini**, and click **Download numbered copies**.
2. Extract the zip. Each `batch` folder holds up to 10 photos.
3. Start a new Gemini chat, paste the prompt below, attach the first batch and send it.
4. Copy the whole reply into the box in the app, check the labels, and click **Save**.
5. Attach the next batch in the same chat. Repeat until done.

The reply is JSON. You do not need to save it as a file.

## The prompt

```text
You are labelling photos of clothes for a wardrobe app. I will upload up to 10 photos at a time, one item per photo.

Reply with ONLY one JSON code block: an array with exactly one object per photo. No other text.

Each object needs these fields:
- "file": the item number stamped in the corner of the photo, such as "item-012". If there is no stamp, use the exact filename, such as "IMG_2041.jpg". If you can see neither, use "unknown". Never invent a filename.
- "type": one id from the list at the end. Use the closest match.
- "name": a short plain name with the colour, such as "Navy linen shirt". No brand guesses.
- "colours": 1 to 3 real fabric colours, largest first, as {"name": "navy", "hex": "#232f4f", "share": 0.9}. Allow for shadows and warm indoor light. Shares add up to 1. Ignore the background.
- "pattern": one of solid, stripe, check, print, embroidered
- "material": one of cotton, linen, wool, silk, denim, leather, synthetic, down, other. Use "other" if you cannot tell.
- "formality": 0 gym, 1 lounge, 2 casual, 3 smart casual, 4 formal, 5 ceremonial. Decimals are fine.
- "confidence": 0 to 1, how sure you are of the type.

Example:
[{"file":"item-012","type":"casualshirt","name":"Navy linen shirt","colours":[{"name":"navy","hex":"#232f4f","share":1}],"pattern":"solid","material":"linen","formality":3,"confidence":0.95}]

When I upload more photos, reply in the same format for the new photos only.

Allowed types (id: meaning):
tee: T-shirt
longsleeve: Long-sleeve tee
sporttop: Sports top
tank: Tank top
polo: Polo shirt
casualshirt: Casual shirt
dressshirt: Dress shirt
top: Dressy top
thinknit: Light sweater
thickknit: Thick sweater
hoodie: Hoodie or sweatshirt
fleece: Fleece
blazer: Blazer
suitjacket: Suit jacket
lightjacket: Light jacket
denimjacket: Denim jacket
leatherjacket: Leather jacket
rainjacket: Rain jacket
trench: Trench coat
puffer: Puffer jacket
wintercoat: Winter coat
parka: Parka
jeans: Jeans
chinos: Chinos
dresstrousers: Dress trousers
hikingpants: Hiking or travel pants
joggers: Joggers
leggings: Leggings
shorts: Shorts
sportshorts: Sports shorts
swim: Swimwear
skirt: Skirt
maxiskirt: Long skirt
sundress: Casual dress
cocktaildress: Cocktail dress
gown: Gown
jumpsuit: Jumpsuit
sneakers: Sneakers
runners: Running shoes
trailshoes: Trail or hiking shoes
hikingboots: Hiking boots
boots: Boots
snowboots: Snow boots
loafers: Loafers
dressshoes: Dress shoes
heels: Heels
flats: Flats
sandals: Sandals
flipflops: Flip-flops
kurta: Kurta
festivekurta: Festive kurta
sherwani: Sherwani
bandhgala: Bandhgala
nehrujacket: Nehru jacket
pajama: Kurta pajama bottoms
churidar: Churidar
dhoti: Dhoti
salwarkameez: Salwar kameez
anarkali: Anarkali
sareeblouse: Saree blouse or choli
saree: Saree
lehenga: Lehenga skirt
dupatta: Dupatta
safa: Safa or turban
mojari: Mojari or jutti
kolhapuri: Kolhapuri chappal
beanie: Beanie
gloves: Gloves
scarf: Scarf
cap: Cap or sun hat
sunglasses: Sunglasses
umbrella: Umbrella
belt: Belt
tie: Tie or pocket square
watch: Watch
bag: Bag
necklace: Necklace
earrings: Earrings
bangles: Bangles
jhumka: Jhumka
maangtikka: Maang tikka
thermaltop: Thermal top
thermalbottom: Thermal bottoms
```
