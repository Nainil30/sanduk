# Plan and decisions

## Status

Version 1 is built. It is a personal app for one person on one laptop.

## Decisions that changed the original brief

| Brief | Now | Why |
|---|---|---|
| Public site on GitHub Pages | Runs locally from `start-sanduk.cmd` | You want it only for yourself. The website itself is not published |
| Stop for review after each phase | All phases built together | You asked for all the components |
| On-device tagging model (54 to 94 MB) | Not included | Your Gemini app labels photos, so the large download adds little |
| Gemini key as the main LLM route | Gemini app with paste-back first, key optional | You have Gemini Pro. No key, no quota code, no later LLM calls |
| Ollama adapter | Not included | Not needed with Gemini |
| Installable phone app | "Save for phone" makes one offline file | The closet lives on the laptop |
| CI and deployment | Tests run on GitHub after each change. No deployment | The repository is public, so anyone can see that the tests pass. The app still runs only on a laptop |
| Setup by hand | `setup.cmd` installs a pinned Node inside the folder | Works on another Windows laptop without admin rights |
| One live demo | Three demos, with saved sample weather | An interview should not depend on Wi-Fi |
| Clothes only in the browser | Also loads `my-data/clothes.txt` and `my-data/photos` | A private folder is easier to fill. Git ignores it |
| BiRefNet cutouts (99 to 115 MB) | U-2-Netp (4.6 MB) | Ships in the folder and works offline. Swap it if real photos cut out poorly |

## Corrections to the brief's logic

- **Rain** uses the share of past days with real rain. Median hourly rain is almost always zero.
- **Too warm** is a hard limit only for active outdoor plans. Otherwise sherwanis and lehengas would be ruled out in summer.
- **Warmth values** were added for hats, gloves, scarves, parkas and Indian wear, and the coldest targets were eased.
- **Important events count for more** than saving bag space. Without this, the planner sent a guest to a sangeet in chinos.
- **Haldi clothes are used up** by the event and never reused that day.
- **The bulkiest coat** is assumed to be worn or carried when travelling, so it does not use bag space.
- **Small misses are shown, not hidden.** If the only outfit misses one rule slightly, it appears labelled as a compromise and is listed as a gap.

- **Festive kurtas prefer Indian bottoms.** Western trousers lose part of the occasion mark at a sangeet, ceremony, reception or puja. This showed up while recording the demo.

## Ideas weighed for version 1.1

Each idea was judged on how often it would be used, whether it strengthens the main claim, and what it costs in effort, privacy or upkeep.

### Built

| Idea | Why |
|---|---|
| Today | Trips are rare, but getting dressed is daily. It reuses the planner, so it added one small screen |
| Closet check | Shows gaps before a trip, when there is still time to borrow or buy |
| Packing style | The most likely change used to need editing a file |
| Comparison with simpler planners | The main claim had no evidence behind it |
| Tests on GitHub | Shows that the tests pass without anyone installing the app |
| Demo video | Explains the app in a minute, with no setup. The recorder is a script, so it can be redone after a change |

### Not built

| Idea | Why not |
|---|---|
| Live demo website | Useful for interviews, but it means publishing the site. Needs a decision |
| Cutting group photos into single items | Needs real group photos to test. Single photos work today |
| Learning weights from feedback | Needs many trips of feedback first. Until then it would be guessing |
| Calendar import | Typing the plans is quick, and a calendar holds private details |
| Pictures of you wearing the clothes | Would send photos of you to an outside service |
| Shopping links | The app is about using what you own |
| Accounts and sync | Needs a server, which would end free and private. Backups cover a new laptop |

## Work rotation

- You asked for a Monday to Friday plan that repeats looks. Both of your examples are 12 workdays apart, so that is the rule.
- It has its own small solver, `src/engine/rota.ts`. The trip planner minimises luggage, while this one minimises washing. Both use the same outfit rules and scores.
- It plans Monday to Friday only. Holidays and home-working days are not handled yet.

## Dependencies

React and React DOM (interface), Dexie (storage), Zod (validation), fflate (zip files), onnxruntime-web (cutout model). Vite, Tailwind, TypeScript, Vitest, fast-check, Playwright and ESLint are for development only. TypeScript stays at 6.0.3 until `typescript-eslint` supports version 7.

## Next, if wanted

1. Check cutouts and Gemini labels on 15 real photos, and record the accuracy.
2. Tune warmth after the first trip.
3. Have a relative check `src/data/occasions.ts`.
