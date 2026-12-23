# Sanduk

Plans what to pack and what to wear on a trip, using only clothes you own. It runs on your laptop, costs nothing, and needs no account.

You give it a destination, dates and plans. It gives you outfits for each day, a short packing list that fits your bag, a reason for each choice, and an honest list of what your closet is missing.

![A plan for a four-day trip](docs/screenshot.png)

## Open it

Double-click `start-sanduk.cmd`. The app opens at http://127.0.0.1:5180. Keep the black window open while you use it, and close it to stop.

Always use the same browser. Your closet is stored in that browser, not in this folder.

## Add your clothes

1. **Photograph 15 to 20 items.** Lay each one flat. You do not need to wear them. See [docs/photo-guide.md](docs/photo-guide.md).
2. **Closet, Add photos.** Backgrounds are removed on your laptop.
3. **Closet, Label with Gemini.** Download the numbered copies, paste the ready-made prompt into your Gemini app, attach one folder at a time, and paste the answers back. No API key is needed.
4. **Mark how things fit.** A photo cannot show that.
5. **Settings, Save a backup.** Do this after every big change.

In a hurry? **Closet, Type a list** and enter "navy chinos, white sneakers, olive sweater".

On the plan page, **Save for phone** makes a single file with your outfits and checklist. Send it to your phone; it works with no signal.

## Coming back after months

Your app and data should still be there: double-click `start-sanduk.cmd`.

On a new laptop, or if `node_modules` is missing, open PowerShell in this folder and run each line:

```powershell
winget install Schniz.fnm
```
```powershell
fnm install 26.15.1
```
```powershell
fnm exec --using=26.15.1 cmd /c "npm install -g pnpm@12.30.1 && pnpm install && pnpm build"
```

Then double-click `start-sanduk.cmd` and restore your backup under Settings. If you use a Gemini key, enter it again: backups never contain it.

| Problem | Fix |
|---|---|
| The closet is empty | Check you are in the usual browser, not a private window. Otherwise restore a backup |
| "It may already be running" | Open http://127.0.0.1:5180, or close the other black window |
| "Node 26 is needed" | Run the commands above |
| A photo is HEIC | On the iPhone: Settings, Camera, Formats, Most Compatible. Or export it as JPEG |
| Gemini's labels do not match | Use the numbered copies instead of the originals |
| Weather will not load | Try again, or enter temperatures by hand on the plan page |
| Code changes do not show up | Delete the `dist` folder and start again |

## How it works

```mermaid
flowchart LR
  P[Photos] --> C[Cutout and colours, on laptop]
  C --> L[Labels: Gemini app, or by hand]
  L --> G[(Closet, in browser)]
  T[Trip and plans] --> E
  W[Open-Meteo weather] --> E
  G --> E[Planner, on laptop]
  E --> O[Outfits, packing list, gaps]
```

For each part of each day, the planner:

1. Works out the warmth, rain cover, dress level and shoes needed.
2. Builds outfits from the closet and drops any that break a hard rule.
3. Scores the rest on colour, dress level, comfort, occasion and your preferences.
4. Solves the whole trip together, so that items get reused and the bag stays small.
5. Tries leaving each packed item at home, and keeps the change if the plan improves.

**The planner is ordinary code, not an LLM.** The same trip always gives the same plan, it cannot invent clothes, and each choice can be explained and tested. Gemini only labels photos. With an optional API key it can also read pasted plans and reword reasons, but never pick outfits.

### Weather

Days in the next two weeks use the forecast. Later days use the same dates over the past 10 years and are marked "estimate".

## What was tested

Run `pnpm check` and `pnpm e2e` to repeat this.

- Seven trips, including San Diego, New York in winter, an Indian wedding, a hot US wedding, Utah hiking, a six-item closet, and beach clothes at -10°C.
- 120 random closets and trips, each checked for broken rules and repeatable results.
- Removing each item from a closet in turn.
- The browser app end to end: example trip offline, swaps, typed closet, photo to label, backup and restore.
- A check that adding and labelling a photo sends nothing over the network.
- Speed: 150 items and 7 days took about 1.1 seconds, against a 2-second target.

### Known weaknesses

- Cutouts were tested on a generated image, not real photos. White clothes on a white sheet are the hardest case; "Keep background" is the fallback.
- Labelling accuracy depends on Gemini and has not been measured. Check each label before saving.
- Warmth numbers are estimates. If you feel too cold or warm, change "I usually feel" in Settings.
- Without Gemini, the app finds colours but not garment types, so you pick those.
- Cultural guidance is general. Families differ, so it only nudges.

## Privacy and cost

| Service | What it receives | Cost |
|---|---|---|
| Open-Meteo | The place and dates of your trip, and your IP address | $0, under 10,000 calls a day, non-commercial |
| Gemini app | Only the photos you upload yourself | Your existing plan |
| Gemini key, optional | Only garment photos and text you choose to send | $0 on the free tier, with daily limits |

Photos have location data removed when added. The page is blocked from contacting any other site.

Google says unpaid API content may be used to improve its products and seen by reviewers. It also says the API is for developers rather than consumer use, so the Gemini app is the simpler route. Your Gemini app activity settings decide whether chats are used for improvement.

Licences are in [THIRD_PARTY.md](THIRD_PARTY.md).

## Explain this in an interview

**30 seconds.** I built a trip wardrobe planner that uses only clothes you own. You photograph your closet and enter a trip, and it returns daily outfits and a minimal packing list. The interesting part is that it optimises the whole trip at once under bag, laundry, weather and dress constraints, and it can explain every choice.

**2 minutes.** Closet apps often treat each day separately, which leads to overpacking. I modelled a trip as slots, each with a warmth range, rain risk and dress level. A generator builds valid outfits per slot. A beam search then picks one per slot while tracking the packed items, wear counts, shoes and bag volume. Shoes take up the most space, so I search shoe combinations explicitly. A local search then tries removing each item. If no outfit works, a diagnosis step finds which constraint failed, so the app can say "nothing you own covers rain at 46°F" instead of guessing. I kept the LLM out of the decisions: it only labels photos, and its output is validated. Everything runs in the browser, so photos stay on the laptop.

| Question | Answer |
|---|---|
| Why not let an LLM choose outfits? | It can invent items, ignore limits, and answer differently each time. I needed hard constraints and tests |
| Why beam search? | Exact search grows too fast. Beam search is quick, and on a small trip a test checks that it lands within 5% of a far wider search |
| How do you test something subjective? | I test properties, such as no unowned items or enough warmth, not exact outfits |
| What did property testing find? | A crash when a "must bring" pair of shoes met a trip with no possible outfit |
| How does it handle uncertain weather? | It uses 10th to 90th percentiles for temperature and adds a backup layer. Rain uses the share of wet days, because median rain is almost always zero |
| How are Indian events handled? | As their own occasions. Haldi clothes are not reused that evening, because turmeric stains |
| How do you match Gemini's labels to photos? | By a number printed on each image. Matching by order would mislabel everything after one skipped photo |
| What would you do next? | Measure labelling accuracy on real photos, and learn score weights from trip feedback |

**Trade-offs to defend.** Local storage is private but needs backups. The small cutout model is fast but less precise than a 100 MB one. Beam search gives up guaranteed optimality for speed.
