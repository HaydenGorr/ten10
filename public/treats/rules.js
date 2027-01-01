'use strict';
// Treat Street: the numbers, and what makes a move legal.
// Loaded by both the page (window.TreatRules) and the server (lib/treats/engine.js), so the
// page can explain a bad selection with exactly the rule the server would refuse it for.
(() => {
  // `cards` in the deck, `tokens` best first, `min` the fewest you may sell at once
  const GOODS = {
    collar: { one: 'collar', many: 'collars', cards: 6, tokens: [7, 7, 5, 5, 5], min: 2 },
    steak: { one: 'steak', many: 'steaks', cards: 6, tokens: [6, 6, 5, 5, 5], min: 2 },
    duck: { one: 'squeaky duck', many: 'squeaky ducks', cards: 6, tokens: [5, 5, 5, 5, 5], min: 2 },
    ball: { one: 'ball', many: 'balls', cards: 8, tokens: [5, 3, 3, 2, 2, 1, 1], min: 1 },
    slipper: { one: 'slipper', many: 'slippers', cards: 8, tokens: [5, 3, 3, 2, 2, 1, 1], min: 1 },
    stick: { one: 'stick', many: 'sticks', cards: 10, tokens: [4, 3, 2, 1, 1, 1, 1, 1, 1], min: 1 },
  };
  const KINDS = Object.keys(GOODS);
  const DOG = 'dog';
  const DOGS = 11;
  const BONUS = { 3: [1, 1, 2, 2, 2, 3, 3], 4: [4, 4, 5, 5, 6, 6], 5: [8, 8, 9, 10, 10] };
  const TOP_DOG = 5; // for the biggest pack at the end of a round
  const MARKET = 5;
  const DEAL = 5;
  const HAND_LIMIT = 7;
  const EMPTY_PILES = 3; // this many sold-out piles ends the round
  const ROSETTES = 2; // wins the match

  const count = (cards, kind) => cards.filter((c) => c === kind).length;
  const name = (kind, n) => (kind === DOG ? (n === 1 ? 'dancing dog' : 'dancing dogs') : n === 1 ? GOODS[kind].one : GOODS[kind].many);
  // are all of `wanted` in `cards`, counting repeats?
  const holds = (cards, wanted) => KINDS.every((k) => count(wanted, k) <= count(cards, k));
  const goodsList = (x) => Array.isArray(x) && x.length <= HAND_LIMIT && x.every((k) => KINDS.includes(k));

  // Why this move is not allowed, or null when it is.
  // seat: { hand: [kinds], dogs: n }; market: [kinds and 'dog']
  //   { type: 'take', good }                one good from the market
  //   { type: 'swap', take: [goods], give: [goods], dogs: n }
  //   { type: 'dogs' }                      every dog in the market
  //   { type: 'sell', good, count }
  function problem(seat, market, a) {
    const bad = 'That move isn’t possible.';
    if (!a || typeof a !== 'object') return bad;
    switch (a.type) {
      case 'take':
        if (!KINDS.includes(a.good) || !market.includes(a.good)) return bad;
        if (seat.hand.length >= HAND_LIMIT) return `Your hand is full. ${HAND_LIMIT} cards is the limit, so sell or swap.`;
        return null;
      case 'dogs':
        return market.includes(DOG) ? null : 'There are no dancing dogs in the market.';
      case 'swap': {
        const { take, give, dogs } = a;
        if (!goodsList(take) || !goodsList(give) || !Number.isInteger(dogs) || dogs < 0) return bad;
        if (!holds(market, take) || !holds(seat.hand, give) || dogs > seat.dogs) return bad;
        if (take.length < 2) return 'A swap is for two cards or more.';
        const both = take.find((k) => give.includes(k));
        if (both) return `You can’t take and give back ${name(both, 2)} in the same swap.`;
        const short = take.length - give.length - dogs;
        if (short > 0) return `Give back ${short} more card${short === 1 ? '' : 's'} to swap.`;
        if (short < 0) return `You’re giving back ${-short} too many.`;
        if (seat.hand.length + take.length - give.length > HAND_LIMIT) return `That would leave you with more than ${HAND_LIMIT} cards in hand.`;
        return null;
      }
      case 'sell': {
        if (!KINDS.includes(a.good) || !Number.isInteger(a.count) || a.count < 1) return bad;
        if (count(seat.hand, a.good) < a.count) return bad;
        const { min } = GOODS[a.good];
        if (a.count < min) return `${GOODS[a.good].many[0].toUpperCase() + GOODS[a.good].many.slice(1)} sell in twos or more.`;
        return null;
      }
      default:
        return bad;
    }
  }

  const api = { GOODS, KINDS, DOG, DOGS, BONUS, TOP_DOG, MARKET, DEAL, HAND_LIMIT, EMPTY_PILES, ROSETTES, count, name, problem };
  if (typeof module !== 'undefined') module.exports = api;
  else window.TreatRules = api;
})();
