# space-exploration-game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/dujjjjjjiahao/space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/dujjjjjjiahao/space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Build a complete, original space exploration game that plays offline in a desktop browser from its own files; an AI judge compares the games two at a time, places go by win rate, and the 50 best share $175; the board's top 10 games are playable on makefun.gg.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080.

## The game — Starlight Survey

Pilot a survey ship across a six-world star system. Every world is worth reaching: scan it to reveal its sites, harvest ore, fuel and survey data, and mind the tank — thrust burns fuel, and the outer worlds pay best but cost the most to reach. Chart all six worlds and harvest eight sites to complete the survey.

- **Fly:** WASD or arrow keys to thrust (the ship drifts — thrust is a decision, not a toggle). Click a planet, a site or the relay to fly there; the autopilot steers and brakes for you.
- **Scan:** hold E near an unscanned world (1.2 s) to reveal its sites and log the discovery.
- **Harvest:** hold E at a revealed site (0.8 s) to collect its ore, fuel or data.
- **Refuel:** hold E at Haven Relay (1.5 s) to fill the tank. Run dry twice and you are stranded; hit too many asteroids and the hull gives out.
- **Win:** scan all six worlds and harvest eight sites. Score is ore + data × 2 + fuel left, plus 500 for completing the survey.

The whole system fits on one chart: the star at the centre, six worlds on their orbits, the relay, and a drifting asteroid belt. A discovery log on the right records everything found, newest first.

## How it is built

Plain static files under `game/` — no build step, no library, no network request. The source is split into files with one clear job each:

- `game/index.html` — the page: one canvas, one module script.
- `game/src/config.js` — every tuning number, the six worlds, the palette.
- `game/src/world.js` — the rules: flight model, orbits, scanning, harvesting, refuel, collisions, win/lose.
- `game/src/render.js` — drawing only: the system, the ship, the HUD, the log, the panels.
- `game/src/input.js` — keyboard and pointer input, click-to-fly targets.
- `game/src/audio.js` — sound, generated with WebAudio: scan pings, harvest chimes, discovery fanfares.
- `game/src/shots.js` — the four staged screenshot scenes (the cover, a scan, a harvest, the completed survey).
- `game/src/main.js` — boot and the one loop: title, play, paused, game over, win.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
- `serve.ts` — a tiny static server for local play (`node serve.ts`).

Screenshots are real renders of the game's own code, staged deterministically with `?shot=<name>&seed=1` and captured in a headless browser.

## Verification

- **Plays in a real browser:** loaded in headless Chrome 159, no console errors or exceptions; Space starts the game, holding W for two seconds moves the ship and burns fuel (100 → 97); the scripted autopilot plays the whole survey through to the win screen in 34 seconds of simulated play (score 1049, 6/6 worlds, 10/12 sites).
- **Screenshots:** four 1280×720 JPEGs, 54–65 KiB each (cap 256 KiB): the cover (three worlds scanned, one site harvested, ship en route to Halcyon), a mid-scan at Halcyon, a mid-harvest at Vireo, and the completed survey.
- **Hand-in:** `main.ts` writes a byte-identical `dossier.json` on repeated runs (385,900 bytes, cap 1.5 MiB); `game/` is 10 entries and 60,540 bytes (caps 993 and 48 MiB); no file in `game/` references anything outside it — no network, no library, no image assets.

---

<sub>Entered on [make.fun](https://make.fun/?ref=dujjjjjjiahao&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
