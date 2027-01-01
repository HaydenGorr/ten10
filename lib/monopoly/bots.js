'use strict';
// Bot seats at the Monopoly table: who the bots are, and the loop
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
const THINK = 250; // ms before the bots move once it's up to them
const BID_GAP = 900; // ms between bids while a person is still in an auction
const AUCTION_OPENS = 2400; // ms to take in what's for sale before the first bot bids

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

// A person who can still bid. The bots slow right down for them.
const biddingPerson = (g) => g.phase === 'auction' && g.players.some((p) => p.kind === 'human' && g.auction.active.includes(p.id));

// How long to wait before the bots carry on, in ms.
const pause = (g, events) => (!biddingPerson(g) ? THINK : events.some((e) => e.type === 'auctionStart') ? AUCTION_OPENS : BID_GAP);

// table: { store, online(): ids of people here, run(fn): queue fn with the other moves,
//          changed(events): tell every page }
function createDriver(table, { brain = loadBrain(), pace = 1 } = {}) {
  let timer = null;
  let memory = {};
  let moves = {}; // moves each bot has made since the last roll or new turn

  function stop() { clearTimeout(timer); timer = null; }

  // Call after every change, with the events it caused.
  function after(events) {
    newTurn(events);
    const g = table.store().current();
    if (g) wait(pause(g, events));
  }
  const newTurn = (events) => { if (events.some((e) => e.type === 'turn' || e.type === 'rolled')) moves = {}; };

  // Call when someone arrives: picks up a game that was waiting for an audience.
  function wake() { if (!timer) wait(THINK); }

  function wait(ms) {
    stop();
    const g = table.store().current();
    if (!g || g.phase === 'over' || !g.players.some((p) => p.kind === 'bot' && !p.bankrupt)) return;
    timer = setTimeout(() => {
      timer = null;
      table.run(play).catch((e) => { console.error('monopoly bot error', e); if (!timer) wait(5000); });
    }, ms * pace);
    timer.unref();
  }

  // The bots' turns are a black box: every move they can make without a person goes by in
  // one go, and the pages hear about it once, at the end. It stops when a person has
  // something to decide, for each bid while a person is in an auction, and after every
  // bot has had a turn (so a game with only bots left still reaches the screen).
  async function play() {
    // a newer change has already set its own timer, or nobody is here to see it
    if (timer || !table.online().length) return;
    const all = [];
    let turns = 0;
    try {
      for (;;) {
        const g = table.store().current();
        if (!g || g.phase === 'over') break;
        const events = await step(g);
        if (!events) break;
        newTurn(events);
        all.push(...events);
        turns += events.filter((e) => e.type === 'turn').length;
        if (biddingPerson(table.store().current()) || turns >= BOT_IDS.length) break;
      }
    } finally {
      if (all.length) table.changed(all);
    }
    if (all.length) after(all);
  }

  // one bot, one move: the events it caused, or null if no bot has anything to do
  async function step(g) {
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
      return r.events;
    }
    return null;
  }

  return { after, wake, stop, reset() { stop(); memory = {}; moves = {}; } };
}

module.exports = { BOTS, BOT_IDS, BOT_NAMES, drawNames, createDriver, safeAction, pause };
