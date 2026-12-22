// The four built-in reference bots. All deterministic: the same visible
// state always produces the same bid. Zufall-fix uses a seeded hash of the
// order index and seat instead of Math.random, so replays never drift.
import { defineBot, bidWithinRules, cheapestValidBid } from './bot-interface.js';

/** Sprint: bids just above cost to win volume while capacity lasts. */
export const sprintBot = defineBot('Sprint', 'Bids low to win volume: cost + 1 on small orders, cost + 2 on large ones.', (state) => {
  const cost = state.costPerUnit * state.order.size;
  return bidWithinRules(state, cost + (state.order.size >= 4 ? 2 : 1));
});

/** Marge: bids for margin, only when the ceiling leaves real profit. */
export const margeBot = defineBot('Marge', 'Bids for margin: near the ceiling, passes when profit would be thin.', (state) => {
  const cost = state.costPerUnit * state.order.size;
  const headroom = state.order.ceiling - cost;
  if (headroom < 4) return null;
  return bidWithinRules(state, state.order.ceiling - Math.max(1, Math.floor(headroom / 4)));
});

/** Taktik v1: adapts margin to remaining capacity and orders left. */
export function makeTaktikBot(name, aggression) {
  return defineBot(name, 'Adapts to remaining capacity and orders left: spends capacity where profit per unit is best.', (state) => {
    const cost = state.costPerUnit * state.order.size;
    const headroom = state.order.ceiling - cost;
    if (headroom < 1) return null;
    const capacityPerOrder = state.ownCapacityLeft / Math.max(1, state.ordersLeft);
    const profitPerUnit = headroom / state.order.size;
    // Scarce capacity: only chase rich orders, and bid higher for margin.
    // Plentiful capacity late: bid low and take almost everything.
    if (capacityPerOrder < 0.8 && profitPerUnit < 1.6) return null;
    const share = capacityPerOrder > 1.4 ? 0.12 : capacityPerOrder > 0.9 ? 0.3 : 0.45;
    return bidWithinRules(state, cost + Math.max(1, Math.round(headroom * share * aggression)));
  });
}
export const taktikBot = makeTaktikBot('Taktik', 1);
export const taktikV2Bot = makeTaktikBot('Taktik v2', 0.7);

/** Zufall-fix: seeded pseudo-random bids, identical on every replay. */
export const zufallFixBot = defineBot('Zufall-fix', 'Seeded pseudo-random: a fixed hash of order and seat picks the bid, so it replays exactly.', (state) => {
  const cheapest = cheapestValidBid(state);
  if (cheapest === null) return null;
  let h = (state.order.index * 2654435761 + state.seat * 40503 + state.order.size * 97) >>> 0;
  h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0;
  if (h % 7 === 0) return null; // passes about one order in seven, fixedly
  const span = state.order.ceiling - cheapest;
  return cheapest + (span > 0 ? h % (span + 1) : 0);
});

export const REFERENCE_BOTS = [sprintBot, margeBot, taktikBot, zufallFixBot];
export const ALL_BOTS = [...REFERENCE_BOTS, taktikV2Bot];

export function botByName(name) {
  return ALL_BOTS.find((b) => b.name === name) || REFERENCE_BOTS[0];
}
