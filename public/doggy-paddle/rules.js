'use strict';
// Doggy Paddle: the numbers, where each tile belongs, and what makes a move legal.
// Loaded by both the page (window.DoggyPaddleRules) and the server (lib/doggy-paddle/engine.js).
(() => {
  const KINDS = ['parasol', 'lemon', 'fish', 'palm', 'shell'];
  const ONE = { parasol: 'parasol', lemon: 'lemon', fish: 'fish', palm: 'palm', shell: 'shell' };
  const MANY = { parasol: 'parasols', lemon: 'lemons', fish: 'fish', palm: 'palms', shell: 'shells' };
  const COPIES = 20; // of each kind
  const FLOATS = 5;
  const PER_FLOAT = 4;
  const SIZE = 5; // steps, and the pool's rows and columns
  const PENALTY = [1, 1, 2, 2, 2, 3, 3]; // one puddle each
  const BONUS = { row: 2, column: 7, kind: 10 };
  const DUCK = 'duck';
  const PUDDLES = 'puddles';
  const LOOSE = 'loose';

  // every row and every column of the pool has one space for each kind
  const kindAt = (row, col) => KINDS[(((col - 2 * row) % SIZE) + SIZE) % SIZE];
  const colOf = (row, kind) => (KINDS.indexOf(kind) + 2 * row) % SIZE;

  const name = (kind, n) => `${n} ${n === 1 ? ONE[kind] : MANY[kind]}`;
  const source = (game, from) => (from === LOOSE ? game.loose : Number.isInteger(from) && from >= 0 ? game.floats[from] : null);
  const count = (game, from, kind) => (source(game, from) || []).filter((t) => t === kind).length;

  // Why these tiles can't go on this step, or null when they can.
  // seat: { pool: 5x5 booleans, steps: [null or { kind, count }] }
  function stepProblem(seat, step, kind) {
    const s = seat.steps[step];
    if (seat.pool[step][colOf(step, kind)]) return `That row of your pool already has its ${ONE[kind]}.`;
    if (s && s.kind !== kind) return `That step is collecting ${MANY[s.kind]}.`;
    if (s && s.count === step + 1) return 'That step is full.';
    return null;
  }

  // action: { type: 'take', from: 0..4 or 'loose', kind, to: 0..4 or 'puddles' }
  function problem(game, seat, a) {
    const bad = 'That move isn’t possible.';
    if (!a || a.type !== 'take' || !KINDS.includes(a.kind) || !count(game, a.from, a.kind)) return bad;
    if (a.to === PUDDLES) return null;
    if (!Number.isInteger(a.to) || a.to < 0 || a.to >= SIZE) return bad;
    return stepProblem(seat, a.to, a.kind);
  }

  const api = { KINDS, MANY, COPIES, FLOATS, PER_FLOAT, SIZE, PENALTY, BONUS, DUCK, PUDDLES, LOOSE, kindAt, colOf, name, count, stepProblem, problem };
  if (typeof module !== 'undefined') module.exports = api;
  else window.DoggyPaddleRules = api;
})();
