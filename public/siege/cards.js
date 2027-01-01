// Card faces, drawn on canvas so the same art is used in the 3D scene and in the hand.
// Sixty cards: five packs, strengths 0 to 11.
export const PACKS = {
  ember: { a: '#f2584b', b: '#a81f38', mark: 'flame' },
  honey: { a: '#f7b733', b: '#c26a08', mark: 'bone' },
  moss: { a: '#4fb86a', b: '#16693f', mark: 'leaf' },
  tide: { a: '#3fa9e8', b: '#1a4fa3', mark: 'drop' },
  plum: { a: '#b57bf0', b: '#6330a8', mark: 'moon' },
};
const W = 300, H = 420;
const INK = '#1d1735';

function mark(x, kind, cx, cy, s) {
  x.save(); x.translate(cx, cy); x.scale(s, s); x.beginPath();
  if (kind === 'flame') { x.moveTo(0, -1); x.bezierCurveTo(1.1, -.1, .9, 1, 0, 1); x.bezierCurveTo(-.9, 1, -1, .2, -.45, -.3); x.quadraticCurveTo(-.2, 0, -.1, .05); x.quadraticCurveTo(.1, -.4, 0, -1); }
  if (kind === 'leaf') { x.moveTo(0, -1); x.bezierCurveTo(1, -.4, .9, .7, 0, 1); x.bezierCurveTo(-.9, .7, -1, -.4, 0, -1); }
  if (kind === 'drop') { x.moveTo(0, -1); x.bezierCurveTo(.3, -.4, .8, 0, .72, .42); x.arc(0, .36, .7, 0.05, Math.PI - .05); x.bezierCurveTo(-.8, 0, -.3, -.4, 0, -1); }
  if (kind === 'moon') { x.arc(0, 0, .95, .6, Math.PI * 2 - .9); x.bezierCurveTo(-.25, -.5, -.2, .5, .78, .54); }
  if (kind === 'bone') { x.rotate(-.7); for (const [a, b] of [[-.65, -.28], [-.65, .28], [.65, -.28], [.65, .28]]) { x.moveTo(a + .34, b); x.arc(a, b, .34, 0, 7); } x.rect(-.65, -.25, 1.3, .5); }
  x.fill(); x.restore();
}

// each strength is its own character: bigger, better armed dogs as the number climbs
function dog(x, n, pack) {
  const line = (w = 7) => { x.lineWidth = w; x.strokeStyle = INK; x.lineJoin = x.lineCap = 'round'; x.stroke(); };
  x.save();
  if (n === 0) { // the flea, the one thing an 11 is afraid of
    x.translate(150, 290);
    x.beginPath(); for (const s of [-1, 1]) { x.moveTo(s * 20, 20); x.quadraticCurveTo(s * 75, -10, s * 62, 62); x.moveTo(s * 8, -48); x.quadraticCurveTo(s * 18, -84, s * 42, -80); } line(7);
    x.beginPath(); x.ellipse(0, 0, 44, 54, 0, 0, 7); x.fillStyle = '#6b3f2a'; x.fill(); line();
    x.beginPath(); x.arc(-16, -14, 13, 0, 7); x.arc(16, -14, 13, 0, 7); x.fillStyle = '#fff'; x.fill(); line(4);
    x.beginPath(); x.arc(-13, -12, 5, 0, 7); x.arc(13, -12, 5, 0, 7); x.fillStyle = INK; x.fill();
    x.beginPath(); x.arc(0, 10, 13, .3, 2.8); line(5);
    x.restore(); return;
  }
  const big = .78 + n * .032;
  x.translate(150, 312); x.scale(big, big);
  const coats = ['#fff', '#f3d9b1', '#fff', '#d99a5b', '#c9ccd8', '#fff'];
  const patch = ['#2a2440', '#8a5228', '#b8763c', '#6b3a1c', '#5b5f78', '#2a2440'];
  const coat = coats[n % 6], dark = patch[n % 6];
  // shoulders and tunic
  x.beginPath(); x.moveTo(-108, 160); x.quadraticCurveTo(-98, 62, 0, 60); x.quadraticCurveTo(98, 62, 108, 160); x.closePath(); x.fillStyle = PACKS[pack].b; x.fill(); line();
  if (n >= 6) { x.beginPath(); x.ellipse(-78, 92, 36, 27, -.5, 0, 7); x.ellipse(78, 92, 36, 27, .5, 0, 7); x.fillStyle = '#b9bdd0'; x.fill(); line(6); }
  // ears: floppy, pointed or folded
  const ear = n % 3;
  for (const s of [-1, 1]) {
    x.beginPath();
    if (ear === 0) { x.moveTo(s * 42, -58); x.bezierCurveTo(s * 112, -74, s * 120, 20, s * 86, 42); x.bezierCurveTo(s * 62, 34, s * 66, -10, s * 58, -20); }
    if (ear === 1) { x.moveTo(s * 20, -62); x.lineTo(s * 70, -126); x.lineTo(s * 80, -26); x.closePath(); }
    if (ear === 2) { x.moveTo(s * 26, -66); x.lineTo(s * 88, -92); x.quadraticCurveTo(s * 116, -44, s * 88, -22); x.closePath(); }
    x.fillStyle = dark; x.fill(); line();
  }
  x.beginPath(); x.ellipse(0, 0, 80, 72, 0, 0, 7); x.fillStyle = coat; x.fill(); line();
  if (n % 2) { x.save(); x.beginPath(); x.ellipse(0, 0, 76, 68, 0, 0, 7); x.clip(); x.beginPath(); x.ellipse(38, -16, 36, 42, .2, 0, 7); x.fillStyle = dark; x.globalAlpha = .9; x.fill(); x.restore(); }
  // face
  for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 32, -4, 11, 0, 7); x.fillStyle = INK; x.fill(); x.beginPath(); x.arc(s * 32 + 4, -8, 4, 0, 7); x.fillStyle = '#fff'; x.fill(); }
  x.beginPath(); x.ellipse(0, 32, 34, 25, 0, 0, 7); x.fillStyle = '#fff8ec'; x.fill();
  x.beginPath(); x.ellipse(0, 18, 14, 10, 0, 0, 7); x.fillStyle = INK; x.fill();
  x.beginPath(); x.moveTo(-18, 36); x.quadraticCurveTo(-8, 48, 0, 34); x.quadraticCurveTo(8, 48, 18, 36); line(5);
  if (n >= 8) { x.beginPath(); for (const s of [-1, 1]) { x.moveTo(s * 18, -28); x.lineTo(s * 46, -22 - (n - 7) * 3); } line(7); }
  // headgear
  x.fillStyle = '#c4c8da';
  if (n === 2 || n === 3) { x.beginPath(); x.moveTo(-56, -50); x.quadraticCurveTo(0, -84, 56, -50); x.lineTo(56, -38); x.quadraticCurveTo(0, -68, -56, -38); x.closePath(); x.fillStyle = PACKS[pack].a; x.fill(); line(6); }
  if (n >= 4 && n <= 7) { x.beginPath(); x.moveTo(-66, -38); x.bezierCurveTo(-62, -122, 62, -122, 66, -38); x.quadraticCurveTo(0, -58, -66, -38); x.fill(); line(); if (n > 5) { x.beginPath(); x.moveTo(0, -102); x.quadraticCurveTo(20, -140, 64, -124); x.quadraticCurveTo(40, -112, 8, -96); x.fillStyle = PACKS[pack].a; x.fill(); line(6); } }
  if (n >= 8 && n <= 10) { x.beginPath(); x.moveTo(-70, -32); x.bezierCurveTo(-66, -126, 66, -126, 70, -32); x.quadraticCurveTo(0, -54, -70, -32); x.fill(); line(); for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 50, -82); x.quadraticCurveTo(s * 104, -84, s * 92, -132); x.quadraticCurveTo(s * 72, -102, s * 36, -96); x.closePath(); x.fillStyle = '#fff3d6'; x.fill(); line(6); } }
  if (n === 11) { x.beginPath(); x.moveTo(-60, -46); x.lineTo(-68, -116); x.lineTo(-32, -84); x.lineTo(0, -130); x.lineTo(32, -84); x.lineTo(68, -116); x.lineTo(60, -46); x.quadraticCurveTo(0, -68, -60, -46); x.fillStyle = '#ffd34d'; x.fill(); line(); }
  x.restore();
}

const made = new Map();
export function cardCanvas(pack, n) {
  const key = pack + n;
  if (made.has(key)) return made.get(key);
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const x = c.getContext('2d'), p = PACKS[pack];
  x.fillStyle = '#fff6e3'; x.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, p.a); g.addColorStop(1, p.b);
  x.fillStyle = g; x.beginPath(); x.roundRect(11, 11, W - 22, H - 22, 20); x.fill(); x.save(); x.clip();
  x.fillStyle = 'rgba(255,255,255,.17)'; x.beginPath(); x.arc(150, 300, 142, 0, 7); x.fill();
  dog(x, n, pack); x.restore();
  // the top third is what shows when cards overlap, so it carries everything you need
  x.font = '800 122px Outfit, system-ui, sans-serif'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round';
  x.lineWidth = 14; x.strokeStyle = INK; x.strokeText(n, 26, 116); x.fillStyle = '#fff'; x.fillText(n, 26, 116);
  x.fillStyle = '#fff6e3'; x.beginPath(); x.arc(242, 64, 36, 0, 7); x.fill();
  x.fillStyle = p.b; mark(x, p.mark, 242, 64, 24);
  made.set(key, c);
  return c;
}
export function backCanvas() {
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const x = c.getContext('2d');
  x.fillStyle = '#fff6e3'; x.fillRect(0, 0, W, H); x.fillStyle = '#372d72'; x.beginPath(); x.roundRect(11, 11, W - 22, H - 22, 20); x.fill();
  x.fillStyle = '#ffd27a'; mark(x, 'bone', 150, 210, 88);
  return c;
}
