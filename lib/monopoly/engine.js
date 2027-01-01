'use strict';
// Rules engine for the Hayden and Rachel edition, following the standard UK rules.
//
// Pure and transport-free: the game is one plain JSON object. `act(state, playerId,
// action)` returns a new state plus the events it caused, or an error and leaves the
// old state untouched. Nothing here assumes two human players: games take 2 to 8
// players, and each player has a `kind` ('human' or 'bot') so a bot can later drive a
// seat through the same `act` / `legalActions` calls a person's browser would use.

const B = require('./board');

const PLAYER_KINDS = ['human', 'bot'];
const RESTING = ['preRoll', 'postRoll', 'debt']; // phases where trades can complete
const spaceCache = new Map();
const spacesOf = (s) => {
  const k = s.options.oysterFare;
  if (!spaceCache.has(k)) spaceCache.set(k, B.makeSpaces({ oysterFare: k }));
  return spaceCache.get(k);
};
const OWNABLE = new Set(['property', 'station', 'utility']);
const mortgageValue = (sp) => sp.price / 2;
const mortgageInterest = (sp) => Math.ceil(mortgageValue(sp) / 10); // 10%, rounded up to the pound
const unmortgageCost = (sp) => mortgageValue(sp) + mortgageInterest(sp);

class RuleError extends Error {}
const fail = (msg) => { throw new RuleError(msg); };

// ---------- setup ----------

function mulberry(s) {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(s, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(mulberry(s) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function createGame({ players, seed, oysterFare = 100, startingCash = B.STARTING_CASH, freeParking = false, limitedBuildings = false, shuffleOrder = true } = {}) {
  if (!Array.isArray(players)) fail('players must be a list');
  if (players.length < B.MIN_PLAYERS || players.length > B.MAX_PLAYERS)
    fail(`need ${B.MIN_PLAYERS} to ${B.MAX_PLAYERS} players`);
  const ids = new Set();
  const seats = players.map((p) => {
    if (!p || typeof p.id !== 'string' || !p.id) fail('every player needs an id');
    if (ids.has(p.id)) fail('duplicate player id ' + p.id);
    ids.add(p.id);
    const kind = p.kind || 'human';
    if (!PLAYER_KINDS.includes(kind)) fail('unknown player kind ' + kind);
    return {
      id: p.id, name: String(p.name || p.id), kind, token: p.token || null,
      ...(kind === 'bot' ? { skill: Number.isFinite(p.skill) ? Math.max(0, Math.min(1, p.skill)) : 1 } : {}), // 0 to 1, see bot.js
      cash: startingCash, pos: 0, inJail: false, jailTurns: 0, jailCards: [], bankrupt: false,
    };
  });
  const s = {
    version: 1,
    options: { oysterFare, startingCash, freeParking: !!freeParking, limitedBuildings: !!limitedBuildings },
    rng: (seed ?? Math.floor(Math.random() * 2 ** 31)) | 0,
    forcedDice: [],
    players: seats,
    current: 0,
    props: {},
    bank: { houses: B.BANK_HOUSES, hotels: B.BANK_HOTELS }, // only counted when options.limitedBuildings
    pot: 0, // house rule (options.freeParking): taxes and fines wait in the centre for Free parking
    decks: { chest: B.CHEST.map((c) => c.id), chance: B.CHANCE.map((c) => c.id) },
    turn: { doubles: 0, canRoll: true, lastRoll: null },
    pendingBuy: null,
    pendingMove: null,
    debts: [],
    mortgageChoices: [],
    auctions: [],
    auction: null,
    trades: [],
    nextTradeId: 1,
    turnNo: 1, // counts every player's turns
    offerLog: [], // trades bots have offered lately, so they don't keep asking for the same thing
    phase: 'preRoll',
    winner: null,
    eliminated: [], // ids in the order they went bankrupt
  };
  for (const sp of spacesOf(s)) if (OWNABLE.has(sp.kind)) s.props[sp.index] = { owner: null, mortgaged: false, buildings: 0 };
  shuffle(s, s.decks.chest);
  shuffle(s, s.decks.chance);
  if (shuffleOrder) { // stands in for "highest roll goes first"
    shuffle(s, s.players);
    // people sit together and go first, so the bots' turns all fall in one stretch
    s.players.sort((a, b) => (a.kind === 'bot') - (b.kind === 'bot'));
  }
  return s;
}

// ---------- helpers ----------

// The standard 32 houses and 12 hotels are optional. Games saved before this option
// existed don't have it, so they play without a limit.
const limited = (s) => !!s.options.limitedBuildings;
function moveBank(s, houses, hotels) {
  if (!limited(s)) return;
  s.bank.houses += houses;
  s.bank.hotels += hotels;
}

const player = (s, id) => s.players.find((p) => p.id === id);
const cur = (s) => s.players[s.current];
const active = (s) => s.players.filter((p) => !p.bankrupt);
// active players in turn order, starting with the current player
const activeFromCurrent = (s) => {
  const out = [];
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[(s.current + i) % s.players.length];
    if (!p.bankrupt) out.push(p);
  }
  return out;
};
const groupSpaces = (s, g) => spacesOf(s).filter((sp) => sp.kind === 'property' && sp.group === g);
const ownsGroup = (s, pid, g) => groupSpaces(s, g).every((sp) => s.props[sp.index].owner === pid);
const ownedOfKind = (s, pid, kind) => spacesOf(s).filter((sp) => sp.kind === kind && s.props[sp.index].owner === pid);

function rollDice(s) {
  const forced = s.forcedDice.shift();
  if (forced) return forced.slice();
  return [1 + Math.floor(mulberry(s) * 6), 1 + Math.floor(mulberry(s) * 6)];
}

function rentFor(s, i, { diceTotal = 0, stationMultiplier = 1, utilityTenX = false } = {}) {
  const sp = spacesOf(s)[i];
  const pr = s.props[i];
  if (!pr.owner || pr.mortgaged) return 0;
  if (sp.kind === 'property') {
    if (pr.buildings > 0) return sp.rent[pr.buildings];
    return ownsGroup(s, pr.owner, sp.group) ? sp.rent[0] * 2 : sp.rent[0];
  }
  if (sp.kind === 'station') return sp.rent[ownedOfKind(s, pr.owner, 'station').length - 1] * stationMultiplier;
  if (sp.kind === 'utility') {
    const mult = utilityTenX || ownedOfKind(s, pr.owner, 'utility').length === 2 ? 10 : 4;
    return diceTotal * mult;
  }
  return 0;
}

// The most cash a player could raise by selling every building and mortgaging everything.
function raisable(s, pid) {
  const p = player(s, pid);
  let total = p.cash;
  for (const sp of spacesOf(s)) {
    const pr = s.props[sp.index];
    if (!pr || pr.owner !== pid) continue;
    if (pr.buildings) total += (pr.buildings * B.GROUPS[sp.group].house) / 2;
    if (!pr.mortgaged) total += mortgageValue(sp);
  }
  return total;
}

// `fine` marks money owed to the bank as a tax or fine, which the Free parking house
// rule sends to the centre pot instead.
function owe(s, from, to, amount, reason, fine = false) {
  if (amount > 0) s.debts.push(fine ? { from, to, amount, reason, fine } : { from, to, amount, reason });
}

// ---------- movement and landing ----------

function sendToJail(s, p, ev) {
  p.pos = B.JAIL;
  p.inJail = true;
  p.jailTurns = 0;
  if (p === cur(s)) { s.turn.canRoll = false; s.turn.doubles = 0; }
  ev.push({ type: 'jailed', player: p.id });
}

function moveTo(s, p, target, ev, { collectGo = true } = {}) {
  const passed = target < p.pos || (target === 0 && p.pos !== 0);
  p.pos = target;
  if (passed && collectGo) {
    p.cash += B.GO_SALARY;
    ev.push({ type: 'passedGo', player: p.id, amount: B.GO_SALARY });
  }
  ev.push({ type: 'moved', player: p.id, to: target });
}

function moveBy(s, p, steps, ev) {
  moveTo(s, p, (p.pos + steps) % 40, ev);
  landOn(s, p, ev, { diceTotal: steps });
}

function landOn(s, p, ev, opts = {}) {
  const sp = spacesOf(s)[p.pos];
  ev.push({ type: 'landed', player: p.id, space: sp.index, name: sp.name });
  if (OWNABLE.has(sp.kind)) {
    const pr = s.props[sp.index];
    if (!pr.owner) { s.pendingBuy = sp.index; return; }
    if (pr.owner === p.id || pr.mortgaged) return;
    let diceTotal = opts.diceTotal || 0;
    if (sp.kind === 'utility' && opts.utilityTenX) {
      const d = rollDice(s);
      diceTotal = d[0] + d[1];
      ev.push({ type: 'utilityRoll', player: p.id, dice: d });
    }
    const rent = rentFor(s, sp.index, { diceTotal, stationMultiplier: opts.stationMultiplier || 1, utilityTenX: opts.utilityTenX });
    ev.push({ type: 'rentDue', from: p.id, to: pr.owner, amount: rent, space: sp.index });
    owe(s, p.id, pr.owner, rent, 'rent');
    return;
  }
  if (sp.kind === 'tax') return owe(s, p.id, null, sp.amount, sp.name, true);
  if (sp.kind === 'parking' && s.options.freeParking && s.pot > 0) {
    const amount = s.pot;
    p.cash += amount;
    s.pot = 0;
    ev.push({ type: 'potWon', player: p.id, amount });
    return;
  }
  if (sp.kind === 'chest' || sp.kind === 'chance') return drawCard(s, p, sp.kind, ev);
  if (sp.kind === 'gotojail') return sendToJail(s, p, ev);
}

function drawCard(s, p, deck, ev) {
  const id = s.decks[deck].shift();
  const card = B.CARDS[id];
  ev.push({ type: 'card', player: p.id, deck, card: id, text: card.text });
  const e = card.effect;
  if (e.type === 'jailFree') p.jailCards.push(id); // kept until used or traded
  else s.decks[deck].push(id);
  switch (e.type) {
    case 'advance': moveTo(s, p, e.to, ev); return landOn(s, p, ev);
    case 'nearest': {
      let i = p.pos;
      do i = (i + 1) % 40; while (spacesOf(s)[i].kind !== e.kind);
      moveTo(s, p, i, ev);
      return landOn(s, p, ev, e.kind === 'station' ? { stationMultiplier: 2 } : { utilityTenX: true });
    }
    case 'back': moveTo(s, p, (p.pos + 40 - e.spaces) % 40, ev, { collectGo: false }); return landOn(s, p, ev);
    case 'collect': p.cash += e.amount; return;
    case 'pay': return owe(s, p.id, null, e.amount, 'card', true);
    case 'collectEach': for (const o of active(s)) if (o !== p) owe(s, o.id, p.id, e.amount, 'card'); return;
    case 'payEach': for (const o of active(s)) if (o !== p) owe(s, p.id, o.id, e.amount, 'card'); return;
    case 'repairs': {
      let total = 0;
      for (const sp of spacesOf(s)) {
        const pr = s.props[sp.index];
        if (pr && pr.owner === p.id && pr.buildings) total += pr.buildings === 5 ? e.hotel : pr.buildings * e.house;
      }
      return owe(s, p.id, null, total, 'card', true);
    }
    case 'jail': return sendToJail(s, p, ev);
  }
}

// ---------- flow ----------

function nextTurn(s, ev) {
  for (let i = 1; i <= s.players.length; i++) {
    const n = (s.current + i) % s.players.length;
    if (!s.players[n].bankrupt) { s.current = n; break; }
  }
  s.turn = { doubles: 0, canRoll: true, lastRoll: null };
  s.turnNo = (s.turnNo || 0) + 1; // games saved before bots have no count
  ev.push({ type: 'turn', player: cur(s).id });
}

// Works through whatever is pending, in rule order, until someone has to decide something.
function advance(s, ev) {
  for (;;) {
    if (s.phase === 'over') return;
    const left = active(s);
    if (left.length === 1) {
      s.phase = 'over';
      s.winner = left[0].id;
      s.pendingBuy = null; s.pendingMove = null; s.debts = []; s.auctions = []; s.auction = null; s.mortgageChoices = [];
      ev.push({ type: 'gameOver', winner: s.winner });
      return;
    }
    if (s.pendingBuy != null) { s.phase = 'buy'; return; }
    if (s.mortgageChoices.length) { s.phase = 'mortgageChoice'; return; }
    if (s.debts.length) {
      const d = s.debts[0];
      const from = player(s, d.from);
      const to = d.to && player(s, d.to);
      if (from.bankrupt || (to && to.bankrupt)) { s.debts.shift(); continue; }
      if (from.cash >= d.amount) { payDebt(s, d, ev); s.debts.shift(); continue; }
      s.phase = 'debt';
      return;
    }
    if (s.auction || s.auctions.length) {
      if (!s.auction) {
        const space = s.auctions.shift();
        s.auction = { space, highBid: 0, highBidder: null, active: activeFromCurrent(s).map((p) => p.id) };
        ev.push({ type: 'auctionStart', space });
      }
      s.phase = 'auction';
      return;
    }
    if (cur(s).bankrupt) { s.pendingMove = null; nextTurn(s, ev); continue; }
    if (s.pendingMove != null) {
      const steps = s.pendingMove;
      s.pendingMove = null;
      moveBy(s, cur(s), steps, ev);
      continue;
    }
    s.phase = s.turn.canRoll ? 'preRoll' : 'postRoll';
    return;
  }
}

function payDebt(s, d, ev) {
  const from = player(s, d.from);
  from.cash -= d.amount;
  if (d.to) player(s, d.to).cash += d.amount;
  else if (d.fine) toPot(s, d.amount);
  ev.push({ type: 'paid', from: d.from, to: d.to, amount: d.amount, reason: d.reason, ...(d.fine ? { fine: true } : {}) });
}

// With the Free parking house rule, money paid to the bank as a tax or fine goes in the
// centre instead. (Buying, building and unmortgaging still pay the bank.)
function toPot(s, amount) {
  if (s.options.freeParking) s.pot = (s.pot || 0) + amount;
}

function returnJailCard(s, id) {
  s.decks[id.startsWith('c-') ? 'chest' : 'chance'].push(id);
}

function goBankrupt(s, p, creditorId, ev) {
  // buildings go back to the bank at half price first
  for (const sp of spacesOf(s)) {
    const pr = s.props[sp.index];
    if (!pr || pr.owner !== p.id || !pr.buildings) continue;
    p.cash += (pr.buildings * B.GROUPS[sp.group].house) / 2;
    if (pr.buildings === 5) moveBank(s, 0, 1);
    else moveBank(s, pr.buildings, 0);
    pr.buildings = 0;
  }
  const creditor = creditorId && player(s, creditorId);
  if (creditor) {
    creditor.cash += p.cash;
    for (const sp of spacesOf(s)) {
      const pr = s.props[sp.index];
      if (!pr || pr.owner !== p.id) continue;
      pr.owner = creditor.id;
      if (pr.mortgaged) s.mortgageChoices.push({ player: creditor.id, space: sp.index });
    }
    creditor.jailCards.push(...p.jailCards);
  } else {
    // to the bank: every property is auctioned, free of its mortgage
    for (const sp of spacesOf(s)) {
      const pr = s.props[sp.index];
      if (!pr || pr.owner !== p.id) continue;
      pr.owner = null;
      pr.mortgaged = false;
      s.auctions.push(sp.index);
    }
    p.jailCards.forEach((id) => returnJailCard(s, id));
  }
  p.cash = 0;
  p.jailCards = [];
  p.bankrupt = true;
  p.inJail = false;
  s.eliminated.push(p.id);
  s.debts = s.debts.filter((d) => d.from !== p.id && d.to !== p.id);
  s.trades = s.trades.filter((t) => t.from !== p.id && t.to !== p.id);
  s.mortgageChoices = s.mortgageChoices.filter((c) => c.player !== p.id);
  if (p === cur(s)) s.pendingBuy = null;
  if (s.auction) s.auction.active = s.auction.active.filter((id) => id !== p.id);
  ev.push({ type: 'bankrupt', player: p.id, to: creditorId || null });
}

function finishAuction(s, ev) {
  const a = s.auction;
  s.auction = null;
  if (a.highBidder) {
    s.props[a.space].owner = a.highBidder;
    owe(s, a.highBidder, null, a.highBid, 'auction');
    ev.push({ type: 'auctionWon', space: a.space, player: a.highBidder, amount: a.highBid });
  } else {
    ev.push({ type: 'auctionUnsold', space: a.space });
  }
}

// ---------- trades ----------

function cleanSide(side) {
  side = side || {};
  const cash = side.cash || 0;
  if (!Number.isInteger(cash) || cash < 0) fail('cash must be a whole number of pounds');
  const spaces = side.spaces || [];
  const jailCards = side.jailCards || [];
  if (!Array.isArray(spaces) || !Array.isArray(jailCards)) fail('bad trade');
  return { cash, spaces: [...new Set(spaces)], jailCards: [...new Set(jailCards)] };
}

function checkSide(s, pid, side) {
  const p = player(s, pid);
  if (p.cash < side.cash) fail(`${p.name} hasn’t got £${side.cash}`);
  for (const i of side.spaces) {
    const pr = s.props[i];
    if (!pr || pr.owner !== pid) fail(`${p.name} doesn’t own that`);
    const sp = spacesOf(s)[i];
    if (sp.kind === 'property' && groupSpaces(s, sp.group).some((g) => s.props[g.index].buildings))
      fail('sell the buildings on that colour group before trading it');
  }
  for (const c of side.jailCards) if (!p.jailCards.includes(c)) fail(`${p.name} hasn’t got that card`);
}

function giveSide(s, fromId, toId, side, ev) {
  const from = player(s, fromId);
  const to = player(s, toId);
  from.cash -= side.cash;
  to.cash += side.cash;
  for (const i of side.spaces) s.props[i].owner = toId;
  for (const c of side.jailCards) {
    from.jailCards.splice(from.jailCards.indexOf(c), 1);
    to.jailCards.push(c);
  }
}

// House rule: a mortgaged site can be traded, but the mortgage is lifted as part of the
// deal (mortgage + 10% to the bank) and the offer says which of the two pays for it.
function cleanLift(s, a, fromId, toId, give, get) {
  const raw = a.lift && typeof a.lift === 'object' ? a.lift : {};
  const lift = {};
  for (const i of [...give.spaces, ...get.spaces]) {
    if (!s.props[i] || !s.props[i].mortgaged) continue;
    const payer = raw[i];
    if (payer !== fromId && payer !== toId) fail(`say who pays to lift the mortgage on ${spacesOf(s)[i].name}`);
    lift[i] = payer;
  }
  return lift;
}

// what each side pays the bank to lift mortgages in this deal
function liftCosts(s, lift) {
  const cost = {};
  for (const [i, pid] of Object.entries(lift)) cost[pid] = (cost[pid] || 0) + unmortgageCost(spacesOf(s)[i]);
  return cost;
}

function checkTrade(s, t) {
  checkSide(s, t.from, t.give);
  checkSide(s, t.to, t.get);
  const lift = t.lift || {};
  for (const i of [...t.give.spaces, ...t.get.spaces]) {
    if (s.props[i].mortgaged && !lift[i]) fail(`${spacesOf(s)[i].name} has been mortgaged since this offer was made`);
    if (!s.props[i].mortgaged && lift[i]) fail(`${spacesOf(s)[i].name} has been unmortgaged since this offer was made`);
  }
  const cost = liftCosts(s, lift);
  for (const [pid, side, other] of [[t.from, t.give, t.get], [t.to, t.get, t.give]]) {
    const p = player(s, pid);
    if (cost[pid] && p.cash - side.cash + other.cash < cost[pid]) fail(`${p.name} can’t afford to lift the mortgage`);
  }
}

// ---------- actions ----------

const ACTIONS = {
  roll(s, p, a, ev) {
    if (p !== cur(s) || s.phase !== 'preRoll' || !s.turn.canRoll) fail('not your roll');
    const dice = rollDice(s);
    const total = dice[0] + dice[1];
    const double = dice[0] === dice[1];
    s.turn.lastRoll = dice;
    ev.push({ type: 'rolled', player: p.id, dice });
    if (p.inJail) {
      s.turn.canRoll = false;
      if (double) {
        p.inJail = false; p.jailTurns = 0;
        ev.push({ type: 'leftJail', player: p.id, how: 'doubles' });
        moveBy(s, p, total, ev);
      } else if (++p.jailTurns >= 3) {
        p.inJail = false; p.jailTurns = 0;
        ev.push({ type: 'leftJail', player: p.id, how: 'fine' });
        owe(s, p.id, null, B.JAIL_FINE, 'bed fine', true);
        s.pendingMove = total;
      }
      return;
    }
    if (double && ++s.turn.doubles === 3) {
      ev.push({ type: 'threeDoubles', player: p.id });
      return sendToJail(s, p, ev);
    }
    s.turn.canRoll = double;
    moveBy(s, p, total, ev);
  },

  payJailFine(s, p, a, ev) {
    if (p !== cur(s) || s.phase !== 'preRoll' || !p.inJail) fail('you’re not in bed');
    if (p.cash < B.JAIL_FINE) fail(`you need £${B.JAIL_FINE}`);
    p.cash -= B.JAIL_FINE;
    toPot(s, B.JAIL_FINE);
    p.inJail = false; p.jailTurns = 0;
    ev.push({ type: 'leftJail', player: p.id, how: 'paid' });
  },

  useJailCard(s, p, a, ev) {
    if (p !== cur(s) || s.phase !== 'preRoll' || !p.inJail) fail('you’re not in bed');
    if (!p.jailCards.length) fail('you haven’t got an Elvanse card');
    const id = a.card && p.jailCards.includes(a.card) ? a.card : p.jailCards[0];
    p.jailCards.splice(p.jailCards.indexOf(id), 1);
    returnJailCard(s, id);
    p.inJail = false; p.jailTurns = 0;
    ev.push({ type: 'leftJail', player: p.id, how: 'card', card: id });
  },

  buy(s, p, a, ev) {
    if (p !== cur(s) || s.phase !== 'buy') fail('nothing to buy');
    const sp = spacesOf(s)[s.pendingBuy];
    if (p.cash < sp.price) fail(`you need £${sp.price}`);
    p.cash -= sp.price;
    s.props[sp.index].owner = p.id;
    s.pendingBuy = null;
    ev.push({ type: 'bought', player: p.id, space: sp.index, amount: sp.price });
  },

  decline(s, p, a, ev) {
    if (p !== cur(s) || s.phase !== 'buy') fail('nothing to decline');
    s.auctions.unshift(s.pendingBuy); // declined sites go straight to auction
    s.pendingBuy = null;
  },

  bid(s, p, a, ev) {
    const au = s.auction;
    if (s.phase !== 'auction' || !au.active.includes(p.id)) fail('you’re not in this auction');
    const amount = a.amount;
    if (!Number.isInteger(amount) || amount <= au.highBid) fail(`bid more than £${au.highBid}`);
    if (amount > p.cash) fail('you can’t bid more than your cash');
    au.highBid = amount;
    au.highBidder = p.id;
    ev.push({ type: 'bid', player: p.id, amount });
    if (au.active.length === 1) finishAuction(s, ev);
  },

  pass(s, p, a, ev) {
    const au = s.auction;
    if (s.phase !== 'auction' || !au.active.includes(p.id)) fail('you’re not in this auction');
    if (au.highBidder === p.id) fail('you’re the highest bidder');
    au.active = au.active.filter((id) => id !== p.id);
    ev.push({ type: 'auctionPass', player: p.id });
    if (au.active.length === 0 || (au.active.length === 1 && au.highBidder === au.active[0])) finishAuction(s, ev);
  },

  build(s, p, a, ev) {
    const sp = spacesOf(s)[a.space];
    const pr = s.props[a.space];
    if (!sp || sp.kind !== 'property' || pr.owner !== p.id) fail('you don’t own that site');
    const group = groupSpaces(s, sp.group);
    if (!ownsGroup(s, p.id, sp.group)) fail('you need the whole colour group');
    if (group.some((g) => s.props[g.index].mortgaged)) fail('unmortgage the colour group first');
    if (pr.buildings === 5) fail('it already has a hotel');
    if (pr.buildings !== Math.min(...group.map((g) => s.props[g.index].buildings))) fail('build evenly across the group');
    const cost = B.GROUPS[sp.group].house;
    if (p.cash < cost) fail(`you need £${cost}`);
    if (pr.buildings === 4) {
      if (limited(s) && !s.bank.hotels) fail('the bank has no hotels left');
      moveBank(s, 4, -1);
    } else {
      if (limited(s) && !s.bank.houses) fail('the bank has no houses left');
      moveBank(s, -1, 0);
    }
    p.cash -= cost;
    pr.buildings++;
    ev.push({ type: 'built', player: p.id, space: sp.index, buildings: pr.buildings, amount: cost });
  },

  sellBuilding(s, p, a, ev) {
    const sp = spacesOf(s)[a.space];
    const pr = s.props[a.space];
    if (!sp || sp.kind !== 'property' || pr.owner !== p.id || !pr.buildings) fail('no buildings of yours there');
    const group = groupSpaces(s, sp.group);
    if (pr.buildings !== Math.max(...group.map((g) => s.props[g.index].buildings))) fail('sell evenly across the group');
    if (pr.buildings === 5) {
      if (limited(s) && s.bank.houses < 4) fail('the bank hasn’t 4 houses to swap for the hotel; sell the whole group instead');
      moveBank(s, -4, 1);
    } else moveBank(s, 1, 0);
    const refund = B.GROUPS[sp.group].house / 2;
    p.cash += refund;
    pr.buildings--;
    ev.push({ type: 'sold', player: p.id, space: sp.index, buildings: pr.buildings, amount: refund });
  },

  // Sells every building on a colour group at once (needed when a hotel can't be broken
  // down because the bank is short of houses).
  sellAllBuildings(s, p, a, ev) {
    const group = groupSpaces(s, a.group);
    if (!group.length || !ownsGroup(s, p.id, a.group)) fail('you don’t own that colour group');
    let count = 0;
    for (const g of group) {
      const pr = s.props[g.index];
      if (pr.buildings === 5) moveBank(s, 0, 1);
      else moveBank(s, pr.buildings, 0);
      count += pr.buildings;
      pr.buildings = 0;
    }
    if (!count) fail('no buildings there');
    const refund = (count * B.GROUPS[a.group].house) / 2;
    p.cash += refund;
    ev.push({ type: 'soldGroup', player: p.id, group: a.group, amount: refund });
  },

  mortgage(s, p, a, ev) {
    const sp = spacesOf(s)[a.space];
    const pr = s.props[a.space];
    if (!pr || pr.owner !== p.id) fail('you don’t own that');
    if (pr.mortgaged) fail('already mortgaged');
    if (sp.kind === 'property' && groupSpaces(s, sp.group).some((g) => s.props[g.index].buildings))
      fail('sell the buildings on that colour group first');
    pr.mortgaged = true;
    p.cash += mortgageValue(sp);
    ev.push({ type: 'mortgaged', player: p.id, space: sp.index, amount: mortgageValue(sp) });
  },

  unmortgage(s, p, a, ev) {
    const sp = spacesOf(s)[a.space];
    const pr = s.props[a.space];
    if (!pr || pr.owner !== p.id || !pr.mortgaged) fail('nothing to unmortgage');
    const cost = unmortgageCost(sp);
    if (p.cash < cost) fail(`you need £${cost}`);
    p.cash -= cost;
    pr.mortgaged = false;
    ev.push({ type: 'unmortgaged', player: p.id, space: sp.index, amount: cost });
  },

  // Someone who receives a mortgaged property either lifts the mortgage now (mortgage +
  // 10%) or just pays the 10% interest and keeps it mortgaged.
  mortgageChoice(s, p, a, ev) {
    if (s.phase !== 'mortgageChoice') fail('nothing to decide');
    const k = s.mortgageChoices.findIndex((c) => c.player === p.id && c.space === a.space);
    if (k < 0) fail('nothing to decide for that');
    const sp = spacesOf(s)[a.space];
    if (a.unmortgage) {
      const cost = unmortgageCost(sp);
      if (p.cash < cost) fail(`you need £${cost}`);
      p.cash -= cost;
      s.props[a.space].mortgaged = false;
      ev.push({ type: 'unmortgaged', player: p.id, space: sp.index, amount: cost });
    } else {
      owe(s, p.id, null, mortgageInterest(sp), 'mortgage interest');
    }
    s.mortgageChoices.splice(k, 1);
  },

  payDebt(s, p, a, ev) {
    const d = s.debts[0];
    if (s.phase !== 'debt' || d.from !== p.id) fail('you don’t owe anything');
    if (p.cash < d.amount) fail(`you need £${d.amount}`);
    payDebt(s, d, ev);
    s.debts.shift();
  },

  bankrupt(s, p, a, ev) {
    const d = s.debts[0];
    if (s.phase !== 'debt' || d.from !== p.id) fail('you don’t owe anything');
    if (raisable(s, p.id) >= d.amount) fail('you can still raise enough by selling or mortgaging');
    goBankrupt(s, p, d.to, ev);
  },

  endTurn(s, p, a, ev) {
    if (p !== cur(s) || s.phase !== 'postRoll') fail('you can’t end your turn yet');
    nextTurn(s, ev);
  },

  proposeTrade(s, p, a, ev) {
    const to = player(s, a.to);
    if (!to || to === p || to.bankrupt) fail('pick another player');
    const give = cleanSide(a.give);
    const get = cleanSide(a.get);
    if (!give.cash && !get.cash && !give.spaces.length && !get.spaces.length && !give.jailCards.length && !get.jailCards.length)
      fail('empty trade');
    const lift = cleanLift(s, a, p.id, to.id, give, get);
    const trade = { from: p.id, to: to.id, give, get, ...(Object.keys(lift).length ? { lift } : {}) };
    checkTrade(s, trade);
    // one open offer per pair: a new offer replaces your last one to the same player
    s.trades = s.trades.filter((t) => !(t.from === p.id && t.to === to.id));
    const id = s.nextTradeId++;
    const turn = s.turnNo || 0;
    s.trades.push({ id, ...trade, turn, ...(a.counter ? { counterOf: a.counter } : {}) });
    if (p.kind === 'bot')
      s.offerLog = [...(s.offerLog || []), { from: p.id, to: to.id, give, get, turn }].slice(-60);
    ev.push({ type: 'tradeProposed', id, from: p.id, to: to.id, counter: a.counter || undefined });
  },

  // Turns down an offer and sends a different one back in the same step.
  counterTrade(s, p, a, ev) {
    const t = s.trades.find((x) => x.id === a.id);
    if (!t || t.to !== p.id) fail('no such offer');
    s.trades = s.trades.filter((x) => x !== t);
    ev.push({ type: 'tradeDeclined', id: t.id, countered: true });
    ACTIONS.proposeTrade(s, p, { to: t.from, give: a.give, get: a.get, lift: a.lift, counter: t.id }, ev);
  },

  acceptTrade(s, p, a, ev) {
    const t = s.trades.find((x) => x.id === a.id);
    if (!t || t.to !== p.id) fail('no such offer');
    if (!RESTING.includes(s.phase)) fail('finish the current step first');
    checkTrade(s, t);
    s.trades = s.trades.filter((x) => x !== t);
    giveSide(s, t.from, t.to, t.give, ev);
    giveSide(s, t.to, t.from, t.get, ev);
    ev.push({ type: 'tradeDone', id: t.id, from: t.from, to: t.to, give: t.give, get: t.get, ...(t.lift ? { lift: t.lift } : {}) });
    for (const [i, pid] of Object.entries(t.lift || {})) {
      const sp = spacesOf(s)[i];
      const cost = unmortgageCost(sp);
      player(s, pid).cash -= cost;
      s.props[i].mortgaged = false;
      ev.push({ type: 'unmortgaged', player: pid, space: sp.index, amount: cost, trade: t.id });
    }
    // other open offers that no longer add up (cash spent, site changed hands) are dropped
    s.trades = s.trades.filter((x) => {
      try { checkTrade(s, x); return true; } catch (e) { if (!(e instanceof RuleError)) throw e; return false; }
    });
  },

  declineTrade(s, p, a, ev) {
    const t = s.trades.find((x) => x.id === a.id);
    if (!t || t.to !== p.id) fail('no such offer');
    s.trades = s.trades.filter((x) => x !== t);
    ev.push({ type: 'tradeDeclined', id: t.id });
  },

  cancelTrade(s, p, a, ev) {
    const t = s.trades.find((x) => x.id === a.id);
    if (!t || t.from !== p.id) fail('no such offer');
    s.trades = s.trades.filter((x) => x !== t);
    ev.push({ type: 'tradeCancelled', id: t.id });
  },
};

function act(state, playerId, action) {
  if (state.phase === 'over') return { ok: false, error: 'the game is over', state, events: [] };
  const fn = action && Object.hasOwn(ACTIONS, action.type) && ACTIONS[action.type];
  if (!fn) return { ok: false, error: 'unknown action', state, events: [] };
  const s = structuredClone(state);
  const p = player(s, playerId);
  if (!p || p.bankrupt) return { ok: false, error: 'you’re not in this game', state, events: [] };
  const ev = [];
  try {
    fn(s, p, action, ev);
    advance(s, ev);
  } catch (e) {
    if (e instanceof RuleError) return { ok: false, error: e.message, state, events: [] };
    throw e;
  }
  return { ok: true, state: s, events: ev };
}

// Every action a player could take right now (bids are listed once, at the minimum).
// Handy for the UI's buttons and for future bots.
function legalActions(state, playerId) {
  const p = player(state, playerId);
  if (!p || p.bankrupt || state.phase === 'over') return [];
  const cands = [
    { type: 'roll' }, { type: 'payJailFine' }, { type: 'useJailCard' }, { type: 'buy' }, { type: 'decline' },
    { type: 'pass' }, { type: 'payDebt' }, { type: 'bankrupt' }, { type: 'endTurn' },
  ];
  if (state.auction) cands.push({ type: 'bid', amount: state.auction.highBid + 1 });
  for (const [i, pr] of Object.entries(state.props)) {
    if (pr.owner !== playerId) continue;
    const space = Number(i);
    cands.push({ type: 'build', space }, { type: 'sellBuilding', space }, { type: 'mortgage', space }, { type: 'unmortgage', space });
  }
  for (const g of Object.keys(B.GROUPS)) cands.push({ type: 'sellAllBuildings', group: Number(g) });
  for (const c of state.mortgageChoices) if (c.player === playerId)
    cands.push({ type: 'mortgageChoice', space: c.space, unmortgage: true }, { type: 'mortgageChoice', space: c.space, unmortgage: false });
  for (const t of state.trades) {
    if (t.to === playerId) cands.push({ type: 'acceptTrade', id: t.id }, { type: 'declineTrade', id: t.id });
    if (t.from === playerId) cands.push({ type: 'cancelTrade', id: t.id });
  }
  return cands.filter((a) => act(state, playerId, a).ok);
}

// What a player's screen may see: no deck order, dice seed or bots' notes.
function publicView(state) {
  const { rng, forcedDice, decks, offerLog, ...rest } = structuredClone(state);
  return { ...rest, decks: { chest: decks.chest.length, chance: decks.chance.length } };
}

module.exports = {
  createGame, act, legalActions, publicView, rentFor, raisable,
  spacesOf, unmortgageCost, PLAYER_KINDS, board: B,
};
