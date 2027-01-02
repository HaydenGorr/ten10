// Crumb Trail rules. No drawing in here.
// A biscuit is an id such as 'H3', 'R0' or 'N5'; the first letter is whose it is (N is nobody's).
// Cells run 0-15, left to right then front row last. Stacks are listed bottom first.
export const SIZE = 4;
const CORNERS = [0, 3, 12, 15];
export const owner = (id) => id[0];
export const top = (stack) => stack[stack.length - 1];

const LINES = (() => {
  const all = [], n = [0, 1, 2, 3];
  for (const a of n) { all.push(n.map((b) => a * 4 + b)); all.push(n.map((b) => b * 4 + a)); }
  return [...all, n.map((a) => a * 5), n.map((a) => 3 + a * 3)];
})();

export function start(first = 'H') {
  const stacks = Array.from({ length: 16 }, () => []);
  CORNERS.forEach((c, i) => (stacks[c] = [`N${i * 2}`, `N${i * 2 + 1}`]));
  const box = (p) => Array.from({ length: 8 }, (_, i) => p + i);
  return { stacks, left: { H: box('H'), R: box('R') }, turn: first, carry: null, over: null };
}

const neighbours = (c) => {
  const x = c % 4, y = c >> 2;
  return [x > 0 && c - 1, x < 3 && c + 1, y > 0 && c - 4, y < 3 && c + 4].filter((v) => v !== false);
};

// Cells that can be tapped now: any stack to pick up, or the next steps of the trail.
export function choices(g) {
  if (g.over) return [];
  if (!g.carry) return g.stacks.flatMap((s, c) => (s.length ? [c] : []));
  const { path } = g.carry, here = path[path.length - 1], before = path[path.length - 2];
  return neighbours(here).filter((c) => c !== before);
}

// Add your biscuit to a stack, then lift the whole stack.
export function lift(g, cell) {
  if (g.carry || !choices(g).includes(cell)) return g;
  const n = structuredClone(g), mine = n.left[n.turn].pop();
  n.carry = { ids: [...n.stacks[cell], mine], path: [cell] };
  n.stacks[cell] = [];
  return n;
}

// Leave the bottom biscuit of the lifted stack on a neighbouring cell.
export function drop(g, cell) {
  if (!g.carry || !choices(g).includes(cell)) return g;
  const n = structuredClone(g);
  n.stacks[cell].push(n.carry.ids.shift());
  n.carry.path.push(cell);
  if (n.carry.ids.length) return n;
  n.carry = null;
  const mover = n.turn, rival = mover === 'H' ? 'R' : 'H';
  const lineOf = (p) => LINES.find((l) => l.every((c) => n.stacks[c].length && owner(top(n.stacks[c])) === p));
  // The published rules don't cover a move that finishes both lines; here it goes to whoever moved.
  const winner = [mover, rival].find(lineOf);
  if (winner) n.over = { winner, line: lineOf(winner) };
  else if (!n.left.H.length && !n.left.R.length) n.over = { winner: null, line: [] };
  n.turn = rival;
  return n;
}
