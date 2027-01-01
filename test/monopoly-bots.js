'use strict';
// Bot seats: choosing who plays in the lobby, bots taking turns by themselves, and the
// game surviving a bot that misbehaves.
const assert = require('assert');
const { EventEmitter } = require('events');
const { createTable } = require('../lib/monopoly/room');
const { safeAction, pause, drawNames, BOT_NAMES } = require('../lib/monopoly/bots');
const engine = require('../lib/monopoly/engine');

function memStore(seed = 3) {
  let s = null, sent = null;
  return {
    sent: () => sent,
    current: () => s,
    start: async (players, o) => (sent = players, s = engine.createGame({ players, seed, shuffleOrder: false, ...o })),
    act: async (pid, a) => { const r = engine.act(s, pid, a); if (r.ok) s = r.state; return r; },
    clear: async () => { s = null; },
  };
}
function sock(id) {
  const ws = new EventEmitter();
  ws.identity = { id }; ws.readyState = 1; ws.got = [];
  ws.send = (d) => ws.got.push(JSON.parse(d));
  ws.last = () => ws.got.filter((m) => m.type === 'state').pop();
  ws.say = (m) => ws.emit('message', Buffer.from(JSON.stringify(m)));
  return ws;
}
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
async function until(what, ok) {
  for (let k = 0; k < 1000; k++) { if (ok()) return; await tick(2); }
  assert.fail('timed out waiting for ' + what);
}
function table(opts) {
  const wss = new EventEmitter(); wss.clients = new Set();
  const store = memStore();
  createTable({ store, pace: 0, ...opts }).attach(wss);
  const join = async (id) => { const w = sock(id); wss.emit('connection', w); w.say({ type: 'hello' }); await tick(); return w; };
  return { store, join };
}

(async () => {
  // ---- the lobby ----
  {
    const { join, store } = table({ brain: safeAction });
    const h = await join('player-hayden');
    const r = await join('player-rachel');
    assert.deepStrictEqual(h.last().seats, ['player-hayden', 'player-rachel'], 'no bots unless asked for');
    h.say({ type: 'bots', count: 4 }); await tick();
    assert.strictEqual(h.last().seats.length, 2, 'three bots at most');
    h.say({ type: 'bots', count: 3 }); await tick();
    assert.strictEqual(r.last().seats.length, 5, 'both people see the seats');
    h.say({ type: 'seat', id: 'player-rachel', playing: false }); await tick();
    h.say({ type: 'seat', id: 'player-hayden', playing: false }); await tick();
    assert.strictEqual(h.got.pop().error, 'someone has to play');
    h.say({ type: 'bots', count: 0 }); await tick();
    assert.strictEqual(h.got.pop().error, 'you need someone to play against');
    r.say({ type: 'pick', token: 'card' }); await tick();
    assert.deepStrictEqual(h.last().picks, {}, 'no piece for someone sitting out');
    r.say({ type: 'seat', id: 'player-rachel', playing: true }); await tick();
    h.say({ type: 'bots', count: 0 }); await tick();
    h.say({ type: 'seat', id: 'player-rachel', playing: false }); await tick();
    assert.deepStrictEqual(h.last().seats, ['player-hayden', 'bot-1'], 'playing alone brings in a bot');
    r.say({ type: 'seat', id: 'player-rachel', playing: true }); await tick();
    h.say({ type: 'bots', count: 3 }); await tick();
    h.say({ type: 'pick', token: 'bowl' }); await tick();
    assert.strictEqual(h.last().skill, 1, 'bots play their best unless turned down');
    h.say({ type: 'skill', skill: 7 }); h.say({ type: 'skill', skill: '0.1' }); await tick();
    assert.strictEqual(h.last().skill, 1, 'only 0 to 1');
    h.say({ type: 'skill', skill: 0.4 }); await tick();
    assert.strictEqual(r.last().skill, 0.4, 'both people see the slider move');
    const shown = h.last().bots.map((b) => b.name);
    h.say({ type: 'start' }); await tick(0);
    const ps = h.last().game.players;
    assert.deepStrictEqual(ps.map((p) => p.kind), ['human', 'human', 'bot', 'bot', 'bot']);
    assert.deepStrictEqual(store.sent().map((p) => p.skill), [undefined, undefined, 0.4, 0.4, 0.4], 'each bot seat is given the setting');
    assert.strictEqual(ps[0].token, 'bowl');
    assert.strictEqual(new Set(ps.map((p) => p.token)).size, 5, 'five different pieces');
    assert.deepStrictEqual(h.last().bots.map((b) => b.id), ['bot-1', 'bot-2', 'bot-3']);
    assert.deepStrictEqual([...shown].sort(), ['Benj', 'JJ', 'Lorelai'], 'each bot has its own name');
    assert.deepStrictEqual(ps.slice(2).map((p) => p.name), shown, 'the names in the lobby are the names in the game');
    assert.deepStrictEqual(h.last().bots.map((b) => b.name), shown);
    h.say({ type: 'bots', count: 0 }); await tick();
    assert.strictEqual(h.last().game.players.length, 5, 'seats are fixed once the game is going');
  }

  // ---- a person against bots, with the other person watching ----
  // every bot fault below must still end with the turn coming back to the person
  const brains = {
    'stand-in': safeAction,
    throws: () => { throw new Error('boom'); },
    illegal: () => ({ type: 'buy' }),
    'never stops offering': (g, id) => (g.players[g.current].id === id ? { type: 'proposeTrade', to: g.players.find((p) => p.id !== id).id, give: { cash: 1 } } : safeAction(g, id)),
  };
  const quiet = console.error;
  for (const [name, brain] of Object.entries(brains)) {
    if (name !== 'stand-in') console.error = () => {};
    const { store, join } = table({ brain });
    const h = await join('player-hayden');
    const r = await join('player-rachel');
    h.say({ type: 'seat', id: 'player-rachel', playing: false });
    h.say({ type: 'bots', count: 3 });
    h.say({ type: 'start' }); await tick();
    assert.strictEqual(r.last().legal.length, 0, 'watching only');
    const mine = () => engine.legalActions(store.current(), 'player-hayden').length && safeAction(store.current(), 'player-hayden');
    let myRolls = 0;
    await until(`${name}: three turns`, () => {
      const a = mine();
      if (a) { if (a.type === 'roll') myRolls++; h.say({ type: 'act', action: a }); }
      return myRolls > 3;
    });
    assert.ok(h.got.some((m) => m.type === 'state' && m.events.some((e) => e.type === 'rolled' && e.player === 'bot-3')), name + ': bots rolled');
    console.error = quiet;
    h.say({ type: 'newGame' }); await tick();
    const seen = h.got.length; await tick(20);
    assert.strictEqual(h.got.length, seen, 'bots stop when the game is ended');
  }

  // ---- bots wait for an audience ----
  {
    const { store, join } = table({ brain: safeAction });
    const h = await join('player-hayden');
    h.say({ type: 'seat', id: 'player-rachel', playing: false });
    h.say({ type: 'start' }); await tick();
    // leave as the bot's turn comes up
    while (store.current().players[store.current().current].kind === 'human') { h.say({ type: 'act', action: safeAction(store.current(), 'player-hayden') }); await tick(0); if (store.current().players[store.current().current].kind === 'bot') h.emit('close'); }
    await tick(20);
    const left = JSON.stringify(store.current()); await tick(20);
    assert.strictEqual(JSON.stringify(store.current()), left, 'nothing happens while nobody is here');
  }

  // ---- names are drawn at random ----
  const first = new Set(Array.from({ length: 200 }, () => drawNames()['bot-1']));
  assert.deepStrictEqual([...first].sort(), [...BOT_NAMES].sort(), 'any name can come up first');

  // ---- the bots' turns are one step, and people sit together ----
  {
    const seated = Array.from({ length: 20 }, (_, seed) => engine.createGame({ seed, players: ['bot-1', 'a', 'bot-2', 'b', 'bot-3'].map((id) => ({ id, kind: id.length > 1 ? 'bot' : 'human' })) }));
    for (const g of seated) assert.deepStrictEqual(g.players.map((p) => p.kind), ['human', 'human', 'bot', 'bot', 'bot']);
    assert.ok(new Set(seated.map((g) => g.players.map((p) => p.id).join())).size > 5, 'still shuffled among themselves');

    // these bots buy everything, so nothing ever goes to auction
    const brain = (g, id) => (g.phase === 'buy' && g.players[g.current].id === id ? { type: 'buy' } : safeAction(g, id));
    const { join } = table({ brain });
    const h = await join('player-hayden');
    h.say({ type: 'seat', id: 'player-rachel', playing: false });
    h.say({ type: 'bots', count: 3 });
    h.say({ type: 'start' }); await tick();
    for (let k = 0; k < 4 && h.last().legal.some((a) => ['roll', 'buy', 'endTurn'].includes(a.type)); k++) {
      const a = ['endTurn', 'buy', 'roll'].map((t) => h.last().legal.find((x) => x.type === t)).find(Boolean);
      const seen = h.got.length;
      h.say({ type: 'act', action: a }); await tick(40);
      if (a.type !== 'endTurn') continue;
      const states = h.got.slice(seen).filter((m) => m.type === 'state');
      assert.strictEqual(states.length, 2, 'one update for ending the turn, one for all the bots');
      assert.deepStrictEqual([...new Set(states[1].events.filter((e) => e.type === 'rolled').map((e) => e.player))], ['bot-1', 'bot-2', 'bot-3']);
      assert.strictEqual(states[1].game.players[states[1].game.current].id, 'player-hayden', 'and play is back with the person');
      break;
    }
  }

  // ---- an auction a person is in goes one bid at a time ----
  {
    const brain = (g, id) => (g.phase === 'buy' ? (g.players[g.current].id === id ? { type: 'decline' } : null)
      : g.phase === 'auction' ? (!g.auction.active.includes(id) || g.auction.highBidder === id ? null : g.auction.highBid < 60 ? { type: 'bid', amount: g.auction.highBid + 10 } : { type: 'pass' })
        : safeAction(g, id));
    const { store, join } = table({ brain });
    const h = await join('player-hayden');
    h.say({ type: 'seat', id: 'player-rachel', playing: false });
    h.say({ type: 'bots', count: 3 });
    h.say({ type: 'start' });
    await until('an auction', () => {
      const g = store.current();
      if (g && g.phase !== 'auction') { const a = safeAction(g, 'player-hayden'); if (a) h.say({ type: 'act', action: a }); }
      return g && g.phase === 'auction';
    });
    await until('the bots to drop out', () => store.current().auction.active.filter((id) => id !== 'player-hayden').length <= 1);
    await tick(20);
    const bids = h.got.filter((m) => m.type === 'state' && m.events.some((e) => e.type === 'bid'));
    assert.ok(bids.length >= 3 && bids.every((m) => m.events.length === 1), 'every bid is shown by itself');
    assert.strictEqual(store.current().phase, 'auction', 'and the person still gets their say');
    const inIt = store.current();
    assert.ok(pause(inIt, [{ type: 'bid' }]) >= 800 && pause(inIt, [{ type: 'auctionStart' }]) >= 2000, 'time to think');
    inIt.auction.active = inIt.auction.active.filter((id) => id !== 'player-hayden');
    assert.ok(pause(inIt, [{ type: 'bid' }]) <= 300, 'no dawdling once the person is out');
  }
  console.log('monopoly bots ok');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
