# Sanduk

A free, private, trip-first wardrobe planner for one person, run locally on their Windows laptop. It is not a public product: do not deploy or publish it unless asked. The user enters a trip; the app plans outfits from clothes they already own and returns the smallest sensible packing list.

"Sanduk" is a codename. It lives in one constant (`src/config/app.ts`). Do not hard-code it elsewhere.

Read `PLAN.md` for phases, decisions, and open questions.

## How we work

- Version 1 is built. After a change: run `pnpm check` and `pnpm e2e`, update the README if behaviour changed, and say how to try it.
- If you disagree with the brief, say so in `PLAN.md`. Do not quietly do something else.
- Protect these four when trading off scope: whole-trip optimisation, a deterministic explainable engine, Indian and Western occasions as equals, local-first.

## Rules that always apply

### Free
- No paid service, credit card, or backend. Runs from `start-sanduk.cmd`.
- Every feature has a path that works with no API key.
- No item cap, no paywall, no sign-up.

### Private
- Photos stay in the browser unless the user turns on AI tagging with their own key.
- Never send a face, selfie, body measurement, skin tone, or name to an external service.
- The main labelling route is the user's own Gemini app: numbered copies out, pasted JSON back. Match labels by stamped number or filename, never by order.
- With AI tagging on, send only the cropped garment image: max 768px, EXIF removed. Never send the full original photo.
- Get consent on the screen where a key is entered. Say plainly that free-tier content may be used to improve Google's products and may be seen by human reviewers.
- API keys go in a header, never a URL. They are never logged and never included in an export.
- Never commit personal photos, keys, or trip data. Personal files go in `my-data/`, which Git ignores. Tests must never read it.
- Demo closets and trips are made up. Keep them that way.

### Honest
- Every item in an outfit references a real closet ID. A test enforces this.
- If no good outfit exists, say so and name the gap. Never silently relax a hard rule.
- Label climate estimates as estimates, never as forecasts.
- Style and cultural guidance is a suggestion. Cultural rules are always `nudge`, never `block`.
- Never comment negatively on a user's body, skin, or taste.
- Do not claim to be "the first" or "the only" app that does something.

### Engineering
- TypeScript strict, no `any`. Validate all external, stored, imported, and LLM data with Zod.
- `src/engine` is pure TypeScript: no React, network, clock, locale-dependent sorting, or unseeded randomness. Same input, same output. Pass dates in; break ties by ID.
- An LLM never picks outfits. It may only tag garments, parse an itinerary, and phrase engine facts. Each has a non-LLM fallback.
- User edits to tags always win and are never overwritten.
- Weather targets, garment defaults, score weights, taxonomy, and occasion rules live in data files, not in logic.
- ML runs in a Web Worker. Download models only when first needed, show the size first, and pin the exact model revision.
- Look up current docs before using a library, model, or API. Do not trust memory for model IDs, limits, or licences.
- Permissive licences only: MIT, Apache-2.0, BSD, ISC. Check bundled code as well as the declared licence. Record models and data in `THIRD_PARTY.md`.
- Do not use: BRIA RMBG models (non-commercial), `@imgly/background-removal` (copyleft), `heic-to` or `libheif-js` (LGPL).
- Keep dependencies few. Justify each one in `PLAN.md`.

## Commands

Need Node 26 and pnpm. `setup.cmd` puts both in `.tools/`. The default Node on this machine is older.

| Command | Does |
|---|---|
| `pnpm install` | Install dependencies |
| `pnpm start` | Build and run the app |
| `pnpm dev` | Run with live reload |
| `pnpm check` | Typecheck, lint, unit and property tests, build |
| `pnpm test` | Vitest and fast-check |
| `pnpm e2e` | Playwright main flow, including the network-privacy check |
| `pnpm plan fixtures/san-diego.json` | Run the engine from the command line |
| `pnpm bench` | Time the solver at 150 garments, 7 days |
| `pnpm evaluate` | Compare with simpler planners and rewrite `docs/evaluation.md`. Rerun after changing the engine or weights, and update the numbers quoted in the README and docs |
| `pnpm record` | Re-record `docs/demo.gif` and `docs/demo.mp4` from the built app, with made-up data only |

The app must stay on http://127.0.0.1:5180. Browser storage is per address, so changing it hides the closet.

Node version is pinned in `.node-version`; the pnpm version is pinned in `package.json`.

## Layout

```
src/config/     app name, warmth targets, score weights, model IDs
src/data/       taxonomy, garment defaults, occasion rules
src/engine/     pure planner
src/services/   weather, storage, ML worker, optional LLM adapters
src/ui/         screens and components
fixtures/       frozen trips, closets, and weather (made by cli/make-fixtures.mjs)
cli/            command-line planner, benchmark, comparison and demo recorder
tests/, e2e/    unit, property and browser tests
docs/           guides; gemini-prompt.md is generated by cli/write-prompt.ts
local-data.ts   serves my-data/ to the app, on this laptop only
my-data/        private clothes list and photos (ignored by Git)
```
