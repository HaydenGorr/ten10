'use strict';
// Not the Bath! rules engine: two players, with the deck and rules of the original edition of
// Exploding Kittens (2022 rulebook) under our own names. public/not-the-bath/cards.js says which
// card is which. State is plain JSON and act() never changes the state it is given.
//
// A card that Leave It! can stop doesn't happen straight away. It waits in `pending` until the
// other player lets it through, or WINDOW has passed. Every play waits, whether or not the other
// player holds a Leave It!, so the wait itself gives nothing away.

const { randomInt } = require('crypto');
const CARDS = require('../../public/not-the-bath/cards');

const WINDOW = 8000; // ms to answer with Leave It!
const LOG = 40;      // how much of the story is kept
const ALONE = ['tug', 'stay', 'eyes', 'zoomies', 'sniff']; // cards that do something by themselves

function shuffle(list, pick) {
  for (let i = list.length - 1; i > 0; i--) { const j = pick(i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

/** wins: games each player has already won, by player id, carried from one game to the next. */
function createGame({ players, wins = {}, pick = randomInt }) {
  if (!Array.isArray(players) || players.length !== 2) throw new Error('Not the Bath! is for exactly two players');
  // one Under the Bed each, two more in the deck, the last two stay in the box
  const deck = Object.entries(CARDS).flatMap(([id, c]) => Array(id === 'bath' ? 0 : id === 'bed' ? 2 : c.count).fill(id));
  shuffle(deck, pick);
  const hands = players.map(() => ['bed', ...deck.splice(0, 7)]);
  deck.push('bath'); // one fewer than the number of players
  shuffle(deck, pick);
  return {
    version: 1,
    id: pick(1e9), // tells one game from the next
    seq: 0,
    phase: 'play',
    players: players.map(({ id, name }, i) => ({ id, name, wins: wins[id] || 0, hand: hands[i] })),
    deck, // next card first
    discard: [], // latest last
    turn: pick(2),
    turns: 1, // how many turns the player whose turn it is still has to take, this one included
    attacked: false, // true while those turns come from a Tug of War
    pending: null,
    peek: null, // { by, cards }: what a Big Sniff showed, until the turn ends or the deck is shuffled
    log: [],
    result: null,
  };
}

const take = (hand, card) => hand.splice(hand.indexOf(card), 1)[0];
const count = (hand, card) => hand.filter((c) => c === card).length;

function act(given, playerId, action, { pick = randomInt, now = Date.now() } = {}) {
  const fail = (error) => ({ ok: false, error, state: given, events: [] });
  const me = given.players.findIndex((p) => p.id === playerId);
  if (me < 0) return fail('You’re not in this game.');
  if (given.phase !== 'play') return fail('The game is over.');
  const { type, card } = action || {};
  const s = structuredClone(given), mine = s.players[me].hand, theirs = s.players[1 - me].hand, p = s.pending;
  const done = () => { s.seq++; s.log = s.log.slice(-LOG); return { ok: true, state: s, events: [] }; };
  const say = (what, by, more) => s.log.push({ n: s.log.length ? s.log[s.log.length - 1].n + 1 : 1, what, by, ...more });

  const pass = (turns, attacked) => Object.assign(s, { turn: 1 - s.turn, turns, attacked, peek: null });
  const endTurn = () => { s.peek = null; if (--s.turns < 1) pass(1, false); };
  const wash = () => {
    s.phase = 'over'; s.pending = null; s.peek = null;
    s.discard.push(...mine.splice(0), 'bath');
    s.players[1 - me].wins++;
    s.result = { winner: 1 - me };
    say('washed', me);
  };

  /** The waiting card takes effect, unless an odd number of Leave It!s landed on it. */
  function resolve() {
    const { by, card: id, size, want, leaves } = p, hand = s.players[by].hand, other = s.players[1 - by].hand;
    s.pending = null;
    if (leaves % 2) return say('stopped', by, { card: id });
    if (size > 1 || id === 'eyes') {
      if (!other.length) return say('nothing', by);
      if (size === 2) { const got = other.splice(pick(other.length), 1)[0]; hand.push(got); return say('stole', by, { card: got }); }
      if (size === 3) {
        if (!other.includes(want)) return say('missed', by, { card: want });
        hand.push(take(other, want)); return say('asked', by, { card: want });
      }
      s.pending = { kind: 'give', n: s.seq, by: 1 - by };
      return;
    }
    if (id === 'zoomies') { shuffle(s.deck, pick); s.peek = null; say('shuffled', by); }
    if (id === 'sniff') { s.peek = { by, cards: s.deck.slice(0, 3) }; say('sniffed', by); }
    if (id === 'stay') { say('stayed', by); endTurn(); }
    if (id === 'tug') { const owed = s.attacked ? s.turns + 2 : 2; say('tugged', by, { turns: owed }); pass(owed, true); }
  }

  if (p && p.kind === 'play') {
    // n names the play being answered, so a late answer can't land on the next one
    if (['leave', 'allow', 'carry'].includes(type) && action.n !== p.n) return fail('That moment has passed.');
    if (type === 'leave') {
      if (p.asks !== me) return fail('You can’t answer that one.');
      if (!mine.includes('leave')) return fail('You don’t have a Leave It!');
      s.discard.push(take(mine, 'leave'));
      say('leave', me);
      Object.assign(p, { leaves: p.leaves + 1, asks: 1 - me, n: s.seq, until: now + WINDOW });
      return done();
    }
    if (type === 'allow' && p.asks === me) { resolve(); return done(); }
    if (type === 'carry' && p.asks !== me) { // the other player ran out of time
      if (now < p.until) return fail('Give them a moment to answer.');
      resolve(); return done();
    }
    return fail(p.asks === me ? 'Answer the card first.' : 'Wait for their answer.');
  }
  if (p && p.kind === 'give') {
    if (p.by !== me) return fail('Wait for them to pick a card.');
    if (type !== 'give' || !mine.includes(card)) return fail('Pick a card to give.');
    theirs.push(take(mine, card));
    s.pending = null;
    say('gave', me, { card });
    return done();
  }
  if (p && p.kind === 'bath') {
    if (p.by !== me) return fail('They’re dealing with the Bath.');
    if (type === 'washed') { wash(); return done(); }
    const { at } = action || {};
    if (type !== 'hide' || !Number.isInteger(at) || at < 0 || at > s.deck.length) return fail('Pick a place for the Bath.');
    s.discard.push(take(mine, 'bed'));
    s.deck.splice(at, 0, 'bath');
    s.pending = null;
    say('hid', me);
    endTurn();
    return done();
  }

  if (s.turn !== me) return fail('It’s not your turn.');
  if (type === 'draw') {
    const got = s.deck.shift();
    if (got !== 'bath') { mine.push(got); say('drew', me, { card: got, secret: true }); endTurn(); return done(); }
    say('bath', me);
    if (mine.includes('bed')) { s.peek = null; s.pending = { kind: 'bath', n: s.seq, by: me }; } else wash();
    return done();
  }
  if (type === 'play') {
    const size = action.size === undefined ? 1 : action.size;
    if (![1, 2, 3].includes(size) || !Object.hasOwn(CARDS, card)) return fail('That isn’t a move.');
    if (count(mine, card) < size) return fail('You don’t have those cards.');
    if (size === 1 && !ALONE.includes(card)) return fail('That card can’t be played on its own now.');
    if ((size > 1 || card === 'eyes') && !theirs.length) return fail('They have no cards to take.');
    const want = size === 3 ? action.want : null;
    if (size === 3 && (!Object.hasOwn(CARDS, want) || want === 'bath')) return fail('Name a card to ask for.');
    for (let i = 0; i < size; i++) s.discard.push(take(mine, card));
    say('played', me, { card, size, want });
    s.pending = { kind: 'play', n: s.seq, by: me, card, size, want, leaves: 0, asks: 1 - me, until: now + WINDOW };
    return done();
  }
  return fail('That isn’t a move.');
}

/** What one player may see: their own hand, what they sniffed, and how many cards are elsewhere. */
function viewFor(s, playerId, now = Date.now()) {
  const me = s.players.findIndex((p) => p.id === playerId);
  const { until, ...pending } = s.pending || {};
  return {
    id: s.id, seq: s.seq, phase: s.phase, me, turn: s.turn, turns: s.turns, attacked: s.attacked, discard: s.discard, result: s.result,
    players: s.players.map(({ id, name, wins, hand }) => ({ id, name, wins, cards: hand.length })),
    hand: me < 0 ? [] : s.players[me].hand,
    left: s.deck.length,
    peek: s.peek && s.peek.by === me ? s.peek.cards : null,
    pending: s.pending && { ...pending, ...(until ? { ms: Math.max(0, until - now), of: WINDOW } : {}) },
    log: s.log.map(({ secret, ...e }) => { if (secret && e.by !== me) delete e.card; return e; }),
  };
}

/** What the next game keeps from this one. */
const carry = (s) => ({ wins: Object.fromEntries(s.players.map((p) => [p.id, p.wins])) });

module.exports = { createGame, act, viewFor, carry, WINDOW };
