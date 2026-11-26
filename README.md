# Ember Ridge Run

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/ltaobo75-sketch/ember-ridge-run/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/ltaobo75-sketch/ember-ridge-run/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A golden-hour bush flight game. Fly the Kestrel-9 through a canyon at
sunset: thread 8 glowing rings, or bring her down soft on Ember Strip.

## Play

Serve `game/` with any static server and open `index.html` in desktop
Chrome — the game plays with zero network requests.

```sh
node serve.ts   # http://localhost:8080
```

## Controls

- **W/S or ↑/↓** — pitch
- **A/D or ←/→** — bank
- **Shift / Ctrl** — throttle up / down
- **Mouse** — steer toward the pointer
- **G** — landing gear · **C** — chase / cockpit camera · **M** — mute · **R** — restart
- **1 / 2 / 3** on the title screen — Ring Run / Bush Landing / Free Flight

## Missions

1. **Ring Run** — thread all 8 canyon rings against the clock.
2. **Bush Landing** — take off, circle the valley, land soft on the strip.
3. **Free Flight** — golden hour, a full tank, nowhere to be.

Fuel burns with throttle; rings top it up a little and landing refuels it.
Mind the ridges — the mountains keep what they catch.

## Build

`game/` is plain static files: `index.html` plus ES modules under `src/`,
with three.js r160 vendored as `game/vendor/three.module.min.js`. All art is
procedural (seeded terrain, primitive-built aircraft) and all sound is
synthesised live with WebAudio — no assets were downloaded.

Screenshots are staged from the real game: `src/shots.js` plays the flight
model forward under the autopilot for a fixed time, so `?shot=cover|play|
land|vista` always renders the same frame.

## Hand-in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `/output` and writes `dossier.json` with the vendored
`vendor/makefun-game.ts` library.

MIT licensed. Built for the [make.fun "Make the best flight game" bounty](https://make.fun/bounty/best-flight-game-20261126-0057).
