[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) [![rank](https://make.fun/badge/best-racing-game-20261202-2000/Lisanye9527/racing-game-20261203/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) [![reward](https://make.fun/badge/best-racing-game-20261202-2000/Lisanye9527/racing-game-20261203/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Sunset Circuit

A 3-lap top-down arcade racing game for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

Race at golden hour on a closed circuit with an S-bend, boost pads, grass that
slows you down and walls that bite. Beat three AI rivals — Rosa, Kai and Milo —
to the chequered flag.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts` and visit
http://localhost:8080). No build step, no network requests, no libraries.

- **↑ / W** accelerate, **↓ / S** brake and reverse
- **← → / A D** steer
- **Space / click** start, **P** pause, **R** restart, **M** mute

The HUD shows the lap counter, race time, best lap, live position, a minimap
and a speedometer. Green chevrons on the road are boost pads.

## Layout

- `game/index.html` — the page; `game/src/` — the game, one file per job
  (`config`, `track`, `world`, `render`, `input`, `sound`, `shots`, `main`)
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json` with `vendor/makefun-game.ts`
- `screenshots/` — four real renders of the game, taken in a headless browser
- `shots.json` — the `?shot=` scenes each screenshot was staged from

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
