'use strict';
// The Monopoly table over fake sockets: hello, token picks, start, one move.
const assert = require('assert');
const { EventEmitter } = require('events');
const { createTable } = require('../lib/monopoly/room');
const engine = require('../lib/monopoly/engine');

function memStore() {
  let s = null;
  return {
    current: () => s,
    start: async (players, o) => (s = engine.createGame({ players, seed: 3, shuffleOrder: false, ...o })),
    act: async (pid, a) => { const r = engine.act(s, pid, a); if (r.ok) s = r.state; return r; },
    clear: async () => { s = null; },
  };
}
function sock(identity) {
  const ws = new EventEmitter();
  ws.identity = identity; ws.readyState = 1; ws.got = [];
  ws.send = (d) => ws.got.push(JSON.parse(d));
  ws.ping = () => {};
  ws.last = () => ws.got.filter((m) => m.type === 'state').pop();
  ws.say = (m) => ws.emit('message', Buffer.from(JSON.stringify(m)));
  return ws;
}
const tick = () => new Promise((r) => setTimeout(r, 5));

(async () => {
  const wss = new EventEmitter(); wss.clients = new Set();
  const table = createTable({ store: memStore() });
  table.attach(wss);
  const h = sock({ id: 'player-hayden', name: 'Hayden' });
  const r = sock({ id: 'player-rachel', name: 'Rachel' });
  const stranger = sock({ id: 'player-x', name: 'X' });
  for (const w of [h, r, stranger]) { wss.emit('connection', w); w.say({ type: 'hello', id: 'player-rachel' }); }
  await tick();
  assert.strictEqual(h.last().me, 'player-hayden', 'the cookie, not the page, says who you are');
  assert.strictEqual(r.last().me, 'player-rachel');
  assert.ok(!stranger.last() && stranger.got[0].type === 'error');
  assert.deepStrictEqual(table.online().sort(), ['Hayden', 'Rachel']);

  h.say({ type: 'pick', token: 'pills' }); await tick();
  r.say({ type: 'pick', token: 'pills' }); await tick();
  assert.strictEqual(r.got.pop().error, 'that one’s taken');
  assert.strictEqual(h.last().rules.limitedBuildings, false, 'unlimited houses unless switched');
  r.say({ type: 'rules', limitedBuildings: true }); await tick();
  assert.strictEqual(h.last().rules.limitedBuildings, true, 'both players see the switch');
  h.say({ type: 'start' }); await tick();
  const g = h.last().game;
  assert.strictEqual(g.players.find((p) => p.id === 'player-hayden').token, 'pills');
  assert.ok(g.players.find((p) => p.id === 'player-rachel').token, 'unpicked tokens are handed out');
  assert.strictEqual(g.options.limitedBuildings, true);
  r.say({ type: 'rules', limitedBuildings: false }); await tick();
  assert.strictEqual(h.last().rules.limitedBuildings, true, 'locked once the game is going');
  assert.strictEqual(g.decks.chest, 16, 'deck order stays on the server');

  const first = g.players[g.current].id;
  const [mover, other] = first === 'player-hayden' ? [h, r] : [r, h];
  assert.deepStrictEqual(mover.last().legal, [{ type: 'roll' }]);
  other.say({ type: 'act', action: { type: 'roll' } }); await tick();
  assert.strictEqual(other.got.pop().type, 'error');
  mover.say({ type: 'act', action: { type: 'roll' } }); await tick();
  assert.ok(h.last().events.some((e) => e.type === 'rolled'));
  assert.strictEqual(h.last().game.players.find((p) => p.id === first).pos, r.last().game.players.find((p) => p.id === first).pos);

  h.say({ type: 'start' }); await tick();
  assert.strictEqual(h.got.pop().error, 'a game is already going');
  r.say({ type: 'newGame' }); await tick();
  assert.strictEqual(h.last().game, null);
  console.log('monopoly room ok');
})().catch((e) => { console.error(e); process.exit(1); });
