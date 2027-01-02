'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const E = require('../lib/crumb-trail/engine');
const { createTable } = require('../lib/table');
const { open } = require('../lib/monopoly/store');
const R = E.rules;

const PLAYERS = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
const rng = (seed) => { let s = seed + 1; return (n) => (s = (s * 48271) % 2147483647) % n; };
const setup = (over = {}) => ({ ...E.createGame({ players: PLAYERS, pick: () => 0 }), ...over });
const trail = (...p) => ({ type: 'trail', path: p });
const ok = (g, who, a) => { const r = E.act(g, who, a); assert.ok(r.ok, r.error); return r.state; };
const no = (g, who, a, why) => { const r = E.act(g, who, a); assert.ok(!r.ok); assert.match(r.error, why); assert.strictEqual(r.state, g); };
// a board from a map of cell to biscuits, bottom first
const board = (cells) => Array.from({ length: 16 }, (_, c) => (cells[c] ? cells[c].split(' ') : []));

/* ---------- the start ---------- */
{
  const g = setup();
  assert.deepStrictEqual(g.stacks.map((s) => s.length), [2, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 2]);
  assert.deepStrictEqual(g.left.map((l) => l.length), [8, 8]);
  assert.deepStrictEqual(R.choices(g), [0, 3, 12, 15], 'only stacks can be lifted');
}

/* ---------- laying a trail ---------- */
{
  const g = setup(), n = ok(g, 'a', trail(0, 1, 5, 4));
  assert.deepStrictEqual([n.stacks[0], n.stacks[1], n.stacks[5], n.stacks[4]], [[], ['N0'], ['N1'], ['H7']], 'bottom first, yours last');
  assert.deepStrictEqual([n.left[0].length, n.turn, n.seq, n.lifted], [7, 1, 1, null]);
  assert.deepStrictEqual(g, setup(), 'the old state is untouched');
  assert.deepStrictEqual(ok(g, 'a', trail(3, 2, 6, 7)).stacks[7], ['H7']);
  no(g, 'b', trail(0, 1, 5, 4), /not your turn/);
  no(g, 'x', trail(0, 1, 5, 4), /not in this game/);
  no(g, 'a', trail(5, 1, 2, 3), /isn’t allowed/); // nothing there
  no(g, 'a', trail(0, 5, 6, 7), /isn’t allowed/); // diagonal
  no(g, 'a', trail(3, 4, 5, 6), /isn’t allowed/); // off the edge and round
  no(g, 'a', trail(0, 1, 0, 1), /isn’t allowed/); // straight back to the start
  no(g, 'a', trail(0, 1, 5, 1), /isn’t allowed/); // straight back
  no(g, 'a', trail(0, 1, 5), /every biscuit/);
  no(g, 'a', trail(0, 1, 5, 6, 7), /too long/);
  for (const junk of [null, 5, {}, trail(), trail(0), { type: 'trail', path: 'ab' }, trail('0', 1, 5, 4), trail(null, 1), trail(0, '__proto__', 1, 2)]) no(g, 'a', junk, /./);
  const tall = setup({ stacks: board({ 0: 'N0 N1 R7 H7' }) });
  assert.deepStrictEqual(ok(tall, 'a', trail(0, 1, 5, 4, 0, 1)).stacks[1], ['N0', 'H7'], 'circling round is fine');
}

/* ---------- winning ---------- */
{
  // lifting 11 with your biscuit: N1 goes to 7, yours to 3, completing the top row
  let g = setup({ stacks: board({ 0: 'H7', 1: 'N0 H6', 2: 'H5', 11: 'N1' }), left: [['H0'], ['R0']] });
  let n = ok(g, 'a', trail(11, 7, 3));
  assert.deepStrictEqual([n.phase, n.result, n.players[0].wins], ['over', { winner: 0, line: [0, 1, 2, 3] }, 1]);
  no(n, 'b', trail(0, 4, 5), /over/);
  assert.deepStrictEqual(E.carry(n), { wins: { a: 1, b: 0 } });
  assert.strictEqual(E.createGame({ players: PLAYERS, ...E.carry(n) }).players[0].wins, 1);

  // uncovering or placing the other player's line gives it to them
  g = setup({ stacks: board({ 0: 'R7', 5: 'R6', 10: 'R5', 11: 'R4' }), left: [['H0'], ['R0']] });
  n = ok(g, 'a', trail(11, 15, 14));
  assert.deepStrictEqual(n.result, { winner: 1, line: [0, 5, 10, 15] });

  // both at once goes to whoever moved
  n = ok(setup({ stacks: board({ 8: 'R7', 9: 'R6', 10: 'R5', 12: 'H7', 13: 'H6', 14: 'H5', 7: 'R4' }), left: [['H0'], ['R0']] }), 'a', trail(7, 11, 15));
  assert.strictEqual(n.result.winner, 0);
  assert.ok(R.lineOf(n, 1), 'the other line was there too');

  // four in one stack is not a line, and the last biscuit without a line is a draw
  g = setup({ stacks: board({ 0: 'H7 H6 H5 H4', 15: 'N0' }), left: [['H0'], []] });
  assert.deepStrictEqual(ok(g, 'a', trail(15, 14, 13)).result, { winner: null, line: [] });
}

/* ---------- random games: no biscuit is lost and every game ends ---------- */
const ends = { 0: 0, 1: 0, null: 0 };
for (let s = 0; s < 500; s++) {
  const pick = rng(s);
  let g = E.createGame({ players: PLAYERS, pick });
  while (g.phase === 'play') {
    let d = g; const p = [];
    do { const c = R.choices(d), to = c[pick(c.length)]; p.push(to); d = R.tap(d, to); } while (d.lifted);
    g = ok(g, PLAYERS[g.turn].id, trail(...p));
    assert.strictEqual(new Set([...g.stacks.flat(), ...g.left.flat()]).size, 24);
    assert.ok(g.seq <= 16);
  }
  ends[g.result.winner]++;
}
assert.ok(ends[0] && ends[1] && ends.null, 'every ending came up');

/* ---------- the live table, saved to a file ---------- */
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crumb-'));
  const opts = { databaseUrl: '', dir, rules: E, name: 'crumb_trail' };
  try {
    const store = await open(opts);
    const table = createTable({ rules: E, name: 'crumb_trail', store });
    const wss = Object.assign(new EventEmitter(), { clients: new Set() });
    table.attach(wss);
    const sock = async (id) => {
      const ws = Object.assign(new EventEmitter(), { identity: { id }, readyState: 1, got: [], ping() {}, send: (d) => ws.got.push(JSON.parse(d)) });
      ws.say = async (m) => { ws.emit('message', Buffer.from(JSON.stringify(m))); await new Promise((r) => setTimeout(r, 15)); };
      ws.last = () => ws.got[ws.got.length - 1];
      wss.emit('connection', ws);
      await ws.say({ type: 'hello' });
      return ws;
    };
    const h = await sock('player-hayden'), r = await sock('player-rachel');
    await h.say({ type: 'start' });
    const [mover, waiter] = h.last().game.turn === h.last().game.me ? [h, r] : [r, h];
    await waiter.say({ type: 'act', action: trail(0, 1, 5, 4) });
    assert.match(waiter.last().error, /not your turn/);
    await mover.say({ type: 'act', action: trail(0, 1, 5, 4) });
    assert.deepStrictEqual(waiter.last().game.last.path, [0, 1, 5, 4]);
    assert.strictEqual((await open(opts)).current().seq, 1, 'the game survives a restart');
    const was = h.last().game.id;
    await r.say({ type: 'start', fresh: true });
    assert.deepStrictEqual([h.last().game.seq, h.last().game.id === was], [0, false]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(`crumb trail ok (500 random games: ${ends[0]} and ${ends[1]} won, ${ends.null} drawn)`);
})().catch((e) => { console.error(e); process.exit(1); });
