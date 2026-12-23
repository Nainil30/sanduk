# Demo script and interview notes

Everything in the demos is made up, so it is safe to show. All three work with no internet.

## Before the interview

1. Double-click `start-sanduk.cmd` and check that http://127.0.0.1:5180 opens.
2. Open it in a private window, so your own closet does not appear.
3. Click **See an example** once to warm it up.

## Five-minute tour

| Time | Do this | Say this |
|---|---|---|
| 0:00 | Click **See an example** | "I enter a trip, and it plans every day from clothes I own. This is four days from one small bag." |
| 0:45 | Open the hike day, then **Why this, and other options** and **Score details** | "Each choice has reasons and scores. It is ordinary code, so I can test it." |
| 1:45 | Click the trousers, then **Swap it** | "It replans the whole trip around my change and tells me what moved." |
| 2:30 | Open **Packing list** | "Items are reused across days, and the bulkiest ones are worn on the travel day." |
| 3:00 | Go back and click **Wedding in Pune** | "Haldi, sangeet and the ceremony each have their own rules. Haldi clothes are not reused that evening, because turmeric stains." |
| 4:00 | Click **Quebec in January** | "This closet has nothing warm. It says so instead of inventing a coat." |
| 4:30 | Show the diagram in the README | "The LLM only labels photos. It never decides." |

## 30 seconds

I built a trip wardrobe planner that uses only clothes you own. You photograph your closet and enter a trip, and it returns daily outfits and a minimal packing list. It optimises the whole trip at once under bag, laundry, weather and dress constraints, and it can explain every choice.

## 2 minutes

Planning each day separately leads to overpacking. I modelled a trip as slots, each with a warmth range, rain risk and dress level. A generator builds valid outfits for each slot. A beam search then picks one per slot while tracking packed items, wear counts, shoes and bag volume. Shoes take the most space, so I search shoe combinations explicitly. A local search then tries removing or swapping each item.

If no outfit works, a diagnosis step finds which constraint failed, so the app can name the gap instead of guessing. I kept the LLM out of the decisions: it only labels photos, and its output is validated. Everything runs in the browser, so photos stay on the laptop.

## Likely questions

| Question | Answer |
|---|---|
| Why not let an LLM choose outfits? | It can invent items, ignore limits, and answer differently each time. I needed hard constraints and tests |
| Why beam search? | Exact search grows too fast. On a small trip, a test checks that the result is within 5% of a far wider search |
| How do you test something subjective? | I test properties, such as no unowned items or enough warmth, not exact outfits |
| What did property testing find? | A crash when a "must bring" pair of shoes met a trip with no possible outfit |
| How do you handle uncertain weather? | 10th to 90th percentiles for temperature, plus a backup layer. Rain uses the share of wet days, because median rain is almost always zero |
| How do you match labels to photos? | By a number printed on each image. Matching by order would mislabel everything after one skipped photo |
| How is it private? | There is no backend. A browser policy blocks other sites, and a test checks that photos are not sent |
| What would you do next? | Measure labelling and cutout accuracy on real photos, and learn score weights from trip feedback |

## Trade-offs to defend

- Local storage is private but needs backups.
- The 4.6 MB cutout model is fast but less precise than a 100 MB one.
- Beam search gives up guaranteed optimality for speed.
- Hand-set weights are explainable but reflect one person's judgement.

**Be ready to say how you built it,** including the use of AI coding tools, and to walk through `src/engine` yourself.
