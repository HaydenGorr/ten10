'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const E = require('../lib/doggy-paddle/engine');
const { createTable } = require('../lib/doggy-paddle/room');
const { open } = require('../lib/monopoly/store');
const R = E.rules;

const PLAYERS = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
const rng = (seed) => (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 4294967296) * n); };
const ok = (g, id, a) => { const r = E.act(g, id, a, rng(5)); assert.ok(r.ok, r.error); return r.state; };
const no = (g, id, a, why) => { const r = E.act(g, id, a); assert.ok(!r.ok); if (why) assert.match(r.error, why); assert.strictEqual(r.state, g); };
const take = (from, kind, to) => ({ type: 'take', from, kind, to });
// a table set by hand, a to move; `pool` lists laid spaces as [row, col]
function setup({ floats = [], loose = [], duck = true, a = {}, b = {} }) {
  const g = E.createGame({ players: PLAYERS, pick: rng(1) });
  Object.assign(g, { floats: [0, 1, 2, 3, 4].map((i) => floats[i] || []), loose, duck, turn: 0, starter: 0 });
  [a, b].forEach((given, i) => {
    const { pool = [], ...rest } = given;
    Object.assign(g.players[i], rest);
    for (const [r, c] of pool) g.players[i].pool[r][c] = true;
  });
  return g;
}

/* ---------- the pool: each kind once in every row and column ---------- */
for (let i = 0; i < 5; i++) {
  assert.strictEqual(new Set([0, 1, 2, 3, 4].map((j) => R.kindAt(i, j))).size, 5);
  assert.strictEqual(new Set([0, 1, 2, 3, 4].map((j) => R.kindAt(j, i))).size, 5);
  for (const k of R.KINDS) assert.strictEqual(R.kindAt(i, R.colOf(i, k)), k);
}

/* ---------- the deal ---------- */
{
  const g = E.createGame({ players: PLAYERS });
  assert.deepStrictEqual(g.floats.map((f) => f.length), [4, 4, 4, 4, 4]);
  assert.strictEqual(g.bag.length, 80);
  const v = E.viewFor(g, 'b');
  assert.ok(!('bag' in v) && !('used' in v), 'nobody can peek in the bag');
  assert.strictEqual(v.me, 1);
}

/* ---------- taking ---------- */
{
  const g = setup({ floats: [['palm', 'palm', 'fish', 'shell'], ['lemon', 'lemon', 'lemon', 'lemon']] });
  no(g, 'b', take(0, 'palm', 3), /not your turn/);
  no(g, 'x', take(0, 'palm', 3), /not in this game/);
  for (const bad of [null, {}, take(0, 'lemon', 1), take(2, 'palm', 1), take('loose', 'palm', 1), take(0, 'palm', 5), take(0, 'palm', -1), take(0, 'palm', '1'), take(-1, 'palm', 1), take(9, 'palm', 1), take('length', 'palm', 1), take(0, 'nope', 1)]) no(g, 'a', bad, /isn’t possible/);

  // the rest of the float tips into the open water; spares fall in the puddles
  let n = ok(g, 'a', take(0, 'palm', 0));
  assert.deepStrictEqual(n.floats[0], []);
  assert.deepStrictEqual(n.loose, ['fish', 'shell']);
  assert.deepStrictEqual(n.players[0].steps[0], { kind: 'palm', count: 1 });
  assert.deepStrictEqual(n.players[0].puddles, ['palm']);
  assert.deepStrictEqual([n.turn, n.duck, g.floats[0].length], [1, true, 4]);

  // first into the open water gets the duck, before any spares; the next one doesn't
  n = ok(n, 'b', take('loose', 'fish', 'puddles'));
  assert.deepStrictEqual(n.players[1].puddles, ['duck', 'fish']);
  n = ok(n, 'a', take('loose', 'shell', 1));
  assert.deepStrictEqual(n.players[0].puddles, ['palm']);
  // the last tiles end the round, and whoever had the duck starts the next
  n = ok(n, 'b', take(1, 'lemon', 4));
  assert.deepStrictEqual([n.round, n.turn, n.starter, n.duck], [2, 1, 1, true]);
}

/* ---------- which step ---------- */
{
  const g = setup({
    floats: [['fish', 'fish', 'fish', 'palm']],
    a: { pool: [[2, R.colOf(2, 'fish')]], steps: [{ kind: 'fish', count: 1 }, { kind: 'lemon', count: 1 }, null, { kind: 'fish', count: 2 }, null] },
  });
  no(g, 'a', take(0, 'fish', 0), /full/);
  no(g, 'a', take(0, 'fish', 1), /collecting lemons/);
  no(g, 'a', take(0, 'fish', 2), /already has its fish/);
  const n = ok(g, 'a', take(0, 'fish', 3));
  assert.deepStrictEqual(n.players[0].steps[3], { kind: 'fish', count: 4 });
  assert.deepStrictEqual(n.players[0].puddles, ['fish']);
}

/* ---------- seven puddles and no more ---------- */
{
  const g = setup({ loose: ['lemon', 'lemon', 'lemon', 'palm'], a: { puddles: Array(5).fill('fish') } });
  let n = ok(g, 'a', take('loose', 'lemon', 'puddles'));
  assert.deepStrictEqual(n.players[0].puddles.slice(5), ['duck', 'lemon']);
  assert.strictEqual(n.used.length, 2);
  n = ok(setup({ loose: ['lemon', 'palm'], a: { puddles: Array(7).fill('fish') } }), 'a', take('loose', 'lemon', 2));
  assert.deepStrictEqual([n.starter, n.players[0].puddles.length], [0, 7], 'a duck with no puddle still starts');
}

/* ---------- scoring ---------- */
{
  const palm = R.colOf(2, 'palm'); // the middle column
  assert.strictEqual(palm, 2);
  const score = (pool, extra = {}) => {
    const g = setup({ loose: ['palm'], duck: false, a: { score: 10, pool, steps: [null, null, { kind: 'palm', count: 2 }, null, null], ...extra } });
    const n = ok(g, 'a', take('loose', 'palm', 2));
    assert.ok(n.players[0].pool[2][2] && n.players[0].steps[2] === null);
    return n;
  };
  assert.strictEqual(score([]).players[0].score, 11);
  assert.strictEqual(score([[1, 1], [0, 2], [2, 4]]).players[0].score, 11, 'corners and gaps don’t join');
  assert.strictEqual(score([[2, 1]]).players[0].score, 12);
  assert.strictEqual(score([[1, 2], [3, 2]]).players[0].score, 13);
  const both = score([[2, 0], [2, 1], [2, 3], [1, 2], [3, 2]]);
  assert.strictEqual(both.players[0].score, 17, 'four across and three down');
  assert.deepStrictEqual(both.tally.seats[0].laid, [{ row: 2, col: 2, kind: 'palm', points: 7 }]);
  assert.strictEqual(both.tally.seats[0].before.score, 10);
  assert.strictEqual(both.used.filter((k) => k === 'palm').length, 2);

  // puddles: 1 1 2 2 2 3 3, never below zero, and the duck never goes in the bag
  assert.strictEqual(score([], { puddles: ['duck', 'fish', 'fish', 'fish', 'fish'] }).players[0].score, 3);
  const zero = score([], { score: 2, puddles: Array(7).fill('fish') });
  assert.deepStrictEqual([zero.players[0].score, zero.tally.seats[0].lost, zero.players[0].puddles.length], [0, 3, 0]);

  // top step first, so a tile counts the one laid just above it
  const g = setup({ loose: ['fish'], duck: false, a: { steps: [null, { kind: R.kindAt(1, 2), count: 2 }, { kind: 'palm', count: 3 }, { kind: 'shell', count: 2 }, null] } });
  const n = ok(g, 'a', take('loose', 'fish', 'puddles'));
  assert.deepStrictEqual(n.tally.seats[0].laid.map((l) => l.points), [1, 2]);
  assert.deepStrictEqual(n.players[0].steps[3], { kind: 'shell', count: 2 }, 'unfinished steps stay');
}

/* ---------- the end ---------- */
{
  const row = (r, n = 5) => Array.from({ length: n }, (_, c) => [r, c]);
  const last = (a, b) => ok(setup({ loose: ['palm'], duck: false, a: { score: 20, ...a }, b: { score: 20, ...b } }), 'a', take('loose', 'palm', 'puddles'));
  // a row finished on this very turn ends it
  const k = R.kindAt(0, 4);
  let n = ok(setup({ loose: [k], duck: false, a: { pool: row(0, 4) } }), 'a', take('loose', k, 0));
  assert.deepStrictEqual([n.phase, n.result.winner, n.players[0].score], ['over', 0, 7]);
  no(n, 'b', take(0, 'palm', 0), /over/);
  // a full column alone does not
  assert.strictEqual(last({ pool: [0, 1, 2, 3, 4].map((r) => [r, 1]) }, {}).phase, 'play');
  // 2 a row, 7 a column, 10 a kind
  n = last({ pool: [...row(0), ...[1, 2, 3, 4].map((r) => [r, 0]), ...[1, 2, 3, 4].map((r) => [r, R.colOf(r, 'fish')])] }, {});
  assert.deepStrictEqual(n.result.scores[0], { points: 19, rows: 1, columns: 1, kinds: 1, total: 38 });
  // level: most rows, then shared
  n = last({ score: 21, pool: row(0) }, { score: 18, pool: [...row(0), ...row(1)] });
  assert.deepStrictEqual([n.result.scores[0].total, n.result.scores[1].total, n.result.winner, n.result.decidedBy], [22, 22, 1, 'rows']);
  n = last({ score: 21, pool: row(0) }, { pool: row(3) });
  assert.deepStrictEqual([n.result.winner, n.result.decidedBy], [null, null]);
}

/* ---------- random games: no tile lost, always a move, always an end ---------- */
let rounds = 0;
const GAMES = 300;
for (let s = 0; s < GAMES; s++) {
  const pick = rng(s);
  let g = E.createGame({ players: PLAYERS, pick });
  for (let step = 0; g.phase === 'play'; step++) {
    assert.ok(step < 3000);
    const seat = g.players[g.turn];
    const moves = [];
    for (const from of [0, 1, 2, 3, 4, 'loose']) for (const kind of R.KINDS) for (const to of [0, 1, 2, 3, 4, 'puddles']) if (!R.problem(g, seat, take(from, kind, to))) moves.push(take(from, kind, to));
    assert.ok(moves.length);
    const good = moves.filter((m) => m.to !== 'puddles');
    const from = good.length && pick(10) ? good : moves;
    const r = E.act(g, seat.id, from[pick(from.length)], pick);
    assert.ok(r.ok, r.error);
    g = r.state;
    const all = [...g.bag, ...g.used, ...g.loose, ...g.floats.flat()];
    for (const p of g.players) {
      assert.ok(p.score >= 0 && p.puddles.length <= 7);
      p.pool.forEach((cells, r2) => cells.forEach((on, c) => on && all.push(R.kindAt(r2, c))));
      p.steps.forEach((st, i) => { if (st) { assert.ok(st.count <= i + 1); all.push(...Array(st.count).fill(st.kind)); } });
      all.push(...p.puddles.filter((t) => t !== 'duck'));
    }
    for (const k of R.KINDS) assert.strictEqual(all.filter((t) => t === k).length, 20);
  }
  rounds += g.round;
}

/* ---------- the live table, saved to a file ---------- */
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doggy-paddle-'));
  const opts = { databaseUrl: '', dir, rules: E, name: 'doggy_paddle' };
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
    for (const w of [h, r]) await w.say({ type: 'hello', id: 'player-rachel' });
    assert.strictEqual(h.last().me, 'player-hayden', 'the cookie, not the page, says who you are');
    assert.deepStrictEqual(table.online().sort(), ['Hayden', 'Rachel']);
    await h.say({ type: 'start' });
    const g = h.last().game;
    const [mover, waiter] = g.turn === g.me ? [h, r] : [r, h];
    const move = take(0, g.floats[0][0], 4);
    await waiter.say({ type: 'act', action: move });
    assert.match(waiter.last().error, /not your turn/);
    await mover.say({ type: 'act', action: move });
    assert.strictEqual(waiter.last().game.last.to, 4);
    await h.say({ type: 'start' });
    assert.match(h.last().error, /already going/);
    assert.strictEqual((await open(opts)).current().seq, 1, 'the game survives a restart');
    await r.say({ type: 'start', fresh: true });
    assert.deepStrictEqual([h.last().game.phase, h.last().game.seq], ['play', 0], 'a new game can start mid-game');
    assert.deepStrictEqual(h.got[h.got.length - 2], { type: 'restarted', by: 'player-rachel' });
    assert.ok(!r.got.some((m) => m.type === 'restarted'), 'only the other player is told');
    await r.say({ type: 'quit' });
    assert.strictEqual(h.last().game, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(`doggy paddle ok (${GAMES} random games, ${(rounds / GAMES).toFixed(1)} rounds each)`);
})().catch((e) => { console.error(e); process.exit(1); });
