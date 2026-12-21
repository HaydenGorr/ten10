'use strict';
// The one standing Monopoly table for Hayden and Rachel, over a websocket (/mono/ws).
//
// The game itself lives in the rules engine (engine.js). Saving it between visits is
// store.js's job (await open(), then current() / await start / await act / await clear);
// until that file exists we keep the game in memory behind the same calls.

const engine = require('./engine');

const PEOPLE = { 'player-hayden': 'Hayden', 'player-rachel': 'Rachel' };
const COLOURS = { 'player-hayden': '#8b5cf6', 'player-rachel': '#ec4899' };
const TOKENS = ['card', 'bowl', 'pills', 'trainer'];

function memoryStore() {
  let state = null;
  return {
    current: () => state,
    start(players, opts) { state = engine.createGame({ players, ...opts }); return state; },
    act(pid, action) { const r = engine.act(state, pid, action); if (r.ok) state = r.state; return r; },
    clear() { state = null; },
  };
}

async function openStore() {
  let mod;
  try {
    mod = require('./store');
  } catch (e) {
    if (e.code !== 'MODULE_NOT_FOUND' || !String(e.message).includes('store')) throw e;
    return memoryStore();
  }
  return mod.open();
}

function createTable({ store: given } = {}) {
  let store = given || null;
  const ready = given ? Promise.resolve(given) : openStore().then((s) => (store = s));
  ready.catch((e) => console.error('monopoly store failed to open', e));
  const sockets = new Set();
  let queue = Promise.resolve();
  // tokens picked before a game starts; once it starts they live on the engine's players
  const picks = {};
  // house rules chosen in the lobby, shared by both players
  const rules = { limitedBuildings: false };

  const online = () => [...new Set([...sockets].map((ws) => ws.mono && ws.mono.id).filter(Boolean))];

  function viewFor(id, events) {
    const g = store && store.current();
    return {
      type: 'state',
      me: id,
      people: Object.entries(PEOPLE).map(([pid, name]) => ({ id: pid, name, colour: COLOURS[pid] })),
      online: online(),
      tokens: TOKENS,
      picks,
      rules,
      game: g ? engine.publicView(g) : null,
      spaces: g ? engine.spacesOf(g) : engine.board.SPACES,
      legal: g ? engine.legalActions(g, id) : [],
      events: events || [],
    };
  }

  function send(ws, obj) {
    if (ws.readyState === 1) ws.send(JSON.stringify(obj));
  }
  function broadcast(events) {
    for (const ws of sockets) if (ws.mono) send(ws, viewFor(ws.mono.id, events));
  }

  async function start() {
    const ids = Object.keys(PEOPLE);
    const free = TOKENS.filter((t) => !Object.values(picks).includes(t));
    const players = ids.map((id) => ({ id, name: PEOPLE[id], kind: 'human', token: picks[id] || free.shift() }));
    await store.start(players, { freeParking: true, ...rules }); // freeParking: taxes and fines go in the centre
    for (const k of Object.keys(picks)) delete picks[k];
    broadcast([{ type: 'started' }]);
  }

  async function handle(ws, msg) {
    await ready;
    if (msg.type === 'hello') {
      // the site cookie says who you are; with the gate off (local dev, tests) the page may say
      let id = ws.identity && ws.identity.id;
      if (!id && ws.identity === null && PEOPLE[msg.id]) id = msg.id;
      if (!PEOPLE[id]) return send(ws, { type: 'error', error: 'who are you?' });
      ws.mono = { id };
      return broadcast();
    }
    if (!ws.mono) return;
    const id = ws.mono.id;
    const g = store.current();
    switch (msg.type) {
      case 'pick': // choose a token in the lobby
        if (g && g.phase !== 'over') return;
        if (!TOKENS.includes(msg.token)) return;
        if (Object.entries(picks).some(([pid, t]) => pid !== id && t === msg.token)) return send(ws, { type: 'error', error: 'that one’s taken' });
        picks[id] = msg.token;
        return broadcast();
      case 'rules': // limited or unlimited houses and hotels, until a game starts
        if (g && g.phase !== 'over') return;
        if (typeof msg.limitedBuildings !== 'boolean') return;
        rules.limitedBuildings = msg.limitedBuildings;
        return broadcast();
      case 'start':
        if (g && g.phase !== 'over') return send(ws, { type: 'error', error: 'a game is already going' });
        return start();
      case 'newGame': // abandon the current game and go back to picking tokens
        await store.clear();
        return broadcast([{ type: 'abandoned', by: id }]);
      case 'act': {
        if (!g) return;
        const r = await store.act(id, msg.action);
        if (!r.ok) return send(ws, { type: 'error', error: r.error });
        return broadcast(r.events);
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
        // one message at a time per table, so moves apply in the order they arrived
        queue = queue.then(() => handle(ws, msg)).catch((e) => console.error('monopoly handler error', e));
      });
      ws.on('close', () => { sockets.delete(ws); if (ws.mono) broadcast(); });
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

module.exports = { createTable, PEOPLE, TOKENS };
