'use strict';
// Crumb Trail rules engine: a two-player stacking game that plays like Qawale.
// State is plain JSON and act() never changes the state it is given. Nothing is hidden.

const { randomInt } = require('crypto');
const R = require('../../public/crumb-trail/rules');

/** wins: games each player has already won, by player id, carried from one game to the next. */
function createGame({ players, wins = {}, pick = randomInt }) {
  if (!Array.isArray(players) || players.length !== 2) throw new Error('Crumb Trail is for exactly two players');
  return {
    version: 1,
    id: pick(1e9), // tells one game from the next
    seq: 0,
    phase: 'play',
    players: players.map(({ id, name }) => ({ id, name, wins: wins[id] || 0 })),
    turn: pick(2),
    ...R.setup(),
    last: null,
    result: null,
  };
}

/** A move is the whole trail at once: { type: 'trail', path: [stack lifted, then where each biscuit went] }. */
function act(given, playerId, action) {
  const fail = (error) => ({ ok: false, error, state: given, events: [] });
  const me = given.players.findIndex((p) => p.id === playerId);
  if (me < 0) return fail('You’re not in this game.');
  if (given.phase !== 'play') return fail('The game is over.');
  if (given.turn !== me) return fail('It’s not your turn.');
  const { type, path } = action || {};
  if (type !== 'trail' || !Array.isArray(path) || path.length < 2) return fail('Pick a stack, then lay a trail.');

  let state = given;
  for (const [i, cell] of path.entries()) {
    if (i > 0 && !state.lifted) return fail('That trail is too long.');
    state = R.tap(state, cell);
    if (!state) return fail('That trail isn’t allowed.');
  }
  if (state.lifted) return fail('Lay every biscuit first.');

  state = structuredClone(state);
  state.seq++;
  state.last = { by: me, path: [...path] };
  // The published rules don't say who wins if one move finishes both lines; here it is whoever moved.
  const winner = [me, 1 - me].find((side) => R.lineOf(state, side));
  if (winner !== undefined) {
    state.phase = 'over';
    state.result = { winner, line: R.lineOf(state, winner) };
    state.players[winner].wins++;
  } else if (!state.left.flat().length) {
    state.phase = 'over';
    state.result = { winner: null, line: [] };
  }
  state.turn = 1 - me;
  return { ok: true, state, events: [] };
}

/** Everything is open to both players; each just needs to know which side is theirs. */
const viewFor = (state, playerId) => ({ ...state, me: state.players.findIndex((p) => p.id === playerId) });

/** What the next game keeps from this one. */
const carry = (state) => ({ wins: Object.fromEntries(state.players.map((p) => [p.id, p.wins])) });

module.exports = { createGame, act, viewFor, carry, rules: R };
