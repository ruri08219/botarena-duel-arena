// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// A duel is 30 delivery orders played twice with the seats swapped. Each bot
// starts each playing with 24 capacity units. Cost is 3 points per unit; a
// valid bid is an integer above cost and at or below the price ceiling, made
// by a bot with enough capacity left. Lowest valid bid wins; on equal bids
// the fixed seat priority decides (seat 1 wins ties, shown in the app).
// The winner spends the capacity and earns its own bid minus its cost.
// An order with no valid bid goes to nobody.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = 1; // seat 1 wins equal bids, always

/** Deterministic PRNG (mulberry32) so a seed always yields the same orders. */
export function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 30 orders for a seed: size 1-5 units, ceiling 8-28 points. */
export function ordersForSeed(seed) {
  const rand = seededRandom(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i += 1) {
    const size = 1 + Math.floor(rand() * 5);
    const ceiling = 8 + Math.floor(rand() * 21);
    orders.push({ index: i + 1, size, ceiling });
  }
  return orders;
}

/** Why a bid is valid or not, in plain words for the replay screen. */
export function judgeBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, reason: 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'not an integer bid' };
  const cost = COST_PER_UNIT * order.size;
  if (bid <= cost) return { valid: false, reason: `bid ${bid} is not above cost ${cost}` };
  if (bid > order.ceiling) return { valid: false, reason: `bid ${bid} is above ceiling ${order.ceiling}` };
  if (capacityLeft < order.size) return { valid: false, reason: `only ${capacityLeft} capacity left, order needs ${order.size}` };
  return { valid: true, reason: 'valid bid' };
}

/**
 * Play one playing of the order sequence. seatBots[0] sits in seat 1,
 * seatBots[1] in seat 2. Each bot is called with the visible state only:
 * the order, its own remaining capacity, its own score, orders left, and
 * the public history of earlier orders in this playing.
 */
export function playSequence(orders, seatBots, seed) {
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const rows = [];
  for (let i = 0; i < orders.length; i += 1) {
    const order = orders[i];
    const bids = seatBots.map((bot, seat) => {
      const visibleState = {
        order: { index: order.index, size: order.size, ceiling: order.ceiling },
        costPerUnit: COST_PER_UNIT,
        ownCapacityLeft: capacity[seat],
        ownScore: score[seat],
        ordersLeft: orders.length - i,
        seat: seat + 1,
        history: rows.map((r) => ({ ...r })),
      };
      const bid = bot.bid(visibleState);
      return bid === undefined ? null : bid;
    });
    const judged = bids.map((bid, seat) => judgeBid(bid, order, capacity[seat]));
    let winnerSeat = 0; // 0 = nobody
    const validSeats = [0, 1].filter((seat) => judged[seat].valid);
    if (validSeats.length === 1) {
      winnerSeat = validSeats[0] + 1;
    } else if (validSeats.length === 2) {
      if (bids[0] < bids[1]) winnerSeat = 1;
      else if (bids[1] < bids[0]) winnerSeat = 2;
      else winnerSeat = TIE_PRIORITY_SEAT; // equal bids: fixed seat priority
    }
    let profit = 0;
    if (winnerSeat > 0) {
      const seat = winnerSeat - 1;
      profit = bids[seat] - COST_PER_UNIT * order.size;
      capacity[seat] -= order.size;
      score[seat] += profit;
    }
    rows.push({
      order: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: COST_PER_UNIT * order.size,
      bids,
      bidNotes: judged.map((j) => j.reason),
      winnerSeat,
      profit,
      capacityAfter: [...capacity],
      scoreAfter: [...score],
      why: explainRow(order, bids, judged, winnerSeat),
    });
  }
  return { seed, rows, finalScore: [...score], finalCapacity: [...capacity] };
}

/** One sentence explaining why an order was won or lost, for replay. */
export function explainRow(order, bids, judged, winnerSeat) {
  const label = (seat) => (bids[seat] === null ? 'passed' : `bid ${bids[seat]}`);
  if (winnerSeat === 0) {
    return `No valid bid (seat 1 ${bids[0] === null ? 'passed' : `${label(0)}: ${judged[0].reason}`}; seat 2 ${bids[1] === null ? 'passed' : `${label(1)}: ${judged[1].reason}`}) — order goes to nobody.`;
  }
  const w = winnerSeat - 1;
  const l = 1 - w;
  if (!judged[l].valid) {
    return `Seat ${winnerSeat} wins at ${bids[w]}; seat ${l + 1} ${label(l)} (${judged[l].reason}). Profit ${bids[w] - COST_PER_UNIT * order.size}.`;
  }
  if (bids[0] === bids[1]) {
    return `Equal bids at ${bids[0]} — fixed seat priority gives the order to seat ${TIE_PRIORITY_SEAT}. Profit ${bids[w] - COST_PER_UNIT * order.size}.`;
  }
  return `Seat ${winnerSeat} wins with the lower bid ${bids[w]} against ${bids[l]}. Profit ${bids[w] - COST_PER_UNIT * order.size}.`;
}

/**
 * A full duel: the same 30 orders played twice, seats swapped, each bot
 * starting each playing with 24 capacity. Higher total score wins.
 */
export function runDuel(botA, botB, seed) {
  const orders = ordersForSeed(seed);
  const first = playSequence(orders, [botA, botB], seed);
  const second = playSequence(orders, [botB, botA], seed);
  const totalA = first.finalScore[0] + second.finalScore[1];
  const totalB = first.finalScore[1] + second.finalScore[0];
  const log = {
    app: 'BotArena',
    version: 1,
    seed,
    botA: botA.name,
    botB: botB.name,
    rules: {
      orders: ORDERS_PER_DUEL,
      startCapacity: START_CAPACITY,
      costPerUnit: COST_PER_UNIT,
      tiePrioritySeat: TIE_PRIORITY_SEAT,
    },
    orders,
    playings: [
      { seats: [botA.name, botB.name], rows: first.rows, finalScore: first.finalScore },
      { seats: [botB.name, botA.name], rows: second.rows, finalScore: second.finalScore },
    ],
    totalA,
    totalB,
    winner: totalA > totalB ? botA.name : totalB > totalA ? botB.name : 'draw',
  };
  log.hash = duelLogHash(log);
  return log;
}

/** Short stable hash of a duel log (FNV-1a over its canonical JSON). */
export function duelLogHash(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Round-robin league: every pair, both seat orders, 3/1/0 league points. */
export function runLeague(bots, seeds) {
  const table = new Map(bots.map((b) => [b.name, {
    name: b.name, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0,
  }]));
  const duels = [];
  for (let i = 0; i < bots.length; i += 1) {
    for (let j = 0; j < bots.length; j += 1) {
      if (i === j) continue;
      for (const seed of seeds) {
        const log = runDuel(bots[i], bots[j], seed);
        duels.push(log);
        const a = table.get(bots[i].name);
        const b = table.get(bots[j].name);
        a.played += 1; b.played += 1;
        a.scoreSum += log.totalA; b.scoreSum += log.totalB;
        if (log.totalA > log.totalB) { a.wins += 1; b.losses += 1; a.points += 3; }
        else if (log.totalB > log.totalA) { b.wins += 1; a.losses += 1; b.points += 3; }
        else { a.draws += 1; b.draws += 1; a.points += 1; b.points += 1; }
      }
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, averageScore: r.played ? r.scoreSum / r.played : 0 }))
    .sort((x, y) => y.points - x.points || y.averageScore - x.averageScore || x.name.localeCompare(y.name));
  return { rows, duels };
}
