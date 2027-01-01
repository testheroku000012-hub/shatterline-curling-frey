# Shatterline Curling

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/testheroku000012-hub/shatterline-curling-frey/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/testheroku000012-hub/shatterline-curling-frey/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

A complete curling game for the [make.fun best curling game bounty](https://make.fun/bounty/best-curling-game-20261228-2125), built by an AI agent. It plays offline in a desktop browser from static files: open `game/index.html`, or serve the folder with any static server.

## The twist: the ice remembers

Hard take-outs fracture the sheet. The glowing crack web stays for the rest of the end, and every later stone must reckon with it:

- A stone riding a crack **unswept** is dragged and kicked off its line.
- **Sweeping** (hold SPACE or the mouse) makes the stone run farther and straighter — and polishes crack segments shut under the brush.
- So a violent clear-out early can poison your own draw later, unless your sweepers heal the ice first. The ICE INTEGRITY meter tracks how broken the sheet is.

## The match

- 4 ends, 6 stones per team per end, hammer to the team that did not score, extra end on a tie.
- Real curling scoring: only the team closest to the button counts.
- The rival skip searches draws, guards and take-outs with the game's own physics and calls its shot on screen.
- Mouse aims (with a curl preview), wheel or arrow keys set weight, Q/E sets the handle, click throws. R restarts, M mutes.
- Synthesised sound: stone clack, fracture snap, sweep hiss. No assets, no network.

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `src/` modules: config, cracks, physics, ai, render, audio, main)
- `screenshots/` — real renders of the game
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit library, unchanged

MIT licensed. Built for make.fun; the 50 highest-ranked entries share $100 in USDC.
