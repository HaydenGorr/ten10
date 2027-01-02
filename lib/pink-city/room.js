'use strict';
// The one standing Pink City table for Hayden and Rachel, over a websocket (/pink-city/ws).
// The rules are in engine.js; the game is saved between visits by the shared store.

const engine = require('./engine');
const { open } = require('../monopoly/store');

const PEOPLE = { 'player-hayden': 'Hayden', 'player-rachel': 'Rachel' };

function createTable({ store: given } = {}) {
  let store = given || null;
  const ready = given ? Promise.resolve(given) : open({ rules: engine, name: 'pink_city' }).then((s) => (store = s));
  ready.catch((e) => console.error('pink city store failed to open', e));
  const sockets = new Set();
  let queue = Promise.resolve();

  const online = () => [...new Set([...sockets].map((ws) => ws.seat).filter(Boolean))];
  const send = (ws, obj) => ws.readyState === 1 && ws.send(JSON.stringify(obj));
  const error = (ws, text) => send(ws, { type: 'error', error: text });

  function broadcast() {
    const g = store && store.current();
    for (const ws of sockets) {
      if (!ws.seat) continue;
      send(ws, { type: 'state', me: ws.seat, people: PEOPLE, online: online(), game: g ? engine.viewFor(g, ws.seat) : null });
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
    const id = ws.seat;
    if (!id) return;
    const g = store.current();
    switch (msg.type) {
      case 'start': { // fresh: drop a game that is still going (the page asks first)
        const going = g && g.phase !== 'over';
        if (going && !msg.fresh) return error(ws, 'A game is already going.');
        await store.start(Object.entries(PEOPLE).map(([pid, name]) => ({ id: pid, name })), { randomPrices: true }); // Hayden's house rule
        if (going) for (const s of sockets) if (s.seat && s.seat !== id) send(s, { type: 'restarted', by: id });
        return broadcast();
      }
      case 'quit': // drop the current game and go back to the start
        await store.clear();
        return broadcast();
      case 'act': {
        if (!g) return;
        const r = await store.act(id, msg.action);
        return r.ok ? broadcast() : error(ws, r.error);
      }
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
        queue = queue.then(() => handle(ws, msg)).catch((e) => console.error('pink city handler error', e));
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
