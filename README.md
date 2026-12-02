# Ember Ridge Grand Prix

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/feralberry6216-design/racing-game/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/feralberry6216-design/racing-game/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

A top-down 2D canvas racer for the [make.fun](https://make.fun) "Make the
best racing game" bounty. Three laps of the Ember Ridge Circuit — a long
start straight, a sweeping Turn 1, a right-side chicane, a fast top
carousel, an S down the left side and a tight last corner — against three
rival drivers who brake for corners, take the racing line and stay close.

Pick a car that suits you: the balanced **Comet S**, the flat-out but loose
**Falcon GT**, or the grippy, late-braking **Badger R**. Drift with Space
(skid marks and tyre smoke stay on the road), mind the grass, and watch the
minimap, lap counter and speed readout as the field fights to the line.
Engine, skid and countdown sounds are synthesized with WebAudio; there are
no libraries, no network requests and no build step.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

Controls: WASD / arrow keys to drive, Space to drift, 1/2/3 or click to
pick a car, Enter to start, P pause, R restart, M mute.

## Layout

- `game/` — the static game (`index.html` plus ES modules in `game/src/`,
  one clear job each: config, track, physics, AI, audio, input, game
  state, rendering, screenshot scenes)
- `screenshots/` — real renders of the game (cover first)
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with `vendor/makefun-game.ts`
