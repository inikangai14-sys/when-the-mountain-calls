[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/inikangai14-sys/when-the-mountain-calls/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/inikangai14-sys/when-the-mountain-calls/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

# When the Mountain Calls — The ASCII Roguelike

An original browser ASCII roguelike, built for the [make.fun bounty](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) of the same name. One `@` adventurer crosses a seeded mountain pass of **nine connected regions**, one keyboard turn at a time. Each seed sets a single quest — recover a relic, break a curse, or drive out a beast — and a **true clue** points the way. The gear you find gets you past the danger, and the pass is **changed** when you turn back through it. Death ends the run.

## Play it

Open `game/index.html` in desktop Chrome. No build step, no network requests, no libraries — vanilla JS and a canvas. Or serve it locally:

```sh
node serve.ts
# open http://localhost:8080
```

## Controls

| Key | Action |
| --- | --- |
| Arrows / WASD | Move (one turn) |
| `.` | Wait a turn |
| `R` | Rest (+2 HP, not next to a foe) |
| `F` / `T` / `D` | When a foe blocks the pass: **F**ight, **T**oss a ration, step back and take the long way (**D**) |
| `Enter` | Start |
| `N` | New mountain |

## The climb

- **Nine regions** — Pinefoot, Goat Hollow, Scree Field, The Chasm, Mistwood, Snowline, The Shrine, The Dark Cut, The Summit — each with its own floor and weather, joined by one narrow pass.
- **One quest per seed** — the relic on the Summit, the curse at the old shrine, or the Beast that dens where the pass ends. The clue in the panel is always true.
- **Gear opens the way** — the Rope crosses the chasm, the Cloak ignores the storm, the Lantern sees through the Dark Cut. Without the gear, the way is shut.
- **A real choice in every ordinary encounter** — a wolf blocks the narrow pass. Fight it and bleed, toss a ration and watch it wander off fed, or step back and pay for the long way around in turns. The choice changes the run.
- **The pass changes behind you** — finish the quest and a rockslide seals the old way home; a fresh crack opens to the south. The mountain is not the same mountain on the way back.
- **Death ends the run** — the mountain keeps you, and the outcome screen says how far you got.

## Screenshots

All four are real renders of the game itself (`?shot=…&seed=1`), taken headless in Chromium.

![Title](screenshots/1-cover.jpg)
![A wolf blocks the pass](screenshots/2-encounter.jpg)
![The pass has changed](screenshots/3-return.jpg)
![The mountain keeps you](screenshots/4-end.jpg)

## Structure

- `game/index.html` — the page; `game/src/` — one job per file: `config.js` (constants), `random.js` (seeded RNG), `world.js` (generation + rules), `render.js` (canvas + panel), `input.js` (keyboard), `shots.js` (deterministic screenshot scenes), `main.js` (boot + loop).
- `main.ts` — the make.fun hand-in: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` (Node 22, standard library only).
- `screenshots/` — the four shots. `shots.json` maps each to its scene.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

An original work, written fresh for this bounty. No borrowed art, music, or code.
