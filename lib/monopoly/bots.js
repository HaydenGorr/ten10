'use strict';
// Bot seats at the Monopoly table: who the bots are, how fast they play, and the loop
// that takes their moves. How a bot decides is bot.js's job:
//
//   chooseAction(state, playerId, memory) -> one engine action, or null for "nothing to do"
//
// `memory` is a plain object kept per bot for the length of a game (lost on a restart).
// Until bot.js exists, or if it ever throws or picks something illegal, safeAction()
// below makes a dull but legal move so the game never gets stuck.

const engine = require('./engine');

const BOTS = {
  'bot-1': { colour: '#14b8a6' },
  'bot-2': { colour: '#f59e0b' },
  'bot-3': { colour: '#3b82f6' },
};
const BOT_IDS = Object.keys(BOTS);
const BOT_NAMES = ['Benj', 'JJ', 'Lorelai'];

// A random name for each bot seat, never the same one twice: { 'bot-1': 'JJ', ... }
function drawNames() {
  const left = [...BOT_NAMES];
  return Object.fromEntries(BOT_IDS.map((id) => [id, left.splice(Math.floor(Math.random() * left.length), 1)[0]]));
}

const MAX_MOVES = 150; // per bot per turn: far above a busy turn, but a confused bot can’t loop forever
const MAX_OFFERS = 2; // trade offers per bot per turn
const OFFER_WAIT = 20000; // how long the bots hold still for a person to read an offer

function loadBrain() {
  try {
    return require('./bot').chooseAction;
  } catch (e) {
    if (e.code !== 'MODULE_NOT_FOUND' || !String(e.message).includes("'./bot'")) throw e;
    return safeAction;
  }
}

function safeAction(g, id) {
  const legal = engine.legalActions(g, id);
  const first = (...types) => legal.find((a) => types.includes(a.type)) || null;
  const me = g.players.find((p) => p.id === id);
  if (first('declineTrade')) return first('declineTrade');
  switch (g.phase) {
    case 'debt': {
      if (g.debts[0].from !== id) return null;
      for (const type of ['payDebt', 'sellBuilding', 'sellAllBuildings', 'mortgage', 'bankrupt']) if (first(type)) return first(type);
      return null;
    }
    case 'buy': return me.cash - engine.spacesOf(g)[g.pendingBuy].price >= 200 ? first('buy') || first('decline') : first('decline');
    case 'auction': return first('pass');
    case 'mortgageChoice': return legal.find((a) => a.type === 'mortgageChoice' && !a.unmortgage) || null;
    case 'preRoll': return first('roll');
    case 'postRoll': return first('endTurn');
  }
  return null;
}

// How long to leave a change on screen before the next bot move, in ms. This follows the
// page's own timings (app.js): dice tumble for 0.5s, then a piece hops tile by tile.
function pause(before, events, { peopleOnline }) {
  let ms = 900;
  const at = {};
  for (const p of before ? before.players : []) at[p.id] = p.pos;
  let hops = 0;
  for (const e of events) {
    if (e.type === 'rolled') ms += 700;
    if (e.type === 'jailed') { ms += 900; at[e.player] = 10; }
    if (e.type === 'moved') {
      const d = (e.to - (at[e.player] ?? e.to) + 40) % 40;
      hops += d > 30 ? 40 - d : d;
      at[e.player] = e.to;
    }
    if (e.type === 'card') ms += 3200; // time to read it
    if (e.type === 'auctionStart' || e.type === 'bankrupt' || e.type === 'tradeDone') ms += 1500;
    if (e.type === 'tradeProposed' && peopleOnline.includes(e.to)) return OFFER_WAIT;
  }
  return ms + Math.max(0, hops - 8) * 110 + Math.min(hops, 8) * 200;
}

// table: { store, online(): ids of people here, run(fn): queue fn with the other moves,
//          changed(events): tell every page }
function createDriver(table, { brain = loadBrain(), pace = 1 } = {}) {
  let timer = null;
  let memory = {};
  let moves = {}; // moves each bot has made since the last roll or new turn

  function stop() { clearTimeout(timer); timer = null; }

  // Call after every change, with the state before it and the events it caused.
  function after(before, events) {
    if (events.some((e) => e.type === 'turn' || e.type === 'rolled')) moves = {};
    wait(pause(before, events, { peopleOnline: table.online() }));
  }

  // Call when someone arrives: picks up a game that was waiting for an audience.
  function wake() { if (!timer) wait(1500); }

  function wait(ms) {
    stop();
    const g = table.store().current();
    if (!g || g.phase === 'over' || !g.players.some((p) => p.kind === 'bot' && !p.bankrupt)) return;
    const watching = g.players.some((p) => p.kind === 'human' && !p.bankrupt);
    timer = setTimeout(() => {
      timer = null;
      table.run(step).catch((e) => { console.error('monopoly bot error', e); if (!timer) wait(5000); });
    }, ms * pace * (watching ? 1 : 0.4)); // no people left in: get on with it
    timer.unref();
  }

  // one bot, one move
  async function step() {
    const g = table.store().current();
    // a newer change has already set its own timer, or nobody is here to see it
    if (timer || !g || g.phase === 'over' || !table.online().length) return;
    const debtor = g.phase === 'debt' ? g.debts[0].from : null;
    const rank = (p) => (p.id === debtor ? 0 : p === g.players[g.current] ? 1 : 2);
    const bots = g.players.filter((p) => p.kind === 'bot' && !p.bankrupt).sort((a, b) => rank(a) - rank(b));
    for (const { id } of bots) {
      const m = (moves[id] ||= { all: 0, offers: 0 });
      let action = null;
      if (m.all < MAX_MOVES) {
        try { action = brain(structuredClone(g), id, (memory[id] ||= {})); } catch (e) {
          console.error('monopoly bot could not decide', e);
          action = safeAction(g, id);
        }
      } else action = safeAction(g, id);
      if (action && action.type === 'proposeTrade' && ++m.offers > MAX_OFFERS) action = safeAction(g, id);
      if (!action) continue;
      let r = await table.store().act(id, action);
      if (!r.ok) {
        console.error('monopoly bot tried', JSON.stringify(action), r.error);
        const safe = safeAction(g, id);
        if (!safe) continue;
        r = await table.store().act(id, safe);
        if (!r.ok) continue;
      }
      m.all++;
      table.changed(r.events);
      return after(g, r.events);
    }
  }

  return { after, wake, stop, reset() { stop(); memory = {}; moves = {}; } };
}

module.exports = { BOTS, BOT_IDS, BOT_NAMES, drawNames, createDriver, safeAction, pause };
