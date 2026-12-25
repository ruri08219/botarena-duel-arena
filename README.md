# BotArena — a replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ruri08219/botarena-duel-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/ruri08219/botarena-duel-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a complete browser app where autonomous bot strategies compete in
replayable sealed-bid duels. Watch a duel live, replay a loss move by move,
and compare two versions of your own bot on identical tasks.

Built for the make.fun bounty "Build BotArena: a replayable duel arena for
autonomous bots" (referral `e2sxs7f4`). Every duel is replayable from its seed, and the log hash shown in the app proves a replay matches the original.

## How to open the app

No build step, no network requests, no dependencies. Serve the `game/` folder
with any static HTTP server and open it in desktop Chrome:

```sh
node serve.ts          # then open http://localhost:8080
# or: python3 -m http.server -d game 8080
```

## The duel rules

- A duel has exactly **30 delivery orders** (size 1–5 capacity units, price
  ceiling 8–28 points), played **twice with the seats swapped**.
- Each bot starts each playing with **24 capacity units**.
- Cost is **3 points per capacity unit**. A valid bid is an integer **above
  cost**, **at or below the ceiling**, from a bot with enough capacity left.
- **Lowest valid bid wins**; on equal bids the fixed seat priority decides
  (**seat 1 wins ties**, shown in the app). The winner spends the capacity
  and earns its own bid minus its cost.
- An order with no valid bid goes to nobody. Higher total score across both
  playings wins the duel; equal totals are a draw.
- **Determinism:** the same seed and the same two bots always produce exactly
  the same duel log. The seed and a short hash of the log are shown on the
  Arena and Replay screens.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play order by
   order with both bids, the winner, capacity left and running score visible;
   play, pause, step forward and back.
2. **Replay** — open any finished duel from its seed and step through every
   order; each step explains why the order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders), wins/draws/losses, league points (3 per win, 1 per draw) and
   average score.
4. **Version comparison** — run version X and version Y against the same
   three opponents on the same seeds; see the total difference and every
   order where the result changed.
5. **Developer page** — the bot interface, plus JSON export and import of a
   full duel log (import re-checks the log hash and refuses a changed log).

## Built-in bots (deterministic)

- **Sprint** — bids low to win volume.
- **Marge** — bids for margin, passes on thin profit.
- **Taktik** — adapts to remaining capacity and orders left.
- **Zufall-fix** — seeded pseudo-random, identical on every replay.
- **Taktik v2** — a less aggressive Taktik, for version comparison.

## Bot interface

A bot is a JavaScript function that receives the visible state and returns a
bid or pass:

```js
function bid(visibleState) -> integer bid | null (pass)

visibleState = {
  order: { index, size, ceiling },  // size 1-5 units, ceiling 8-28 points
  costPerUnit: 3,                    // your cost is 3 * order.size
  ownCapacityLeft: number,           // you start each playing with 24
  ownScore: number,
  ordersLeft: number,                // including this order, of 30
  seat: 1 | 2,                       // seat 1 wins equal bids
  history: [ ...earlier order rows ]
}
```

## How to add a bot

Add it in `game/src/reference-bots.js` with `defineBot(name, description, bid)`
from `game/src/bot-interface.js`, then add it to `ALL_BOTS`. Arena, Replay,
Leaderboard and Compare pick it up automatically. Keep it deterministic:
same visible state, same bid (no `Math.random`, no clock).

## Layout

- `game/index.html` — the app shell and styles (offline, no external assets)
- `game/src/duel-engine.js` — orders, sealed-bid rules, duel log + hash, league
- `game/src/reference-bots.js` — the built-in bots
- `game/src/bot-interface.js` — the bot interface and bid helpers
- `game/src/duel-log-export-import.js` — JSON export/import of a full duel log
- `game/src/main.js` — the five screens, all driven by the real engine
- `main.ts` — hands `game/`, `screenshots/` and `dossier.json` to `/output`
- `screenshots/` — real captures of the running app (seed + hash readable)

## License

MIT — see `LICENSE`. No third-party libraries are used.
