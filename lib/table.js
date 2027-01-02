'use strict';
// One standing table for Hayden and Rachel, over a websocket, for any two-player game.
// The game is saved between visits by the shared store (lib/monopoly/store.js).
//
//   const table = createTable({ rules: engine, name: 'my_game' });
//   table.attach(webSocketServer);
//   table.online()  -> names of who is there, for the home page
//
// rules needs createGame({ players, ...options }), act(state, playerId, action) and
// viewFor(state, playerId), and a state of { version: 1, phase, players } where phase 'over'
// means a new game may start. Optional: options (extra createGame options) and
// rules.carry(state), which adds what the next game keeps from the last (finished or dropped).

const { open } = require('./monopoly/store');

const PEOPLE = { 'player-hayden': 'Hayden', 'player-rachel': 'Rachel' };

function createTable({ rules, name, options = {}, store: given } = {}) {
  let store = given || null;
  const ready = given ? Promise.resolve(given) : open({ rules, name }).then((s) => (store = s));
  ready.catch((e) => console.error(name + ' store failed to open', e));
  const sockets = new Set();
  let queue = Promise.resolve();

  const online = () => [...new Set([...sockets].map((ws) => ws.seat).filter(Boolean))];
  const send = (ws, obj) => ws.readyState === 1 && ws.send(JSON.stringify(obj));
  const error = (ws, text) => send(ws, { type: 'error', error: text });

  function broadcast() {
    const g = store && store.current();
    for (const ws of sockets) {
      if (ws.seat) send(ws, { type: 'state', me: ws.seat, people: PEOPLE, online: online(), game: g ? rules.viewFor(g, ws.seat) : null });
    }
  }

  async function handle(ws, msg) {
    await ready;
    if (msg.type === 'hello') {
      // the site cookie says who you are; with the gate off (local dev, tests) the page may say
      let id = ws.identity && ws.identity.id;
      if (!id && ws.identity === null) id = msg.id;
      if (!Object.hasOwn(PEOPLE, id)) return error(ws, 'who are you?');
      ws.seat = id;
      return broadcast();
    }
    if (!ws.seat) return;
    const g = store.current();
    if (msg.type === 'start') {
      const going = g && g.phase !== 'over';
      if (going && !msg.fresh) return error(ws, 'A game is already going.'); // fresh: drop it and deal again (the page asks first)
      await store.start(Object.entries(PEOPLE).map(([id, who]) => ({ id, name: who })), { ...options, ...(g && rules.carry ? rules.carry(g) : {}) });
      if (going) for (const s of sockets) if (s.seat && s.seat !== ws.seat) send(s, { type: 'restarted', by: ws.seat });
      broadcast();
    } else if (msg.type === 'quit') { // drop the current game and go back to the start
      await store.clear();
      broadcast();
    } else if (msg.type === 'act' && g) {
      const r = await store.act(ws.seat, msg.action);
      r.ok ? broadcast() : error(ws, r.error);
    }
  }

  function attach(wss) {
    wss.on('connection', (ws) => {
      sockets.add(ws);
      ws.isAlive = true;
      ws.on('pong', () => (ws.isAlive = true));
      ws.on('message', (raw) => {
        let msg;
        try { msg = JSON.parse(raw.toString()); } catch { return; }
        if (!msg || typeof msg !== 'object') return;
        // one message at a time, so moves apply in the order they arrived
        queue = queue.then(() => handle(ws, msg)).catch((e) => console.error(name + ' handler error', e));
      });
      ws.on('close', () => { sockets.delete(ws); if (ws.seat) broadcast(); });
      ws.on('error', () => {});
    });
    setInterval(() => {
      for (const ws of wss.clients) {
        if (!ws.isAlive) { ws.terminate(); continue; }
        ws.isAlive = false;
        ws.ping();
      }
    }, 25000).unref();
  }

  return { attach, ready, online: () => online().map((id) => PEOPLE[id]) };
}

module.exports = { createTable };
