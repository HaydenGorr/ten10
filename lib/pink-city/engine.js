'use strict';
// Pink City rules engine. It plays by the published two-player rules of the card game
// Jaipur, with our own theme. State is plain JSON and act() never changes the state it is given.
//
// Where the published rules say nothing, we chose:
//  - a bonus pile that has run out simply pays no bonus;
//  - a round still level after both tie-breaks gives nobody a garland, and the next round
//    is started by whoever didn't start this one.

const { randomInt } = require('crypto');
const R = require('../../public/pink-city/rules');

const other = (i) => 1 - i;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

// pick(n) returns 0..n-1; tests pass their own
function shuffle(cards, pick) {
  const a = [...cards];
  for (let i = a.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// House rule (options.randomPrices): each token is worth up to 2 more or less than the standard
// value, never under 1 and as likely up as down, so piles keep their length and, on average,
// their total. Still sold best first.
function rollPrices(tokens, pick) {
  return tokens.map((v) => {
    const swing = Math.min(2, v - 1);
    return v - swing + pick(2 * swing + 1);
  }).sort((a, b) => b - a);
}

const byKind = (a, b) => R.KINDS.indexOf(a) - R.KINDS.indexOf(b);

function dealRound(state, starter, pick) {
  const cards = R.KINDS.flatMap((k) => Array(R.GOODS[k].cards).fill(k));
  const deck = shuffle([...cards, ...Array(R.CAMELS - 3).fill(R.CAMEL)], pick); // three camels start in the market
  state.round++;
  state.phase = 'play';
  state.turn = state.starter = starter;
  state.last = null;
  state.result = null;
  state.ready = [];
  for (const p of state.players) {
    const dealt = deck.splice(0, R.DEAL);
    p.hand = dealt.filter((c) => c !== R.CAMEL).sort(byKind);
    p.camels = R.count(dealt, R.CAMEL);
    p.tokens = [];
    p.bonus = [];
  }
  state.market = [R.CAMEL, R.CAMEL, R.CAMEL, ...deck.splice(0, R.MARKET - 3)];
  state.deck = deck;
  state.piles = Object.fromEntries(R.KINDS.map((k) => [k, state.randomPrices ? rollPrices(R.GOODS[k].tokens, pick) : [...R.GOODS[k].tokens]]));
  state.bonus = Object.fromEntries(Object.entries(R.BONUS).map(([n, v]) => [n, shuffle(v, pick)]));
}

function createGame({ players, randomPrices = false, pick = randomInt }) {
  if (!Array.isArray(players) || players.length !== 2) throw new Error('Pink City is for exactly two players');
  const state = { version: 1, seq: 0, round: 0, randomPrices, players: players.map(({ id, name }) => ({ id, name, garlands: 0 })) };
  dealRound(state, pick(2), pick);
  return state;
}

// Refill the given market slots from the deck. False when the deck can't fill them all.
function refill(state, slots) {
  for (const i of slots) state.market[i] = state.deck.length ? state.deck.shift() : null;
  const full = state.market.every(Boolean);
  if (!full) state.market = state.market.filter(Boolean);
  return full;
}

function scoreRound(state, reason) {
  const [a, b] = state.players;
  const caravan = a.camels === b.camels ? null : a.camels > b.camels ? 0 : 1;
  const scores = state.players.map((p, i) => {
    const goods = sum(p.tokens.map((t) => t.value));
    const bonus = sum(p.bonus.map((t) => t.value));
    const top = caravan === i ? R.CARAVAN : 0;
    return { goods, bonus, caravan: top, total: goods + bonus + top, goodsTokens: p.tokens.length, bonusTokens: p.bonus.length, camels: p.camels };
  });
  // most points, then most bonus tokens, then most goods tokens
  let winner = null;
  let decidedBy = null;
  for (const key of ['total', 'bonusTokens', 'goodsTokens']) {
    if (scores[0][key] === scores[1][key]) continue;
    winner = scores[0][key] > scores[1][key] ? 0 : 1;
    decidedBy = key;
    break;
  }
  if (winner !== null) state.players[winner].garlands++;
  state.result = { reason, scores, winner, decidedBy };
  state.phase = winner !== null && state.players[winner].garlands >= R.GARLANDS ? 'over' : 'roundOver';
}

function act(given, playerId, action, pick = randomInt) {
  const fail = (error) => ({ ok: false, error, state: given, events: [] });
  const me = given.players.findIndex((p) => p.id === playerId);
  if (me < 0) return fail('You’re not in this game.');
  const state = structuredClone(given);

  if (action && action.type === 'next') {
    if (state.phase !== 'roundOver') return fail('The round isn’t over yet.');
    if (!state.ready.includes(me)) state.ready.push(me);
    state.seq++;
    if (state.ready.length < 2) return { ok: true, state, events: [] };
    const { winner } = state.result;
    dealRound(state, winner === null ? other(state.starter) : other(winner), pick); // the loser starts
    return { ok: true, state, events: [{ type: 'dealt' }] };
  }

  if (state.phase !== 'play') return fail('The round is over.');
  if (state.turn !== me) return fail('It’s not your turn.');
  const p = state.players[me];
  const wrong = R.problem(p, state.market, action);
  if (wrong) return fail(wrong);

  const last = { type: action.type, by: me, slots: [] };
  let reason = null;
  const slotFor = (kind) => state.market.findIndex((c, i) => c === kind && !last.slots.includes(i));
  const fromHand = (kind) => p.hand.splice(p.hand.indexOf(kind), 1);

  if (action.type === 'take') {
    last.good = action.good;
    last.slots = [slotFor(action.good)];
    p.hand.push(action.good);
    if (!refill(state, last.slots)) reason = 'deck';
  } else if (action.type === 'camels') {
    state.market.forEach((c, i) => c === R.CAMEL && last.slots.push(i));
    last.count = last.slots.length;
    p.camels += last.count;
    if (!refill(state, last.slots)) reason = 'deck';
  } else if (action.type === 'swap') {
    last.take = [...action.take].sort(byKind);
    last.give = [...action.give].sort(byKind);
    last.camels = action.camels;
    for (const k of last.take) last.slots.push(slotFor(k));
    last.give.forEach(fromHand);
    p.camels -= last.camels;
    p.hand.push(...last.take);
    const back = [...last.give, ...Array(last.camels).fill(R.CAMEL)];
    last.slots.forEach((slot, i) => (state.market[slot] = back[i]));
  } else {
    last.good = action.good;
    last.count = action.count;
    for (let i = 0; i < action.count; i++) fromHand(action.good);
    last.values = state.piles[action.good].splice(0, action.count); // may be fewer tokens than cards
    p.tokens.push(...last.values.map((value) => ({ good: action.good, value })));
    const size = Math.min(action.count, 5);
    if (size >= 3 && state.bonus[size].length) {
      last.bonus = { size, value: state.bonus[size].pop() };
      p.bonus.push(last.bonus);
    }
    if (R.KINDS.filter((k) => !state.piles[k].length).length >= R.EMPTY_PILES) reason = 'piles';
  }

  p.hand.sort(byKind);
  state.seq++;
  state.last = last;
  if (reason) scoreRound(state, reason);
  else state.turn = other(me);
  return { ok: true, state, events: [{ type: 'moved' }] };
}

// What one player may see. The other hand, the deck order and the other player's bonus values
// stay hidden until the round is scored. Camel counts are open to both (Hayden's choice).
function viewFor(state, playerId) {
  const me = state.players.findIndex((p) => p.id === playerId);
  const open = state.phase !== 'play';
  const last = state.last && { ...state.last };
  if (last && last.bonus && last.by !== me && !open) last.bonus = { size: last.bonus.size };
  return {
    seq: state.seq,
    round: state.round,
    randomPrices: !!state.randomPrices,
    phase: state.phase,
    turn: state.turn,
    starter: state.starter,
    me,
    market: state.market,
    deck: state.deck.length,
    piles: state.piles,
    bonus: Object.fromEntries(Object.entries(state.bonus).map(([n, v]) => [n, v.length])),
    last,
    result: state.result,
    ready: state.ready,
    players: state.players.map((p, i) => {
      const mine = i === me;
      return {
        id: p.id,
        name: p.name,
        garlands: p.garlands,
        cards: p.hand.length,
        hand: mine ? p.hand : null,
        camels: p.camels,
        tokens: p.tokens,
        bonus: p.bonus.map((b) => (mine || open ? b : { size: b.size })),
      };
    }),
  };
}

module.exports = { createGame, act, viewFor, rules: R };
