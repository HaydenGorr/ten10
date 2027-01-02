// Patchwoof tile set and board logic. No drawing in here, so a server can share it.
//
// Edges are numbered clockwise: 0 top, 1 right, 2 bottom, 3 left. Meadows touch half edges,
// also clockwise: 0 top-left, 1 top-right, 2 right-top, 3 right-bottom ... 7 left-top.
// `l` lakes, `p` paths (each a list of joined edges), `k` a kennel, `fish` a golden fish.
// Paths with a single edge all stop in the middle of the tile, or at the lake when `shore` is set.
export const TYPES = [
  { n: 4, l: [[0]], p: [[1, 3]] }, // the first one is the starting patch
  { n: 3, k: 1 },
  { n: 3, k: 1, p: [[2]] },
  { n: 4, l: [[0]] },
  { n: 3, l: [[0]], p: [[2, 3]] },
  { n: 3, l: [[0]], p: [[1, 2]] },
  { n: 3, l: [[0]], p: [[1], [2], [3]] },
  { n: 1, l: [[0]], p: [[2]] },
  { n: 2, l: [[0], [2]] },
  { n: 1, l: [[0], [2]], p: [[1, 3]] },
  { n: 2, l: [[0], [1]] },
  { n: 1, l: [[0], [1]], p: [[2, 3]] },
  { n: 3, l: [[0, 1]] },
  { n: 2, l: [[0, 1]], fish: 1 },
  { n: 3, l: [[0, 1]], p: [[2, 3]] },
  { n: 2, l: [[0, 1]], p: [[2, 3]], fish: 1 },
  { n: 2, l: [[0, 2]] },
  { n: 1, l: [[0, 2]], fish: 1 },
  { n: 3, l: [[3, 0, 1]] },
  { n: 1, l: [[3, 0, 1]], fish: 1 },
  { n: 1, l: [[3, 0, 1]], p: [[2]], shore: 1 },
  { n: 2, l: [[3, 0, 1]], p: [[2]], shore: 1, fish: 1 },
  { n: 1, l: [[0, 1, 2, 3]], fish: 1 },
  { n: 7, p: [[0, 2]] },
  { n: 8, p: [[2, 3]] },
  { n: 4, p: [[1], [2], [3]] },
  { n: 1, p: [[0], [1], [2], [3]] },
  { n: 1, p: [[0, 1], [2, 3]] },
];

for (const t of TYPES) {
  t.l ||= [];
  t.p ||= [];
  t.edges = [0, 1, 2, 3].map((e) => (t.l.some((g) => g.includes(e)) ? 'l' : t.p.some((g) => g.includes(e)) ? 'p' : 'm'));
  Object.assign(t, meadows(t));
}

// Two half edges share a meadow unless a lake or a path runs between them.
function meadows(t) {
  const singles = t.p.filter((g) => g.length === 1).flat();
  const walls = t.l.map((g, i) => ({ g: g.flatMap((e) => [e * 2 + 0.5]), lake: i }));
  for (const g of t.p) if (g.length > 1) walls.push({ g: g.map((e) => e * 2 + 0.5) });
  if (singles.length) {
    const hub = singles.map((e) => e * 2 + 0.5);
    if (t.shore) walls[0].g.push(...hub);
    else walls.push({ g: hub });
  }
  const splits = (w, a, b) => {
    const [lo, hi] = a < b ? [a, b] : [b, a];
    const inside = w.g.filter((x) => x > lo && x < hi).length;
    return inside > 0 && inside < w.g.length;
  };
  const halves = [0, 1, 2, 3, 4, 5, 6, 7].filter((h) => t.edges[h >> 1] !== 'l');
  const m = [];
  for (const h of halves) {
    const home = m.find((g) => !walls.some((w) => splits(w, g[0], h)));
    if (home) home.push(h);
    else m.push([h]);
  }
  // the lakes each meadow can reach without crossing anything else
  const mLakes = m.map((g) =>
    t.l.map((_, i) => i).filter((i) => !walls.some((w) => w.lake !== i && splits(w, g[0], t.l[i][0] * 2 + 0.5)))
  );
  return { m, mLakes };
}

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
export const at = (x, y) => x + ',' + y;
export const edgeOf = (tile, e) => TYPES[tile.type].edges[(e - tile.rot + 4) & 3];

export function fits(board, x, y, tile) {
  if (board.has(at(x, y))) return false;
  let touching = 0;
  for (let e = 0; e < 4; e++) {
    const next = board.get(at(x + DX[e], y + DY[e]));
    if (!next) continue;
    if (edgeOf(next, (e + 2) & 3) !== edgeOf(tile, e)) return false;
    touching++;
  }
  return touching > 0;
}

// Every empty space the tile can go, with the turns that work there.
export function places(board, type) {
  const out = new Map();
  for (const t of board.values())
    for (let e = 0; e < 4; e++) {
      const x = t.x + DX[e];
      const y = t.y + DY[e];
      if (board.has(at(x, y)) || out.has(at(x, y))) continue;
      const rots = [0, 1, 2, 3].filter((rot) => fits(board, x, y, { type, rot }));
      if (rots.length) out.set(at(x, y), { x, y, rots });
    }
  return [...out.values()];
}

// Follow one lake, path or meadow across every tile it reaches.
export function trace(board, x, y, kind, idx) {
  const seen = new Set();
  const found = { tiles: new Set(), dogs: [], open: 0, fish: 0 };
  const queue = [[x, y, idx]];
  while (queue.length) {
    const [tx, ty, i] = queue.pop();
    const key = at(tx, ty) + ':' + i;
    if (seen.has(key)) continue;
    seen.add(key);
    const tile = board.get(at(tx, ty));
    const type = TYPES[tile.type];
    if (!found.tiles.has(at(tx, ty)) && kind === 'l' && type.fish) found.fish++;
    found.tiles.add(at(tx, ty));
    if (tile.dog && tile.dog.kind === kind && tile.dog.idx === i) found.dogs.push(tile);
    for (const spot of type[kind][i]) {
      const meadow = kind === 'm';
      const turned = meadow ? (spot + tile.rot * 2) & 7 : (spot + tile.rot) & 3;
      const e = meadow ? turned >> 1 : turned;
      const next = board.get(at(tx + DX[e], ty + DY[e]));
      if (!next) {
        found.open++;
        continue;
      }
      const far = meadow ? (turned + (turned % 2 ? 3 : 5)) & 7 : (e + 2) & 3;
      const local = meadow ? (far - next.rot * 2 + 8) & 7 : (far - next.rot + 4) & 3;
      queue.push([next.x, next.y, TYPES[next.type][kind].findIndex((g) => g.includes(local))]);
    }
  }
  return found;
}

const around = (board, x, y) => {
  let n = 0;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (board.has(at(x + i, y + j))) n++;
  return n;
};

// Where a dog may go on the tile at x,y: any feature with no dog on it yet.
export function dogSpots(board, x, y) {
  const type = TYPES[board.get(at(x, y)).type];
  const out = type.k ? [{ kind: 'k', idx: 0 }] : [];
  for (const kind of ['l', 'p', 'm'])
    type[kind].forEach((_, idx) => {
      if (!trace(board, x, y, kind, idx).dogs.length) out.push({ kind, idx });
    });
  return out;
}

// Score whatever the tile at x,y finished. Takes those dogs home and returns what was scored.
export function finish(board, x, y) {
  const type = TYPES[board.get(at(x, y)).type];
  const done = [];
  const seen = new Set();
  for (const kind of ['l', 'p'])
    type[kind].forEach((_, idx) => {
      const f = trace(board, x, y, kind, idx);
      if (f.open || !f.dogs.length || f.dogs.some((t) => seen.has(t))) return;
      f.dogs.forEach((t) => seen.add(t));
      done.push({ kind, points: kind === 'l' ? 2 * (f.tiles.size + f.fish) : f.tiles.size, dogs: f.dogs });
    });
  for (let i = -1; i < 2; i++)
    for (let j = -1; j < 2; j++) {
      const t = board.get(at(x + i, y + j));
      if (t?.dog?.kind === 'k' && around(board, t.x, t.y) === 9) done.push({ kind: 'k', points: 9, dogs: [t] });
    }
  for (const d of done) {
    const count = [0, 0];
    d.dogs.forEach((t) => count[t.dog.who]++);
    d.home = count;
    d.winners = [0, 1].filter((w) => count[w] === Math.max(...count)); // a tie pays both in full
    d.dogs.forEach((t) => delete t.dog);
  }
  return done;
}

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newBag(random) {
  const bag = TYPES.flatMap((t, i) => Array(i ? t.n : t.n - 1).fill(i));
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}
