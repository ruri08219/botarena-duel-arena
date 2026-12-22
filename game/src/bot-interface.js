// The BotArena bot interface. A bot is a plain object with a name and a
// bid(visibleState) function. It receives only what a bidder may see — the
// order size, the price ceiling, its own remaining capacity and score, the
// orders left, its seat, and the public history — and returns one hidden
// integer bid, or null to pass. A bid is valid only above cost
// (3 points per capacity unit), at or below the ceiling, with enough
// capacity left. Bots must be deterministic: same state, same bid.

export const BOT_INTERFACE_DOC = [
  'function bid(visibleState) -> integer bid | null (pass)',
  '',
  'visibleState = {',
  '  order: { index, size, ceiling },  // size 1-5 units, ceiling 8-28 points',
  '  costPerUnit: 3,                    // your cost is 3 * order.size',
  '  ownCapacityLeft: number,           // you start each playing with 24',
  '  ownScore: number,',
  '  ordersLeft: number,                // including this order, of 30',
  '  seat: 1 | 2,                       // seat 1 wins equal bids',
  '  history: [ ...earlier order rows ]',
  '}',
  '',
  'Return an integer above your cost and at or below the ceiling,',
  'or null to pass. Lowest valid bid wins and earns bid - cost.',
].join('\n');

/** Wrap a bid function into a named bot, checking the interface shape. */
export function defineBot(name, description, bid) {
  if (typeof name !== 'string' || !name) throw new Error('a bot needs a name');
  if (typeof bid !== 'function') throw new Error(`bot ${name} needs a bid(visibleState) function`);
  return { name, description, bid };
}

/** The cheapest bid that is still valid for this state, or null. */
export function cheapestValidBid(state) {
  const cost = state.costPerUnit * state.order.size;
  if (state.ownCapacityLeft < state.order.size) return null;
  return cost + 1 <= state.order.ceiling ? cost + 1 : null;
}

/** Clamp a wanted bid into the valid range, or pass when none exists. */
export function bidWithinRules(state, wanted) {
  const cost = state.costPerUnit * state.order.size;
  if (state.ownCapacityLeft < state.order.size) return null;
  const bid = Math.min(state.order.ceiling, Math.max(cost + 1, Math.round(wanted)));
  return bid > cost && bid <= state.order.ceiling ? bid : null;
}
