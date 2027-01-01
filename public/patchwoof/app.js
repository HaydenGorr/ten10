// Patchwoof mockup: a sample game part way through, played by both people on one screen.
// Nothing is saved and nothing talks to the server yet.
import { TYPES, at, places, dogSpots, finish, rng, newBag } from './tiles.js';
import { drawTile, drawDog, spotAt, DOG_COLOURS } from './stitch.js';

const NAMES = ['Hayden', 'Rachel'];
const $ = (id) => document.getElementById(id);
const quilt = $('quilt');
const ctx = quilt.getContext('2d');
const query = new URLSearchParams(location.search);

const game = { board: new Map(), points: [0, 0], dogs: [7, 7], turn: 0, bag: [], next: 0 };
let pinned = null; // the patch being tried out: { x, y, rots, rot, dog }
let open = []; // spaces the next patch fits
const view = { x: 0, y: 0, s: 120 }; // tile coordinates at the middle of the free area, and tile size

/* ---------- play ---------- */

const seedOf = (x, y, type) => Math.abs(x * 7 + y * 11 + type * 3) % 24; // picks the print

const put = (x, y, type, rot) => {
  const tile = { x, y, type, rot, seed: seedOf(x, y, type) };
  game.board.set(at(x, y), tile);
  return tile;
};

function settle(tile) {
  const done = finish(game.board, tile.x, tile.y);
  for (const d of done) {
    d.winners.forEach((w) => (game.points[w] += d.points));
    d.home.forEach((n, w) => (game.dogs[w] += n));
  }
  return done;
}

// Play the first patches with a simple eye for tidy, finished shapes, to give a lifelike table.
function sample(seed, turns) {
  const r = rng(seed);
  game.bag = newBag(r);
  put(0, 0, 0, 0);
  for (let i = 0; i < turns; i++) {
    const type = game.bag.pop();
    let best = null;
    for (const p of places(game.board, type))
      for (const rot of p.rots) {
        const near = [[0, 1], [1, 0], [0, -1], [-1, 0]].filter(([a, b]) => game.board.has(at(p.x + a, p.y + b))).length;
        const score = near * 3 - Math.hypot(p.x, p.y * 1.25) + r();
        if (!best || score > best.score) best = { ...p, rot, score };
      }
    if (!best) continue;
    const tile = put(best.x, best.y, type, best.rot);
    const who = game.turn;
    const choice = dogSpots(game.board, tile.x, tile.y).sort((a, b) => 'klpm'.indexOf(a.kind) - 'klpm'.indexOf(b.kind));
    const want = choice.find((s) => s.kind !== 'm') || (r() < 0.35 && choice[0]);
    if (want && game.dogs[who] > 2 && r() < 0.75) {
      tile.dog = { who, kind: want.kind, idx: want.idx };
      game.dogs[who]--;
    }
    settle(tile);
    game.turn = 1 - who;
  }
}

function deal() {
  pinned = null;
  open = [];
  while (game.bag.length && !open.length) {
    game.next = game.bag.pop();
    open = places(game.board, game.next); // a patch with nowhere to go is put aside
  }
}

let before = null; // where the table was before zooming in on a pinned patch
function pin(p) {
  before = { ...view };
  glide({ x: p.x + 0.5, y: p.y + 0.5, s: W > 720 ? 230 : 210 });
  pinned = { ...p, rot: p.rots[0], dog: null };
  show();
}

function rotate() {
  const { rots, rot } = pinned;
  pinned.rot = rots[(rots.indexOf(rot) + 1) % rots.length];
  pinned.dog = null;
  show();
}

function sew() {
  const who = game.turn;
  const tile = put(pinned.x, pinned.y, game.next, pinned.rot);
  if (pinned.dog) {
    tile.dog = { who, ...pinned.dog };
    game.dogs[who]--;
  }
  const done = settle(tile);
  game.turn = 1 - who;
  deal();
  glide(before);
  const what = { l: 'lake', p: 'path', k: 'kennel' };
  show(done.map((d) => `${d.winners.map((w) => NAMES[w]).join(' and ')} scored ${d.points} for a ${what[d.kind]}.`).join(' '));
}

/* ---------- drawing ---------- */

const cord = (() => {
  // corduroy for the table
  const c = Object.assign(document.createElement('canvas'), { width: 14, height: 64 });
  const g = c.getContext('2d');
  const r = rng(3);
  for (let x = 0; x < 14; x++) {
    const ridge = Math.sin((x / 14) * Math.PI);
    for (let y = 0; y < 64; y++) {
      const v = 0.78 + ridge * 0.24 + (r() - 0.5) * 0.07 + (x < 5 ? 0.03 : 0);
      g.fillStyle = `rgb(${222 * v},${156 * v},${52 * v})`;
      g.fillRect(x, y, 1, 1);
    }
  }
  return ctx.createPattern(c, 'repeat');
})();

let W = 0;
let H = 0;
let dpr = 1;
// the part of the screen the labels and tray leave clear
const middle = () => (W > 720 ? [W / 2 + 60, (H - 50) / 2] : [W / 2, (H + 20) / 2]);
const toScreen = (x, y) => {
  const [mx, my] = middle();
  return [mx + (x - view.x) * view.s, my + (y - view.y) * view.s];
};

function paint() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const s = view.s;
  const [ox, oy] = toScreen(0, 0);
  ctx.save();
  ctx.translate(ox % 14, oy % 64);
  ctx.fillStyle = cord;
  ctx.fillRect(-14, -64, W + 28, H + 128);
  ctx.restore();

  const tiles = [...game.board.values()];
  const box = (t, grow) => {
    const [x, y] = toScreen(t.x, t.y);
    return [x - grow, y - grow, s + grow * 2, s + grow * 2];
  };
  // backing cloth, peeping out all round the quilt
  ctx.save();
  ctx.shadowColor = 'rgba(70,35,5,.55)';
  ctx.shadowBlur = 16 * dpr;
  ctx.shadowOffsetY = 6 * dpr;
  ctx.fillStyle = '#c8553d';
  ctx.beginPath();
  for (const t of tiles) ctx.roundRect(...box(t, s * 0.055), s * 0.06);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#ffdcb5';
  ctx.lineWidth = Math.max(1, s * 0.011);
  ctx.setLineDash([s * 0.035, s * 0.03]);
  for (const t of tiles) ctx.strokeRect(...box(t, s * 0.028));
  ctx.setLineDash([]);

  for (const p of pinned ? [] : open) {
    const [x, y, w] = box(p, -s * 0.1);
    ctx.beginPath();
    ctx.roundRect(x, y, w, w, s * 0.08);
    ctx.fillStyle = 'rgba(255,244,220,.34)';
    ctx.fill();
    ctx.strokeStyle = '#fff4dc';
    ctx.lineWidth = Math.max(2, s * 0.024);
    ctx.setLineDash([s * 0.07, s * 0.055]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (const t of tiles) ctx.drawImage(drawTile(t.type, t.rot, t.seed), ...box(t, 0.25));
  if (pinned) paintPinned(s);
  for (const t of tiles) if (t.dog) paintDog(t, t.dog, s);
}

function paintPinned(s) {
  const [x, y] = toScreen(pinned.x, pinned.y);
  ctx.save();
  ctx.translate(x + s / 2, y + s / 2);
  ctx.rotate(-0.025);
  ctx.shadowColor = 'rgba(50,20,5,.6)';
  ctx.shadowBlur = 18 * dpr;
  ctx.shadowOffsetY = 8 * dpr;
  const k = s * 1.05;
  ctx.drawImage(drawTile(game.next, pinned.rot, seedOf(pinned.x, pinned.y, game.next)), -k / 2, -k / 2, k, k);
  ctx.shadowBlur = 3 * dpr;
  ctx.shadowOffsetY = 2 * dpr;
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], i) => {
    const px = a * k * 0.43;
    const py = b * k * 0.43;
    ctx.strokeStyle = '#e9edf0';
    ctx.lineWidth = s * 0.016;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + a * s * 0.11, py + b * s * 0.11);
    ctx.stroke();
    const hx = px + a * s * 0.12;
    const hy = py + b * s * 0.12;
    const g = ctx.createRadialGradient(hx - s * 0.012, hy - s * 0.014, 0, hx, hy, s * 0.042);
    const c = ['#ff6a4d', '#ffd24a', '#54b6e0', '#fff'][i];
    g.addColorStop(0, '#fff');
    g.addColorStop(0.35, c);
    g.addColorStop(1, c);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(hx, hy, s * 0.04, 0, 7);
    ctx.fill();
  });
  ctx.restore();
}

function paintDog(t, dog, s) {
  const [u, v] = spotAt(t, dog.kind, dog.idx);
  const [x, y] = toScreen(t.x + u / 100, t.y + v / 100);
  const k = s * 0.5;
  ctx.save();
  ctx.shadowColor = 'rgba(40,20,5,.55)';
  ctx.shadowBlur = 5 * dpr;
  ctx.shadowOffsetY = 3 * dpr;
  ctx.drawImage(drawDog(dog.who, dog.kind), x - k / 2, y - k / 2, k, k);
  ctx.restore();
}

const pictures = new Map();
const dogPicture = (who, pose) => {
  const key = who + pose;
  if (!pictures.has(key)) pictures.set(key, drawDog(who, pose).toDataURL());
  return pictures.get(key);
};

const button = (text, cls, fn) => {
  const b = document.createElement('button');
  b.textContent = text;
  b.className = cls;
  b.onclick = fn;
  return b;
};

let note = '';
function show(news) {
  if (news != null) note = news;
  $('left').textContent = `${game.bag.length} left`;
  $('who').innerHTML = NAMES.map(
    (n, w) => `<div class="who ${w === game.turn ? 'on' : ''}" style="--c:${DOG_COLOURS[w]}"><b>${n}</b><span class="pts">${game.points[w]}</span>
      <span class="dogs" role="img" aria-label="${game.dogs[w]} dogs left">${Array.from({ length: 7 }, (_, i) => `<img alt="" class="${i < game.dogs[w] ? '' : 'out'}" src="${dogPicture(w, 'p')}">`).join('')}</span></div>`
  ).join('');

  const next = $('next').getContext('2d');
  next.clearRect(0, 0, 300, 300);
  if (open.length) next.drawImage(drawTile(game.next, pinned ? pinned.rot : 0, pinned ? seedOf(pinned.x, pinned.y, game.next) : 1), 40, 40, 220, 220);

  const you = NAMES[game.turn];
  const poses = { l: 'for a swim', p: 'for a walk', k: 'in the kennel', m: 'for a nap in the meadow' };
  $('msg').textContent = !open.length
    ? 'The quilt is finished.'
    : !pinned
      ? `${note} ${you}, tap a dashed space for this patch.`.trim()
      : pinned.dog
        ? `A dog goes ${poses[pinned.dog.kind]}.`
        : game.dogs[game.turn]
          ? 'Tap a dog on the patch to leave it there.'
          : 'All your dogs are out.';
  $('acts').replaceChildren();
  if (pinned) {
    if (pinned.rots.length > 1) $('acts').append(button('Turn', '', rotate));
    $('acts').append(button('Move', '', () => ((pinned = null), glide(before), show())), button('Sew it on', 'go', sew));
  }
  frame();
}

// dogs you can tap on the pinned patch
function choices() {
  $('over').replaceChildren();
  if (!pinned || !game.dogs[game.turn]) return;
  const tile = { x: pinned.x, y: pinned.y, type: game.next, rot: pinned.rot };
  const trial = new Map(game.board).set(at(tile.x, tile.y), tile);
  for (const s of dogSpots(trial, tile.x, tile.y)) {
    const on = pinned.dog && pinned.dog.kind === s.kind && pinned.dog.idx === s.idx;
    if (pinned.dog && !on) continue;
    const b = button('', 'spot' + (on ? ' on' : ''), () => ((pinned.dog = on ? null : s), show()));
    const [u, v] = spotAt(tile, s.kind, s.idx);
    const [x, y] = toScreen(tile.x + u / 100, tile.y + v / 100);
    b.setAttribute('aria-label', { l: 'Lake', p: 'Path', k: 'Kennel', m: 'Meadow' }[s.kind]);
    b.style.cssText = `left:${x}px;top:${y}px;--c:${DOG_COLOURS[game.turn]};--dog:${view.s * 0.5}px`;
    b.innerHTML = `<img alt="" src="${dogPicture(game.turn, s.kind)}">`;
    $('over').append(b);
  }
}

// ease the table to a new position
function glide(to) {
  const from = { ...view };
  const t0 = performance.now();
  const ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 320;
  const step = () => {
    const t = Math.min(1, (performance.now() - t0) / ms);
    const e = 1 - (1 - t) ** 3;
    for (const k of ['x', 'y', 's']) view[k] = from[k] + (to[k] - from[k]) * e;
    frame();
    if (t < 1) requestAnimationFrame(step);
  };
  step();
}

let waiting = false;
function frame() {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(() => {
    waiting = false;
    paint();
    choices();
  });
}

/* ---------- moving around ---------- */

const fingers = new Map();
let moved = 0;
quilt.addEventListener('pointerdown', (e) => {
  quilt.setPointerCapture(e.pointerId);
  if (!fingers.size) moved = 0;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
});
quilt.addEventListener('pointermove', (e) => {
  const old = fingers.get(e.pointerId);
  if (!old) return;
  const now = [e.clientX, e.clientY];
  const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
  if (other) {
    const gap = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]) || 1;
    zoom(gap(now) / gap(old), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
    moved = 99;
  }
  const share = other ? 2 : 1;
  view.x -= (now[0] - old[0]) / view.s / share;
  view.y -= (now[1] - old[1]) / view.s / share;
  moved += Math.hypot(now[0] - old[0], now[1] - old[1]);
  fingers.set(e.pointerId, now);
  if (moved > 6) frame();
});
const lift = (e) => {
  fingers.delete(e.pointerId);
  if (e.type !== 'pointerup' || moved > 6 || pinned) return;
  const [mx, my] = middle();
  const x = Math.floor(view.x + (e.clientX - mx) / view.s);
  const y = Math.floor(view.y + (e.clientY - my) / view.s);
  const spot = open.find((p) => p.x === x && p.y === y);
  if (spot) pin(spot);
};
quilt.addEventListener('pointerup', lift);
quilt.addEventListener('pointercancel', lift);
quilt.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoom(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
}, { passive: false });

function zoom(by, px, py) {
  const s = Math.min(260, Math.max(38, view.s * by));
  const [mx, my] = middle();
  view.x += (px - mx) * (1 / view.s - 1 / s);
  view.y += (py - my) * (1 / view.s - 1 / s);
  view.s = s;
  frame();
}

function centre() {
  const all = [...game.board.values(), ...open];
  const xs = all.map((t) => t.x);
  const ys = all.map((t) => t.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs) + 1, Math.min(...ys), Math.max(...ys) + 1];
  view.x = (x0 + x1) / 2;
  view.y = (y0 + y1) / 2;
  const wide = W > 720;
  view.s = Math.min((W - (wide ? 560 : 8)) / (x1 - x0), (H - (wide ? 230 : 300)) / (y1 - y0), 150);
  view.s = Math.max(view.s, wide ? 76 : 62);
}

function resize() {
  W = innerWidth;
  H = innerHeight;
  dpr = Math.min(devicePixelRatio || 1, 2);
  quilt.width = W * dpr;
  quilt.height = H * dpr;
  frame();
}

addEventListener('resize', resize);
sample(Number(query.get('seed')) || 20, Number(query.get('turns') || 22));
deal();
resize();
centre();
window.patchwoof = { game, pin, view, show, types: TYPES, get open() { return open; }, get pinned() { return pinned; } };
if (query.has('sheet')) {
  // every patch in the set, for checking the art
  document.body.innerHTML = '';
  document.body.style.cssText = 'overflow:auto;display:flex;flex-wrap:wrap;gap:8px;padding:8px';
  TYPES.forEach((t, i) => document.body.append(drawTile(i, 0, i)));
  for (const w of [0, 1]) for (const p of 'plkm') document.body.append(drawDog(w, p));
} else show();
