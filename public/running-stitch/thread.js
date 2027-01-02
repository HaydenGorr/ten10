// Everything is drawn as cloth and thread: running stitches, satin fills, felt and buttons.
const THREAD = { r: '#d2323c', o: '#ee7d22', y: '#f3c52d', g: '#3f9a50', b: '#4db3dc', n: '#8a5636', k: '#3a3b44', w: '#fbf6e8', x: '#a9a496' };
const PLAYER = { Hayden: '#7c4fe0', Rachel: '#e8408f' };
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const shade = (hex, k) => { // k<0 darker, k>0 lighter
  const n = parseInt(hex.slice(1), 16), t = k < 0 ? 0 : 255, p = Math.abs(k);
  return 'rgb(' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (t - v) * p)).join(',') + ')';
};

function spline(pts, step = 6) { // closed smooth outline
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => pts[(i + k + n) % n]);
    const m = Math.max(2, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 0; j < m; j++) {
      const t = j / m, f = (k) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  return out;
}
const poly = (pts, close = true) => { const p = new Path2D(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); if (close) p.closePath(); return p; };
function resample(pts, gap, close) { // evenly spaced points with a direction
  const src = close ? [...pts, pts[0]] : pts, out = []; let left = 0;
  for (let i = 1; i < src.length; i++) {
    const [ax, ay] = src[i - 1], [bx, by] = src[i], d = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax);
    for (; left <= d; left += gap) out.push([ax + Math.cos(a) * left, ay + Math.sin(a) * left, a]);
    left -= d;
  }
  return out;
}

function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
function oneStitch(c, x, y, a, len, w, col) { // one raised stitch
  const dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2;
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(40,25,20,.3)'; c.lineWidth = w; line(c, x - dx + w * .2, y - dy + w * .35, x + dx + w * .2, y + dy + w * .35);
  c.strokeStyle = col; line(c, x - dx, y - dy, x + dx, y + dy);
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = w * .3; line(c, x - dx * .7 - w * .1, y - dy * .7 - w * .2, x + dx * .7 - w * .1, y + dy * .7 - w * .2);
}
const running = (c, pts, col, len = 10, gap = 7, w = 3, close = false) => resample(pts, len + gap, close).forEach(([x, y, a]) => oneStitch(c, x, y, a, len, w, col));
const border = (c, pts, col, wide = 10, w = 2.2) => resample(pts, w * .95, true).forEach(([x, y, a], i) => { // satin edging
  const h = wide / 2, nx = -Math.sin(a) * h, ny = Math.cos(a) * h; c.lineCap = 'round'; c.lineWidth = w; c.strokeStyle = shade(col, (i % 3 - 1) * .07 + rnd() * .08 - .04); line(c, x - nx, y - ny, x + nx, y + ny);
});
function satin(c, path, box, col, angle = 0, w = 2) { // fill a shape with parallel threads
  const [x, y, bw, bh] = box, r = Math.hypot(bw, bh) / 2 + w;
  c.save(); c.fillStyle = shade(col, -.12); c.fill(path); c.clip(path); c.translate(x + bw / 2, y + bh / 2); c.rotate(angle); c.lineWidth = w * .9; c.lineCap = 'butt';
  for (let t = -r; t < r; t += w) { c.strokeStyle = shade(col, rnd() * .26 - .1); line(c, -r, t, r, t); }
  c.restore();
}
function linen(c, w, h, base, strength = .07, pitch = 3) {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2; i++) for (let t = 0; t < (i ? w : h); t += pitch) {
    c.fillStyle = rnd() < .5 ? `rgba(255,255,255,${rnd() * strength * 1.6})` : `rgba(30,25,40,${rnd() * strength})`;
    i ? c.fillRect(t, 0, pitch * .7, h) : c.fillRect(0, t, w, pitch * .7);
  }
}
function felt(c, path, col, drop = 5) {
  c.save(); c.shadowColor = 'rgba(25,25,45,.45)'; c.shadowBlur = drop * 2.2 * (c.px || 1); c.shadowOffsetY = drop * (c.px || 1); c.fillStyle = col; c.fill(path); c.restore();
}
function fluff(c, path, [x, y, w, h], n) { // felt fibres
  c.save(); c.clip(path); c.lineWidth = .8;
  for (let i = 0; i < n; i++) { const a = rnd() * 6.3, px = x + rnd() * w, py = y + rnd() * h, l = 3 + rnd() * 6; c.strokeStyle = rnd() < .5 ? 'rgba(255,255,255,.4)' : 'rgba(110,80,50,.13)'; line(c, px, py, px + Math.cos(a) * l, py + Math.sin(a) * l); }
  c.restore();
}
function round(x, y, w, h, r) { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; }
function disc(x, y, rx, ry = rx, a = 0) { const p = new Path2D(); p.ellipse(x, y, rx, ry, a, 0, 7); return p; }

function button(c, x, y, r, col, thread) {
  felt(c, disc(x, y, r), col, r * .16);
  const g = c.createRadialGradient(x - r * .4, y - r * .5, 0, x, y, r); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.22)');
  c.fillStyle = g; c.fill(disc(x, y, r));
  c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = r * .09; c.stroke(disc(x, y, r * .68));
  const d = r * .24; c.fillStyle = 'rgba(0,0,0,.5)'; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c.fill(disc(x + i * d, y + j * d, r * .12));
  c.strokeStyle = thread; c.lineWidth = r * .17; c.lineCap = 'round'; line(c, x - d, y - d, x + d, y + d); line(c, x + d, y - d, x - d, y + d);
}

// One little shape per colour, so colours never have to be told apart by hue alone.
function motif(k, s) { // centred on 0,0 with radius about s
  const p = new Path2D();
  if (k === 'r') { p.moveTo(0, s * .95); p.bezierCurveTo(-s * 1.7, -s * .2, -s * .8, -s * 1.3, 0, -s * .4); p.bezierCurveTo(s * .8, -s * 1.3, s * 1.7, -s * .2, 0, s * .95); }
  else if (k === 'o') { p.moveTo(0, -s); p.lineTo(s * .8, 0); p.lineTo(0, s); p.lineTo(-s * .8, 0); }
  else if (k === 'y') for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * .5 : s * 1.08; p.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  else if (k === 'g') { p.moveTo(-s * .8, s * .8); p.quadraticCurveTo(-s * 1.1, -s * .8, s * .9, -s * .9); p.quadraticCurveTo(s * .9, s * .9, -s * .8, s * .8); }
  else if (k === 'b') { p.moveTo(0, -s * 1.1); p.bezierCurveTo(s * .3, -s * .4, s * .8, 0, s * .8, s * .35); p.arc(0, s * .3, s * .8, 0, Math.PI); p.bezierCurveTo(-s * .8, 0, -s * .3, -s * .4, 0, -s * 1.1); }
  else if (k === 'n') { p.addPath(round(-s * .8, -s * .28, s * 1.6, s * .56, 0)); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.addPath(disc(i * s * .78, j * s * .32, s * .38)); }
  else if (k === 'k') { p.moveTo(s * .45, -s); p.arc(0, 0, s, -1.1, 1.1, true); p.arc(s * .5, 0, s * .95, 1.95, -1.95, false); }
  else p.addPath(disc(0, 0, s * .82));
  p.closePath(); return p;
}

// A felt carriage lying along the track, seen from the side.
function carriage(c, x, y, a, len, col, front) {
  c.save(); c.translate(x, y); if (Math.cos(a) < 0) a += Math.PI; c.rotate(a);
  const w = len, h = 25;
  for (const i of [-1, 1]) button(c, i * w * .27, h * .46, 6, '#3b2d33', '#d9cdb8');
  const body = round(-w / 2, -h * .62, w, h, [9, 9, 4, 4]); felt(c, body, col, 2.5);
  c.fillStyle = shade(col, -.25); c.fill(round(-w / 2, h * .16, w, h * .2, 3));
  c.fillStyle = '#fff4d4'; for (const i of [-1, 0, 1]) c.fill(round(i * w * .28 - w * .09, -h * .4, w * .18, h * .36, 2.5));
  c.strokeStyle = shade(col, .55); c.lineWidth = 1.5; c.setLineDash([4, 3]); c.stroke(round(-w / 2 + 2.5, -h * .62 + 2.5, w - 5, h - 5, [7, 7, 3, 3])); c.restore();
}
function space(c, x, y, a, len, k) {
  c.save(); c.translate(x, y); c.rotate(a); const h = 21, w = len, col = THREAD[k];
  felt(c, round(-w / 2, -h / 2, w, h, 4), col, 1.5);
  c.strokeStyle = k === 'w' || k === 'y' || k === 'x' ? 'rgba(75,55,40,.75)' : 'rgba(255,255,255,.85)'; c.lineWidth = 1.7; c.setLineDash([5, 3.4]); c.stroke(round(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 2)); c.setLineDash([]);
  if (k !== 'x') { c.rotate(-a); c.fillStyle = k === 'w' || k === 'y' ? 'rgba(75,55,40,.8)' : 'rgba(255,255,255,.92)'; c.fill(motif(k, 4.6)); }
  c.restore();
}
function tape(c, x, y, text, size = 21) { // woven name tape
  c.font = `700 ${size}px "Averia Serif Libre", serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(text).width + 18, h = size * 1.34; felt(c, round(x - w / 2, y - h / 2, w, h, 2), '#fffdf4', 2);
  c.strokeStyle = 'rgba(200,40,55,.55)'; c.lineWidth = 1.2; c.setLineDash([3, 2]); line(c, x - w / 2 + 4, y - h / 2 + 2.6, x + w / 2 - 4, y - h / 2 + 2.6); line(c, x - w / 2 + 4, y + h / 2 - 2.6, x + w / 2 - 4, y + h / 2 - 2.6); c.setLineDash([]);
  c.fillStyle = '#a81f33'; c.fillText(text, x, y + size * .06);
}
function dogFace(c, x, y, s, hat) { // the dancing dog, in felt
  for (const i of [-1, 1]) felt(c, disc(x + i * s * .92, y + s * .1, s * .3, s * .6, i * -.35), '#3a3036', 1.5);
  felt(c, disc(x, y, s, s * .88), '#fffdf6', 1.5); c.fillStyle = '#2d2429';
  for (const i of [-1, 1]) c.fill(disc(x + i * s * .36, y + s * .02, s * .1, s * .13)); c.fill(disc(x, y + s * .26, s * .16, s * .11));
  c.strokeStyle = '#2d2429'; c.lineWidth = s * .07; c.lineCap = 'round'; c.beginPath(); c.arc(x - s * .13, y + s * .42, s * .13, .1, 2.9); c.stroke(); c.beginPath(); c.arc(x + s * .13, y + s * .42, s * .13, .2, 3); c.stroke();
  c.fillStyle = 'rgba(240,120,130,.45)'; for (const i of [-1, 1]) c.fill(disc(x + i * s * .62, y + s * .3, s * .16, s * .11));
  if (hat) { satin(c, round(x - s * .62, y - s * 1.28, s * 1.24, s * .56, [s * .3, s * .3, 0, 0]), [x - s * .7, y - s * 1.3, s * 1.4, s * .6], '#2f4f9e', 0, 1.6); c.fillStyle = '#1e2f63'; c.fill(round(x - s * .74, y - s * .78, s * 1.48, s * .17, s * .08)); c.fillStyle = '#f3c52d'; c.fill(disc(x, y - s * .98, s * .12)); }
}

// ---- cards, 140 x 196 ----
function card(k) {
  const px = 2, W = 140, H = 196, cv = document.createElement('canvas'); cv.width = W * px; cv.height = H * px; const c = cv.getContext('2d'); c.scale(px, px); c.px = px;
  seed = 99 + k.charCodeAt(0);
  const back = k === 'back', wild = k === '*', col = back ? '#a81f33' : wild ? '#fdf3dc' : THREAD[k], edge = [];
  for (let x = 4; x < W - 4; x += 6) edge.push([x, 2], [x + 3, 5]); for (let y = 4; y < H - 4; y += 6) edge.push([W - 2, y], [W - 5, y + 3]);
  for (let x = W - 4; x > 4; x -= 6) edge.push([x, H - 2], [x - 3, H - 5]); for (let y = H - 4; y > 4; y -= 6) edge.push([2, y], [5, y - 3]);
  const p = poly(edge); c.save(); c.clip(p); linen(c, W, H, col, .1, 2);
  const light = k === 'w' || wild, pale = light ? 'rgba(120,90,60,.13)' : 'rgba(255,255,255,.2)'; c.fillStyle = c.strokeStyle = pale; // each cloth has its own print
  if (k === 'r' || back) for (let i = 0; i < W; i += 20) { c.fillRect(i, 0, 10, H); } if (k === 'r' || back) for (let i = 0; i < H; i += 20) c.fillRect(0, i, W, 10);
  if (k === 'o' || k === 'k') { c.lineWidth = k === 'k' ? 1.4 : 6; for (let i = -H; i < W; i += k === 'k' ? 12 : 18) line(c, i, 0, i + H, H); }
  if (k === 'y' || k === 'w') for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) c.fill(disc(j * 20 + (i % 2) * 10, i * 18, 4));
  if (k === 'b') for (let i = 0; i < W; i += 14) c.fillRect(i, 0, 6, H);
  if (k === 'g' || k === 'n') { c.lineWidth = k === 'g' ? 4 : 2; for (let i = -H; i < W + H; i += 24) { line(c, i, 0, i + H, H); line(c, i, 0, i - H, H); } }
  c.restore();
  running(c, [[10, 10], [W - 10, 10], [W - 10, H - 10], [10, H - 10]], light || k === 'y' ? '#8a5636' : '#fff8e6', 7, 5, 2, true);
  if (back) { dogFace(c, 70, 100, 34, true); return cv; }
  const cargo = light || k === 'y' ? '#8a5636' : '#fff3d0';
  if (wild) {
    const bow = ['r', 'o', 'y', 'g', 'b']; bow.forEach((q, i) => { const r = 54 - i * 7, pts = []; for (let a = Math.PI; a <= 6.29; a += .08) pts.push([70 + Math.cos(a) * r, 82 + Math.sin(a) * r]); c.lineWidth = 7; c.strokeStyle = THREAD[q]; c.stroke(poly(pts, false)); running(c, pts, shade(THREAD[q], .25), 5, 2, 2.4); });
    satin(c, round(22, 104, 64, 38, 8), [22, 104, 64, 38], '#2f4f9e', 0, 2); satin(c, round(78, 74, 42, 68, 6), [78, 74, 42, 68], '#3c62bd', 1.57, 2);
    satin(c, round(32, 82, 15, 26, 3), [32, 82, 15, 26], '#3a3b44', 0, 2); satin(c, round(28, 77, 23, 8, 3), [28, 77, 23, 8], '#d2323c', 0, 2);
    satin(c, round(73, 66, 52, 11, 5), [73, 66, 52, 11], '#d2323c', 0, 2); dogFace(c, 99, 100, 14); c.fillStyle = '#f3c52d'; c.fill(round(20, 136, 102, 7, 3));
    button(c, 38, 152, 13, '#d2323c', '#fff'); button(c, 69, 152, 13, '#d2323c', '#fff'); button(c, 103, 148, 18, '#d2323c', '#fff'); return cv;
  }
  const heap = [[46, 93, 15], [94, 93, 15], [70, 90, 18], [58, 64, 15], [84, 63, 15], [70, 38, 14]]; // cargo piled on the wagon
  for (const [x, y, s] of heap) { c.save(); c.translate(x, y); c.rotate((rnd() - .5) * .5); const m = motif(k, s); felt(c, m, cargo, 2); satin(c, m, [-s * 1.2, -s * 1.2, s * 2.4, s * 2.4], cargo, .5, 1.8); c.strokeStyle = light || k === 'y' ? '#5d3722' : shade(col.startsWith('#') ? col : '#888888', -.45); c.lineWidth = 1.8; c.stroke(m); c.restore(); }
  const wagon = new Path2D('M20 104 L120 104 L113 142 L27 142 Z'); felt(c, wagon, '#5d4037', 3); const wood = k === 'n' ? '#d9a566' : light ? '#4db3dc' : '#fbf0d6';
  satin(c, wagon, [20, 104, 100, 38], wood, 0, 2.2); c.strokeStyle = 'rgba(60,35,30,.55)'; c.lineWidth = 2; for (const x of [45, 70, 95]) line(c, x, 106, x, 141); c.strokeStyle = '#4a2f2a'; c.lineWidth = 2.5; c.stroke(wagon);
  button(c, 44, 153, 15, '#4a2f2a', '#f3c52d'); button(c, 96, 153, 15, '#4a2f2a', '#f3c52d'); return cv;
}
