'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { EventEmitter } = require('events');
const CARDS = require('../public/not-the-bath/cards');
const E = require('../lib/not-the-bath/engine');
const { open } = require('../lib/monopoly/store');
const { createTable } = require('../lib/table');

const PLAYERS = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
const rng = (seed) => { let x = seed + 1; return (n) => { x = (x * 48271) % 2147483647; return x % n; }; };
const tally = (list) => list.reduce((t, c) => ({ ...t, [c]: (t[c] || 0) + 1 }), {});
const ok = (g, who, action, now = 0) => { const before = JSON.stringify(g), r = E.act(g, who, action, { pick: rng(5), now }); assert.ok(r.ok, r.error); assert.strictEqual(JSON.stringify(g), before); return r.state; };
const no = (g, who, action, why, now = 0) => { const r = E.act(g, who, action, { now }); assert.ok(!r.ok); assert.match(r.error, why); };
const setup = (a, b, deck, more) => { const g = E.createGame({ players: PLAYERS }); g.players[0].hand = a; g.players[1].hand = b; return Object.assign(g, { deck, turn: 0 }, more); };
const play = (g, who, card, more) => { const n = ok(g, who, { type: 'play', card, ...more }); return ok(n, who === 'a' ? 'b' : 'a', { type: 'allow', n: n.pending.n }); };

/* the deck matches the rulebook: 56 cards */
const like = {};
for (const c of Object.values(CARDS)) like[c.as] = (like[c.as] || 0) + c.count;
assert.deepStrictEqual(like, { 'Exploding Kitten': 4, Defuse: 6, 'Attack (2x)': 4, Skip: 4, Favor: 4, Shuffle: 4, 'See the Future (3x)': 5, Nope: 5, 'cat card': 20 });

/* two-player setup: 8 cards each with at least one Defuse, 35 to draw with one Kitten and no more than four Defuses about */
for (let i = 0; i < 50; i++) {
  const g = E.createGame({ players: PLAYERS, pick: rng(i) });
  assert.ok(g.players.every((p) => p.hand.length === 8 && p.hand.includes('bed') && !p.hand.includes('bath')));
  assert.strictEqual(g.deck.length, 35);
  const all = tally([...g.deck, ...g.players.flatMap((p) => p.hand)]);
  for (const [id, c] of Object.entries(CARDS)) assert.strictEqual(all[id], id === 'bath' ? 1 : id === 'bed' ? 4 : c.count, id);
}

let g, n;
/* drawing ends the turn; only the drawer learns the card */
g = setup(['ball'], ['duck'], ['sock', 'bath']);
no(g, 'b', { type: 'draw' }, /not your turn/);
n = ok(g, 'a', { type: 'draw' });
assert.deepStrictEqual([n.turn, n.players[0].hand], [1, ['ball', 'sock']]);
assert.strictEqual(E.viewFor(n, 'a').log[0].card, 'sock');
assert.ok(!JSON.stringify(E.viewFor(n, 'b')).includes('sock'));

/* Attack: two turns, and they stack with what is still owed */
g = setup(['tug', 'tug', 'stay'], ['tug', 'tug', 'stay'], Array(9).fill('ball').concat('bath'));
n = play(g, 'a', 'tug');
assert.deepStrictEqual([n.turn, n.turns], [1, 2]);
assert.deepStrictEqual((({ turn, turns }) => [turn, turns])(play(n, 'b', 'stay')), [1, 1], 'a Skip ends one of the two');
const back = play(n, 'b', 'tug');
assert.deepStrictEqual([back.turn, back.turns], [0, 4]);
assert.strictEqual(play(back, 'a', 'tug').turns, 6);
n = ok(n, 'b', { type: 'draw' });
assert.deepStrictEqual([n.turn, n.turns], [1, 1]);
assert.deepStrictEqual((({ turn, turns }) => [turn, turns])(play(n, 'b', 'tug')), [0, 3], 'the last owed turn still counts');
n = ok(n, 'b', { type: 'draw' });
assert.deepStrictEqual([n.turn, n.turns, n.attacked], [0, 1, false]);

/* See the Future: three cards in order, for one player's eyes, gone after a shuffle */
g = setup(['sniff', 'zoomies'], ['duck'], ['stay', 'tug', 'bath', 'ball']);
n = play(g, 'a', 'sniff');
assert.deepStrictEqual(E.viewFor(n, 'a').peek, ['stay', 'tug', 'bath']);
assert.strictEqual(E.viewFor(n, 'b').peek, null);
assert.deepStrictEqual(n.deck, g.deck);
assert.strictEqual(n.turn, 0);
n = play(n, 'a', 'zoomies');
assert.strictEqual(n.peek, null);
assert.deepStrictEqual(tally(n.deck), tally(g.deck));

/* Favor: they pick the card */
g = setup(['eyes'], ['duck', 'bed'], ['bath']);
n = play(g, 'a', 'eyes');
no(n, 'a', { type: 'draw' }, /Wait for them/);
n = ok(n, 'b', { type: 'give', card: 'duck' });
assert.deepStrictEqual([n.players[0].hand, n.players[1].hand, n.turn], [['duck'], ['bed'], 0]);

/* pairs and threes of any card, ignoring what the card says */
g = setup(['tug', 'tug', 'ball', 'ball', 'ball', 'duck'], ['bed', 'stay'], ['bath']);
no(g, 'a', { type: 'play', card: 'ball' }, /on its own/);
no(g, 'a', { type: 'play', card: 'duck', size: 2 }, /don’t have/);
no(g, 'a', { type: 'play', card: 'ball', size: 3 }, /Name a card/);
no(g, 'a', { type: 'play', card: 'ball', size: 3, want: 'bath' }, /Name a card/);
n = play(g, 'a', 'tug', { size: 2 });
assert.deepStrictEqual([n.turn, n.players[0].hand.length, n.players[1].hand.length], [0, 5, 1]);
n = play(g, 'a', 'ball', { size: 3, want: 'bed' });
assert.deepStrictEqual(n.players.map((p) => p.hand), [['tug', 'tug', 'duck', 'bed'], ['stay']]);
n = play(g, 'a', 'ball', { size: 3, want: 'sock' });
assert.deepStrictEqual(n.players.map((p) => p.hand), [['tug', 'tug', 'duck'], ['bed', 'stay']]);

/* Nope, and Nope on a Nope */
g = setup(['tug', 'leave'], ['leave'], ['ball', 'bath']);
n = ok(g, 'a', { type: 'play', card: 'tug' });
no(n, 'a', { type: 'leave', n: n.pending.n }, /can’t answer/);
no(n, 'a', { type: 'carry', n: n.pending.n }, /moment to answer/, E.WINDOW - 1);
assert.strictEqual(ok(n, 'a', { type: 'carry', n: n.pending.n }, E.WINDOW).turns, 2);
const first = n.pending.n;
n = ok(n, 'b', { type: 'leave', n: first });
no(n, 'a', { type: 'allow', n: first }, /passed/);
let m = ok(n, 'a', { type: 'allow', n: n.pending.n });
assert.deepStrictEqual([m.turn, m.turns, m.discard], [0, 1, ['tug', 'leave']], 'a stopped card is lost');
n = ok(n, 'a', { type: 'leave', n: n.pending.n });
n = ok(n, 'b', { type: 'allow', n: n.pending.n });
assert.deepStrictEqual([n.turn, n.turns], [1, 2]);

/* the Kitten: a Defuse puts it back anywhere in secret and ends one turn; without one you lose */
g = setup(['bed', 'duck'], ['ball'], ['bath', 'sock', 'stay'], { turns: 2, attacked: true });
n = ok(g, 'a', { type: 'draw' });
no(n, 'b', { type: 'leave' }, /dealing/);
no(n, 'a', { type: 'draw' }, /Pick a place/);
no(n, 'a', { type: 'hide', at: 3 }, /Pick a place/);
m = ok(n, 'a', { type: 'hide', at: 2 });
assert.deepStrictEqual([m.deck, m.turn, m.turns, m.discard], [['sock', 'stay', 'bath'], 0, 1, ['bed']]);
assert.ok(!/"at"/.test(JSON.stringify(E.viewFor(m, 'b'))));
m = ok(n, 'a', { type: 'washed' });
assert.deepStrictEqual([m.phase, m.result.winner, m.players[1].wins], ['over', 1, 1]);
m = ok(setup(['duck'], ['ball'], ['bath']), 'a', { type: 'draw' });
assert.deepStrictEqual([m.phase, m.result.winner, m.players[0].hand], ['over', 1, []]);
no(m, 'b', { type: 'draw' }, /over/);

/* random games: no card is lost and every game ends */
const wins = [0, 0];
for (let seed = 0; seed < 400; seed++) {
  const pick = rng(seed * 7919);
  g = E.createGame({ players: PLAYERS, pick });
  const all = JSON.stringify(Object.entries(tally([...g.deck, ...g.players.flatMap((p) => p.hand)])).sort());
  while (g.phase === 'play') {
    const p = g.pending, who = p ? (p.kind === 'play' ? p.asks : p.by) : g.turn, hand = g.players[who].hand, any = hand[pick(hand.length || 1)];
    const tries = !p ? [{ type: 'play', card: any, size: 1 + pick(3), want: 'bed' }, { type: 'draw' }]
      : p.kind === 'play' ? [{ type: pick(2) ? 'leave' : 'allow', n: p.n }, { type: 'allow', n: p.n }]
        : p.kind === 'give' ? [{ type: 'give', card: any }] : [{ type: 'hide', at: pick(g.deck.length + 1) }];
    const r = tries.map((a) => E.act(g, PLAYERS[who].id, a, { pick })).find((x) => x.ok);
    g = r.state;
    const held = g.pending && g.pending.kind === 'bath' ? ['bath'] : [];
    assert.strictEqual(JSON.stringify(Object.entries(tally([...g.deck, ...g.discard, ...held, ...g.players.flatMap((x) => x.hand)])).sort()), all);
    assert.ok(g.seq < 400);
  }
  wins[g.result.winner]++;
}
assert.ok(wins[0] && wins[1]);

/* the live table, saved to a file */
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bath-'));
  const opts = { databaseUrl: '', dir, rules: E, name: 'not_the_bath' };
  try {
    const store = await open(opts);
    const wss = Object.assign(new EventEmitter(), { clients: new Set() });
    createTable({ rules: E, name: 'not_the_bath', store }).attach(wss);
    const sock = async (id) => {
      const ws = Object.assign(new EventEmitter(), { identity: { id }, readyState: 1, got: [], ping() {}, send: (d) => ws.got.push(JSON.parse(d)) });
      ws.say = async (x) => { ws.emit('message', Buffer.from(JSON.stringify(x))); await new Promise((r) => setTimeout(r, 15)); };
      ws.last = () => ws.got[ws.got.length - 1];
      wss.emit('connection', ws);
      await ws.say({ type: 'hello' });
      return ws;
    };
    const h = await sock('player-hayden'), r = await sock('player-rachel');
    await h.say({ type: 'start' });
    for (const ws of [h, r]) { const v = ws.last().game; assert.ok(v.hand.length === 8 && !v.deck && v.players.every((p) => !p.hand)); }
    const mover = h.last().game.turn === h.last().game.me ? h : r;
    await mover.say({ type: 'act', action: { type: 'draw' } });
    assert.strictEqual((await open(opts)).current().seq, 1, 'the game survives a restart');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(`not the bath ok (400 random games, ${wins.join(' to ')})`);
})().catch((e) => { console.error(e); process.exit(1); });
