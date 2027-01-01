'use strict';
// Plays a seat at the Monopoly table.
//
// chooseAction(state, playerId) returns the one engine action that player should take
// now, or null if they have nothing to do. It is pure: it never changes the state, and
// never looks at the dice seed or the order of the decks, so a bot knows only what a
// person at the table would. Bots act out of turn too (auctions, debts, trades), so ask
// each of them after every change.
//
// A bot's `skill` (0 to 1, kept on its seat) says how often it settles for less than its
// best idea. At 1 it always plays its best move; below that, each real choice gets up to
// five ranked options and luck picks one, leaning further down the list the lower it is.
//
// Everything rests on worth(): roughly how many pounds a player's position is worth,
// counting the rent it should bring in. Trades, bids and sales compare worth before and
// after.

const M = require('./engine');
const { board: B, spacesOf, unmortgageCost } = M;

const T = {
  deed: 1.7, // what a deed is worth beyond its rent, as a share of its price
  horizon: 28, // turns of future rent, per opponent, that a site is credited with
  shortCash: 300, // below this much cash, each missing pound costs extra
  shortCashWeight: 0.6,
  risk: 0.12, // keep enough cash that the next roll costs more only this often
  minReserve: 100,
  mortgageTo: 3, // mortgage spare deeds to build up to this many houses
  worstTrade: 500, // the most a less skilful bot will lose in one trade
  worstBid: 1.5, // and the most it will bid, as a multiple of what the site is worth to it
  stay: 1, // scales how dangerous the board must be before bed looks the better place
  dangerTurns: 1.5, // and at least this many average turns' costs
  buyCaution: 0.7, // share of that cash to keep when buying a site
  tradeMargin: 250, // how much better off a trade has to leave the bot
  haggle: 80, // the same, when it's the reply to the bot's own offer
  offerSweetener: 270, // how much better off the other side should be before a bot offers
  offerGap: 2, // rounds between offers to the same player, growing with each one
  repeatGap: 20, // rounds before asking again for the same swap
  offerLife: 2, // rounds an unanswered offer stays open
  patience: 30, // rounds before the bot starts giving more ground to break a stalemate
};

// ---------- how often each space is landed on ----------

// Long-run chance of a turn's move ending on each space, from the dice, Go to bed and the
// movement cards.
const LANDING = (() => {
  const roll = [];
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) roll[a + b] = (roll[a + b] || 0) + 1 / 36;
  const nearest = (i, kind) => { do i = (i + 1) % 40; while (B.SPACES[i].kind !== kind); return i; };
  const settle = (i, p, out) => {
    const sp = B.SPACES[i];
    if (sp.kind === 'gotojail') { out[B.JAIL] += p; return; }
    const deck = sp.kind === 'chest' ? B.CHEST : sp.kind === 'chance' ? B.CHANCE : null;
    if (!deck) { out[i] += p; return; }
    for (const { effect: e } of deck) {
      const q = p / deck.length;
      if (e.type === 'advance') settle(e.to, q, out);
      else if (e.type === 'nearest') settle(nearest(i, e.kind), q, out);
      else if (e.type === 'back') settle((i + 40 - e.spaces) % 40, q, out);
      else if (e.type === 'jail') out[B.JAIL] += q;
      else out[i] += q;
    }
  };
  let at = new Array(40).fill(1 / 40);
  for (let n = 0; n < 60; n++) {
    const next = new Array(40).fill(0);
    for (let i = 0; i < 40; i++) for (let d = 2; d <= 12; d++) settle((i + d) % 40, at[i] * roll[d], next);
    at = next;
  }
  return Object.assign(at, { roll });
})();

const GROUP_SPACES = {};
for (const sp of B.SPACES) if (sp.kind === 'property') (GROUP_SPACES[sp.group] ||= []).push(sp);
const STATIONS = B.SPACES.filter((sp) => sp.kind === 'station');
const UTILITIES = B.SPACES.filter((sp) => sp.kind === 'utility');
const GROUP_IDS = Object.keys(B.GROUPS).map(Number);

const player = (s, id) => s.players.find((p) => p.id === id);
const others = (s, id) => s.players.filter((p) => !p.bankrupt && p.id !== id);
const rounds = (s, n) => n * s.players.filter((p) => !p.bankrupt).length;
const ownsAll = (s, pid, g) => GROUP_SPACES[g].every((sp) => s.props[sp.index].owner === pid);
const hasBuildings = (s, g) => GROUP_SPACES[g].some((sp) => s.props[sp.index].buildings);
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

// A cheap copy that shares everything except cash and deeds, for "what if" questions.
const whatIf = (s) => ({
  ...s,
  players: s.players.map((p) => ({ ...p })),
  props: Object.fromEntries(Object.entries(s.props).map(([i, pr]) => [i, { ...pr }])),
});

// ---------- what a position is worth ----------

// Rent a full colour group brings in per opponent turn with every site at `level`.
const groupIncome = (g, level) =>
  sum(GROUP_SPACES[g].map((sp) => LANDING[sp.index] * (level ? sp.rent[level] : sp.rent[0] * 2)));

function worth(s, pid) {
  const p = player(s, pid);
  if (p.bankrupt) return 0;
  const opps = others(s, pid);
  const turns = T.horizon * opps.length;
  let total = p.cash + 40 * p.jailCards.length;
  total -= T.shortCashWeight * Math.max(0, T.shortCash - p.cash);

  const full = [];
  for (const g of GROUP_IDS) {
    const mine = GROUP_SPACES[g].filter((sp) => s.props[sp.index].owner === pid);
    if (!mine.length) continue;
    if (mine.length === GROUP_SPACES[g].length) { full.push(g); continue; }
    const rest = GROUP_SPACES[g].filter((sp) => s.props[sp.index].owner !== pid);
    const open = rest.every((sp) => !s.props[sp.index].owner);
    // a part-built set is worth more the closer it is, and more if the rest is still for sale
    const closeness = mine.length === GROUP_SPACES[g].length - 1 ? (open ? 0.45 : 0.3) : open ? 0.15 : 0;
    for (const sp of mine) {
      const pr = s.props[sp.index];
      total += sp.price * (T.deed + closeness) - (pr.mortgaged ? unmortgageCost(sp) : 0);
      total += turns * LANDING[sp.index] * sp.rent[0] * (pr.mortgaged ? 0.5 : 1);
    }
  }

  // Full sets: count the houses the player could soon afford, on the best sets first.
  // Rent can't exceed what the opponents have to pay it with.
  let budget = Math.max(0, p.cash - T.minReserve) + 200;
  let income = 0;
  full.sort((a, b) => groupIncome(b, 3) / B.GROUPS[b].house - groupIncome(a, 3) / B.GROUPS[a].house);
  for (const g of full) {
    const group = GROUP_SPACES[g];
    const house = B.GROUPS[g].house;
    let level = 0;
    for (const sp of group) {
      const pr = s.props[sp.index];
      level += pr.buildings / group.length;
      total += sp.price * T.deed;
      if (pr.mortgaged) { const c = unmortgageCost(sp); total -= c; budget -= c; }
    }
    total += level * group.length * (house / 2);
    let reach = Math.floor(level);
    while (reach < 5 && budget >= house * group.length) { reach++; budget -= house * group.length; }
    const now = groupIncome(g, Math.floor(level));
    const next = groupIncome(g, Math.min(5, Math.floor(level) + 1));
    const have = now + (next - now) * (level % 1);
    const gain = turns * (groupIncome(g, Math.max(reach, Math.floor(level))) - have);
    const cost = Math.max(0, reach - level) * group.length * (house / 2); // half comes back on sale
    income += turns * have + Math.max(0, 0.8 * gain - cost);
  }

  for (const [set, rent] of [
    [STATIONS, (n) => STATIONS[0].rent[n - 1]],
    [UTILITIES, (n) => 7 * (n === 2 ? 10 : 4)],
  ]) {
    const mine = set.filter((sp) => s.props[sp.index].owner === pid);
    for (const sp of mine) {
      const pr = s.props[sp.index];
      total += sp.price * T.deed * 0.85 - (pr.mortgaged ? unmortgageCost(sp) : 0);
      income += turns * LANDING[sp.index] * rent(mine.length) * (pr.mortgaged ? 0.5 : 1);
    }
  }
  const purse = sum(opps.map((o) => M.raisable(s, o.id)));
  total += Math.min(income, 1.5 * purse + 500);

  // Owing more than can be raised is the end of the game for this player.
  const debt = s.phase === 'debt' && s.debts[0].from === pid ? s.debts[0].amount : 0;
  if (debt && M.raisable(s, pid) < debt) total -= 5000;
  return total;
}

// Another player's gain is partly the bot's loss: heavily with two players, less with more.
const rivalry = (s) => [0, 0, 0.65, 0.4, 0.3, 0.25][Math.min(5, others(s, null).length)] * firmness(s);

// Falls from 1 to 0.3 as a game drags on, so bots end up trading rather than going round
// the board for ever.
const firmness = (s) => Math.max(0.3, Math.min(1, 1 - ((s.turnNo || 0) / rounds(s, 1) - T.patience) / 60));

// ---------- keeping cash back ----------

// Rent or tax a player would pay if they landed on a space.
function costAt(s, pid, i, diceTotal) {
  const sp = spacesOf(s)[i];
  if (sp.kind === 'tax') return sp.amount;
  const pr = s.props[i];
  if (!pr || !pr.owner || pr.owner === pid) return 0;
  return M.rentFor(s, i, { diceTotal });
}

// Every cost one roll away with its chance, dearest first.
function nextRollCosts(s, pid) {
  const p = player(s, pid);
  const costs = [];
  for (let d = 2; d <= 12; d++) costs.push({ chance: LANDING.roll[d], cost: costAt(s, pid, (p.pos + d) % 40, d) });
  return costs.sort((a, b) => b.cost - a.cost);
}

// Average cost of a turn from anywhere on the board, which says how dangerous it has become.
const danger = (s, pid) => sum(spacesOf(s).map((sp) => LANDING[sp.index] * costAt(s, pid, sp.index, 7)));

// Cash to hold on to: enough for all but the unluckiest next rolls.
function reserve(s, pid) {
  let left = T.risk;
  let need = 0;
  for (const { chance, cost } of nextRollCosts(s, pid)) {
    need = cost;
    left -= chance;
    if (left < 0) break;
  }
  return Math.max(T.minReserve, Math.round(need), Math.round(T.dangerTurns * danger(s, pid)));
}

// ---------- raising money ----------

// Every way to turn property into cash, with the cash raised and the worth given up.
function waysToRaise(s, pid) {
  const before = worth(s, pid);
  const ways = [];
  const add = (action, cash, change) => {
    const t = whatIf(s);
    change(t.props);
    player(t, pid).cash += cash;
    ways.push({ action, cash, loss: (before - worth(t, pid)) / cash });
  };
  for (const [key, pr] of Object.entries(s.props)) {
    if (pr.owner !== pid) continue;
    const i = Number(key);
    const sp = spacesOf(s)[i];
    if (pr.buildings) {
      const top = Math.max(...GROUP_SPACES[sp.group].map((g) => s.props[g.index].buildings));
      const stuck = pr.buildings === 5 && s.options.limitedBuildings && s.bank.houses < 4;
      if (pr.buildings === top && !stuck)
        add({ type: 'sellBuilding', space: i }, B.GROUPS[sp.group].house / 2, (props) => { props[i].buildings--; });
      else if (stuck) {
        const count = sum(GROUP_SPACES[sp.group].map((g) => s.props[g.index].buildings));
        add({ type: 'sellAllBuildings', group: sp.group }, (count * B.GROUPS[sp.group].house) / 2,
          (props) => { for (const g of GROUP_SPACES[sp.group]) props[g.index].buildings = 0; });
      }
    } else if (!pr.mortgaged && !(sp.kind === 'property' && hasBuildings(s, sp.group))) {
      add({ type: 'mortgage', space: i }, sp.price / 2, (props) => { props[i].mortgaged = true; });
    }
  }
  return ways.sort((a, b) => a.loss - b.loss);
}

// Mortgages that don't touch a full set, cheapest loss first.
const spareMortgages = (s, pid) => waysToRaise(s, pid).filter(({ action }) => {
  if (action.type !== 'mortgage') return false;
  const sp = spacesOf(s)[action.space];
  return sp.kind !== 'property' || !ownsAll(s, pid, sp.group);
});

function settleDebt(s, pid) {
  const due = s.debts[0].amount;
  if (player(s, pid).cash >= due) return { type: 'payDebt' };
  if (M.raisable(s, pid) < due) return { type: 'bankrupt' };
  return waysToRaise(s, pid)[0].action;
}

// ---------- buying and bidding ----------

// What owning a site is worth to the bot, including keeping it from whoever wants it most.
function siteValue(s, pid, space) {
  const gain = (id) => {
    const t = whatIf(s);
    t.props[space].owner = id;
    return worth(t, id) - worth(s, id);
  };
  const block = Math.max(...others(s, pid).map((o) => gain(o.id)));
  return gain(pid) + rivalry(s) * 0.5 * Math.max(0, block - spacesOf(s)[space].price);
}

// Does this site finish a colour group for its next owner?
const finishesSet = (s, space) => {
  const sp = spacesOf(s)[space];
  if (sp.kind !== 'property') return false;
  const owners = new Set(GROUP_SPACES[sp.group].filter((g) => g.index !== space).map((g) => s.props[g.index].owner));
  return owners.size === 1 && !owners.has(null);
};

function buyOrDecline(s, pid) {
  const p = player(s, pid);
  const space = s.pendingBuy;
  const { price } = spacesOf(s)[space];
  const value = siteValue(s, pid, space);
  const spare = spareMortgages(s, pid);
  const backup = sum(spare.map((w) => w.cash));
  const key = finishesSet(s, space);
  if (p.cash < price) {
    if (value >= price && key && p.cash + backup >= price) return spare[0].action;
    return { type: 'decline' };
  }
  // spare deeds can be mortgaged in a pinch, so they count towards the money kept back
  const after = p.cash - price + backup + price / 2;
  return value >= price && after >= (key ? 0.5 : T.buyCaution) * reserve(s, pid) ? { type: 'buy' } : { type: 'decline' };
}

// The most the bot should pay in the current auction.
function bidLimit(s, pid) {
  const { space } = s.auction;
  const keep = finishesSet(s, space) ? 20 : 0.5 * reserve(s, pid);
  return Math.floor(Math.min(siteValue(s, pid, space), player(s, pid).cash - keep));
}

function bidOrPass(s, pid) {
  const au = s.auction;
  if (!au.active.includes(pid) || au.highBidder === pid) return null;
  const { price } = spacesOf(s)[au.space];
  const limit = bidLimit(s, pid);
  if (limit <= au.highBid) return { type: 'pass' };
  // big steps while it's going cheap, smaller ones near the asking price
  const step = Math.max(10, Math.round(price / (au.highBid < price / 2 ? 50 : 100)) * 10);
  const next = au.highBid + step;
  return { type: 'bid', amount: Math.min(limit, next) };
}

// ---------- houses and mortgages ----------

// The best set to build on next: the most extra rent per pound if every site goes up to
// a level the bot can pay for. Returns the first house of that plan.
function planBuild(s, pid, budget, groups = GROUP_IDS) {
  let best = null;
  for (const g of groups) {
    if (!ownsAll(s, pid, g)) continue;
    const props = GROUP_SPACES[g].map((sp) => ({ sp, pr: s.props[sp.index] }));
    if (props.some(({ pr }) => pr.mortgaged)) continue;
    const low = Math.min(...props.map(({ pr }) => pr.buildings));
    if (low === 5) continue;
    if (s.options.limitedBuildings && !(low === 4 ? s.bank.hotels : s.bank.houses)) continue;
    const house = B.GROUPS[g].house;
    const rentNow = sum(props.map(({ sp, pr }) => LANDING[sp.index] * (pr.buildings ? sp.rent[pr.buildings] : 2 * sp.rent[0])));
    // dearest rent first within the set
    const { sp } = props.filter(({ pr }) => pr.buildings === low).sort((a, b) => b.sp.rent[1] - a.sp.rent[1])[0];
    for (let level = low + 1; level <= 5; level++) {
      const cost = house * sum(props.map(({ pr }) => Math.max(0, level - pr.buildings)));
      const first = level === low + 1;
      if (cost > budget && !(first && house <= budget)) break;
      const score = (groupIncome(g, level) - rentNow) / cost;
      if (!best || score > best.score) best = { score, low, house, action: { type: 'build', space: sp.index } };
    }
  }
  return best;
}

function improve(s, pid) {
  const p = player(s, pid);
  const keep = reserve(s, pid);
  const spare = p.cash - keep;
  const plan = planBuild(s, pid, spare);
  if (plan) return plan.action;

  // Lift mortgages on full sets first, as they stop the whole set being built on.
  const mortgaged = Object.keys(s.props).map(Number).filter((i) => s.props[i].owner === pid && s.props[i].mortgaged);
  const inSet = (i) => { const sp = spacesOf(s)[i]; return sp.kind === 'property' && ownsAll(s, pid, sp.group); };
  mortgaged.sort((a, b) => inSet(b) - inSet(a) || unmortgageCost(spacesOf(s)[a]) - unmortgageCost(spacesOf(s)[b]));
  for (const i of mortgaged)
    if (spare - (inSet(i) ? 0 : 250) >= unmortgageCost(spacesOf(s)[i])) return { type: 'unmortgage', space: i };

  // The third house is where rent jumps, so mortgage spare deeds to get there.
  const mortgages = spareMortgages(s, pid);
  const want = planBuild(s, pid, spare + sum(mortgages.map((w) => w.cash)));
  if (want && want.low < T.mortgageTo) return mortgages[0].action;
  return null;
}

function mortgageChoice(s, pid) {
  const c = s.mortgageChoices.find((x) => x.player === pid);
  if (!c) return null;
  const p = player(s, pid);
  const lift = p.cash - unmortgageCost(spacesOf(s)[c.space]) >= reserve(s, pid) + 100;
  return { type: 'mortgageChoice', space: c.space, unmortgage: lift };
}

// ---------- bed ----------

function leaveBed(s, pid) {
  const p = player(s, pid);
  const unsold = Object.values(s.props).filter((pr) => !pr.owner).length;
  // Early on there is property to buy. Later, bed is the safest place on the board.
  const stay = danger(s, pid) > T.stay * (unsold > 8 ? 80 : unsold > 2 ? 40 : 25);
  if (stay) return { type: 'roll' };
  if (p.jailCards.length) return { type: 'useJailCard' };
  if (p.cash >= B.JAIL_FINE + T.minReserve) return { type: 'payJailFine' };
  return { type: 'roll' };
}

// ---------- trades ----------

function afterTrade(s, t) {
  const n = whatIf(s);
  const from = player(n, t.from);
  const to = player(n, t.to);
  from.cash += t.get.cash - t.give.cash;
  to.cash += t.give.cash - t.get.cash;
  for (const i of t.give.spaces) n.props[i].owner = t.to;
  for (const i of t.get.spaces) n.props[i].owner = t.from;
  const move = (a, b, cards) => {
    a.jailCards = a.jailCards.filter((c) => !cards.includes(c));
    b.jailCards = [...b.jailCards, ...cards];
  };
  move(from, to, t.give.jailCards);
  move(to, from, t.get.jailCards);
  for (const [i, payer] of Object.entries(t.lift || {})) {
    n.props[i].mortgaged = false;
    player(n, payer).cash -= unmortgageCost(spacesOf(s)[i]);
  }
  return n;
}

// How much better off each side of a trade ends up, allowing for the rivalry between them.
function judge(s, t) {
  const n = afterTrade(s, t);
  const from = worth(n, t.from) - worth(s, t.from);
  const to = worth(n, t.to) - worth(s, t.to);
  const k = rivalry(s);
  return { from: from - k * to, to: to - k * from, cash: { from: player(n, t.from).cash, to: player(n, t.to).cash } };
}

const tradable = (s, pid) => Object.keys(s.props).map(Number).filter((i) => {
  const sp = spacesOf(s)[i];
  return s.props[i].owner === pid && !(sp.kind === 'property' && hasBuildings(s, sp.group));
});

// Whoever receives a mortgaged site pays to lift it.
function withLift(s, t) {
  const lift = {};
  for (const i of t.give.spaces) if (s.props[i].mortgaged) lift[i] = t.to;
  for (const i of t.get.spaces) if (s.props[i].mortgaged) lift[i] = t.from;
  return Object.keys(lift).length ? { ...t, lift } : t;
}

const side = (spaces, cash = 0, jailCards = []) => ({ spaces, cash, jailCards });

// The same swap with money moved so the other side ends up at least `enough` better off, or
// null if no price suits both. Below, negative cash means the other side pays.
function priced(s, t, enough, floor = T.haggle) {
  const me = player(s, t.from);
  const them = player(s, t.to);
  const at = (cash) => {
    const offer = { ...t, give: { ...t.give, cash: Math.max(0, cash) }, get: { ...t.get, cash: Math.max(0, -cash) } };
    return { offer, ...judge(s, offer) };
  };
  // more cash always suits them better, so halve in on the least they should accept
  let lo = -Math.floor(them.cash / 10);
  let hi = Math.floor(me.cash / 10);
  if (at(hi * 10).to < enough) return null;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (at(mid * 10).to >= enough) hi = mid; else lo = mid + 1;
  }
  const best = at(hi * 10);
  return best.from >= floor && best.cash.from >= T.minReserve && best.cash.to >= 0 ? best : null;
}

const sameSwap = (a, b) =>
  String([...a.give.spaces].sort()) === String([...b.give.spaces].sort()) &&
  String([...a.get.spaces].sort()) === String([...b.get.spaces].sort());

// Swaps that would finish a set (or get closer to one) and that the other side should
// like, best for the bot first. None leaves the bot worse off than `floor`.
function findOffers(s, pid, floor) {
  const turn = s.turnNo || 0;
  const log = (s.offerLog || []).filter((o) => o.from === pid);
  const mine = tradable(s, pid);
  const deals = [];
  for (const o of others(s, pid)) {
    if (s.trades.some((t) => (t.from === pid && t.to === o.id) || (t.from === o.id && t.to === pid))) continue;
    const past = log.filter((x) => x.to === o.id);
    // the more offers already made to someone, the longer the bot leaves it before the next
    const gap = rounds(s, Math.min(10, T.offerGap * past.length));
    if (past.some((x) => turn - x.turn < gap)) continue;
    const theirs = tradable(s, o.id);
    const holds = (id, i) => { const { group } = spacesOf(s)[i]; return GROUP_SPACES[group].some((g) => s.props[g.index].owner === id); };
    const bundles = (list, wantedBy) => {
      const out = [];
      for (const i of list) {
        const sp = spacesOf(s)[i];
        if (sp.kind !== 'property') { out.push([i]); continue; }
        if (!holds(wantedBy, i)) continue;
        out.push([i]);
        const all = list.filter((j) => spacesOf(s)[j].kind === 'property' && spacesOf(s)[j].group === sp.group);
        if (all.length > 1 && all[0] === i) out.push(all);
      }
      return out;
    };
    const gets = bundles(theirs, pid).filter(([i]) => spacesOf(s)[i].kind === 'property');
    const gives = [[], ...bundles(mine, o.id)];
    for (const get of gets) for (const give of gives) {
      const same = (i, j) => spacesOf(s)[i].kind === 'property' && spacesOf(s)[i].group === spacesOf(s)[j].group;
      if (give.length && same(give[0], get[0])) continue;
      const t = withLift(s, { from: pid, to: o.id, give: side(give), get: side(get) });
      if (past.some((x) => turn - x.turn < rounds(s, T.repeatGap) && sameSwap(x, t))) continue;
      const deal = priced(s, t, T.offerSweetener * firmness(s), floor);
      if (deal) deals.push(deal);
    }
  }
  deals.sort((a, b) => b.from - a.from);
  return deals.map(({ from: gain, offer: { from, ...offer } }) => ({ gain, action: { type: 'proposeTrade', ...offer } }));
}
const findOffer = (s, pid) => findOffers(s, pid, T.haggle)[0]?.action || null;

function answerTrade(s, pid) {
  for (const t of s.trades.filter((x) => x.to === pid)) {
    const deal = judge(s, t);
    const ok = M.act(s, pid, { type: 'acceptTrade', id: t.id }).ok;
    if (ok && deal.to >= (t.counterOf ? T.haggle : T.tradeMargin) * firmness(s)) return { type: 'acceptTrade', id: t.id };
    // Name a price instead, unless this is already two bots haggling.
    const other = player(s, t.from);
    if (t.give.spaces.length + t.get.spaces.length && !(t.counterOf && other.kind === 'bot')) {
      const back = withLift(s, {
        from: pid, to: t.from,
        give: side(t.get.spaces, 0, t.get.jailCards), get: side(t.give.spaces, 0, t.give.jailCards),
      });
      const c = priced(s, back, T.offerSweetener * firmness(s));
      if (c) return { type: 'counterTrade', id: t.id, give: c.offer.give, get: c.offer.get, lift: c.offer.lift };
    }
    return { type: 'declineTrade', id: t.id };
  }
  return null;
}

// Takes back offers that have gone stale or stopped being a good idea.
function withdrawOffer(s, pid) {
  const turn = s.turnNo || 0;
  const t = s.trades.find((x) => x.from === pid &&
    (turn - (x.turn || 0) > rounds(s, T.offerLife) || !stillValid(s, x) || judge(s, x).from < (player(s, pid).skill < 1 ? -T.worstTrade : 0)));
  return t ? { type: 'cancelTrade', id: t.id } : null;
}
const stillValid = (s, t) =>
  t.give.spaces.every((i) => s.props[i].owner === t.from) && t.get.spaces.every((i) => s.props[i].owner === t.to);

// ---------- the choice ----------

function decide(s, pid) {
  const p = player(s, pid);
  if (!p || p.bankrupt || s.phase === 'over') return null;
  const mine = s.players[s.current].id === pid;
  switch (s.phase) {
    case 'buy': return mine ? buyOrDecline(s, pid) : null;
    case 'auction': return bidOrPass(s, pid);
    case 'mortgageChoice': return mortgageChoice(s, pid);
  }
  const talk = withdrawOffer(s, pid) || answerTrade(s, pid);
  if (talk) return talk;
  if (s.phase === 'debt') return s.debts[0].from === pid ? settleDebt(s, pid) : null;
  if (!mine) return null;
  if (s.phase === 'preRoll') return p.inJail ? leaveBed(s, pid) : { type: 'roll' };
  return findOffer(s, pid) || improve(s, pid) || { type: 'endTurn' };
}

// ---------- less than perfect play ----------

const OPTIONS = 5;

// Up to n of a ranked list, evenly spread from its best to its worst.
const spread = (list, n) => (list.length <= n ? list
  : Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]));

// Other things the bot could do instead of its best move, best first. Empty when there is
// no real choice. Nothing here sells or mortgages unless money is owed, so a poor bot
// can't go round in circles.
function alternatives(s, pid, best) {
  const p = player(s, pid);
  switch (s.phase) {
    case 'buy': return [{ type: 'buy' }, { type: 'decline' }];
    case 'auction': {
      const high = s.auction.highBid;
      const limit = bidLimit(s, pid);
      const most = Math.min(p.cash, Math.floor(T.worstBid * siteValue(s, pid, s.auction.space)));
      const bid = (amount) => ({ type: 'bid', amount: Math.round(amount) });
      const first = best.type === 'bid' ? best.amount : high;
      const keen = limit > first ? [bid((first + limit) / 2), bid(limit)] : [];
      const reckless = most > Math.max(high, limit) ? [bid((Math.max(high, limit) + most) / 2)] : [];
      return [...keen, { type: 'pass' }, ...reckless];
    }
    case 'mortgageChoice': return [true, false].map((unmortgage) => ({ ...best, unmortgage }));
    case 'debt':
      return ['sellBuilding', 'sellAllBuildings', 'mortgage'].includes(best.type) ? waysToRaise(s, pid).map((w) => w.action) : [];
    case 'preRoll': return p.inJail ? [{ type: 'useJailCard' }, { type: 'payJailFine' }, { type: 'roll' }] : [];
  }
  return [];
}

// After its roll the bot may offer a trade, improve its sites or stop.
function endOfTurn(s, pid, pick) {
  const good = findOffer(s, pid);
  const offers = findOffers(s, pid, -T.worstTrade);
  const sound = offers.filter((o) => o.gain >= T.haggle).map((o) => o.action);
  const poor = offers.filter((o) => o.gain < T.haggle).map((o) => o.action);
  const none = { type: 'none' };
  const offer = pick([good || none, ...spread(sound.slice(1), 2), ...(good ? [none] : []), ...spread(poor, 2)]);
  if (offer.type !== 'none') return offer;

  const p = player(s, pid);
  const spare = p.cash - reserve(s, pid);
  const stop = { type: 'endTurn' };
  const best = improve(s, pid) || stop;
  const builds = GROUP_IDS.map((g) => planBuild(s, pid, p.cash, [g])).filter(Boolean).sort((a, b) => b.score - a.score);
  const safe = builds.filter((b) => b.house <= spare).map((b) => b.action);
  const rash = builds.filter((b) => b.house > spare).map((b) => b.action); // leaves too little for rent
  // lifting a mortgage only to take it out again would waste the interest
  const lifts = best.type === 'mortgage' ? [] : Object.keys(s.props).map(Number)
    .filter((i) => s.props[i].owner === pid && s.props[i].mortgaged && unmortgageCost(spacesOf(s)[i]) <= spare)
    .map((space) => ({ type: 'unmortgage', space }));
  return pick([best, ...safe.slice(0, 2), ...lifts.slice(0, 1), stop, ...rash.slice(0, 1)]);
}

// The skill on the bot's seat, rising after 60 rounds. Poor bots rarely finish a set, so
// a table of them would otherwise go round for ever.
const skillOf = (s, pid) => Math.min(1, Math.max(player(s, pid)?.skill ?? 1, ((s.turnNo || 0) / rounds(s, 1) - 60) / 60));

// Chooses from a best-first list: always the first at full skill, always the last at none,
// and in between each step down the list is a coin toss weighted by skill.
function picker(s, pid, random) {
  const skill = skillOf(s, pid);
  return (ranked) => {
    const seen = new Set();
    const options = ranked.filter((a) => {
      const key = JSON.stringify(a);
      if (seen.has(key) || (a.type !== 'none' && !M.act(s, pid, a).ok)) return false;
      return seen.add(key);
    });
    const list = spread(options, OPTIONS);
    let rank = 0;
    for (let i = 1; i < list.length; i++) if (random() >= skill) rank++;
    return list[rank];
  };
}

// An answer to a trade: what the bot would do, then turning it down or taking it.
function answerOptions(s, pid, best) {
  const id = best.id;
  const gain = judge(s, s.trades.find((t) => t.id === id)).to;
  const yes = { type: 'acceptTrade', id };
  const no = { type: 'declineTrade', id };
  if (gain >= 0) return [best, yes, no];
  return gain >= -T.worstTrade ? [best, no, yes] : [best, no];
}

function decideWithSkill(s, pid, random) {
  const best = decide(s, pid);
  if (!best || skillOf(s, pid) >= 1 || best.type === 'cancelTrade') return best;
  const pick = picker(s, pid, random);
  if (['acceptTrade', 'declineTrade', 'counterTrade'].includes(best.type)) return pick(answerOptions(s, pid, best));
  if (s.phase === 'postRoll') return endOfTurn(s, pid, pick);
  return pick([best, ...alternatives(s, pid, best)]);
}

// If the plan ever goes wrong, play any legal move rather than leave the table stuck.
const FALLBACK = ['roll', 'decline', 'pass', 'payDebt', 'endTurn', 'mortgageChoice', 'mortgage', 'sellBuilding', 'sellAllBuildings', 'bankrupt'];
function fallback(s, pid) {
  const legal = M.legalActions(s, pid);
  const due = s.phase === 'debt' && s.debts[0].from === pid;
  const mine = s.players[s.current].id === pid;
  const choices = FALLBACK.filter((t) => due || !['mortgage', 'sellBuilding', 'sellAllBuildings'].includes(t));
  if (!mine && !due && !['auction', 'mortgageChoice'].includes(s.phase)) return null;
  for (const type of choices) {
    const a = legal.find((x) => x.type === type);
    if (a) return a;
  }
  return null;
}

// `random` decides between options for bots below full skill. It is never the game's own
// dice, so a bot can't change what anyone rolls.
function chooseAction(state, playerId, memory, random = Math.random) {
  let problem;
  try {
    const action = decideWithSkill(state, playerId, random);
    if (!action) return null;
    const r = M.act(state, playerId, action);
    if (r.ok) return action;
    problem = `${JSON.stringify(action)}: ${r.error}`;
  } catch (e) {
    problem = e;
  }
  console.error('monopoly bot fell back to a safe move', problem);
  return fallback(state, playerId);
}

module.exports = { chooseAction, worth, tuning: T };
