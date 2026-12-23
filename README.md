# Sanduk

[![Checks](https://github.com/Nainil30/sanduk/actions/workflows/check.yml/badge.svg)](https://github.com/Nainil30/sanduk/actions/workflows/check.yml)

A trip wardrobe planner that uses only clothes you own. Enter where you are going and what you will do. It returns outfits for each part of each day, a short packing list that fits your bag, a reason for every choice, and an honest list of what your closet is missing.

It runs on your own laptop, costs nothing, and needs no account or API key.

[![One-minute demo: planning a trip, swapping an item, a wedding in Pune, and a closet check](docs/demo.gif)](https://github.com/Nainil30/sanduk/raw/main/docs/demo.mp4)

*One minute, using made-up clothes. [Download the video](https://github.com/Nainil30/sanduk/raw/main/docs/demo.mp4) to pause or play it offline.*

**Does planning the whole trip help?** On 60 made-up trips, it packed 9.2 items on average. Choosing the best outfit for each activity separately packed 16.7, and went over the bag or shoe limit on 56 trips. The cost was a slightly lower outfit score, 89 against 92 out of 100. See [the full comparison](docs/evaluation.md).

- **Plans the whole trip together**, so clothes get reused and the bag stays small.
- **Works on ordinary days too.** **Today** picks an outfit for today's weather.
- **Plans your work outfits.** **Work** covers four weeks of Monday to Friday, repeats each look after 12 workdays, and lists what to wash each weekend.
- **Checks your closet.** See which events and weather your clothes cover, and which one item would help most.
- **Explains itself.** The planner is ordinary, tested code, not an LLM.
- **Treats Indian and Western events equally:** haldi, sangeet and temple visits sit beside weddings, hikes and work.
- **Private.** Photos stay on your laptop unless you choose to send them.

## Run it

You need Windows 10 or 11 on a normal (x64) processor.

1. Get the folder: click **Code**, then **Download ZIP**, and extract it. Or clone the repository.
2. Double-click **`setup.cmd`**. You only do this once. It puts Node.js and the packages inside this folder, and needs no admin rights.
3. Double-click **`start-sanduk.cmd`**. The app opens at http://127.0.0.1:5180.

Keep the black window open while you use the app, and close it to stop. If Windows shows a warning for a downloaded file, choose **More info**, then **Run anyway**.

To look around first, click **See an example**. There are three demos, and they work with no internet. See the [demo script](docs/demo-script.md) for a five-minute tour.

<details><summary>Mac, Linux, or your own Node.js</summary>

With Node 26 or later:

```sh
npm install -g pnpm@12.30.1
pnpm install
pnpm start
```

This route has not been tested on Mac or Linux.
</details>

## Add your clothes

Pick whichever suits you. You can mix them.

| Way | How | Pictures? |
|---|---|---|
| Photos | Put them in `my-data/photos`, open the app, and click **Add them to my closet** | Your photos |
| A list file | Put one item per line in `my-data/clothes.txt`, then do the same | Drawings |
| Typing | **Closet**, then **Type a list** | Drawings |

A line looks like `navy linen casual shirt`. Add `(check)` at the end if you are unsure.

Photos need labels, such as "navy linen shirt". Use the Gemini app with the [ready-made prompt](docs/gemini-prompt.md), or label them by hand. See also [how to photograph clothes](docs/photo-guide.md). Nobody needs to wear them.

Then:
- Open the items you wear most and mark **how they fit**.
- Save a backup in **Settings**. Your closet is stored in your browser, so use the same browser each time.

`my-data` is private. Git ignores it, so it is never uploaded.

## Plan a trip

1. Click **Plan a trip** and choose the destination and dates. The app looks up the weather.
2. Type your plans in plain words, such as `Friday 10am haldi, 7pm sangeet` or `Day 2 morning hike, nice dinner`. Check what it understood. Set a dress level if the invitation states one.
3. Choose your bag, packing style, laundry and number of shoes, then click **Plan my outfits**.
4. Click any item to keep it, swap it, or leave it at home. The rest of the trip adjusts.
5. Use **Packing list** as you pack. **Save for phone** makes one file that works offline.

After the trip, say what you wore. The app favours those items next time.

## Every day

- **Today:** choose your place once, say what kind of day it is, and click **Pick my outfits**.
- **Work:** choose your work location and how dressy your office is, then click **Plan 4 weeks**. Outfits stay fixed and only the layers follow the weather. **Choose a different outfit** replaces one you don't like. **Plan the next 4 weeks** carries on the same pattern.
- **Closet**, then **Check what it covers:** a grid of 9 kinds of plan in 5 kinds of weather. Choose a square to see the outfit, or what is missing. Do this before buying anything.

## How it decides

```mermaid
flowchart LR
  P[Photos] --> C[Background removal, on laptop]
  C --> L[Labels: Gemini app, or by hand]
  L --> G[(Closet, in browser)]
  F[clothes.txt or typing] --> G
  T[Trip and plans] --> E
  W[Open-Meteo weather] --> E
  G --> E[Planner, on laptop]
  E --> O[Outfits, packing list, gaps]
```

1. Works out the warmth, rain cover, dress level and shoes each activity needs.
2. Builds outfits and drops any that break a hard rule.
3. Scores the rest on occasion, colour, dress level, comfort, warmth, pattern and your preferences.
4. Picks outfits for the whole trip together, trading a better look against a bigger bag.
5. Tries leaving each item at home, and keeps the change if the plan improves.

[How it works](docs/how-it-works.md) has the details and shows which numbers you can change.

**Where an LLM fits.** It never picks outfits. It can label photos and, with an optional Gemini key, read plans and reword reasons. The same trip always gives the same plan, it cannot invent clothes, and every rule can be tested.

**What it does not do.** It does not create pictures of you wearing the clothes. It shows your own item photos side by side.

## What was tested

- Seven trips, including New York in winter, an Indian wedding, a hot US wedding, Utah hiking, a six-item closet, and beach clothes at -10°C.
- 120 random closets and trips, checked for broken rules and repeatable results.
- The planner against two simpler ones, on 60 made-up trips.
- The app in a real browser: demos with no network, swaps, typed clothes, photos, labels, backup and restore.
- Adding and labelling a photo sends nothing over the network.
- Speed: 150 items and 7 days planned in about a second on a quiet laptop, against a 2-second target. On the same laptop when busy, it usually took 1 to 4 seconds and at worst 8.

GitHub runs the code and browser tests after every change. The badge at the top shows the latest result.

### Known weaknesses

- Background removal was tested on a generated image, not real photos. White clothes on a white sheet are the hardest case.
- Gemini's labelling accuracy has not been measured. Check labels before saving.
- The outfit score is the app's own, so the comparison above does not show that people prefer the outfits.
- Warmth numbers are estimates. If you feel cold, change **I usually feel** in Settings.
- Cultural guidance is general. Families differ, so it nudges and never blocks.

## Privacy and cost

| Service | What it receives | Cost |
|---|---|---|
| Open-Meteo | The place and dates of your trip, and your IP address | $0 for non-commercial use, under 10,000 calls a day |
| Gemini app | Only the photos you upload | Free or your existing plan |
| Gemini key, optional | Only garment photos and text you choose to send | $0 on the free tier, with limits |

Location data is removed from photos when they are added. The page is blocked from contacting any other site. Depending on your settings, Google may use Gemini chats to improve its products, and it may use free-tier API content too. Leave out photos with people in them.

## Problems

| Problem | Fix |
|---|---|
| The closet is empty | Use your usual browser, not a private window. Otherwise restore a backup |
| "Please double-click setup.cmd first" | Do that, then try again |
| "It may already be running" | Open http://127.0.0.1:5180, or close the other black window |
| A photo is HEIC | On the iPhone, choose Settings, Camera, Formats, Most Compatible. Or export it as JPEG |
| Labels do not match photos | Send Gemini the numbered copies, not the originals |
| Weather will not load | Try again, or enter temperatures by hand on the plan page |

To move to a new laptop, set the app up there and restore your backup under Settings.

## For developers

TypeScript, React, Vite, Dexie, Zod and onnxruntime-web, tested with Vitest, fast-check and Playwright.

| Command | Does |
|---|---|
| `pnpm dev` | Run with live reload |
| `pnpm check` | Typecheck, lint, test and build |
| `pnpm e2e` | Browser tests, using Microsoft Edge |
| `pnpm plan fixtures/indian-wedding.json` | Plan a sample trip in the terminal |
| `pnpm bench` | Time the planner |
| `pnpm evaluate` | Compare the planner with simpler ones. Takes about a minute |
| `pnpm record` | Record the demo video again. Run `pnpm build` first |

| Folder | Holds |
|---|---|
| `src/engine` | The planner: pure functions with no network, clock or randomness |
| `src/config`, `src/data` | Weights, warmth targets, garment types and occasion rules |
| `src/services` | Weather, storage, photos, labels and backups |
| `src/ui` | Screens |
| `fixtures`, `tests`, `e2e` | Sample trips and tests |

Decisions are in [PLAN.md](PLAN.md). Third-party licences are in [THIRD_PARTY.md](THIRD_PARTY.md). For interviews, see the [demo script and questions](docs/demo-script.md).
