'use strict';
// Tests for the Monopoly bot's choices (lib/monopoly/bot.js).
const assert = require('assert');
const M = require('../lib/monopoly/engine');
const { chooseAction } = require('../lib/monopoly/bot');
const { board: B } = M;

// any fallback means the bot picked something illegal, so treat it as a failure
console.error = (...a) => { throw new Error(a.map(String).join(' ')); };

const at = (name) => B.SPACES.findIndex((s) => s.name === name);
const pl = (s, id) => s.players.find((p) => p.id === id);
const game = (n = 2, { skills = [], ...opts } = {}) => M.createGame({
  players: Array.from({ length: n }, (_, i) => ({ id: 'p' + i, kind: 'bot', skill: skills[i] })), seed: 1, shuffleOrder: false, ...opts,
});
const own = (s, pid, ...names) => names.forEach((n) => { s.props[at(n)].owner = pid; });
function go(s, pid, action) {
  const r = M.act(s, pid, action);
  assert.ok(r.ok, `${JSON.stringify(action)}: ${r.error}`);
  return r.state;
}

// Plays bots against each other until someone wins, checking every move is legal, that the
// table never gets stuck and that no turn goes on for ever.
function playOut(n, seed, opts) {
  let s = game(n, { seed, shuffleOrder: true, freeParking: true, ...opts });
  let moves = 0;
  let luck = seed; // repeatable stand-in for Math.random
  const random = () => (luck = (luck * 48271) % 2147483647) / 2147483647;
  let turn = s.turnNo;
  while (s.phase !== 'over') {
    let action = null;
    const p = s.players.find((x) => (action = chooseAction(s, x.id, {}, random)));
    assert.ok(p, `nobody will move in ${s.phase} (${n} players, seed ${seed})`);
    s = go(s, p.id, action);
    if (s.turnNo !== turn) { turn = s.turnNo; moves = 0; }
    assert.ok(++moves < 400, `turn never ends (${n} players, seed ${seed})`);
    assert.ok(s.turnNo < 400 * n, `game never ends (${n} players, seed ${seed})`);
  }
  return s.winner;
}
for (const n of [2, 3, 4, 5]) playOut(n, n);
playOut(4, 9, { limitedBuildings: true });
// poor and mixed bots still play legally and finish
playOut(2, 6, { skills: [0, 0] });
playOut(3, 7, { skills: [0.5, 0.5, 0.5] });
playOut(5, 8, { skills: [0, 0.25, 0.5, 0.75, 1], limitedBuildings: true });

// ---- skill: kept on bot seats, and a higher one wins ----
{
  const s = M.createGame({ players: [{ id: 'a', skill: 0.2 }, { id: 'b', kind: 'bot', skill: 7 }, { id: 'c', kind: 'bot' }, { id: 'd', kind: 'bot', skill: 0.4 }], shuffleOrder: false });
  assert.deepStrictEqual(s.players.map((p) => p.skill), [undefined, 1, 1, 0.4]);
  const wins = [1, 2, 3, 4, 5, 6].filter((seed) => playOut(2, seed, { skills: [0.2, 1] }) === 'p1').length;
  assert.ok(wins >= 5, `the better bot only won ${wins} of 6`);

  // full skill takes the best option, none takes the worst, and luck decides in between
  const buy = game(2, { skills: [0.5] });
  buy.phase = 'buy'; buy.pendingBuy = 3; pl(buy, 'p0').pos = 3;
  assert.strictEqual(chooseAction(buy, 'p0', {}, () => 0.1).type, 'buy');
  assert.strictEqual(chooseAction(buy, 'p0', {}, () => 0.9).type, 'decline');
  pl(buy, 'p0').skill = 1;
  assert.strictEqual(chooseAction(buy, 'p0', {}, () => 0.99).type, 'buy');
  // forced moves aren't up to luck
  const roll = game(2, { skills: [0] });
  assert.strictEqual(chooseAction(roll, 'p0').type, 'roll');
}

// ---- keeps to itself: no changes to the state, no peeking at the dice or decks ----
{
  const s = game(3);
  const before = JSON.stringify(s);
  assert.deepStrictEqual(chooseAction(s, 'p0'), { type: 'roll' });
  assert.strictEqual(chooseAction(s, 'p1'), null, 'nothing to do on someone else’s turn');
  assert.strictEqual(JSON.stringify(s), before);
  own(s, 'p1', 'Lola’s'); own(s, 'p0', 'Ben’s cookies', 'Battles');
  s.phase = 'postRoll'; s.turn.canRoll = false;
  const other = structuredClone(s);
  other.rng = 999; other.decks.chance.reverse(); other.decks.chest.reverse();
  assert.deepStrictEqual(chooseAction(s, 'p0'), chooseAction(other, 'p0'));
}

// ---- buying: takes a site it can afford, even by mortgaging to finish a set ----
{
  const s = game();
  s.phase = 'buy'; s.pendingBuy = at('Lola’s'); pl(s, 'p0').pos = at('Lola’s');
  assert.strictEqual(chooseAction(s, 'p0').type, 'buy');
  own(s, 'p0', 'Dancing dog', 'Amanda’s mews house', 'Stratford Station', 'Romford Station', 'Ealing Common Station');
  s.pendingBuy = at('Karen’s townhouse'); pl(s, 'p0').cash = 60;
  assert.strictEqual(chooseAction(s, 'p0').type, 'mortgage');
}

// ---- auctions: bids within its cash, doesn't outbid itself, drops out in the end ----
{
  const s = game();
  s.phase = 'auction';
  s.auction = { space: at('Lidl'), highBid: 0, highBidder: null, active: ['p0', 'p1'] };
  const bid = chooseAction(s, 'p1');
  assert.ok(bid.type === 'bid' && bid.amount > 0 && bid.amount < 160);
  Object.assign(s.auction, { highBid: 50, highBidder: 'p1' });
  assert.strictEqual(chooseAction(s, 'p1'), null);
  s.auction.highBid = 1500;
  assert.strictEqual(chooseAction(s, 'p0').type, 'pass');
}

// ---- builds on a full set, but keeps rent money when the next roll is dangerous ----
{
  const s = game();
  own(s, 'p0', 'Dancing dog', 'Amanda’s mews house', 'Karen’s townhouse');
  s.phase = 'postRoll'; s.turn.canRoll = false;
  assert.strictEqual(chooseAction(s, 'p0').type, 'build');
  own(s, 'p1', 'JK Comedy Club', 'Hammersmith Lyric', 'O2 arena');
  for (const n of ['JK Comedy Club', 'Hammersmith Lyric', 'O2 arena']) s.props[at(n)].buildings = 3;
  pl(s, 'p0').pos = 25; pl(s, 'p0').cash = 900;
  assert.notStrictEqual(chooseAction(s, 'p0').type, 'build');
}

// ---- debts: raises the money if it can, gives up only when it can't ----
{
  const s = game();
  own(s, 'p0', 'Lola’s', 'Hayden’s flat');
  pl(s, 'p0').cash = 10;
  s.phase = 'debt'; s.debts = [{ from: 'p0', to: 'p1', amount: 100, reason: 'rent' }];
  assert.strictEqual(chooseAction(s, 'p1'), null);
  assert.strictEqual(chooseAction(s, 'p0').type, 'mortgage');
  s.debts[0].amount = 1000;
  assert.strictEqual(chooseAction(s, 'p0').type, 'bankrupt');
}

// ---- bed: gets up early on, stays put once the board is dangerous ----
{
  const s = game();
  Object.assign(pl(s, 'p0'), { inJail: true, pos: B.JAIL });
  assert.strictEqual(chooseAction(s, 'p0').type, 'payJailFine');
  for (const pr of Object.values(s.props)) pr.owner = 'p1';
  for (const n of ['Wahacca', 'Las Iguanas', 'Chipotle']) s.props[at(n)].buildings = 5;
  assert.strictEqual(chooseAction(s, 'p0').type, 'roll');
}

// ---- trades: takes a good deal, won't hand over a set cheaply, doesn't nag ----
{
  const deal = (give, get) => {
    const s = game(3);
    pl(s, 'p1').kind = 'human';
    own(s, 'p0', 'Lidl', 'House Pottery'); own(s, 'p1', 'Sainsbury’s', 'Home bargains', 'Battles');
    s.phase = 'postRoll';
    return go(s, 'p1', { type: 'proposeTrade', to: 'p0', give, get });
  };
  assert.strictEqual(chooseAction(deal({ cash: 1200 }, { spaces: [at('House Pottery')] }), 'p0').type, 'acceptTrade');
  let s = deal({ cash: 170 }, { spaces: [at('Lidl')] });
  const a = chooseAction(s, 'p0');
  assert.ok(['declineTrade', 'counterTrade'].includes(a.type), 'won’t sell the last site of a set at list price');
  if (a.type === 'counterTrade') assert.ok(a.get.cash > 300);

  // an offer that was turned down isn't made again straight away
  s = game(3);
  own(s, 'p0', 'Dancing dog', 'Amanda’s mews house', 'Chipotle'); own(s, 'p1', 'Karen’s townhouse', 'Wahacca', 'Las Iguanas');
  s.phase = 'postRoll'; s.turn.canRoll = false; s.turnNo = 60;
  const offer = chooseAction(s, 'p0');
  assert.strictEqual(offer.type, 'proposeTrade');
  s = go(s, 'p0', offer);
  assert.ok(M.publicView(s).offerLog === undefined);
  s = go(s, 'p1', { type: 'declineTrade', id: s.trades[0].id });
  assert.notStrictEqual(chooseAction(s, 'p0').type, 'proposeTrade');
}

// ---- games saved before bots existed have no turn count or offer log ----
{
  const s = game(3);
  delete s.turnNo; delete s.offerLog;
  own(s, 'p0', 'Dancing dog', 'Amanda’s mews house'); own(s, 'p1', 'Karen’s townhouse');
  s.phase = 'postRoll'; s.turn.canRoll = false;
  go(s, 'p0', chooseAction(s, 'p0'));
}

console.log('monopoly bot ok');
