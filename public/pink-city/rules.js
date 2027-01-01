'use strict';
// Pink City: the numbers, and what makes a move legal.
// Loaded by both the page (window.PinkCityRules) and the server (lib/pink-city/engine.js), so the
// page can explain a bad selection with exactly the rule the server would refuse it for.
(() => {
  // `cards` in the deck, `tokens` best first, `min` the fewest you may sell at once
  const GOODS = {
    ruby: { one: 'ruby', many: 'rubies', cards: 6, tokens: [7, 7, 5, 5, 5], min: 2 },
    gold: { one: 'gold', many: 'gold', cards: 6, tokens: [6, 6, 5, 5, 5], min: 2 },
    silver: { one: 'silver', many: 'silver', cards: 6, tokens: [5, 5, 5, 5, 5], min: 2 },
    silk: { one: 'silk', many: 'silk', cards: 8, tokens: [5, 3, 3, 2, 2, 1, 1], min: 1 },
    spice: { one: 'spice', many: 'spice', cards: 8, tokens: [5, 3, 3, 2, 2, 1, 1], min: 1 },
    leather: { one: 'leather', many: 'leather', cards: 10, tokens: [4, 3, 2, 1, 1, 1, 1, 1, 1], min: 1 },
  };
  const KINDS = Object.keys(GOODS);
  const CAMEL = 'camel';
  const CAMELS = 11;
  const BONUS = { 3: [1, 1, 2, 2, 2, 3, 3], 4: [4, 4, 5, 5, 6, 6], 5: [8, 8, 9, 10, 10] };
  const CARAVAN = 5; // for the biggest caravan at the end of a round
  const MARKET = 5;
  const DEAL = 5;
  const HAND_LIMIT = 7;
  const EMPTY_PILES = 3; // this many sold-out piles ends the round
  const GARLANDS = 2; // wins the match

  const count = (cards, kind) => cards.filter((c) => c === kind).length;
  const name = (kind, n) => (kind === CAMEL ? (n === 1 ? 'camel' : 'camels') : n === 1 ? GOODS[kind].one : GOODS[kind].many);
  // are all of `wanted` in `cards`, counting repeats?
  const holds = (cards, wanted) => KINDS.every((k) => count(wanted, k) <= count(cards, k));
  const goodsList = (x) => Array.isArray(x) && x.length <= HAND_LIMIT && x.every((k) => KINDS.includes(k));

  // Why this move is not allowed, or null when it is.
  // seat: { hand: [kinds], camels: n }; market: [kinds and 'camel']
  //   { type: 'take', good }                one good from the market
  //   { type: 'swap', take: [goods], give: [goods], camels: n }
  //   { type: 'camels' }                    every camel in the market
  //   { type: 'sell', good, count }
  function problem(seat, market, a) {
    const bad = 'That move isn’t possible.';
    if (!a || typeof a !== 'object') return bad;
    switch (a.type) {
      case 'take':
        if (!KINDS.includes(a.good) || !market.includes(a.good)) return bad;
        if (seat.hand.length >= HAND_LIMIT) return `Your hand is full. ${HAND_LIMIT} cards is the limit, so sell or swap.`;
        return null;
      case 'camels':
        return market.includes(CAMEL) ? null : 'There are no camels in the bazaar.';
      case 'swap': {
        const { take, give, camels } = a;
        if (!goodsList(take) || !goodsList(give) || !Number.isInteger(camels) || camels < 0) return bad;
        if (!holds(market, take) || !holds(seat.hand, give) || camels > seat.camels) return bad;
        if (take.length < 2) return 'A swap is for two cards or more.';
        const both = take.find((k) => give.includes(k));
        if (both) return `You can’t take and give back ${name(both, 2)} in the same swap.`;
        const short = take.length - give.length - camels;
        if (short > 0) return `Give back ${short} more card${short === 1 ? '' : 's'} to swap.`;
        if (short < 0) return `You’re giving back ${-short} too many.`;
        if (seat.hand.length + take.length - give.length > HAND_LIMIT) return `That would leave you with more than ${HAND_LIMIT} cards in hand.`;
        return null;
      }
      case 'sell': {
        if (!KINDS.includes(a.good) || !Number.isInteger(a.count) || a.count < 1) return bad;
        if (count(seat.hand, a.good) < a.count) return bad;
        const { min } = GOODS[a.good];
        if (a.count < min) return `You have to sell at least ${min} ${GOODS[a.good].many} at a time.`;
        return null;
      }
      default:
        return bad;
    }
  }

  const api = { GOODS, KINDS, CAMEL, CAMELS, BONUS, CARAVAN, MARKET, DEAL, HAND_LIMIT, EMPTY_PILES, GARLANDS, count, name, problem };
  if (typeof module !== 'undefined') module.exports = api;
  else window.PinkCityRules = api;
})();
