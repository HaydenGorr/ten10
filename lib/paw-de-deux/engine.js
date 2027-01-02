'use strict';
// Paw de Deux rules engine: a two-player duel that plays like Onitama, with our own dances.
// State is plain JSON and act() never changes the state it is given. Nothing is hidden.

const { randomInt } = require('crypto');
const R = require('../../public/paw-de-deux/rules');

const other = (i) => 1 - i;

/** wins: games each player has already won, by player id, carried from one game to the next. */
function createGame({ players, wins = {}, pick = randomInt }) {
  if (!Array.isArray(players) || players.length !== 2) throw new Error('Paw de Deux is for exactly two players');
  const deck = Object.keys(R.DANCES);
  const deal = () => deck.splice(pick(deck.length), 1)[0];
  const line = (row) => [2, 0, 1, 3, 4].map((col) => [col, row]); // the lead first, on its plate
  return {
    version: 1,
    seq: 0,
    phase: 'play',
    players: players.map(({ id, name }) => ({ id, name, wins: wins[id] || 0 })),
    turn: pick(2),
    troupes: [line(0), line(R.SIZE - 1)],
    hands: [[deal(), deal()], [deal(), deal()]],
    next: deal(), // goes to whoever plays now
    last: null,
    result: null,
  };
}

function act(given, playerId, action) {
  const fail = (error) => ({ ok: false, error, state: given, events: [] });
  const me = given.players.findIndex((p) => p.id === playerId);
  if (me < 0) return fail('You’re not in this game.');
  if (given.phase !== 'play') return fail('The game is over.');
  if (given.turn !== me) return fail('It’s not your turn.');
  const { type, dance, piece, to } = action || {};
  if (!given.hands[me].includes(dance)) return fail('That card isn’t yours.');

  const state = structuredClone(given);
  const last = { type, by: me, dance };
  if (type === 'step') {
    if (!Number.isInteger(piece) || !state.troupes[me][piece]) return fail('Pick one of your dancers.');
    if (!Array.isArray(to) || !R.steps(state, me, piece, dance).some((s) => R.same(s, to))) return fail('That card can’t step there.');
    const spot = [to[0], to[1]];
    const caught = state.troupes[other(me)].findIndex((p) => R.same(p, spot));
    Object.assign(last, { piece, from: state.troupes[me][piece], to: spot, caught: caught < 0 ? null : caught });
    state.troupes[me][piece] = spot;
    if (caught >= 0) state.troupes[other(me)][caught] = null;
    const how = caught === 0 ? 'catch' : piece === 0 && R.same(spot, R.PLATES[other(me)]) ? 'plate' : null;
    if (how) {
      state.phase = 'over';
      state.result = { winner: me, how };
      state.players[me].wins++;
    }
  } else if (type === 'swap') {
    // with no step to make you still hand over a card
    if (!R.stuck(state, me)) return fail('You still have a step you can make.');
  } else return fail('Pick a card and a dancer.');

  state.hands[me][state.hands[me].indexOf(dance)] = state.next;
  state.next = dance;
  state.seq++;
  state.last = last;
  state.turn = other(me);
  return { ok: true, state, events: [] };
}

/** Everything is open to both players; each just needs to know which side is theirs. */
const viewFor = (state, playerId) => ({ ...state, me: state.players.findIndex((p) => p.id === playerId) });

/** What the next game keeps from this one. */
const carry = (state) => ({ wins: Object.fromEntries(state.players.map((p) => [p.id, p.wins])) });

module.exports = { createGame, act, viewFor, carry, rules: R };
