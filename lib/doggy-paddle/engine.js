'use strict';
// Doggy Paddle rules engine. It plays by the published two-player rules of the tile game Azul,
// with our own theme and our own arrangement of the pool. State is plain JSON and act() never
// changes the state it is given.
//
// Scoring a round needs no decisions, so the move that takes the last tiles also scores the round
// and deals the next. `tally` keeps what happened, and how both sides looked just before, so the
// page can show it, even to someone who was away.
//
// Where the published rules say nothing, we chose: a duck taken when all seven puddles are full
// costs nothing, but still starts the next round.

const { randomInt, randomUUID } = require('crypto');
const R = require('../../public/doggy-paddle/rules');

const other = (i) => 1 - i;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

// pick(n) returns 0..n-1; tests pass their own
function shuffle(tiles, pick) {
  const a = [...tiles];
  for (let i = a.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function dealRound(state, starter, pick) {
  state.round++;
  state.turn = state.starter = starter;
  state.duck = true; // waiting in the open water
  state.loose = [];
  state.floats = Array.from({ length: R.FLOATS }, () => {
    const tiles = [];
    while (tiles.length < R.PER_FLOAT) {
      if (!state.bag.length) {
        if (!state.used.length) break; // every tile is on somebody's board
        state.bag = shuffle(state.used, pick);
        state.used = [];
      }
      tiles.push(state.bag.pop());
    }
    return tiles;
  });
}

function createGame({ players, pick = randomInt }) {
  if (!Array.isArray(players) || players.length !== 2) throw new Error('Doggy Paddle is for exactly two players');
  const state = {
    version: 1,
    id: randomUUID(),
    seq: 0,
    round: 0,
    phase: 'play',
    bag: shuffle(R.KINDS.flatMap((k) => Array(R.COPIES).fill(k)), pick),
    used: [],
    last: null,
    tally: null,
    result: null,
    players: players.map(({ id, name }) => ({
      id,
      name,
      score: 0,
      pool: Array.from({ length: R.SIZE }, () => Array(R.SIZE).fill(false)),
      steps: Array(R.SIZE).fill(null),
      puddles: [],
    })),
  };
  dealRound(state, pick(2), pick);
  return state;
}

// How long a line of laid tiles runs through this space, counting the space itself.
function run(pool, row, col, dr, dc) {
  let n = 1;
  for (const way of [1, -1]) {
    for (let r = row + dr * way, c = col + dc * way; pool[r] && pool[r][c]; r += dr * way, c += dc * way) n++;
  }
  return n;
}

// A full step slides one tile into the pool, top step first; then the puddles cost points.
function scoreSeat(state, p) {
  const before = structuredClone({ score: p.score, pool: p.pool, steps: p.steps, puddles: p.puddles });
  const laid = [];
  p.steps.forEach((s, row) => {
    if (!s || s.count < row + 1) return;
    const col = R.colOf(row, s.kind);
    p.pool[row][col] = true;
    const across = run(p.pool, row, col, 0, 1);
    const down = run(p.pool, row, col, 1, 0);
    const points = (across > 1 ? across : 0) + (down > 1 ? down : 0) || 1;
    p.score += points;
    laid.push({ row, col, kind: s.kind, points });
    state.used.push(...Array(row).fill(s.kind)); // the rest of the step is finished with
    p.steps[row] = null;
  });
  const lost = Math.min(p.score, sum(p.puddles.map((_, i) => R.PENALTY[i]))); // never below zero
  p.score -= lost;
  state.used.push(...p.puddles.filter((t) => t !== R.DUCK));
  p.puddles = [];
  return { before, laid, lost, score: p.score };
}

const line = [...Array(R.SIZE).keys()];
const fullRows = (p) => line.filter((r) => p.pool[r].every(Boolean)).length;

function finish(state) {
  const scores = state.players.map((p) => {
    const rows = fullRows(p);
    const columns = line.filter((c) => line.every((r) => p.pool[r][c])).length;
    const kinds = R.KINDS.filter((k) => line.every((r) => p.pool[r][R.colOf(r, k)])).length;
    const points = p.score;
    p.score += rows * R.BONUS.row + columns * R.BONUS.column + kinds * R.BONUS.kind;
    return { points, rows, columns, kinds, total: p.score };
  });
  // most points, then most full rows, then it is shared
  const [a, b] = scores;
  const decidedBy = a.total !== b.total ? 'total' : a.rows !== b.rows ? 'rows' : null;
  state.result = { scores, decidedBy, winner: decidedBy ? (a[decidedBy] > b[decidedBy] ? 0 : 1) : null };
  state.phase = 'over';
}

function act(given, playerId, action, pick = randomInt) {
  const fail = (error) => ({ ok: false, error, state: given, events: [] });
  const me = given.players.findIndex((p) => p.id === playerId);
  if (me < 0) return fail('You’re not in this game.');
  if (given.phase !== 'play') return fail('The game is over.');
  if (given.turn !== me) return fail('It’s not your turn.');
  const wrong = R.problem(given, given.players[me], action);
  if (wrong) return fail(wrong);

  const state = structuredClone(given);
  const p = state.players[me];
  const { from, kind, to } = action;
  const n = R.count(state, from, kind);
  const last = { by: me, round: state.round, from, kind, count: n, to, placed: 0, duck: false };

  if (from === R.LOOSE) {
    state.loose = state.loose.filter((t) => t !== kind);
    if (state.duck) {
      // the duck lands in the first free puddle before any spare tiles do
      state.duck = false;
      state.starter = me;
      last.duck = true;
      if (p.puddles.length < R.PENALTY.length) p.puddles.push(R.DUCK);
    }
  } else {
    state.loose.push(...state.floats[from].filter((t) => t !== kind));
    state.floats[from] = [];
  }
  if (to !== R.PUDDLES) {
    const have = p.steps[to] ? p.steps[to].count : 0;
    last.placed = Math.min(n, to + 1 - have);
    p.steps[to] = { kind, count: have + last.placed };
  }
  for (let i = last.placed; i < n; i++) (p.puddles.length < R.PENALTY.length ? p.puddles : state.used).push(kind);

  state.seq++;
  state.last = last;
  state.turn = other(me);
  if (!state.loose.length && state.floats.every((f) => !f.length)) {
    state.tally = { round: state.round, seats: state.players.map((seat) => scoreSeat(state, seat)) };
    if (state.players.some(fullRows)) finish(state);
    else dealRound(state, state.starter, pick);
  }
  return { ok: true, state, events: [{ type: 'moved' }] };
}

// Everything on the table is open to both players; only the bag stays shut.
function viewFor(state, playerId) {
  const { bag, used, ...open } = state;
  return { ...open, me: state.players.findIndex((p) => p.id === playerId) };
}

module.exports = { createGame, act, viewFor, rules: R };
