# How it works

Every choice comes from numbers and rules in this repository. Nothing here calls an LLM.

## One request, start to finish

**1. What you enter.** The place, dates, plans, bag, laundry and shoe limit. The reader matches your words against a fixed list, so "7pm sangeet" becomes an evening sangeet. Each day has a morning, day and evening part.

**2. Weather.** Days in the next two weeks use the hourly forecast. Later days use the same dates over the past 10 years and are marked "estimate". Rain is the share of those days that were wet.

**3. What each part needs.** "Feels like" temperature becomes a warmth range. Moving around lowers it. Indoor events soften it.

**4. Hard rules.** An outfit is dropped if it is:
- not warm enough, or too warm for active outdoor plans
- outside the occasion's dress level
- missing needed rain cover
- wearing the wrong shoes, such as loafers on a trail
- made from items that do not fit you, or are lent out or in the laundry

If only a near miss is left, it appears labelled as a compromise. If nothing works, the app says so and names the gap.

**5. Score.** Each remaining outfit gets seven marks:

| Mark | Looks at | Weight |
|---|---|---|
| Occasion | Traditional wear, dancing shoes, covered shoulders and similar | 2.6 |
| Colour | Neutrals, harmony and contrast | 2.4 |
| Dress level | Whether the pieces are equally dressy | 1.8 |
| Comfort | Fit, fabric and walking | 1.6 |
| Warmth | How close it is to the middle of the range | 1.2 |
| Pattern | Too many patterns together | 1.0 |
| Preferences | Favourites, loved colours and what you wore on past trips | 1.0 |

Open **Why this, and other options**, then **Score details**, to see them for any outfit.

**6. The whole trip.** Every packed item, litre and pair of shoes has a cost, and so does repeating a look. A beam search keeps the 28 best part-finished trips as it moves through the days, tracking wears before washing. Then it tries dropping, adding or swapping items while that helps. Celebrations count for more, so saving bag space never costs you the right outfit at a wedding.

**7. What you see.** One recommended outfit per part, up to two alternatives, a rain or cold backup, and the reasons.

## What to change

### In the app, no code

| To change | Go to |
|---|---|
| Too warm or too cold | Settings, **I usually feel** |
| Favourite and avoided colours | Settings, **Colours I love or avoid** |
| Covered shoulders or legs | Settings |
| How dressy one event is | Edit trip, step 2, **Dress level** |
| What unplanned days are like | Edit trip, step 2, **Other days are mostly** |
| Bag, laundry, shoes | Edit trip, step 3 |
| How warm or dressy one item is | Closet, open the item |

### In the files

Edit with Notepad, save, close the black window and start the app again.

| To change | File | Example |
|---|---|---|
| What matters in an outfit | `src/config/engine.ts`, `WEIGHTS` | Raise `colour` from 2.4 to 3 |
| Pack lighter, or with more variety | same file, `TRIP_COST` | Raise `perItem` to pack less. Raise `sameTopNextDay` for more variety |
| Warmth at each temperature | same file, `WARMTH_TARGETS` | Each row is °C, lowest warmth, highest warmth |
| When rain matters | same file, `RAIN` | `likely: 0.4` means a 40% chance |
| Bag sizes in litres | same file, `BAGS` | |
| Occasion rules and trigger words | `src/data/occasions.ts` | Add "garba night" to `keywords` |
| Garment types and their defaults | `src/data/taxonomy.ts` | |

Change one number at a time. If a trip looks wrong afterwards, put it back.

## Where your data is

| What | Where |
|---|---|
| Closet, photos, trips, settings | Your browser's storage for http://127.0.0.1:5180 |
| Files waiting to be loaded | `my-data`, ignored by Git |
| Backups | A zip in Downloads. It never contains an API key |
