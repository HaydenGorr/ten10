// What makes a move legal and what wins, shared by the page and the server.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CrumbTrailRules = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  // A biscuit is an id such as 'H3', 'R0' or 'N5'. The first letter is whose it is: player 0 has H,
  // player 1 has R and N is nobody's. Cells run 0-15, row by row. Stacks are listed bottom first.
  const SIDES = ['H', 'R'], EACH = 8;
  const n = [0, 1, 2, 3];
  const LINES = [...n.map((a) => n.map((b) => a * 4 + b)), ...n.map((a) => n.map((b) => b * 4 + a)), n.map((a) => a * 5), n.map((a) => 3 + a * 3)];
  const owner = (id) => id[0];

  function setup() {
    const stacks = Array.from({ length: 16 }, () => []);
    [0, 3, 12, 15].forEach((c, i) => (stacks[c] = [`N${i * 2}`, `N${i * 2 + 1}`]));
    return { stacks, left: SIDES.map((s) => Array.from({ length: EACH }, (_, i) => s + i)), lifted: null };
  }

  const beside = (c) => {
    const x = c % 4, y = c >> 2;
    return [x > 0 && c - 1, x < 3 && c + 1, y > 0 && c - 4, y < 3 && c + 4].filter((v) => v !== false);
  };

  /** Cells that can be chosen now: any stack to lift, or the next steps of the trail. */
  function choices(g) {
    if (!g.lifted) return g.left[g.turn].length ? g.stacks.flatMap((s, c) => (s.length ? [c] : [])) : [];
    const { path } = g.lifted, before = path[path.length - 2];
    return beside(path[path.length - 1]).filter((c) => c !== before); // never straight back
  }

  /** Add your biscuit to a stack and lift it all, or leave the bottom lifted biscuit on the next cell. Null if not allowed. */
  function tap(g, cell) {
    if (!choices(g).includes(cell)) return null;
    const next = { ...g, stacks: g.stacks.map((s) => [...s]), left: g.left.map((l) => [...l]) };
    if (!g.lifted) {
      next.lifted = { ids: [...next.stacks[cell], next.left[g.turn].pop()], path: [cell] };
      next.stacks[cell] = [];
    } else {
      const [bottom, ...ids] = g.lifted.ids;
      next.stacks[cell].push(bottom);
      next.lifted = ids.length ? { ids, path: [...g.lifted.path, cell] } : null;
    }
    return next;
  }

  const lineOf = (g, side) => LINES.find((l) => l.every((c) => g.stacks[c].length && owner(g.stacks[c][g.stacks[c].length - 1]) === SIDES[side])) || null;

  return { SIDES, EACH, owner, setup, choices, tap, lineOf };
});
