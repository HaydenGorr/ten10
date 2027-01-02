'use strict';
// Pink City: every rule of play, then a few hundred random matches, then the live table.
const assert = require('assert');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');
const E = require('../lib/pink-city/engine');
const R = E.rules;
const { createTable } = require('../lib/pink-city/room');
const { open } = require('../lib/monopoly/store');

const PLAYERS = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
const total = (xs) => xs.reduce((x, y) => x + y, 0);
function rng(seed) { // mulberry32
  return (n) => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}
// a game with player A to move and whatever else the test sets
function setup(a = {}, b = {}, rest = {}) {
  const g = E.createGame({ players: PLAYERS, pick: rng(1) });
  Object.assign(g.players[0], { hand: [], camels: 0 }, a);
  Object.assign(g.players[1], { hand: [], camels: 0 }, b);
  return Object.assign(g, { turn: 0, starter: 0 }, rest);
}
const ok = (g, who, action) => { const r = E.act(g, who, action); assert.ok(r.ok, r.error); return r.state; };
const no = (g, who, action, why) => {
  const before = JSON.stringify(g);
  const r = E.act(g, who, action);
  assert.ok(!r.ok, 'should be refused: ' + JSON.stringify(action));
  if (why) assert.match(r.error, why);
  assert.strictEqual(JSON.stringify(g), before);
};

/* ---------- components and setup ---------- */
{
  assert.strictEqual(total(R.KINDS.map((k) => R.GOODS[k].cards)) + R.CAMELS, 55);
  assert.strictEqual(total(R.KINDS.map((k) => R.GOODS[k].tokens.length)), 38);
  assert.strictEqual(total(Object.values(R.BONUS).map((b) => b.length)), 18);
  for (let s = 0; s < 50; s++) {
    const g = E.createGame({ players: PLAYERS, pick: rng(s) });
    assert.strictEqual(g.deck.length, 55 - 3 - 10 - 2);
    assert.strictEqual(g.market.length, 5);
    assert.deepStrictEqual(g.market.slice(0, 3), ['camel', 'camel', 'camel']);
    for (const p of g.players) {
      assert.strictEqual(p.hand.length + p.camels, 5);
      assert.ok(!p.hand.includes('camel'), 'dealt camels go straight to the pack');
    }
  }
  const starts = new Set([...Array(20)].map((_, s) => E.createGame({ players: PLAYERS, pick: rng(s) }).turn));
  assert.strictEqual(starts.size, 2, 'either player can start');
}

/* ---------- random prices: our house rule, off unless asked for ---------- */
{
  const standard = R.KINDS.map((k) => R.GOODS[k].tokens);
  const values = (g) => R.KINDS.map((k) => g.piles[k]);
  assert.deepStrictEqual(values(E.createGame({ players: PLAYERS, pick: rng(1) })), standard);
  const sums = R.KINDS.map(() => 0);
  const N = 2000;
  for (let s = 0; s < N; s++) {
    values(E.createGame({ players: PLAYERS, randomPrices: true, pick: rng(s) })).forEach((pile, k) => {
      assert.strictEqual(pile.length, standard[k].length);
      pile.forEach((v, i) => {
        assert.ok(Number.isInteger(v) && v >= 1 && Math.abs(v - standard[k][i]) <= 2);
        assert.ok(!i || v <= pile[i - 1], 'best first');
      });
      sums[k] += total(pile);
    });
  }
  sums.forEach((x, k) => assert.ok(Math.abs(x / N - total(standard[k])) < 0.4, 'fair on average'));
  // rolled again for the next round, and never touching the standard list
  const pick = rng(5);
  let g = E.createGame({ players: PLAYERS, randomPrices: true, pick });
  const first = values(g);
  Object.assign(g, { phase: 'roundOver', result: { winner: 0 } });
  g = E.act(E.act(g, 'a', { type: 'next' }, pick).state, 'b', { type: 'next' }, pick).state;
  assert.strictEqual(g.round, 2);
  assert.notDeepStrictEqual(values(g), first);
  assert.deepStrictEqual(R.KINDS.map((k) => R.GOODS[k].tokens), standard);
}

/* ---------- take one good ---------- */
{
  const market = ['silk', 'camel', 'leather', 'camel', 'gold'];
  let g = setup({ hand: ['silver'] }, {}, { market, deck: ['ruby', 'leather'] });
  let n = ok(g, 'a', { type: 'take', good: 'leather' });
  assert.deepStrictEqual(n.players[0].hand, ['silver', 'leather']);
  assert.deepStrictEqual(n.market, ['silk', 'camel', 'ruby', 'camel', 'gold'], 'refilled in place from the top of the deck');
  assert.strictEqual(n.turn, 1);
  no(n, 'a', { type: 'take', good: 'silk' }, /not your turn/);
  no(g, 'a', { type: 'take', good: 'camel' });
  no(g, 'a', { type: 'take', good: 'ruby' });
  g = setup({ hand: Array(7).fill('leather'), camels: 4 }, {}, { market });
  no(g, 'a', { type: 'take', good: 'silk' }, /hand is full/);
  g = setup({ hand: Array(6).fill('leather'), camels: 9 }, {}, { market });
  ok(g, 'a', { type: 'take', good: 'silk' }); // camels don't count towards the seven
}

/* ---------- take the camels ---------- */
{
  let g = setup({ hand: Array(7).fill('leather'), camels: 1 }, {}, { market: ['camel', 'silk', 'camel', 'camel', 'gold'], deck: ['camel', 'silver', 'leather', 'silk'] });
  const n = ok(g, 'a', { type: 'camels' });
  assert.strictEqual(n.players[0].camels, 4, 'all of them, even with a full hand');
  assert.deepStrictEqual(n.market, ['camel', 'silk', 'silver', 'leather', 'gold']);
  g = setup({}, {}, { market: ['silk', 'silk', 'leather', 'leather', 'gold'] });
  no(g, 'a', { type: 'camels' }, /no camels/);
}

/* ---------- swap ---------- */
{
  const market = ['ruby', 'camel', 'gold', 'silk', 'ruby'];
  const g = setup({ hand: ['leather', 'leather', 'silk', 'spice', 'spice', 'spice'], camels: 2 }, {}, { market });
  let n = ok(g, 'a', { type: 'swap', take: ['ruby', 'gold', 'ruby'], give: ['leather', 'leather'], camels: 1 });
  assert.deepStrictEqual(n.players[0].hand, ['ruby', 'ruby', 'gold', 'silk', 'spice', 'spice', 'spice']);
  assert.strictEqual(n.players[0].camels, 1);
  assert.deepStrictEqual([...n.market].sort(), ['camel', 'camel', 'leather', 'leather', 'silk']);
  assert.strictEqual(n.deck.length, g.deck.length, 'a swap never touches the deck');
  const swap = (take, give, camels = 0) => ({ type: 'swap', take, give, camels });
  no(g, 'a', swap(['ruby'], ['leather']), /two cards or more/);
  no(g, 'a', swap(['ruby', 'silk'], ['silk', 'leather']), /same swap/);
  no(g, 'a', swap(['ruby', 'gold'], ['leather']), /1 more/);
  no(g, 'a', swap(['ruby', 'gold'], ['leather', 'leather'], 1), /too many/);
  no(g, 'a', swap(['ruby', 'gold'], [], 2), /more than 7/); // six in hand plus two
  no(g, 'a', swap(['ruby', 'gold', 'ruby'], [], 3)); // only two camels
  no(g, 'a', swap(['ruby', 'camel'], ['leather', 'leather']));
  no(g, 'a', swap(['ruby', 'ruby', 'ruby'], ['leather', 'leather', 'spice']));
  no(g, 'a', swap(['ruby', 'gold'], ['leather', 'leather'], -0.5));
  no(g, 'a', { type: 'swap', take: 'ruby', give: null });
  const full = setup({ hand: Array(7).fill('leather') }, {}, { market });
  ok(full, 'a', swap(['ruby', 'ruby'], ['leather', 'leather'])); // fine with a full hand
  ok(setup({ hand: Array(5).fill('leather'), camels: 2 }, {}, { market }), 'a', swap(['ruby', 'ruby'], [], 2)); // camels only, up to seven
}

/* ---------- sell ---------- */
{
  let g = setup({ hand: ['ruby', 'ruby', 'gold', 'leather', 'leather', 'leather', 'leather'] });
  let n = ok(g, 'a', { type: 'sell', good: 'ruby', count: 2 });
  assert.deepStrictEqual(n.players[0].tokens.map((t) => t.value), [7, 7], 'best tokens first');
  assert.deepStrictEqual(n.piles.ruby, [5, 5, 5]);
  assert.strictEqual(n.players[0].bonus.length, 0);
  no(g, 'a', { type: 'sell', good: 'gold', count: 1 }, /at least 2/);
  ok(g, 'a', { type: 'sell', good: 'leather', count: 1 });
  no(g, 'a', { type: 'sell', good: 'leather', count: 5 });
  no(g, 'a', { type: 'sell', good: 'camel', count: 1 });
  for (const size of [3, 4, 5, 6, 7]) {
    n = ok(setup({ hand: Array(size).fill('leather') }), 'a', { type: 'sell', good: 'leather', count: size });
    const pile = Math.min(size, 5);
    assert.strictEqual(n.players[0].bonus[0].size, pile);
    assert.ok(R.BONUS[pile].includes(n.players[0].bonus[0].value));
    assert.strictEqual(n.bonus[pile].length, R.BONUS[pile].length - 1);
  }
  // fewer tokens than cards: take what's left, and still earn the bonus for the cards sold
  g = setup({ hand: ['gold', 'gold', 'gold', 'ruby'] });
  g.piles.gold = [5];
  no({ ...g, players: [{ ...g.players[0], hand: ['gold'] }, g.players[1]] }, 'a', { type: 'sell', good: 'gold', count: 1 }, /at least 2/); // even for the last token
  n = ok(g, 'a', { type: 'sell', good: 'gold', count: 3 });
  assert.strictEqual(n.players[0].tokens.length, 1);
  assert.strictEqual(n.players[0].bonus[0].size, 3);
  // our call: an empty bonus pile pays nothing
  g = setup({ hand: ['leather', 'leather', 'leather'] });
  g.bonus[3] = [];
  assert.strictEqual(ok(g, 'a', { type: 'sell', good: 'leather', count: 3 }).players[0].bonus.length, 0);
}

/* ---------- end of a round ---------- */
{
  // three sold-out piles, at once
  let g = setup({ hand: ['silver', 'silver'], camels: 1 }, { camels: 3 });
  Object.assign(g.piles, { silk: [], leather: [], silver: [5, 5] });
  let n = ok(g, 'a', { type: 'sell', good: 'silver', count: 2 });
  assert.strictEqual(n.phase, 'roundOver');
  assert.strictEqual(n.result.reason, 'piles');
  assert.deepStrictEqual(n.result.scores.map((s) => s.total), [10, 5], 'the bigger pack earns 5');
  assert.deepStrictEqual(n.players.map((p) => p.garlands), [1, 0]);
  no(n, 'b', { type: 'camels' }, /over/);
  // the loser starts the next round, once both are ready
  n = ok(n, 'a', { type: 'next' });
  n = ok(n, 'a', { type: 'next' });
  assert.strictEqual(n.phase, 'roundOver');
  n = ok(n, 'b', { type: 'next' });
  assert.strictEqual(n.round, 2);
  assert.strictEqual(n.turn, 1);
  assert.strictEqual(n.deck.length, 40);
  assert.deepStrictEqual(n.players.map((p) => p.garlands), [1, 0]);

  // the deck may hit exactly zero; the round ends only when the market can't be filled
  const market = ['camel', 'camel', 'leather', 'leather', 'silk'];
  n = ok(setup({}, {}, { market, deck: ['silver', 'silver'] }), 'a', { type: 'camels' });
  assert.strictEqual(n.phase, 'play');
  assert.strictEqual(n.deck.length, 0);
  n = ok(n, 'b', { type: 'take', good: 'silk' });
  assert.strictEqual(n.result.reason, 'deck');
  n = ok(setup({}, {}, { market, deck: ['silver'] }), 'a', { type: 'camels' });
  assert.strictEqual(n.result.reason, 'deck');
  assert.strictEqual(n.market.length, 4);

  // level packs: nobody gets the caravan token. Ties: bonus tokens, then goods tokens, then nobody
  const coin = (...v) => v.map((value) => ({ good: 'leather', value }));
  const tie = (a, b) => ok(setup({ camels: 1, ...a }, { camels: 3, ...b }, { market, deck: [] }), 'a', { type: 'camels' }).result;
  let r = tie({ tokens: coin(4, 3), bonus: [] }, { tokens: coin(4), bonus: [{ size: 3, value: 3 }] });
  assert.deepStrictEqual(r.scores.map((s) => s.caravan), [0, 0]);
  assert.deepStrictEqual([r.winner, r.decidedBy], [1, 'bonusTokens']);
  r = tie({ tokens: coin(2, 2), bonus: [] }, { tokens: coin(4), bonus: [] });
  assert.deepStrictEqual([r.winner, r.decidedBy], [0, 'goodsTokens']);
  // the caravan token is not a bonus token
  r = ok(setup({ camels: 2, tokens: coin(1) }, { camels: 0, tokens: [], bonus: [{ size: 4, value: 6 }] }, { market, deck: [] }), 'a', { type: 'camels' }).result;
  assert.deepStrictEqual([r.scores[0].total, r.scores[1].total, r.winner], [6, 6, 1]);
  n = ok(setup({ camels: 1, tokens: coin(4) }, { camels: 3, tokens: coin(4) }, { market, deck: [] }), 'a', { type: 'camels' });
  assert.strictEqual(n.result.winner, null);
  assert.deepStrictEqual(n.players.map((p) => p.garlands), [0, 0]);
  n = ok(ok(n, 'a', { type: 'next' }), 'b', { type: 'next' });
  assert.strictEqual(n.turn, 1);

  // two garlands win the match
  g = setup({ tokens: coin(4), garlands: 1 }, {}, { market, deck: [] });
  n = ok(g, 'a', { type: 'camels' });
  assert.strictEqual(n.phase, 'over');
  no(n, 'a', { type: 'next' });
}

/* ---------- what each player can see ---------- */
{
  let g = setup({ hand: ['leather', 'leather', 'leather'], camels: 2 }, { hand: ['ruby'], camels: 4 });
  g = ok(g, 'a', { type: 'sell', good: 'leather', count: 3 });
  const a = E.viewFor(g, 'a');
  const b = E.viewFor(g, 'b');
  assert.deepStrictEqual([a.players[1].hand, a.players[1].cards, a.players[1].camels, b.players[0].camels], [null, 1, 4, 2]);
  assert.strictEqual(a.deck, 40);
  assert.ok(a.players[0].bonus[0].value && a.last.bonus.value);
  assert.deepStrictEqual(b.players[0].bonus, [{ size: 3 }]);
  assert.deepStrictEqual(b.last.bonus, { size: 3 });
  assert.deepStrictEqual(b.bonus, { 3: 6, 4: 6, 5: 5 });
}

/* ---------- random matches: always a legal move, no card or token lost ---------- */
function legal(g) {
  const p = g.players[g.turn];
  const out = [{ type: 'camels' }, ...R.KINDS.map((good) => ({ type: 'take', good }))];
  for (const good of R.KINDS) for (let count = 1; count <= 7; count++) out.push({ type: 'sell', good, count });
  const goods = g.market.filter((c) => c !== 'camel');
  for (let m = 1; m < 1 << goods.length; m++) {
    const take = goods.filter((_, i) => m & (1 << i));
    const give = p.hand.filter((c) => !take.includes(c)).slice(0, take.length);
    for (let d = 0; d <= take.length; d++) out.push({ type: 'swap', take, give: give.slice(0, take.length - d), camels: d });
  }
  return out.filter((a) => !R.problem(p, g.market, a));
}
let rounds = 0;
const reasons = { piles: 0, deck: 0 };
for (let s = 0; s < 300; s++) {
  const pick = rng(s);
  let g = E.createGame({ players: PLAYERS, pick });
  let sold = 0;
  for (let step = 0; g.phase !== 'over'; step++) {
    assert.ok(step < 5000);
    if (g.phase === 'roundOver') {
      g = E.act(E.act(g, 'a', { type: 'next' }, pick).state, 'b', { type: 'next' }, pick).state;
      sold = 0;
      continue;
    }
    let moves = legal(g);
    assert.ok(moves.length, 'there is always something to do');
    const sells = moves.filter((m) => m.type !== 'swap');
    if (sells.length && pick(4)) moves = sells; // swaps alone could go on for ever
    const r = E.act(g, g.players[g.turn].id, moves[pick(moves.length)], pick);
    assert.ok(r.ok, r.error);
    g = r.state;
    if (g.last.type === 'sell') sold += g.last.count;
    assert.strictEqual(sold + g.deck.length + g.market.length + total(g.players.map((p) => p.hand.length + p.camels)), 55);
    assert.strictEqual(total(R.KINDS.map((k) => g.piles[k].length)) + total(g.players.map((p) => p.tokens.length)), 38);
    assert.strictEqual(total(Object.values(g.bonus).map((b) => b.length)) + total(g.players.map((p) => p.bonus.length)), 18);
    assert.ok(g.players.every((p) => p.hand.length <= 7));
    if (g.result && g.phase !== 'play') { rounds++; reasons[g.result.reason]++; }
  }
  assert.strictEqual(Math.max(...g.players.map((p) => p.garlands)), 2);
}
assert.ok(reasons.piles && reasons.deck, 'both endings came up');

/* ---------- the live table, saved to a file ---------- */
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pink-city-'));
  const opts = { databaseUrl: '', dir, rules: E, name: 'pink_city' };
  try {
    const table = createTable({ store: await open(opts) });
    const wss = new EventEmitter();
    wss.clients = new Set();
    table.attach(wss);
    const sock = (identity) => {
      const ws = new EventEmitter();
      Object.assign(ws, { identity, readyState: 1, got: [], ping() {}, send: (d) => ws.got.push(JSON.parse(d)) });
      ws.say = async (m) => { ws.emit('message', Buffer.from(JSON.stringify(m))); await new Promise((r) => setTimeout(r, 15)); };
      ws.last = () => ws.got[ws.got.length - 1];
      wss.emit('connection', ws);
      return ws;
    };
    const h = sock({ id: 'player-hayden' });
    const r = sock({ id: 'player-rachel' });
    const x = sock({ id: 'player-x' });
    for (const w of [h, r, x]) await w.say({ type: 'hello', id: 'player-rachel' });
    assert.strictEqual(x.last().type, 'error');
    assert.strictEqual(h.last().me, 'player-hayden', 'the cookie, not the page, says who you are');
    assert.deepStrictEqual(table.online().sort(), ['Hayden', 'Rachel']);
    await h.say({ type: 'start' });
    const g = h.last().game;
    assert.strictEqual(g.randomPrices, true, 'the table plays with random prices');
    const [mover, waiter] = g.turn === g.me ? [h, r] : [r, h];
    await waiter.say({ type: 'act', action: { type: 'camels' } });
    assert.match(waiter.last().error, /not your turn/);
    await mover.say({ type: 'act', action: { type: 'camels' } });
    assert.ok(mover.last().game.players[mover.last().game.me].camels >= 3);
    assert.strictEqual(waiter.last().game.last.type, 'camels');
    await h.say({ type: 'start' });
    assert.match(h.last().error, /already going/);
    const again = await open(opts);
    assert.strictEqual(again.current().seq, 1, 'the game survives a restart');
    await r.say({ type: 'start', fresh: true });
    assert.deepStrictEqual([h.last().game.phase, h.last().game.seq], ['play', 0], 'a new game can start mid-game');
    assert.deepStrictEqual(h.got[h.got.length - 2], { type: 'restarted', by: 'player-rachel' });
    assert.ok(!r.got.some((m) => m.type === 'restarted'), 'only the other player is told');
    await r.say({ type: 'quit' });
    assert.strictEqual(h.last().game, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(`pink city ok (${rounds} random rounds: ${reasons.piles} ended on piles, ${reasons.deck} on the deck)`);
})().catch((e) => { console.error(e); process.exit(1); });
