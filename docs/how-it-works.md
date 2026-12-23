# How it works

Every choice comes from numbers and rules in this repository. Nothing here calls an LLM.

## The idea in four sentences

If you pick the best outfit for each day separately, you pack too much. This app looks at the whole trip at once, so one pair of jeans can serve four days. It first removes outfits that break a rule, then scores what is left. Finally it finds the set of outfits that gives the best looks for the least luggage.

## A real example

This is the San Diego sample trip: four days with a zoo visit, a hike and a nice dinner. You can print it with `pnpm plan fixtures/san-diego.json`.

| Moment | What the planner worked out | What it chose |
|---|---|---|
| Sunday hike, 50–58°F | Warmth between 0.69 and 1.05, and shoes with grip | Sports top, jeans, light jacket and trail shoes, for a warmth of 0.73 |
| Sunday dinner, 58–64°F | Dressier, and less warmth because it is indoors | Linen shirt, jeans, light jacket and loafers |

The whole trip came to 10 items and 8.7 of 32 litres. The jeans and jacket are worn every day. The loafers are packed for one dinner, because dinners count double. Everyday shoes would pass the rules, but the drop in the dress-level mark costs more than the bag space.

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

**6. The whole trip.** Every packed item, litre and pair of shoes has a cost, and so does repeating a look. A beam search keeps the 28 best part-finished trips as it moves through the days, tracking wears before washing. Then it tries dropping, adding or swapping items while that helps. **Packing style** changes the balance: **Pack light** makes each item cost more, and **More variety** makes repeating a look cost more. Celebrations count for more, so saving bag space never costs you the right outfit at a wedding.

**7. What you see.** One recommended outfit per part, up to two alternatives, a rain or cold backup, and the reasons.

## Work outfits

**Work** plans the next 20 workdays for one location.

**The pattern.** A look comes back after 12 workdays, which is two weeks and two weekdays:

| First worn | Comes back |
|---|---|
| Monday, week 1 | Wednesday, week 3 |
| Tuesday, week 2 | Thursday, week 4 |
| Thursday, week 1 | Monday, week 4 |

So 12 looks cover four weeks, and no look returns on the same weekday.

**What repeats.** The top, bottom and shoes. Layers are chosen again for each day's weather, using the forecast for about two weeks and estimates after that.

**Less washing and ironing.** Each look is chosen for both of its days at once. The planner then adds a cost for every extra garment, wash and ironed piece. So it shares trousers between looks and prefers clothes that can be worn again before washing. The same top rests for at least four workdays when possible.

**Very cold days.** You still have to go to work, so it shows the warmest sensible outfit you own, marked **Not warm enough**, and says what would help.

**When it cannot hold the pattern.** If the weather rules a look out, that day gets a different one. With too few clothes, looks repeat sooner, and it says when you would need a midweek wash.

**Staying put.** Opening the page updates the weather if it is more than six hours old. Outfits you were already shown stay, unless they no longer work.

To change the pattern, edit `gap` under `ROTA` in `src/config/engine.ts`. The washing and ironing costs are there too.

## The other two screens

**Today** is a one-day trip. It uses the same planner and today's forecast, with no bag limit.

**Check what it covers** asks the planner for an outfit in 45 situations: 9 kinds of plan in 5 kinds of weather.

| Square | Means |
|---|---|
| Ready | An outfit passes every rule |
| Close | The best outfit misses one rule slightly |
| Gap | Nothing you own works |

It then adds 17 common items to your closet, one at a time, and counts how many more squares become ready. That is how it decides what would help most. It has no shops or links.

## Does it work?

[The comparison](evaluation.md) runs three planners on the same 60 made-up trips. All use the same rules and scores, so the difference comes only from planning ahead.

| | Items | Trips over the limit | Outfit score |
|---|---|---|---|
| Best outfit for each activity | 16.7 | 56 of 60 | 92 |
| Respects the bag, but never looks ahead | 12.6 | 0 | 90 |
| This app | 9.2 | 0 | 89 |

So it packs 45% fewer items than the first and 27% fewer than the second, for a score 1 to 3 points lower.

## What to change

### In the app, no code

| To change | Go to |
|---|---|
| Too warm or too cold | Settings, **I usually feel** |
| Favourite and avoided colours | Settings, **Colours I love or avoid** |
| Covered shoulders or legs | Settings |
| How dressy one event is | Edit trip, step 2, **Dress level** |
| What unplanned days are like | Edit trip, step 2, **Other days are mostly** |
| Pack lighter, or with more variety | Edit trip, step 3, **Packing style** |
| Bag, laundry, shoes | Edit trip, step 3 |
| How many days you wear something before washing | Closet, open the item, **Days worn before washing** |
| How warm or dressy one item is | Closet, open the item |

### In the files

Edit with Notepad, save, close the black window and start the app again.

| To change | File | Example |
|---|---|---|
| What matters in an outfit | `src/config/engine.ts`, `WEIGHTS` | Raise `colour` from 2.4 to 3 |
| How strong each packing style is | same file, `PACKING_STYLE` | Raise `items` under `light` to pack even less |
| Which situations and items the closet check tries | `src/data/check.ts` | Add "brown sandals" to `CHECK_IDEAS` |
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
