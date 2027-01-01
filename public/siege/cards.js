// Card faces, drawn on canvas so the same art is used in the 3D scene and in the hand.
// Sixty cards: five packs, strengths 0 to 11.
export const PACKS = {
  ember: { a: '#d4503a', b: '#7c2424', mark: 'flame' },
  honey: { a: '#e2a63a', b: '#94581a', mark: 'bone' },
  moss: { a: '#7d9a46', b: '#3c5a2c', mark: 'leaf' },
  tide: { a: '#3f9bab', b: '#1d5668', mark: 'drop' },
  plum: { a: '#a06aa8', b: '#57306a', mark: 'moon' },
};
const W = 300, H = 420;
const INK = '#42261c';

function mark(x, kind, cx, cy, s) {
  x.save(); x.translate(cx, cy); x.scale(s, s); x.beginPath();
  if (kind === 'flame') { x.moveTo(0, -1); x.bezierCurveTo(1.1, -.1, .9, 1, 0, 1); x.bezierCurveTo(-.9, 1, -1, .2, -.45, -.3); x.quadraticCurveTo(-.2, 0, -.1, .05); x.quadraticCurveTo(.1, -.4, 0, -1); }
  if (kind === 'leaf') { x.moveTo(0, -1); x.bezierCurveTo(1, -.4, .9, .7, 0, 1); x.bezierCurveTo(-.9, .7, -1, -.4, 0, -1); }
  if (kind === 'drop') { x.moveTo(0, -1); x.bezierCurveTo(.3, -.4, .8, 0, .72, .42); x.arc(0, .36, .7, 0.05, Math.PI - .05); x.bezierCurveTo(-.8, 0, -.3, -.4, 0, -1); }
  if (kind === 'moon') { x.arc(0, 0, .95, .6, Math.PI * 2 - .9); x.bezierCurveTo(-.25, -.5, -.2, .5, .78, .54); }
  if (kind === 'bone') { x.rotate(-.7); for (const [a, b] of [[-.65, -.28], [-.65, .28], [.65, -.28], [.65, .28]]) { x.moveTo(a + .34, b); x.arc(a, b, .34, 0, 7); } x.rect(-.65, -.25, 1.3, .5); }
  x.fill(); x.restore();
}

// a painted shape: flat colour, then light from the top left, shade below, loose brush hairs, soft brown line
let hairSeed = 3;
const hair = () => ((hairSeed = (hairSeed * 16807) % 2147483647) / 2147483647);
function blob(x, draw, colour, { fur = 0, w = 5, light = .5, dark = .5 } = {}) {
  const p = new Path2D(); draw(p);
  x.fillStyle = colour; x.fill(p); x.save(); x.clip(p);
  let g = x.createRadialGradient(-45, -60, 5, -30, -40, 190); g.addColorStop(0, `rgba(255,250,225,${light})`); g.addColorStop(.5, 'rgba(255,250,225,0)'); x.fillStyle = g; x.fillRect(-200, -200, 400, 400);
  g = x.createLinearGradient(-60, -60, 70, 130); g.addColorStop(.35, 'rgba(75,35,45,0)'); g.addColorStop(1, `rgba(75,35,45,${dark})`); x.fillStyle = g; x.fillRect(-200, -200, 400, 400);
  for (let k = 0; k < fur; k++) { const a = hair() * 6.283, r = 15 + hair() * 115, X = Math.cos(a) * r, Y = Math.sin(a) * r; x.strokeStyle = k % 2 ? 'rgba(255,248,220,.4)' : 'rgba(85,45,30,.24)'; x.lineWidth = 1 + hair() * 2.6; x.lineCap = 'round'; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + Math.cos(a) * 9, Y + 5, X + Math.cos(a) * 15, Y + Math.sin(a) * 14 + 8); x.stroke(); }
  x.restore(); x.lineWidth = w; x.strokeStyle = INK; x.lineJoin = x.lineCap = 'round'; x.stroke(p);
}
const oval = (X, Y, a, b, r = 0) => (p) => p.ellipse(X, Y, a, b, r, 0, 7);

function tartan(x, pack, w, h, size) {
  const { a, b } = PACKS[pack]; x.fillStyle = a; x.fillRect(0, 0, w, h);
  for (const [n, m, up] of [[w, h, 0], [h, w, 1]]) for (let k = -size; k < n; k += size) {
    const bar = (o, t, c, q) => { x.globalAlpha = q; x.fillStyle = c; up ? x.fillRect(0, k + o, m, t) : x.fillRect(k + o, 0, t, m); };
    bar(size * .1, size * .34, b, .5); bar(size * .66, size * .05, '#fff0c0', .5); bar(size * .78, size * .025, '#fff0c0', .4);
  }
  x.globalAlpha = 1;
}

// each strength is its own character: bigger, better armed highland dogs as the number climbs
function dog(x, n, pack) {
  const P = PACKS[pack];
  const line = (w = 5) => { x.lineWidth = w; x.strokeStyle = INK; x.lineJoin = x.lineCap = 'round'; x.stroke(); };
  x.save();
  if (n === 0) { // the flea, the one thing an 11 is afraid of
    x.translate(150, 286);
    x.beginPath(); for (const s of [-1, 1]) { x.moveTo(s * 20, 20); x.quadraticCurveTo(s * 80, -14, s * 66, 66); x.moveTo(s * 30, 34); x.quadraticCurveTo(s * 50, 40, s * 40, 76); x.moveTo(s * 8, -48); x.quadraticCurveTo(s * 18, -88, s * 46, -82); } line(7);
    blob(x, oval(0, 4, 48, 60), '#a0582f', { fur: 40 }); x.beginPath(); for (const y of [22, 40]) { x.moveTo(-42, y); x.quadraticCurveTo(0, y + 14, 42, y); } line(3);
    blob(x, oval(-17, -16, 17, 18), '#fffbe9', { w: 4, dark: .2 }); blob(x, oval(18, -18, 15, 16), '#fffbe9', { w: 4, dark: .2 });
    x.fillStyle = INK; x.beginPath(); x.arc(-13, -13, 6, 0, 7); x.arc(15, -15, 6, 0, 7); x.fill(); x.beginPath(); x.arc(0, 8, 13, .3, 2.8); line(4);
    x.restore(); return;
  }
  const big = .8 + n * .032; x.translate(150, 312); x.scale(big, big); x.rotate((n % 2 ? 1 : -1) * .05);
  const coat = ['#f6ead2', '#e8b873', '#f2e6d2', '#c9783d', '#b9b3ae', '#f6ead2'][n % 6], dark = ['#4a3434', '#9a5426', '#b8703a', '#7a3d1e', '#6a6068', '#4a3434'][n % 6];
  // a spear or a claymore over the shoulder
  if (n >= 5) { x.save(); x.translate(88, 20); x.rotate(.2); blob(x, (p) => p.rect(-6, -60, 12, 220), '#8a5a34', { w: 4 }); blob(x, (p) => { p.moveTo(-17, -56); p.lineTo(-4, -135); p.lineTo(17, -56); p.closePath(); }, '#cfd0cf', { w: 4 }); blob(x, (p) => p.rect(-20, -60, 40, 13), '#c9923f', { w: 4 }); x.restore(); }
  blob(x, (p) => { p.moveTo(-112, 165); p.quadraticCurveTo(-100, 58, 0, 56); p.quadraticCurveTo(100, 58, 112, 165); p.closePath(); }, P.b, { dark: .6 });
  blob(x, (p) => { p.moveTo(-72, 72); p.quadraticCurveTo(0, 52, 100, 118); p.lineTo(104, 165); p.quadraticCurveTo(0, 96, -94, 104); p.closePath(); }, P.a, { light: .3 }); // plaid
  const ear = n % 3;
  for (const s of [-1, 1]) blob(x, (p) => {
    if (ear === 0) { p.moveTo(s * 40, -60); p.bezierCurveTo(s * 116, -80, s * 128, 20, s * 92, 52); p.bezierCurveTo(s * 62, 40, s * 66, -6, s * 54, -18); }
    if (ear === 1) { p.moveTo(s * 16, -58); p.quadraticCurveTo(s * 50, -96, s * 82, -132); p.quadraticCurveTo(s * 96, -70, s * 80, -18); p.closePath(); }
    if (ear === 2) { p.moveTo(s * 22, -62); p.quadraticCurveTo(s * 70, -112, s * 108, -76); p.quadraticCurveTo(s * 116, -40, s * 84, -18); p.closePath(); }
  }, dark, { fur: 60 });
  // shaggy head: a wobbling outline rather than a clean circle
  blob(x, (p) => { for (let k = 0; k <= 44; k++) { const a = k / 44 * 6.2832, r = 1 + (k % 2 ? .05 : -.02) * (Math.sin(a) > -.4 ? 1 : .3); p[k ? 'lineTo' : 'moveTo'](Math.cos(a) * 82 * r, Math.sin(a) * 73 * r + 2); } p.closePath(); }, coat, { fur: 150 });
  if (n % 2) blob(x, oval(36, -14, 31, 36, .2), dark, { w: .1, fur: 24, light: .2 });
  blob(x, oval(0, 34, 42, 29), '#fbeed3', { fur: 24, w: 2, dark: .3 });
  // mismatched goggling eyes
  blob(x, oval(-31, -12, 19, 21), '#fffdf0', { w: 4, dark: .2 }); blob(x, oval(31, -12, 16, 18), '#fffdf0', { w: 4, dark: .2 });
  const look = n % 4 < 2 ? 5 : -5; x.fillStyle = INK; x.beginPath(); x.arc(-31 + look, -8, 8, 0, 7); x.arc(31 + look, -9, 7, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(-34 + look, -12, 3, 0, 7); x.arc(28 + look, -12, 2.6, 0, 7); x.fill();
  if (n >= 7) { x.beginPath(); for (const s of [-1, 1]) { x.moveTo(s * 12, -26); x.lineTo(s * 50, -40); } line(9); }
  blob(x, oval(0, 18, 17, 12), '#3a2528', { w: 2, light: .7 });
  x.beginPath(); x.moveTo(-26, 40); x.quadraticCurveTo(-10, 54, 0, 36); x.quadraticCurveTo(10, 54, 26, 40); line(4);
  if (n >= 8) for (const s of [-1, 1]) blob(x, (p) => { p.moveTo(s * 11, 46); p.lineTo(s * 16, 62); p.lineTo(s * 22, 44); p.closePath(); }, '#fffbe9', { w: 3, dark: .1 });
  // headgear
  if (n === 2 || n === 3) blob(x, (p) => { p.moveTo(-70, -42); p.quadraticCurveTo(0, -86, 70, -42); p.lineTo(64, -26); p.quadraticCurveTo(0, -62, -64, -26); p.closePath(); }, P.b, { w: 4 });
  if (n === 4 || n === 5) { blob(x, (p) => { p.moveTo(-64, -42); p.bezierCurveTo(-110, -80, -40, -122, 20, -112); p.bezierCurveTo(92, -106, 104, -66, 62, -42); p.quadraticCurveTo(0, -66, -64, -42); }, P.b); blob(x, oval(2, -50, 62, 10, 0), P.a, { w: 4 }); }
  if (n === 6 || n === 7) { blob(x, (p) => { p.moveTo(-70, -36); p.bezierCurveTo(-64, -124, 64, -124, 70, -36); p.quadraticCurveTo(0, -58, -70, -36); }, '#a9a7a8', { light: .8 }); blob(x, (p) => { p.moveTo(-8, -112); p.lineTo(8, -112); p.lineTo(11, -38); p.lineTo(-11, -38); p.closePath(); }, '#c9923f', { w: 4 }); }
  if (n >= 8 && n <= 10) { for (const s of [-1, 1]) blob(x, (p) => { p.moveTo(s * 52, -66); p.quadraticCurveTo(s * 122, -70, s * 112, -142); p.quadraticCurveTo(s * 86, -104, s * 34, -98); p.closePath(); }, '#f0dfb6', { w: 4 }); blob(x, (p) => { p.moveTo(-72, -32); p.bezierCurveTo(-66, -122, 66, -122, 72, -32); p.quadraticCurveTo(0, -56, -72, -32); }, '#9b9697', { light: .8 }); blob(x, (p) => { p.moveTo(-72, -48); p.quadraticCurveTo(0, -74, 72, -48); p.lineTo(72, -32); p.quadraticCurveTo(0, -56, -72, -32); p.closePath(); }, '#8a5a34', { w: 4 }); }
  if (n === 11) { blob(x, (p) => { p.moveTo(-64, -42); p.lineTo(-76, -118); p.lineTo(-36, -84); p.lineTo(0, -136); p.lineTo(36, -84); p.lineTo(76, -118); p.lineTo(64, -42); p.quadraticCurveTo(0, -66, -64, -42); }, '#eeb335', { light: .8 }); for (const s of [-1, 0, 1]) blob(x, oval(s * 34, -66 - (s ? 0 : 5), 8, 9), P.a, { w: 3 }); }
  x.restore();
}

const made = new Map();
export function cardCanvas(pack, n) {
  const key = pack + n;
  if (made.has(key)) return made.get(key);
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const x = c.getContext('2d'), p = PACKS[pack];
  hairSeed = 3 + n * 97 + pack.length * 13 + pack.charCodeAt(0);
  x.fillStyle = '#f8ecd0'; x.fillRect(0, 0, W, H);
  x.save(); x.beginPath(); x.moveTo(13, 16); x.lineTo(150, 12); x.lineTo(288, 15); x.lineTo(287, 404); x.lineTo(140, 408); x.lineTo(14, 405); x.closePath(); x.clip();
  tartan(x, pack, W, H, 74);
  // a pale painted glow behind the dog, grass at its feet
  let g = x.createRadialGradient(150, 275, 20, 150, 275, 185); g.addColorStop(0, 'rgba(255,248,222,.97)'); g.addColorStop(.62, 'rgba(255,246,216,.82)'); g.addColorStop(1, 'rgba(255,246,216,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  dog(x, n, pack);
  for (let k = 0; k < 90; k++) { const X = hair() * W, h = 14 + hair() * 34; x.strokeStyle = ['#7d9540', '#9fae54', '#5c7838'][k % 3]; x.lineWidth = 3 + hair() * 4; x.lineCap = 'round'; x.beginPath(); x.moveTo(X, 414); x.quadraticCurveTo(X, 405 - h * .6, X + (hair() - .5) * 26, 408 - h); x.stroke(); }
  // the top third is what shows when cards overlap, so it carries everything you need
  g = x.createLinearGradient(0, 0, 0, 150); g.addColorStop(0, p.b); g.addColorStop(.62, p.b + 'cc'); g.addColorStop(1, p.b + '00'); x.globalAlpha = .62; x.fillStyle = g; x.fillRect(0, 0, W, 150); x.globalAlpha = 1; x.restore();
  x.font = '400 124px Skranji, Georgia, serif'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round';
  x.lineWidth = 17; x.strokeStyle = INK; x.strokeText(n, 28, 117); g = x.createLinearGradient(0, 25, 0, 120); g.addColorStop(0, '#fffdf2'); g.addColorStop(1, '#f6d99a'); x.fillStyle = g; x.fillText(n, 28, 117);
  x.beginPath(); x.arc(240, 66, 37, 0, 7); x.fillStyle = '#f8ecd0'; x.fill(); x.lineWidth = 6; x.strokeStyle = INK; x.stroke();
  x.fillStyle = p.b; mark(x, p.mark, 240, 66, 22);
  made.set(key, c);
  return c;
}
export function backCanvas() {
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const x = c.getContext('2d');
  x.fillStyle = '#f8ecd0'; x.fillRect(0, 0, W, H); x.save(); x.beginPath(); x.roundRect(14, 14, W - 28, H - 28, 10); x.clip(); tartan(x, 'tide', W, H, 74); x.restore();
  x.beginPath(); x.arc(150, 210, 92, 0, 7); x.fillStyle = '#f8ecd0'; x.fill(); x.lineWidth = 8; x.strokeStyle = INK; x.stroke(); x.fillStyle = '#1d5668'; mark(x, 'bone', 150, 210, 54);
  return c;
}
