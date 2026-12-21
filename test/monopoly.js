'use strict';
// Rules tests for the Monopoly engine (lib/monopoly/engine.js).
const assert = require('assert');
const M = require('../lib/monopoly/engine');
const { board: B } = M;

const at = (name) => B.SPACES.findIndex((s) => s.name === name);
const ids = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const game = (n = 2, opts = {}) => M.createGame({ players: ids(n), seed: 1, shuffleOrder: false, startingCash: 1500, ...opts }); // rule tests use the UK box's £1,500
const pl = (s, id) => s.players.find((p) => p.id === id);
function go(s, pid, action) {
  const r = M.act(s, pid, action);
  assert.ok(r.ok, `${pid} ${JSON.stringify(action)}: ${r.error} (phase ${s.phase})`);
  return r.state;
}
const no = (s, pid, action) => assert.ok(!M.act(s, pid, action).ok, `expected ${JSON.stringify(action)} to be refused`);
const dice = (s, ...pairs) => { s.forcedDice.push(...pairs); return s; };
const own = (s, pid, ...names) => names.forEach((n) => { s.props[at(n)].owner = pid; });
const topCard = (s, deck, id) => { s.decks[deck] = [id, ...s.decks[deck].filter((c) => c !== id)]; };

// ---- setup ----
{
  assert.throws(() => M.createGame({ players: ids(1) }));
  assert.throws(() => M.createGame({ players: ids(9) }));
  assert.throws(() => M.createGame({ players: [{ id: 'a', kind: 'alien' }, { id: 'b' }] }));
  const s = M.createGame({ players: [...ids(7), { id: 'bot1', kind: 'bot' }], seed: 5 });
  assert.strictEqual(s.players.length, 8);
  assert.ok(s.players.every((p) => p.cash === 2000 && p.pos === 0), 'house rule: £2,000 each');
  assert.strictEqual(s.players.find((p) => p.id === 'bot1').kind, 'bot');
  assert.strictEqual(Object.keys(s.props).length, 28);
  assert.strictEqual(B.SPACES.length, 40);
  assert.strictEqual(B.CHEST.length, 16);
  assert.strictEqual(B.CHANCE.length, 16);
  assert.strictEqual(B.SPACES[38].amount, 100, 'Oyster card fare defaults to the standard £100');
  assert.strictEqual(M.spacesOf(M.createGame({ players: ids(2), oysterFare: 150 }))[38].amount, 150);
  const v = M.publicView(s);
  assert.ok(v.rng === undefined && v.decks.chest === 16);
}

// ---- buying, rent, colour-set doubling, passing Go ----
{
  let s = game();
  s = go(dice(s, [1, 2]), 'p0', { type: 'roll' }); // 3: Lola's
  assert.strictEqual(s.phase, 'buy');
  no(s, 'p1', { type: 'buy' });
  s = go(s, 'p0', { type: 'buy' });
  assert.strictEqual(pl(s, 'p0').cash, 1440);
  assert.strictEqual(s.phase, 'postRoll');
  no(s, 'p0', { type: 'roll' });
  s = go(s, 'p0', { type: 'endTurn' });
  s = go(dice(s, [1, 2]), 'p1', { type: 'roll' });
  assert.strictEqual(pl(s, 'p1').cash, 1496, 'Lola’s site rent is £4');
  assert.strictEqual(pl(s, 'p0').cash, 1444);
  // whole group doubles site rent
  own(s, 'p0', 'Ben’s cookies');
  assert.strictEqual(M.rentFor(s, at('Lola’s')), 8);
  s.props[at('Ben’s cookies')].mortgaged = true;
  assert.strictEqual(M.rentFor(s, at('Lola’s')), 8, 'still a full set with one mortgaged');
  assert.strictEqual(M.rentFor(s, at('Ben’s cookies')), 0, 'no rent on a mortgaged site');
  // passing Go
  s = game();
  s.players[0].pos = 38;
  s = go(dice(s, [2, 3]), 'p0', { type: 'roll' }); // to 3
  assert.strictEqual(pl(s, 'p0').cash, 1700);
}

// ---- auctions (declining sends the site to auction, open to everyone) ----
{
  let s = game(3);
  s = go(dice(s, [1, 2]), 'p0', { type: 'roll' });
  s = go(s, 'p0', { type: 'decline' });
  assert.strictEqual(s.phase, 'auction');
  assert.deepStrictEqual(s.auction.active, ['p0', 'p1', 'p2']);
  s = go(s, 'p1', { type: 'bid', amount: 10 });
  no(s, 'p2', { type: 'bid', amount: 10 });
  no(s, 'p1', { type: 'pass' });
  s = go(s, 'p2', { type: 'bid', amount: 30 });
  s = go(s, 'p0', { type: 'pass' });
  s = go(s, 'p1', { type: 'pass' });
  assert.strictEqual(s.props[at('Lola’s')].owner, 'p2');
  assert.strictEqual(pl(s, 'p2').cash, 1470);
  assert.strictEqual(s.phase, 'postRoll');
  // nobody bids: stays with the bank
  s = game();
  s = go(dice(s, [1, 2]), 'p0', { type: 'roll' });
  s = go(s, 'p0', { type: 'decline' });
  s = go(go(s, 'p0', { type: 'pass' }), 'p1', { type: 'pass' });
  assert.strictEqual(s.props[at('Lola’s')].owner, null);
}

// ---- building evenly, hotels, selling, shortage ----
{
  let s = game(2, { limitedBuildings: true });
  own(s, 'p0', 'Ben’s cookies', 'Lola’s');
  const ben = at('Ben’s cookies'), lola = at('Lola’s');
  s = go(s, 'p0', { type: 'build', space: ben });
  no(s, 'p0', { type: 'build', space: ben }); // uneven
  s = go(s, 'p0', { type: 'build', space: lola });
  assert.strictEqual(pl(s, 'p0').cash, 1400);
  assert.strictEqual(s.bank.houses, 30);
  no(s, 'p0', { type: 'mortgage', space: ben });
  for (let i = 0; i < 3; i++) { s = go(s, 'p0', { type: 'build', space: ben }); s = go(s, 'p0', { type: 'build', space: lola }); }
  s = go(s, 'p0', { type: 'build', space: ben });
  assert.strictEqual(s.props[ben].buildings, 5);
  assert.strictEqual(s.bank.hotels, 11);
  assert.strictEqual(s.bank.houses, 28, 'hotel hands 4 houses back');
  assert.strictEqual(M.rentFor(s, ben), 250);
  assert.strictEqual(M.rentFor(s, lola), 320);
  no(s, 'p0', { type: 'sellBuilding', space: lola }); // must sell the hotel first
  s = go(s, 'p0', { type: 'sellBuilding', space: ben });
  assert.strictEqual(s.props[ben].buildings, 4);
  assert.strictEqual(pl(s, 'p0').cash, 1500 - 450 + 25);
  // hotel can't break down when the bank is out of houses
  s = go(s, 'p0', { type: 'build', space: ben });
  s.bank.houses = 2;
  no(s, 'p0', { type: 'sellBuilding', space: ben });
  const before = pl(s, 'p0').cash;
  s = go(s, 'p0', { type: 'sellAllBuildings', group: 1 });
  assert.strictEqual(pl(s, 'p0').cash, before + (9 * 50) / 2);
  assert.strictEqual(s.bank.hotels, 12);
  assert.strictEqual(s.bank.houses, 6);
  // need the whole group, and none mortgaged
  s = game(2, { limitedBuildings: true });
  own(s, 'p0', 'Ben’s cookies');
  no(s, 'p0', { type: 'build', space: ben });
  own(s, 'p0', 'Lola’s');
  s.props[lola].mortgaged = true;
  no(s, 'p0', { type: 'build', space: ben });
  s.props[lola].mortgaged = false;
  s.bank.houses = 0;
  no(s, 'p0', { type: 'build', space: ben });
  // no limit by default, or in a game saved before the option existed
  for (const old of [false, true]) {
    s = game();
    own(s, 'p0', 'Ben’s cookies', 'Lola’s');
    if (old) delete s.options.limitedBuildings;
    s.bank = { houses: 0, hotels: 0 };
    for (let i = 0; i < 5; i++) { s = go(s, 'p0', { type: 'build', space: ben }); s = go(s, 'p0', { type: 'build', space: lola }); }
    for (const [space, left] of [[ben, 4], [lola, 4], [ben, 3]]) {
      s = go(s, 'p0', { type: 'sellBuilding', space });
      assert.strictEqual(s.props[space].buildings, left);
    }
    assert.deepStrictEqual(s.bank, { houses: 0, hotels: 0 });
  }
}

// ---- stations and utilities ----
{
  const s = game();
  own(s, 'p0', 'Stratford Station', 'Romford Station', 'Ealing Common Station');
  assert.strictEqual(M.rentFor(s, at('Romford Station')), 100);
  own(s, 'p0', 'Netflix');
  assert.strictEqual(M.rentFor(s, at('Netflix'), { diceTotal: 7 }), 28);
  own(s, 'p0', 'Deliveroo Plus');
  assert.strictEqual(M.rentFor(s, at('Netflix'), { diceTotal: 7 }), 70);
}

// ---- mortgages ----
{
  let s = game();
  own(s, 'p0', 'Hayden’s flat');
  s = go(s, 'p0', { type: 'mortgage', space: 39 });
  assert.strictEqual(pl(s, 'p0').cash, 1700);
  no(s, 'p0', { type: 'mortgage', space: 39 });
  s = go(s, 'p0', { type: 'unmortgage', space: 39 });
  assert.strictEqual(pl(s, 'p0').cash, 1480, 'mortgage plus 10%');
}

// ---- bed (jail) ----
{
  // landing on Go to bed
  let s = game();
  s.players[0].pos = 25;
  s = go(dice(s, [2, 3]), 'p0', { type: 'roll' });
  assert.ok(pl(s, 'p0').inJail && pl(s, 'p0').pos === 10);
  assert.strictEqual(s.phase, 'postRoll');
  // three doubles
  s = game();
  s.players[0].pos = 21; s.players[1].pos = 21; // keep landings simple
  s = go(dice(s, [1, 1]), 'p0', { type: 'roll' }); // 23 Amanda's
  s = go(s, 'p0', { type: 'decline' });
  s = go(go(s, 'p0', { type: 'pass' }), 'p1', { type: 'pass' });
  assert.strictEqual(s.phase, 'preRoll', 'doubles roll again');
  s = go(dice(s, [1, 1]), 'p0', { type: 'roll' }); // 25 station
  s = go(s, 'p0', { type: 'decline' });
  s = go(go(s, 'p0', { type: 'pass' }), 'p1', { type: 'pass' });
  s = go(dice(s, [2, 2]), 'p0', { type: 'roll' });
  assert.ok(pl(s, 'p0').inJail && pl(s, 'p0').pos === 10, 'third double sends you to bed');
  assert.strictEqual(s.phase, 'postRoll');
  // in bed: fail twice, third failure pays £50 and moves
  s = go(s, 'p0', { type: 'endTurn' });
  s = game();
  s.players[0].inJail = true; s.players[0].pos = 10;
  s.players[1].pos = 11; // p1 stays on Sainsbury's-ish squares
  s = go(dice(s, [1, 2]), 'p0', { type: 'roll' });
  assert.ok(pl(s, 'p0').inJail && pl(s, 'p0').pos === 10 && pl(s, 'p0').jailTurns === 1);
  s.turn.canRoll = false; s.phase = 'postRoll';
  s = go(s, 'p0', { type: 'endTurn' });
  s.current = 0; s.turn.canRoll = true; s.phase = 'preRoll';
  s = go(dice(s, [1, 2]), 'p0', { type: 'roll' });
  assert.strictEqual(pl(s, 'p0').jailTurns, 2);
  s.turn.canRoll = true; s.phase = 'preRoll';
  s = go(dice(s, [2, 4]), 'p0', { type: 'roll' }); // third try fails: pay £50, move 6 to 16 Wahacca
  assert.ok(!pl(s, 'p0').inJail);
  assert.strictEqual(pl(s, 'p0').pos, 16);
  assert.strictEqual(pl(s, 'p0').cash, 1450);
  assert.strictEqual(s.phase, 'buy');
  // doubles get you out but no extra roll
  s = game();
  s.players[0].inJail = true; s.players[0].pos = 10;
  s = go(dice(s, [3, 3]), 'p0', { type: 'roll' }); // 16
  assert.ok(!pl(s, 'p0').inJail && pl(s, 'p0').pos === 16);
  s = go(s, 'p0', { type: 'buy' });
  assert.strictEqual(s.phase, 'postRoll');
  // pay the fine, or use Elvanse
  s = game();
  s.players[0].inJail = true; s.players[0].pos = 10;
  no(s, 'p0', { type: 'useJailCard' });
  s = go(s, 'p0', { type: 'payJailFine' });
  assert.ok(!pl(s, 'p0').inJail && pl(s, 'p0').cash === 1450 && s.phase === 'preRoll');
  s = game();
  s.players[0].inJail = true; s.players[0].pos = 10;
  s.players[0].jailCards = ['c-elvanse'];
  s.decks.chest = s.decks.chest.filter((c) => c !== 'c-elvanse');
  s = go(s, 'p0', { type: 'useJailCard' });
  assert.ok(!pl(s, 'p0').inJail && s.decks.chest.at(-1) === 'c-elvanse');
  // landlords in bed still collect rent
  s = game();
  own(s, 'p0', 'Lola’s');
  s.players[0].inJail = true; s.players[0].pos = 10;
  s.current = 1;
  s = go(dice(s, [1, 2]), 'p1', { type: 'roll' });
  assert.strictEqual(pl(s, 'p0').cash, 1504);
}

// ---- cards ----
{
  // Elvanse is kept, not returned
  let s = game();
  topCard(s, 'chest', 'c-elvanse');
  s = go(dice(s, [1, 1]), 'p0', { type: 'roll' }); // 2 Community Chest
  assert.deepStrictEqual(pl(s, 'p0').jailCards, ['c-elvanse']);
  assert.strictEqual(s.decks.chest.length, 15);
  // birthday collects from every other player (4 players)
  s = game(4);
  topCard(s, 'chest', 'c-birthday');
  s = go(dice(s, [1, 1]), 'p0', { type: 'roll' });
  assert.strictEqual(pl(s, 'p0').cash, 1530);
  assert.ok(['p1', 'p2', 'p3'].every((id) => pl(s, id).cash === 1490));
  // pay each player
  s = game(5);
  topCard(s, 'chance', 'h-students');
  s = go(dice(s, [3, 4]), 'p0', { type: 'roll' }); // 7 Chance
  assert.strictEqual(pl(s, 'p0').cash, 1300);
  // nearest station, owned: double rent
  s = game();
  own(s, 'p1', 'Ole and steen'); // unrelated
  own(s, 'p1', 'Romford Station');
  topCard(s, 'chance', 'h-station-1');
  s = go(dice(s, [3, 4]), 'p0', { type: 'roll' });
  assert.strictEqual(pl(s, 'p0').pos, 15);
  assert.strictEqual(pl(s, 'p1').cash, 1550);
  // nearest utility, owned: ten times a fresh throw
  s = game();
  own(s, 'p1', 'Deliveroo Plus');
  topCard(s, 'chance', 'h-utility');
  s = go(dice(s, [3, 4], [2, 3]), 'p0', { type: 'roll' });
  assert.strictEqual(pl(s, 'p0').pos, 12);
  assert.strictEqual(pl(s, 'p1').cash, 1550);
  // nearest from the last Chance wraps past Go
  s = game();
  s.players[0].pos = 30; s.players[0].inJail = false;
  topCard(s, 'chance', 'h-utility');
  s.players[0].pos = 29;
  s = go(dice(s, [3, 4]), 'p0', { type: 'roll' }); // 36 Chance -> Deliveroo (12), passing Go
  assert.strictEqual(pl(s, 'p0').pos, 12);
  assert.strictEqual(pl(s, 'p0').cash, 1700);
  assert.strictEqual(s.phase, 'buy');
  // go back 3 from the first Chance lands on BBC Licence fee
  s = game();
  topCard(s, 'chance', 'h-back3');
  s = go(dice(s, [3, 4]), 'p0', { type: 'roll' });
  assert.strictEqual(pl(s, 'p0').pos, 4);
  assert.strictEqual(pl(s, 'p0').cash, 1300);
  // repairs
  s = game();
  own(s, 'p0', 'Ben’s cookies', 'Lola’s');
  s.props[1].buildings = 5; s.props[3].buildings = 4;
  topCard(s, 'chance', 'h-repairs');
  s = go(dice(s, [3, 4]), 'p0', { type: 'roll' });
  assert.strictEqual(pl(s, 'p0').cash, 1500 - 100 - 100);
  // advance to Go from Chance
  s = game();
  topCard(s, 'chance', 'h-go');
  s = go(dice(s, [3, 4]), 'p0', { type: 'roll' });
  assert.ok(pl(s, 'p0').pos === 0 && pl(s, 'p0').cash === 1700);
}

// ---- debt, raising money, bankruptcy ----
{
  // must raise cash before paying
  let s = game();
  own(s, 'p1', 'Hayden’s flat', 'Rachel’s house');
  s.props[39].buildings = 5; s.props[37].buildings = 4;
  s.players[0].pos = 36; s.players[0].cash = 1000;
  own(s, 'p0', 'O2 arena'); // mortgage value 160
  s = go(dice(s, [1, 2]), 'p0', { type: 'roll' }); // 39: £2000 rent
  assert.strictEqual(s.phase, 'debt');
  no(s, 'p0', { type: 'endTurn' });
  no(s, 'p0', { type: 'payDebt' });
  // can't raise £2000 from £1000 + £160
  s = go(s, 'p0', { type: 'bankrupt' });
  assert.ok(pl(s, 'p0').bankrupt);
  assert.strictEqual(s.phase, 'over');
  assert.strictEqual(s.winner, 'p1');
  assert.strictEqual(pl(s, 'p1').cash, 2500);
  assert.strictEqual(s.props[at('O2 arena')].owner, 'p1');

  // raise by mortgaging, then pay
  s = game();
  own(s, 'p1', 'Lola’s');
  s.players[0].cash = 2;
  own(s, 'p0', 'Stratford Station');
  s = go(dice(s, [1, 2]), 'p0', { type: 'roll' });
  assert.strictEqual(s.phase, 'debt');
  no(s, 'p0', { type: 'bankrupt' });
  s = go(s, 'p0', { type: 'mortgage', space: 5 }); // the debt pays itself once there's enough cash
  assert.strictEqual(pl(s, 'p0').cash, 98);
  assert.strictEqual(s.phase, 'postRoll');

  // bankrupt to a player: mortgaged deeds pass on with the 10% choice
  s = game(3);
  own(s, 'p1', 'Lola’s');
  s.props[3].buildings = 0;
  s.players[0].cash = 1;
  own(s, 'p0', 'Ben’s cookies');
  s.props[1].mortgaged = true;
  s = go(dice(s, [1, 2]), 'p0', { type: 'roll' });
  s = go(s, 'p0', { type: 'bankrupt' });
  assert.strictEqual(s.phase, 'mortgageChoice');
  s = go(s, 'p1', { type: 'mortgageChoice', space: 1, unmortgage: false });
  assert.strictEqual(pl(s, 'p1').cash, 1500 + 1 - 3);
  assert.ok(s.props[1].mortgaged && s.props[1].owner === 'p1');
  assert.strictEqual(s.phase, 'preRoll');
  assert.strictEqual(s.players[s.current].id, 'p1', 'turn moves on from the bankrupt player');

  // bankrupt to the bank: everything is auctioned unmortgaged
  s = game(3);
  s.players[0].cash = 10;
  own(s, 'p0', 'Ben’s cookies', 'Lola’s');
  s.props[1].mortgaged = true; s.props[3].mortgaged = true;
  s = go(dice(s, [2, 2]), 'p0', { type: 'roll' }); // BBC Licence fee £200
  s = go(s, 'p0', { type: 'bankrupt' });
  assert.strictEqual(s.phase, 'auction');
  assert.strictEqual(s.auction.space, 1);
  assert.deepStrictEqual(s.auction.active, ['p1', 'p2']);
  s = go(s, 'p2', { type: 'bid', amount: 5 });
  s = go(s, 'p1', { type: 'pass' });
  assert.ok(s.props[1].owner === 'p2' && !s.props[1].mortgaged);
  assert.strictEqual(s.auction.space, 3);
  s = go(go(s, 'p1', { type: 'pass' }), 'p2', { type: 'pass' });
  assert.strictEqual(s.props[3].owner, null);
  assert.strictEqual(s.phase, 'preRoll');
  assert.strictEqual(s.players[s.current].id, 'p1');
}

// ---- trades ----
{
  let s = game(3);
  own(s, 'p0', 'Ben’s cookies');
  own(s, 'p1', 'Lola’s');
  s.props[3].mortgaged = true;
  // house rule: a mortgaged site can be traded, but the offer must say who lifts the mortgage
  no(s, 'p0', { type: 'proposeTrade', to: 'p1', give: { cash: 100 }, get: { spaces: [3] } });
  no(s, 'p0', { type: 'proposeTrade', to: 'p1', give: { cash: 100 }, get: { spaces: [3] }, lift: { 3: 'p2' } });
  s = go(s, 'p0', { type: 'proposeTrade', to: 'p1', give: { cash: 100 }, get: { spaces: [3] }, lift: { 3: 'p1' } });
  no(s, 'p2', { type: 'acceptTrade', id: 1 });
  // an offer that goes stale (unmortgaged after it was sent) can't be accepted
  s = go(s, 'p1', { type: 'unmortgage', space: 3 });
  no(s, 'p1', { type: 'acceptTrade', id: 1 });
  s = go(s, 'p1', { type: 'mortgage', space: 3 });
  const p1cash = pl(s, 'p1').cash;
  s = go(s, 'p1', { type: 'acceptTrade', id: 1 });
  assert.strictEqual(s.props[3].owner, 'p0');
  assert.strictEqual(pl(s, 'p0').cash, 1500 - 100);
  assert.strictEqual(pl(s, 'p1').cash, p1cash + 100 - 33, 'seller paid mortgage (30) + 10% (3)');
  assert.ok(!s.props[3].mortgaged);
  // the receiver can pay instead, and the trade's cash counts towards it
  s.props[3].mortgaged = true;
  pl(s, 'p2').cash = 10;
  no(s, 'p2', { type: 'proposeTrade', to: 'p0', get: { spaces: [3] }, lift: { 3: 'p2' } });
  s = go(s, 'p2', { type: 'proposeTrade', to: 'p0', get: { spaces: [3], cash: 30 }, lift: { 3: 'p2' } });
  s = go(s, 'p0', { type: 'acceptTrade', id: 2 });
  assert.strictEqual(s.props[3].owner, 'p2');
  assert.ok(!s.props[3].mortgaged);
  assert.strictEqual(pl(s, 'p2').cash, 10 + 30 - 33);
  s.props[3].owner = 'p0';
  assert.strictEqual(s.phase, 'preRoll');
  // no trading sites in a group with buildings
  s.props[1].buildings = 1;
  no(s, 'p0', { type: 'proposeTrade', to: 'p2', give: { spaces: [3] } });
  // can't offer what you don't have
  no(s, 'p2', { type: 'proposeTrade', to: 'p0', give: { cash: 5000 } });
  no(s, 'p2', { type: 'proposeTrade', to: 'p2', give: { cash: 5 } });
}

// ---- counter-offers, replacing offers, stale offers, Elvanse cards ----
{
  let s = game(3);
  own(s, 'p0', 'Ben’s cookies');
  own(s, 'p1', 'Lola’s');
  pl(s, 'p1').jailCards.push('c-elvanse');
  s = go(s, 'p0', { type: 'proposeTrade', to: 'p1', give: { cash: 50 }, get: { spaces: [3] } });
  s = go(s, 'p0', { type: 'proposeTrade', to: 'p1', give: { cash: 80 }, get: { spaces: [3] } });
  assert.strictEqual(s.trades.length, 1, 'a new offer to the same player replaces the old one');
  assert.strictEqual(s.trades[0].give.cash, 80);
  const id = s.trades[0].id;
  // only the person it was sent to can counter
  no(s, 'p0', { type: 'counterTrade', id, give: { spaces: [3] }, get: { cash: 150 } });
  s = go(s, 'p1', { type: 'counterTrade', id, give: { spaces: [3], jailCards: ['c-elvanse'] }, get: { cash: 150 } });
  assert.strictEqual(s.trades.length, 1);
  const c = s.trades[0];
  assert.ok(c.from === 'p1' && c.to === 'p0' && c.get.cash === 150);
  s = go(s, 'p0', { type: 'acceptTrade', id: c.id });
  assert.strictEqual(s.props[3].owner, 'p0');
  assert.deepStrictEqual(pl(s, 'p0').jailCards, ['c-elvanse']);
  assert.strictEqual(pl(s, 'p0').cash, 1350);
  assert.strictEqual(pl(s, 'p1').cash, 1650);
  // an offer that no longer adds up is dropped when another trade goes through
  s = go(s, 'p2', { type: 'proposeTrade', to: 'p0', give: { cash: 10 }, get: { spaces: [1] } });
  s = go(s, 'p1', { type: 'proposeTrade', to: 'p0', give: { cash: 20 }, get: { spaces: [1] } });
  s = go(s, 'p0', { type: 'acceptTrade', id: s.trades[1].id });
  assert.strictEqual(s.props[1].owner, 'p1');
  assert.strictEqual(s.trades.length, 0);
  // can't accept mid-auction, but can while raising money for a debt
  s.auctions = [5]; // the next step opens an auction
  s = go(s, 'p1', { type: 'proposeTrade', to: 'p0', give: { cash: 5 }, get: { jailCards: ['c-elvanse'] } });
  assert.strictEqual(s.phase, 'auction');
  no(s, 'p0', { type: 'acceptTrade', id: s.trades[0].id });
}

// ---- legal actions ----
{
  const s = game();
  assert.deepStrictEqual(M.legalActions(s, 'p0').map((a) => a.type), ['roll']);
  assert.deepStrictEqual(M.legalActions(s, 'p1'), []);
}

// ---- random full games with 2 to 8 seats, driven only by legalActions ----
for (const n of [2, 4, 8]) {
  for (let seed = 1; seed <= 1; seed++) {
    let s = M.createGame({ players: ids(n).map((p, i) => ({ ...p, kind: i ? 'bot' : 'human' })), seed: seed * 97 + n, limitedBuildings: seed % 2 === 0 });
    let r = seed * 7919 + n;
    const rand = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let step = 0; step < 500 && s.phase !== 'over'; step++) {
      const options = s.players.filter((p) => !p.bankrupt).flatMap((p) => M.legalActions(s, p.id).map((a) => [p.id, a]));
      assert.ok(options.length, `stuck in ${s.phase}`);
      // prefer moving the game along; still exercise building, mortgaging and bidding
      const progress = options.filter(([, a]) => !['mortgage', 'unmortgage', 'sellBuilding', 'sellAllBuildings', 'decline', 'cancelTrade', 'declineTrade'].includes(a.type));
      const pool = progress.length && rand() < 0.85 ? progress : options;
      const [pid, a] = pool[Math.floor(rand() * pool.length)];
      if (a.type === 'bid') a.amount = Math.min(pl(s, pid).cash, a.amount + Math.floor(rand() * 40));
      if (a.type === 'bid' && a.amount <= s.auction.highBid) continue;
      s = go(s, pid, a);
      // invariants
      let houses = 0, hotels = 0;
      for (const pr of Object.values(s.props)) { if (pr.buildings === 5) hotels++; else houses += pr.buildings; }
      if (s.options.limitedBuildings) {
        assert.strictEqual(houses + s.bank.houses, 32);
        assert.strictEqual(hotels + s.bank.hotels, 12);
      }
      assert.ok(s.players.every((p) => p.cash >= 0));
      const cards = s.decks.chest.length + s.decks.chance.length + s.players.reduce((t, p) => t + p.jailCards.length, 0);
      assert.strictEqual(cards, 32);
      for (const pr of Object.values(s.props)) if (pr.owner) assert.ok(!pl(s, pr.owner).bankrupt);
    }
  }
}

// ---- Free parking pot (house rule, off unless options.freeParking) ----
{
  // off: tax goes to the bank, Free parking pays nothing
  let s = dice(game(), [1, 3]);
  s = go(s, 'p0', { type: 'roll' });
  assert.strictEqual(pl(s, 'p0').cash, 1300);
  assert.strictEqual(s.pot, 0);
  // on: tax, card fines and the bed fine go in; buying and unmortgaging don't
  s = dice(game(2, { freeParking: true }), [1, 3]);
  assert.strictEqual(s.options.freeParking, true);
  s = go(s, 'p0', { type: 'roll' });
  assert.strictEqual(s.pot, 200, 'BBC Licence fee goes in the pot');
  s = go(s, 'p0', { type: 'endTurn' });
  topCard(s, 'chest', 'c-labour');
  dice(s, [1, 1]);
  s = go(s, 'p1', { type: 'roll' }); // lands on Community Chest (2)
  assert.strictEqual(s.pot, 300, 'card fine goes in the pot');
  // p0 buys a property: that money still goes to the bank
  const before = s.pot;
  s.current = 0; s.turn = { doubles: 0, canRoll: true, lastRoll: null }; s.phase = 'preRoll';
  pl(s, 'p0').pos = 3; dice(s, [1, 1]); // 3 -> 5 (first station)
  s = go(s, 'p0', { type: 'roll' });
  s = go(s, 'p0', { type: 'buy' });
  s.turn.canRoll = false; s.phase = 'postRoll';
  assert.strictEqual(s.pot, before, 'buying pays the bank, not the pot');
  // landing on Free parking scoops the lot
  s = go(s, 'p0', { type: 'endTurn' });
  s.current = 0; s.turn = { doubles: 0, canRoll: true, lastRoll: null }; s.phase = 'preRoll';
  pl(s, 'p0').pos = 15;
  const cash = pl(s, 'p0').cash;
  dice(s, [2, 3]);
  const r = M.act(s, 'p0', { type: 'roll' });
  assert.ok(r.ok);
  assert.strictEqual(r.state.pot, 0);
  assert.strictEqual(pl(r.state, 'p0').cash, cash + before);
  assert.ok(r.events.some((e) => e.type === 'potWon' && e.amount === before));
  // the bed fine goes in too
  s = r.state;
  s = go(s, 'p0', { type: 'endTurn' });
  pl(s, 'p1').inJail = true; pl(s, 'p1').pos = B.JAIL;
  s = go(s, 'p1', { type: 'payJailFine' });
  assert.strictEqual(s.pot, B.JAIL_FINE);
}

console.log('monopoly ok');
