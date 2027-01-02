'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const E = require('../lib/paw-de-deux/engine');
const { createTable } = require('../lib/table');
const { open } = require('../lib/monopoly/store');
const R = E.rules;

const PLAYERS = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
function rng(seed) {
  let s = seed + 1;
  return (n) => { s = (s * 48271) % 2147483647; return s % n; };
}
const setup = (over = {}) => ({
  ...E.createGame({ players: PLAYERS, pick: () => 0 }),
  turn: 0, hands: [['foxtrot', 'moonwalk'], ['waltz', 'cancan']], next: 'limbo', ...over,
});
const step = (dance, piece, to) => ({ type: 'step', dance, piece, to });
const ok = (g, who, a) => { const r = E.act(g, who, a); assert.ok(r.ok, r.error); return r.state; };
const no = (g, who, a, why) => { const r = E.act(g, who, a); assert.ok(!r.ok); assert.match(r.error, why); assert.strictEqual(r.state, g); };
const sorted = (xs) => xs.map(String).sort();

/* ---------- the dances ---------- */
{
  const key = (spots) => sorted(spots).join('|');
  const all = Object.values(R.DANCES).map((d) => key(d.spots));
  assert.strictEqual(new Set(all).size, 16, 'every dance is different');
  for (const d of Object.values(R.DANCES)) {
    assert.ok(all.includes(key(d.spots.map(([x, y]) => [x ? -x : 0, y]))), d.name + ' has its mirror image in the deck');
    assert.ok(d.spots.some(([, y]) => y > 0) && d.spots.every(([x, y]) => Math.abs(x) <= 2 && Math.abs(y) <= 2 && (x || y)));
  }
}

/* ---------- the deal ---------- */
{
  const g = E.createGame({ players: PLAYERS, pick: rng(3) });
  assert.strictEqual(new Set([...g.hands.flat(), g.next]).size, 5);
  assert.deepStrictEqual(g.troupes.map((t) => t[0]), R.PLATES, 'leads start on their plates');
  assert.deepStrictEqual(g.troupes.map((t) => t.length), [5, 5]);
}

/* ---------- stepping and passing cards ---------- */
{
  const g = setup();
  assert.deepStrictEqual(sorted(R.steps(g, 0, 0, 'foxtrot')), ['2,2'], 'sideways is blocked by your own dancers');
  assert.deepStrictEqual(sorted(R.steps(g, 1, 1, 'waltz')), ['1,3'], 'player 1 dances the other way, and the edge stops the rest');
  const n = ok(g, 'a', step('foxtrot', 1, [0, 2]));
  assert.deepStrictEqual(n.troupes[0][1], [0, 2]);
  assert.deepStrictEqual([n.hands, n.next, n.turn], [[['limbo', 'moonwalk'], ['waltz', 'cancan']], 'foxtrot', 1]);
  assert.deepStrictEqual(g, setup(), 'the old state is untouched');
  no(g, 'b', step('waltz', 1, [1, 3]), /not your turn/);
  no(g, 'x', step('waltz', 1, [1, 3]), /not in this game/);
  no(g, 'a', step('waltz', 1, [0, 2]), /isn’t yours/);
  no(g, 'a', step('foxtrot', 1, [0, 1]), /can’t step there/);
  no(g, 'a', step('foxtrot', 1, [1, 0]), /can’t step there/);
  no(g, 'a', step('foxtrot', 9, [0, 2]), /one of your dancers/);
  no(g, 'a', step('foxtrot', '__proto__', [0, 2]), /one of your dancers/);
  no(g, 'a', { type: 'swap', dance: 'foxtrot' }, /still have a step/);
  for (const junk of [null, 5, {}, { dance: 'foxtrot' }, step('foxtrot', 1, null), step('foxtrot', 1, 'x')]) no(g, 'a', junk, /./);
}

/* ---------- catching, and the two ways to win ---------- */
{
  let g = setup({ troupes: [[[2, 0], [1, 2], null, null, null], [[2, 4], [1, 4], [3, 3], null, null]] });
  let n = ok(g, 'a', step('foxtrot', 1, [1, 4]));
  assert.deepStrictEqual([n.troupes[1][1], n.last.caught, n.phase], [null, 1, 'play']);
  no(n, 'b', step('waltz', 1, [1, 3]), /one of your dancers/);

  g = setup({ troupes: [[[0, 0], [2, 2]], [[2, 4], [1, 4]]] });
  n = ok(g, 'a', step('foxtrot', 1, [2, 4]));
  assert.deepStrictEqual([n.phase, n.result, n.players[0].wins], ['over', { winner: 0, how: 'catch' }, 1]);
  no(n, 'b', step('waltz', 1, [1, 3]), /over/);
  assert.deepStrictEqual(E.carry(n), { wins: { a: 1, b: 0 } });
  assert.strictEqual(E.createGame({ players: PLAYERS, ...E.carry(n) }).players[0].wins, 1);

  g = setup({ troupes: [[[2, 2], [0, 0]], [[0, 4], [1, 4]]] });
  assert.deepStrictEqual(ok(g, 'a', step('foxtrot', 0, [2, 4])).result, { winner: 0, how: 'plate' });
  g = setup({ troupes: [[[0, 0], [2, 2]], [[0, 4], [1, 4]]] });
  assert.strictEqual(ok(g, 'a', step('foxtrot', 1, [2, 4])).phase, 'play', 'only the lead wins on the plate');
  g = setup({ turn: 1, troupes: [[[0, 0]], [[2, 2]]] });
  assert.deepStrictEqual(ok(g, 'b', step('cancan', 0, [2, 0])).result, { winner: 1, how: 'plate' });
}

/* ---------- nowhere to go: hand over a card ---------- */
{
  const stuck = setup({ hands: [['tango', 'conga'], ['waltz', 'cancan']], troupes: [[[0, 4], [0, 3], [0, 2], [0, 1], [0, 0]], [[4, 0], [4, 1]]] }); // a full column up the left edge
  assert.ok(R.stuck(stuck, 0));
  no(stuck, 'a', step('tango', 0, [0, 5]), /can’t step/);
  const n = ok(stuck, 'a', { type: 'swap', dance: 'tango' });
  assert.deepStrictEqual([n.hands[0], n.next, n.turn, n.troupes], [['limbo', 'conga'], 'tango', 1, stuck.troupes]);
}

/* ---------- random games: cards and dancers always add up, and every game ends ---------- */
const ends = { catch: 0, plate: 0 };
let swaps = 0;
for (let s = 0; s < 400; s++) {
  const pick = rng(s);
  let g = E.createGame({ players: PLAYERS, pick });
  const cards = sorted([...g.hands.flat(), g.next]);
  for (let n = 0; g.phase === 'play'; n++) {
    assert.ok(n < 3000);
    const me = g.turn;
    const moves = g.hands[me].flatMap((d) => g.troupes[me].flatMap((_, i) => R.steps(g, me, i, d).map((to) => step(d, i, to))));
    assert.strictEqual(!moves.length, R.stuck(g, me));
    if (!moves.length) swaps++;
    g = ok(g, PLAYERS[me].id, moves.length ? moves[pick(moves.length)] : { type: 'swap', dance: g.hands[me][0] });
    assert.deepStrictEqual(sorted([...g.hands.flat(), g.next]), cards);
    const on = g.troupes.flat().filter(Boolean).map(String);
    assert.strictEqual(new Set(on).size, on.length, 'never two dancers on a square');
  }
  ends[g.result.how]++;
}
assert.ok(ends.catch && ends.plate, 'both endings came up');

/* ---------- the live table, saved to a file ---------- */
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paw-'));
  const opts = { databaseUrl: '', dir, rules: E, name: 'paw_de_deux' };
  try {
    const store = await open(opts);
    const table = createTable({ rules: E, name: 'paw_de_deux', store });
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
    const h = sock({ id: 'player-hayden' }), r = sock({ id: 'player-rachel' }), x = sock({ id: 'player-x' });
    for (const w of [h, r, x]) await w.say({ type: 'hello', id: 'player-rachel' });
    assert.strictEqual(x.last().type, 'error');
    assert.strictEqual(h.last().me, 'player-hayden', 'the cookie, not the page, says who you are');
    assert.deepStrictEqual(table.online().sort(), ['Hayden', 'Rachel']);
    await h.say({ type: 'start' });
    const play = async () => { // the first legal step for whoever's turn it is
      const g = h.last().game, me = g.turn;
      const [d, i, to] = g.hands[me].flatMap((c) => g.troupes[me].flatMap((_, p) => R.steps(g, me, p, c).map((t) => [c, p, t])))[0];
      const [mover, waiter] = me === g.me ? [h, r] : [r, h];
      await waiter.say({ type: 'act', action: step(d, i, to) });
      assert.match(waiter.last().error, /not your turn/);
      await mover.say({ type: 'act', action: step(d, i, to) });
      assert.strictEqual(waiter.last().game.last.dance, d);
    };
    await play();
    await h.say({ type: 'start' });
    assert.match(h.last().error, /already going/);
    assert.strictEqual((await open(opts)).current().seq, 1, 'the game survives a restart');
    // finish it, and the next game keeps the score
    Object.assign(store.current(), { turn: 0, troupes: [[[2, 2], null, null, null, null], [[0, 0], null, null, null, null]], hands: [['foxtrot', 'conga'], ['waltz', 'jig']], next: 'limbo' });
    await h.say({ type: 'act', action: step('foxtrot', 0, [2, 4]) });
    assert.deepStrictEqual(r.last().game.result, { winner: 0, how: 'plate' });
    await r.say({ type: 'start' });
    assert.deepStrictEqual([h.last().game.phase, h.last().game.players[0].wins], ['play', 1]);
    await play();
    await r.say({ type: 'start', fresh: true });
    assert.deepStrictEqual([h.last().game.phase, h.last().game.seq, h.last().game.players[0].wins], ['play', 0, 1], 'a new game can start mid-game and keeps the wins');
    assert.deepStrictEqual(h.got[h.got.length - 2], { type: 'restarted', by: 'player-rachel' });
    await r.say({ type: 'quit' });
    assert.strictEqual(h.last().game, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(`paw de deux ok (400 random games: ${ends.catch} won by a catch, ${ends.plate} on the plate, ${swaps} swaps)`);
})().catch((e) => { console.error(e); process.exit(1); });
