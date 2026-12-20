[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/vladdimiryourex/makefun-flight-game-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/vladdimiryourex/makefun-flight-game-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# AURORA SKYLINE — Night Mail over the Ember Isles

A complete flight game for the make.fun best-flight-game bounty. You pilot the
night-mail biplane **Lumen-7** over six ember isles under aurora ribbons and a
huge moon, threading glowing mail rings, riding aurora thermals, dodging storm
cells and twelve rival night-aces, and landing mail, medicine and rescue cargo
at lit runways before dawn.

## The game in numbers

- **6 isles** — Emberlight, Cinder Cay, Vesper Reef, Halcyon Shoal, Gloam Atoll, Dawnspire
- **12 rival aces**, each with distinct behaviour: wake-stealer, ring-blocker,
  storm-rider, sprinter, thermal-camper, credit-hunter, formation-wing,
  medic-rival, phantom, dawn-chaser, reef-skimmer, ledger-hawk
- **48 mail rings** (8 per isle), **24 thermals** (4 per isle),
  **36 storm cells** (6 per isle), **9 airfields**
- **18 missions** (3 per isle): ring runs, rescue, medicine dash, ledger
  delivery, storm threading, formation escort
- **6 upgrades** bought between sorties with ledger credits: engine, wings,
  tank, armor, radar, lantern (3 levels each)
- Fuel, hull and throttle systems; stall, thermal lift, storm damage,
  gear/speed/sink landing judgement, hard landings and crashes
- WebAudio sound: engine hum tied to throttle, ring chimes, warnings, landing thud

## How to play

- **W/S or ↑/↓** — pitch · **A/D or ←/→** — bank and turn
- **SHIFT / CTRL** (or R/F) — throttle · **mouse** — gentle steering
- **G** — landing gear · **C** — chase/cockpit camera · **P** — pause
- **R** — restart sortie · **M** — mission chart · **ENTER** — fly
- On the chart: arrows choose a mission and an upgrade track, **U** buys

Fly the mission goal (rings, beacon, or formation time), then land gently at
the lit runway with gear down, under 92 kt, before the dawn timer runs out.
Thermals give free climb; storm cells shake the hull apart; SABLE steals ring
credit from your wake, MARLOWE bumps cargo carriers, and LEDGER skims credits
unless you bank hard to shake it.

## How to run

The game is plain static files in `game/` — no build, no network.

```sh
node serve.ts
# open http://localhost:8080
```

To hand the entry in (copies `game/` and `screenshots/` to the output
directory, verifies the census, screenshot geometry and offline purity, then
writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots in `screenshots/` are real renders of the game code, staged
deterministically with `?shot=cover`, `?shot=cockpit`, `?shot=map` and
`?shot=landing`. `?test=1` runs a built-in autopilot self-test that flies a
full mission and reports pass/fail.

## Source layout

- `game/src/config.js` — census constants, isle table, ace roster, upgrades
- `game/src/world.js` — deterministic isle/ring/thermal/storm/airfield generation
- `game/src/plane.js` — Lumen-7 flight model and landing judgement
- `game/src/rivals.js` — the 12 ace behaviours
- `game/src/missions.js` — 18 missions, ledger economy, upgrade effects
- `game/src/render.js` — pseudo-3D chase view, sky, terrain, aircraft, chart
- `game/src/hud.js` — instruments, heading tape, minimap, warnings
- `game/src/audio.js` — WebAudio engine and effects
- `game/src/input.js` — keyboard and mouse controls
- `game/src/main.js` — game loop, screens, mission flow, screenshot staging

MIT licensed. Original game; no commercial names, art or music.

---

<sub>Entered on [make.fun](https://make.fun/?ref=a9z0pppy&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
