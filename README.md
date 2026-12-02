# racing-game-20261202

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/musemosmouses/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/musemosmouses/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

EMBER CIRCUIT — a complete top-down racing game: 3 hand-built tracks (Sunset Loop, Serpent Pass, Harbor Hairpins), 3 cars that play differently (Comet, Falcon GT, Mole), a 6-racer Grand Prix field with rubber-banding AI, drift-charged boost, boost pads, lap timing, positions, minimap, time-trial ghost, countdown lights, synth engine + SFX, and a results table. Brake early for corners — the corner speed limit comes from the car's own turn-rate physics.

## Run it

```sh
node serve.ts
# open http://localhost:8905/game/index.html
```

WASD / arrows drive · SHIFT drift · SPACE boost · P pause · M mute · R restart · ENTER start. Click a track or a car on the menu, or use the arrow keys. No network requests, no build step — static files under `game/`.

## Files

- `game/` — the playable game (Canvas 2D, vanilla ES modules)
  - `src/config.js` — constants, cars, tracks, themes
  - `src/track.js` — Catmull-Rom spline tracks, curvature, boost pads
  - `src/car.js` — arcade physics, drift, boost, lap counting, stuck recovery
  - `src/ai.js` — drivers, racing line, overtaking, rubber-banding
  - `src/race.js` — countdown, positions, finish grace, results
  - `src/ghost.js` — time-trial ghost recording/playback
  - `src/particles.js` — smoke, sparks, skid marks, confetti
  - `src/audio.js` — synth engine, skid, beeps, fanfare
  - `src/render.js` — world, cars, HUD, minimap, menus, results
  - `src/shots.js` — deterministic screenshot staging (`?shot=menu|race|action|finish`)
  - `src/main.js` — loop, screens, menu input
- `screenshots/` — 4 real renders (menu, race, drift action, YOU WIN results)
- `main.ts` — entrypoint: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `serve.ts` — static dev server for play-testing
- `vendor/makefun-game.ts` — the platform library, unchanged from the kit

---

<sub>Entered on [make.fun](https://make.fun/?ref=musemosmouses&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
