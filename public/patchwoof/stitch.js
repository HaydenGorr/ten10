// Draws everything in Patchwoof as sewn cloth. Each picture is painted twice, once in colour and
// once as a height map, and the height map is then lit from the top left so felt, thread and
// ribbon stand up off the fabric. No image files, and no canvas filters (Safari lacks them).
import { TYPES, rng } from './tiles.js';

export const DOG_COLOURS = ['#7c4dff', '#ff3f8e']; // Hayden, Rachel
const U = 100; // tiles are drawn in a 100 x 100 space
const CORNERS = [[0, 0], [U, 0], [U, U], [0, U]];
const MIDS = [[50, 0], [100, 50], [50, 100], [0, 50]];
const INWARD = [[0, 1], [-1, 0], [0, -1], [1, 0]];

/* ---------- shapes ---------- */

// The shoreline from one corner of the tile round to another, going past `missing` land edges.
function shore(path, from, missing) {
  const a = CORNERS[from % 4];
  const b = CORNERS[(from + missing) % 4];
  if (missing === 1 || missing === 3) {
    const edge = missing === 1 ? from % 4 : (from + 3) % 4; // the edge the shore bows away from
    const [ix, iy] = INWARD[edge];
    const deep = missing === 1 ? 27 : 38;
    const p = (c, o, d, slide) => [c[0] + (o[0] - c[0]) * slide + ix * d, c[1] + (o[1] - c[1]) * slide + iy * d];
    path.bezierCurveTo(...p(a, b, deep, 0.16), ...p(b, a, deep * 1.04, 0.2), ...b);
  } else {
    const c = CORNERS[(from + 3) % 4]; // the watery corner, pulls the shore towards it
    const pull = (pt, k) => [pt[0] + (c[0] - pt[0]) * k, pt[1] + (c[1] - pt[1]) * k];
    const mid = pull([50, 50], 0.1);
    const q = (s, t) => [s[0] + (mid[0] - s[0]) * t, s[1] + (mid[1] - s[1]) * t];
    path.bezierCurveTo(...pull(q(a, 0.72), 0.16), ...pull(q(b, 0.78), 0.1), ...b);
  }
}

function lakeShape(group) {
  const fill = new Path2D();
  const line = new Path2D();
  if (group.length === 4) {
    fill.rect(-4, -4, U + 8, U + 8);
    return { fill, line };
  }
  const has = (e) => group.includes(e & 3);
  let start = group.find((e) => !has(e + 3));
  fill.moveTo(...CORNERS[start]);
  for (let e = start; e < start + 4; ) {
    if (has(e)) {
      const [ix, iy] = INWARD[e & 3];
      const a = CORNERS[e & 3];
      const b = CORNERS[(e + 1) & 3];
      fill.lineTo(a[0] - ix * 4, a[1] - iy * 4);
      fill.lineTo(b[0] - ix * 4, b[1] - iy * 4);
      fill.lineTo(...b);
      e++;
    } else {
      let missing = 1;
      while (!has(e + missing)) missing++;
      line.moveTo(...CORNERS[e & 3]);
      shore(fill, e, missing);
      shore(line, e, missing);
      e += missing;
    }
  }
  return { fill, line };
}

function pathShape(t, group) {
  const p = new Path2D();
  const out = (e, d) => [MIDS[e][0] - INWARD[e][0] * d, MIDS[e][1] - INWARD[e][1] * d];
  const [a, b] = group;
  p.moveTo(...out(a, 4));
  p.lineTo(...MIDS[a]);
  if (group.length === 1) {
    p.lineTo(50, 50);
    return { p, spot: [(MIDS[a][0] * 1.1 + 50) / 2.1, (MIDS[a][1] * 1.1 + 50) / 2.1] };
  }
  if (((b - a) & 3) === 2) {
    p.bezierCurveTo(...out(a, -18), ...out(a, -32), 50, 50);
    p.bezierCurveTo(...out(b, -32), ...out(b, -18), ...MIDS[b]);
    p.lineTo(...out(b, 4));
    return { p, spot: [50, 50] };
  }
  p.bezierCurveTo(...out(a, -30), ...out(b, -30), ...MIDS[b]);
  p.lineTo(...out(b, 4));
  const near = (v) => (v === 50 ? 50 : v);
  const mx = (MIDS[a][0] + MIDS[b][0]) / 2;
  const my = (MIDS[a][1] + MIDS[b][1]) / 2;
  return { p, spot: [near(mx + (50 - mx) * 0.45), near(my + (50 - my) * 0.45)] };
}

const shapes = TYPES.map((t) => ({ lakes: t.l.map(lakeShape), paths: t.p.map((g) => pathShape(t, g)) }));

/* ---------- the two-layer cloth ---------- */

const canvas = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });

class Cloth {
  constructor(size, units) {
    this.size = size;
    this.c = canvas(size).getContext('2d', { willReadFrequently: true }); // colour
    this.h = canvas(size).getContext('2d', { willReadFrequently: true }); // height
    this.k = size / units;
    this.each((g) => {
      g.scale(this.k, this.k);
      g.lineCap = 'round';
      g.lineJoin = 'round';
    });
  }
  each(fn) {
    fn(this.c);
    fn(this.h);
  }
  // heights run 0..255; the table is about 90
  fill(path, colour, height) {
    this.c.fillStyle = colour;
    this.c.fill(path);
    if (height == null) return;
    this.h.fillStyle = grey(height);
    this.h.fill(path);
  }
  stroke(path, width, colour, height, dash = []) {
    for (const [g, v] of [[this.c, colour], [this.h, height == null ? null : grey(height)]]) {
      if (!v) continue;
      g.lineWidth = width;
      g.strokeStyle = v;
      g.setLineDash(dash);
      g.stroke(path);
      g.setLineDash([]);
    }
  }
  // a line of thread: pulls the cloth down around it, then sits proud
  thread(path, colour, width = 1, dash = [3.2, 2.6], height = 190, dent = 62) {
    if (dent != null) this.stroke(path, width * 2.4, null, dent);
    this.stroke(path, width * 1.5, 'rgba(40,25,20,.22)', null, dash);
    this.stroke(path, width, colour, height, dash);
  }
  light({ blur = 1, grain = 0.5, strength = 1, seam = false, puff = 0 } = {}) {
    const n = this.size;
    const img = this.c.getImageData(0, 0, n, n);
    const hd = this.h.getImageData(0, 0, n, n).data;
    const h = new Float32Array(n * n);
    for (let i = 0; i < h.length; i++) h[i] = hd[i * 4] * (hd[i * 4 + 3] / 255);
    if (puff) {
      const soft = new Float32Array(h.length);
      for (let i = 0; i < h.length; i++) soft[i] = img.data[i * 4 + 3];
      for (let p = 0; p < 2; p++) boxBlur(soft, n, Math.round(puff * this.k));
      for (let i = 0; i < h.length; i++) h[i] = h[i] * 0.6 + soft[i] * 0.9;
    }
    for (let p = 0; p < 2; p++) boxBlur(h, n, Math.max(1, Math.round(blur * this.k * 0.5)));
    const px = n / U;
    for (let y = 0, i = 0; y < n; y++)
      for (let x = 0; x < n; x++, i++) {
        // linen weave everywhere, with a bit of fluff
        h[i] += grain * (4 * Math.sin((x * 2.1) / px * 1.25) * Math.cos((y * 2.1) / px * 1.25) + noise[(x & 255) + (y & 255) * 256] * 5);
        if (seam) {
          const d = Math.min(x, y, n - 1 - x, n - 1 - y) / px;
          if (d < 9) h[i] -= 85 * Math.exp(-d / 1.9);
        }
      }
    const d = img.data;
    const s = (strength * 0.019 * n) / 300;
    for (let y = 0, i = 0; y < n; y++)
      for (let x = 0; x < n; x++, i++) {
        if (!d[i * 4 + 3]) continue;
        const gx = (h[y * n + Math.min(n - 1, x + 1)] - h[y * n + Math.max(0, x - 1)]) * s;
        const gy = (h[Math.min(n - 1, y + 1) * n + x] - h[Math.max(0, y - 1) * n + x]) * s;
        const len = Math.sqrt(gx * gx + gy * gy + 1);
        const lit = (0.42 * -gx * -1 * -1 + 0.58 * -gy + 0.7) / len; // light from the top left
        const m = 0.42 + lit * 0.83;
        const shine = Math.max(0, m - 1.06) * 90;
        for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, d[i * 4 + c] * m + shine);
      }
    this.c.putImageData(img, 0, 0);
    return this.c.canvas;
  }
}

const grey = (v) => `rgb(${v},${v},${v})`;
const noise = (() => {
  const r = rng(7);
  return Float32Array.from({ length: 65536 }, () => r() - 0.5);
})();

function boxBlur(a, n, r) {
  const t = new Float32Array(n);
  for (const across of [true, false])
    for (let l = 0; l < n; l++) {
      const o = across ? l * n : l;
      const st = across ? 1 : n;
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += a[o + Math.min(n - 1, Math.max(0, i)) * st];
      for (let i = 0; i < n; i++) {
        t[i] = sum / (2 * r + 1);
        sum += a[o + Math.min(n - 1, i + r + 1) * st] - a[o + Math.max(0, i - r) * st];
      }
      for (let i = 0; i < n; i++) a[o + i * st] = t[i];
    }
}

const circle = (x, y, r) => {
  const p = new Path2D();
  p.arc(x, y, r, 0, 7);
  return p;
};
const svg = (d) => new Path2D(d);

/* ---------- patches ---------- */

const PRINTS = ['#8bb452', '#6ea24c', '#a5bf58', '#5c9550', '#7fae68', '#98b04a'];

function meadowPrint(g, i) {
  g.fillStyle = PRINTS[i];
  g.fillRect(-60, -60, 220, 220);
  const light = 'rgba(255,255,235,.3)';
  const dark = 'rgba(25,70,35,.2)';
  const dots = (step, r, colour, ox = 0) => {
    g.fillStyle = colour;
    for (let y = -2; y < 104; y += step)
      for (let x = -2 + (Math.round(y / step) & 1 ? step / 2 : 0) + ox; x < 104; x += step) {
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
      }
  };
  if (i === 0) dots(9, 1.1, light);
  if (i === 1) {
    g.fillStyle = 'rgba(255,255,235,.17)';
    for (let v = 0; v < 100; v += 10) {
      g.fillRect(v, 0, 5, 100);
      g.fillRect(0, v, 100, 5);
    }
  }
  if (i === 2) {
    dots(14, 1.9, 'rgba(255,255,240,.5)');
    dots(14, 0.8, 'rgba(226,120,60,.8)');
  }
  if (i === 3) dots(6.5, 0.7, light);
  if (i === 4) {
    g.fillStyle = 'rgba(255,255,235,.2)';
    for (let v = 1.5; v < 100; v += 6.25) g.fillRect(v, 0, 2.4, 100);
  }
  if (i === 5) {
    g.fillStyle = dark;
    for (let y = 4, r = 0; y < 104; y += 9, r++)
      for (let x = r & 1 ? 2 : 8; x < 104; x += 12) {
        g.beginPath();
        g.ellipse(x, y, 2.9, 1.1, r & 1 ? 0.7 : -0.7, 0, 7);
        g.fill();
      }
  }
}

const cache = new Map();

export function drawTile(type, rot, seed, size = 300) {
  const key = [type, rot, seed, size].join();
  if (cache.has(key)) return cache.get(key);
  const t = TYPES[type];
  const s = shapes[type];
  const r = rng(seed * 97 + type * 13 + 1);
  const cloth = new Cloth(size, U);
  const turned = (fn) => {
    cloth.each((g) => {
      g.save();
      g.translate(50, 50);
      g.rotate((rot * Math.PI) / 2);
      g.translate(-50, -50);
    });
    fn();
    cloth.each((g) => g.restore());
  };
  turned(() => {
    meadowPrint(cloth.c, seed % PRINTS.length);
    cloth.h.fillStyle = grey(110);
    cloth.h.fillRect(-60, -60, 220, 220);

    // echo quilting: rows of stitches that follow the shore
    for (const lake of s.lakes) cloth.stroke(lake.line, 17, null, 84), cloth.stroke(lake.line, 13.5, null, 116);

    s.paths.forEach(({ p }) => {
      cloth.stroke(p, 19, 'rgba(30,45,20,.2)', 88);
      cloth.stroke(p, 15, '#c8553d', 158);
    });
    s.paths.forEach(({ p }) => cloth.stroke(p, 11.5, '#fbe8c6', 176));
    s.paths.forEach(({ p }) => cloth.thread(p, '#c8553d', 1.3, [4, 4], 205, 140));

    for (const lake of s.lakes) {
      cloth.stroke(lake.line, 5, 'rgba(20,45,40,.25)', 86);
      cloth.fill(lake.fill, '#2f86b8', 168);
      cloth.each((g) => {
        g.save();
        g.clip(lake.fill);
      });
      cloth.stroke(lake.line, 24, '#4ba3cb');
      cloth.stroke(lake.line, 13, '#7cc4dc');
      cloth.each((g) => {
        g.translate(50, 50);
        g.rotate((-rot * Math.PI) / 2); // waves and everything else with a right way up stay upright
        g.translate(-50, -50);
      });
      ripples(cloth, r);
      cloth.each((g) => g.restore());
      blanketStitch(cloth, lake.line);
    }
  });

  const spin = (x, y) => turn(x, y, rot);
  const taken = mapOf(type);
  if (!t.k && t.p.filter((g) => g.length === 1).length && !t.shore) hubButton(cloth, seed);
  if (t.k) kennel(cloth);
  if (t.fish) {
    const [x, y] = spin(...fishSpot(type));
    fish(cloth, x, y);
  }
  for (const g of t.l)
    if (g.length > 1 && !t.fish) {
      const [x, y] = spots(type).find((q) => q.kind === 'l' && t.l[q.idx] === g).at;
      lily(cloth, ...spin(x + 13, y - 12), r);
    }

  // little bits of embroidery wherever there is open meadow
  const room = taken.filter((c) => c.kind === 'm' && c.clear > 9);
  for (let i = 0, put = []; i < 60 && put.length < 5 && room.length; i++) {
    const c = room[Math.floor(r() * room.length)];
    if (put.some((q) => Math.hypot(q.x - c.x, q.y - c.y) < 21)) continue;
    put.push(c);
    const [x, y] = spin(c.x, c.y);
    [daisy, tuft, mushroom, daisy, tree, tree][Math.floor(r() * (c.clear > 12 ? 6 : 3))](cloth, x, y, r);
  }
  const done = cloth.light({ blur: 1.1, grain: 0.75, seam: true });
  cache.set(key, done);
  return done;
}

const turn = (x, y, rot) => {
  for (let i = 0; i < rot; i++) [x, y] = [100 - y, x];
  return [x, y];
};

function ripples(cloth, r) {
  for (let y = 9; y < 100; y += 15)
    for (let x = (Math.round(y / 15) & 1 ? 2 : 14) + r() * 5; x < 100; x += 25) {
      const p = svg(`M${x - 5} ${y} q2.5 -4 5 0 q2.5 4 5 0`);
      cloth.thread(p, 'rgba(225,245,250,.85)', 0.9, [], 200, 150);
    }
}

// short threads across the edge, so the lake looks sewn down
function blanketStitch(cloth, line) {
  cloth.stroke(line, 1.1, '#fff6df', 200);
  cloth.stroke(line, 5.6, '#fff6df', 205, [1.1, 4.1]);
}

function hubButton(cloth, seed) {
  const colour = ['#e2533b', '#f2b134', '#3c6e9f'][seed % 3];
  cloth.fill(circle(50.5, 51.4, 11), 'rgba(40,25,20,.3)', 100);
  cloth.fill(circle(50, 50, 10.4), colour, 225);
  cloth.fill(circle(50, 50, 7.4), colour, 190);
  for (const [x, y] of [[-2.5, -2.5], [2.5, -2.5], [2.5, 2.5], [-2.5, 2.5]]) cloth.fill(circle(50 + x, 50 + y, 1.5), '#4a2018', 120);
  cloth.stroke(svg('M47.5 47.5 L52.5 52.5 M52.5 47.5 L47.5 52.5'), 1.3, '#fff6df', 240);
}

function kennel(cloth) {
  const wall = svg('M31 47 L50 31 L69 47 L69 71 Q69 73 67 73 L33 73 Q31 73 31 71 Z');
  const roof = svg('M50 21 Q52 21 53.5 22.5 L77 44 Q79.5 47 76.5 50 Q73.5 52.5 70.5 50 L50 32.5 L29.5 50 Q26.5 52.5 23.5 50 Q20.5 47 23 44 L46.5 22.5 Q48 21 50 21 Z');
  const door = svg('M41 73 L41 59 Q41 50 50 50 Q59 50 59 59 L59 73 Z');
  cloth.stroke(wall, 5, 'rgba(30,45,20,.28)', 84);
  cloth.fill(wall, '#fbe8c6', 175);
  cloth.fill(door, '#5b3428', 120);
  cloth.stroke(door, 1.2, '#c8553d', 200, [2.6, 2]);
  cloth.stroke(roof, 2.4, 'rgba(60,30,20,.3)', 120);
  cloth.fill(roof, '#dd4f38', 225);
  cloth.thread(svg('M27 47 L50 26.5 L73 47'), '#ffe9c4', 1.1, [3, 2.6], 240, 190);
  bone(cloth, 50, 42.5, 0.62);
}

function bone(cloth, x, y, k) {
  const b = svg('M-7 -2 L7 -2 A3.4 3.4 0 1 1 11 2 A3.4 3.4 0 1 1 7 2 L-7 2 A3.4 3.4 0 1 1 -11 -2 A3.4 3.4 0 1 1 -7 -2 Z');
  cloth.each((g) => {
    g.save();
    g.translate(x, y);
    g.scale(k, k);
  });
  cloth.stroke(b, 2, '#c8553d', 180);
  cloth.fill(b, '#fff', 235);
  cloth.each((g) => g.restore());
}

function fishSpot(type) {
  const q = spots(type).find((s) => s.kind === 'l').at;
  const n = TYPES[type].l[0].length;
  return n === 2 && TYPES[type].l[0][1] === 1 ? [78, 21] : n === 4 ? [68, 30] : n === 3 ? [q[0] + 25, q[1] - 10] : [q[0], q[1] - 27];
}

function fish(cloth, x, y) {
  cloth.each((g) => {
    g.save();
    g.translate(x, y);
    g.scale(1.12, 1.12);
  });
  const body = svg('M-10 0 Q-4 -7.5 4 -4 Q7 -2.5 8 -1 L13 -5.5 Q14.5 0 13 5.5 L8 1 Q7 2.5 4 4 Q-4 7.5 -10 0 Z');
  cloth.stroke(body, 3, '#fff6df', 190);
  cloth.fill(body, '#ffb52b', 235);
  cloth.thread(svg('M-3.4 -3.6 Q-1 0 -3.4 3.6 M1 -3 Q3 0 1 3'), '#d9731a', 0.9, [], 225, null);
  cloth.fill(circle(-6.2, -0.9, 1), '#3a211b', 240);
  cloth.each((g) => g.restore());
}

function lily(cloth, x, y, r) {
  const a = r() * 6;
  const p = new Path2D();
  p.moveTo(x, y);
  p.arc(x, y, 5.4, a, a + 5.5);
  p.closePath();
  cloth.fill(p, '#57a05a', 205);
  cloth.fill(circle(x + 0.5, y - 0.3, 1.9), '#ffd7e4', 240);
  cloth.fill(circle(x + 0.5, y - 0.3, 0.8), '#f2b134', 250);
}

function daisy(cloth, x, y, r) {
  const c = ['#fffaf0', '#ffd3de', '#ffdd70'][Math.floor(r() * 3)];
  for (let i = 0; i < 6; i++) cloth.fill(circle(x + Math.cos(i * 1.047) * 2.5, y + Math.sin(i * 1.047) * 2.5, 1.6), c, 205);
  cloth.fill(circle(x, y, 1.5), c === '#ffdd70' ? '#c8553d' : '#f2a72e', 240);
}

function tuft(cloth, x, y) {
  cloth.thread(svg(`M${x - 3} ${y - 3} L${x - 1} ${y + 2} M${x} ${y - 4.5} L${x} ${y + 2} M${x + 3} ${y - 3} L${x + 1} ${y + 2}`), '#2f6b3a', 1.1, [], 185, 88);
}

function mushroom(cloth, x, y) {
  cloth.fill(svg(`M${x - 1.6} ${y} h3.2 l.6 4.6 q-2.2 1.2 -4.4 0 Z`), '#fff3dc', 180);
  cloth.fill(svg(`M${x - 5} ${y + 0.6} Q${x - 4.4} ${y - 5.4} ${x} ${y - 5.4} Q${x + 4.4} ${y - 5.4} ${x + 5} ${y + 0.6} Z`), '#e2533b', 225);
  for (const [a, b] of [[-2, -1.6], [1.8, -1.3], [0.2, -3.6]]) cloth.fill(circle(x + a, y + b, 0.8), '#fff', 235);
}

function tree(cloth, x, y, r) {
  const c = ['#2f7148', '#3f8a4a', '#d98f2b'][Math.floor(r() * 3)];
  cloth.fill(svg(`M${x - 1.3} ${y + 3} h2.6 v5 h-2.6 Z`), '#8a5a3c', 180);
  const top = svg(`M${x} ${y - 10} Q${x + 7.5} ${y - 3} ${x + 6} ${y + 2} Q${x + 4.5} ${y + 5} ${x} ${y + 5} Q${x - 4.5} ${y + 5} ${x - 6} ${y + 2} Q${x - 7.5} ${y - 3} ${x} ${y - 10} Z`);
  cloth.stroke(top, 2, 'rgba(30,45,20,.25)', 92);
  cloth.fill(top, c, 215);
  cloth.thread(svg(`M${x} ${y - 5.5} L${x} ${y + 2.5} M${x} ${y + 0.5} L${x + 2.6} ${y - 2} M${x} ${y + 0.5} L${x - 2.6} ${y - 2}`), 'rgba(255,250,225,.75)', 0.8, [], 235, null);
}

/* ---------- where things are on a tile ---------- */

const maps = [];
// A coarse grid of the tile: what each cell is, and how far it is from anything else.
function mapOf(type) {
  if (maps[type]) return maps[type];
  const g = canvas(1).getContext('2d');
  const t = TYPES[type];
  const s = shapes[type];
  const N = 34;
  const step = U / N;
  const cells = [];
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * step;
      const y = (j + 0.5) * step;
      const c = { x, y, i, j, kind: 'm' };
      g.lineWidth = 17;
      if (t.k && Math.abs(x - 50) < 28 && y > 20 && y < 76) c.kind = 'k';
      else if (!t.k && !t.shore && t.p.some((q) => q.length === 1) && Math.hypot(x - 50, y - 50) < 11) c.kind = 'hub';
      else if (s.lakes.some((l, n) => g.isPointInPath(l.fill, x, y) && ((c.idx = n), true))) c.kind = 'l';
      else if (s.paths.some((l, n) => g.isPointInStroke(l.p, x, y) && ((c.idx = n), true))) c.kind = 'p';
      cells.push(c);
    }
  let blob = 0;
  for (const c of cells) {
    if (c.blob != null) continue;
    const queue = [c];
    c.blob = blob;
    while (queue.length) {
      const a = queue.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const b = a.i + dx >= 0 && a.i + dx < N && a.j + dy >= 0 && a.j + dy < N && cells[(a.j + dy) * N + a.i + dx];
        if (b && b.blob == null && b.kind === a.kind && b.idx === a.idx) (b.blob = blob), queue.push(b);
      }
    }
    blob++;
  }
  for (const c of cells) {
    c.clear = Math.min(c.x, c.y, U - c.x, U - c.y) + 2;
    for (const o of cells) if (o.blob !== c.blob) c.clear = Math.min(c.clear, Math.hypot(o.x - c.x, o.y - c.y));
  }
  return (maps[type] = cells);
}

const spotCache = [];
// The best place to stand a dog on each feature, before the tile is turned.
export function spots(type) {
  if (spotCache[type]) return spotCache[type];
  const t = TYPES[type];
  const cells = mapOf(type);
  const best = (list) => {
    const top = Math.max(...list.map((c) => c.clear)) - 1.5;
    const near = list.filter((c) => c.clear >= top);
    const mx = near.reduce((a, c) => a + c.x, 0) / near.length;
    const my = near.reduce((a, c) => a + c.y, 0) / near.length;
    const c = near.sort((a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my))[0];
    return [c.x, c.y];
  };
  const out = [];
  if (t.k) out.push({ kind: 'k', idx: 0, at: [80, 73] });
  t.l.forEach((_, idx) => out.push({ kind: 'l', idx, at: best(cells.filter((c) => c.kind === 'l' && c.idx === idx)) }));
  t.p.forEach((g, idx) => out.push({ kind: 'p', idx, at: t.k ? MIDS[g[0]].map((v, i) => v - [0, 13][i]) : shapes[type].paths[idx].spot }));
  t.m.forEach((halves, idx) => {
    // the cell just inside one of this meadow's half edges says which patch of grass it is
    const h = halves[0];
    const [ix, iy] = INWARD[h >> 1];
    const a = CORNERS[h >> 1];
    const b = CORNERS[((h >> 1) + 1) & 3];
    const f = h & 1 ? 0.7 : 0.3;
    const x = a[0] + (b[0] - a[0]) * f + ix * 2;
    const y = a[1] + (b[1] - a[1]) * f + iy * 2;
    const home = cells.reduce((m, c) => (c.kind === 'm' && Math.hypot(c.x - x, c.y - y) < Math.hypot(m.x - x, m.y - y) ? c : m), { x: 999, y: 999 });
    out.push({ kind: 'm', idx, at: best(cells.filter((c) => c.blob === home.blob)) });
  });
  return (spotCache[type] = out);
}

export function spotAt(tile, kind, idx) {
  const [x, y] = spots(tile.type).find((s) => s.kind === kind && s.idx === idx).at;
  return kind === 'k' ? [x, y] : turn(x, y, tile.rot); // kennels never turn
}

/* ---------- dogs ---------- */

const INK = '#2b1d1a';
const dogCache = new Map();

// One stuffed dog, doing whatever suits the place it is in.
export function drawDog(who, pose, size = 200) {
  const key = [who, pose, size].join();
  if (dogCache.has(key)) return dogCache.get(key);
  const cloth = new Cloth(size, 120);
  const colour = DOG_COLOURS[who];
  const white = '#fffaf1';
  const both = (fn) => cloth.each(fn);
  const head = (x, y, asleep) => {
    both((g) => (g.save(), g.translate(x, y)));
    const skull = svg('M-22 -2 Q-23 -23 0 -23 Q23 -23 22 -2 Q24 16 0 17 Q-24 16 -22 -2 Z');
    const ears = svg('M-17 -18 Q-33 -20 -32 1 Q-31 13 -24 11 Q-18 8 -17 -6 Z M17 -18 Q33 -20 32 1 Q31 13 24 11 Q18 8 17 -6 Z');
    cloth.stroke(skull, 4, INK, 150);
    cloth.fill(skull, white, 215);
    cloth.fill(ears, INK, 245);
    if (asleep) cloth.stroke(svg('M-13 0 q3.5 4 7 0 M6 0 q3.5 4 7 0'), 2.4, INK, 190);
    else for (const e of [-9.5, 9.5]) cloth.fill(circle(e, -1, 2.9), INK, 250);
    cloth.fill(svg('M-4 5 Q0 2.5 4 5 Q3 9.5 0 9.5 Q-3 9.5 -4 5 Z'), INK, 250);
    cloth.fill(circle(-15, 7, 3), '#ffb9b9');
    cloth.fill(circle(15, 7, 3), '#ffb9b9');
    both((g) => g.restore());
  };
  // every dog sits on felt in its owner's colour, so you can tell whose it is from far away
  const back = (p) => {
    cloth.stroke(p, 17, '#fff6df', 120);
    cloth.stroke(p, 13, colour, 135);
    cloth.fill(p, colour, 135);
  };
  if (pose === 'l') {
    back(svg('M22 70 A38 30 0 1 0 98 70 Q98 48 86 42 Q84 12 60 12 Q36 12 34 42 Q22 48 22 70 Z'));
    const ring = new Path2D();
    ring.ellipse(60, 74, 31, 18, 0, 0, 7);
    cloth.fill(svg('M40 50 H80 V76 H40 Z'), white, 190);
    head(60, 38);
    cloth.stroke(ring, 19, INK, 160);
    cloth.stroke(ring, 15, white, 235);
    cloth.stroke(ring, 15, colour, 235, [18, 20]);
    for (const x of [41, 79]) {
      cloth.fill(circle(x, 61, 8.6), INK, 200);
      cloth.fill(circle(x, 61, 6.6), white, 250);
    }
  } else if (pose === 'm') {
    back(svg('M18 62 Q16 34 42 32 Q58 32 64 44 Q104 38 104 66 Q104 88 84 90 L34 90 Q18 88 18 62 Z'));
    const body = svg('M52 88 Q42 88 42 76 Q44 49 74 48 Q102 48 102 72 Q102 88 88 88 Z');
    cloth.stroke(body, 4, INK, 150);
    cloth.fill(body, colour, 215);
    cloth.thread(svg('M62 52 Q56 70 62 86 M76 49 Q70 68 76 87 M90 53 Q85 70 90 87'), '#fff6df', 2.6, [], 225, null);
    cloth.stroke(svg('M101 76 q9 -3 6 -14'), 6, INK, 170);
    head(42, 62, true);
  } else {
    back(svg('M60 10 Q92 12 92 42 Q90 56 82 62 Q92 76 84 106 L36 106 Q28 76 38 62 Q30 56 28 42 Q28 12 60 10 Z'));
    const body = svg('M42 58 Q36 82 41 104 Q46 110 52 104 L53 98 H67 L68 104 Q74 110 79 104 Q84 82 78 58 Z');
    cloth.stroke(body, 4, INK, 150);
    cloth.fill(body, white, 205);
    cloth.fill(svg('M41 60 Q37 76 39.5 90 Q60 96 80.5 90 Q83 76 79 60 Z'), colour, 225);
    cloth.thread(svg('M40 79 Q60 85 80 79'), '#fff6df', 2.6, [], 235, null);
    // paws up, mid dance
    const arms = pose === 'k' ? 'M44 68 Q40 78 50 80 M76 68 Q80 78 70 80' : 'M42 66 Q26 66 25 54 M78 66 Q94 72 97 62';
    cloth.stroke(svg(arms), 13, INK, 190);
    cloth.stroke(svg(arms), 9, white, 245);
    head(60, 37);
  }
  const done = cloth.light({ blur: 2.2, grain: 0.35, strength: 0.75, puff: 3 });
  dogCache.set(key, done);
  return done;
}
