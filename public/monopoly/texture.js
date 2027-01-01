// Draws the flat board (tiles, corners, the park) onto a canvas used as the board's texture.
import { SPACES, GROUPS } from '/monopoly/board.js';
import { icon, ICON_AT, INK, dogReady } from '/monopoly/icons.js';

export const S = 2048;            // canvas size
export const C = 270;             // corner size
export const W = (S - 2 * C) / 9; // ordinary tile width
export const BOARD = 10;          // board size in world units
const FONT = "'Bricolage Grotesque', system-ui, sans-serif";

export function tileCentre(i) {
  const side = Math.floor(i / 10), k = i % 10;
  if (k === 0) return [[S - C / 2, S - C / 2], [C / 2, S - C / 2], [C / 2, C / 2], [S - C / 2, C / 2]][side];
  const t = C + (k - 0.5) * W;
  return [[S - t, S - C / 2], [C / 2, S - t], [t, C / 2], [S - C / 2, t]][side];
}

// The biggest size at which the text fits: no line wider than maxW, no more than maxLines.
function block(ctx, text, y, maxW, size, maxLines = 3) {
  const words = text.split(' ');
  for (;; size--) {
    ctx.font = `800 ${size}px ${FONT}`;
    const lines = [];
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    lines.push(line);
    if (size > 12 && (lines.length > maxLines || lines.some((l) => ctx.measureText(l).width > maxW))) continue;
    lines.forEach((l, n) => ctx.fillText(l, 0, y + (n + 0.5) * size * 0.95));
    return;
  }
}
// what fits on a tile; the full name is on the card
const shortName = (sp) => sp.name.replace(' (Church in the Dark)', '').replace(/ station$/i, '');

function inTile(ctx, i, paint) {
  const [x, y] = tileCentre(i);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.floor(i / 10) * Math.PI / 2);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  paint();
  ctx.restore();
}

function drawTile(ctx, i, dogImg) {
  const sp = SPACES[i], top = -C / 2;
  const prop = sp.kind === 'property';
  ctx.strokeStyle = '#dccdb0'; ctx.lineWidth = 4;
  ctx.strokeRect(-W / 2, top, W, C);
  if (prop) {
    ctx.fillStyle = GROUPS[sp.group].colour;
    ctx.beginPath(); ctx.roundRect(-W / 2 + 8, top + 8, W - 16, 58, 12); ctx.fill();
  } else {
    const a = sp.kind === 'station' ? '#3c66c9' : sp.kind === 'chest' ? '#a66b4a' : '#ff9d4d';
    icon(ctx, ICON_AT[i], 0, top + 66, 92, { a, b: '#ffd24a', c: '#ffffff', k: INK, line: INK, lw: 4, dogImg });
  }
  ctx.fillStyle = INK;
  block(ctx, shortName(sp), prop ? top + 80 : top + 120, W - 18, prop ? 36 : 31, prop ? 3 : 2);
  const price = sp.price ? '£' + sp.price : sp.kind === 'tax' ? 'Pay £' + sp.amount : '';
  if (price) { ctx.fillStyle = '#75654a'; ctx.font = `800 31px ${FONT}`; ctx.fillText(price, 0, C / 2 - 54); }
}

const CORNERS = {
  0: { bg: '#ea4f47', text: 'GO' },
  10: { bg: '#b9a3e6', text: 'In bed' },
  20: { bg: '#566173', text: 'Free parking' },
  30: { bg: '#3c4a86', text: 'Go to bed' },
};
function drawCorner(ctx, i) {
  const c = CORNERS[i];
  ctx.fillStyle = c.bg; ctx.fillRect(-C / 2 + 6, -C / 2 + 6, C - 12, C - 12);
  if (i === 10) { // pieces passing through stand on the outer strip, sleepers in the square
    ctx.rotate(-Math.PI / 2);
    const b = C * 0.68;
    ctx.fillStyle = '#e4d8fa';
    ctx.fillRect(C / 2 - b, -C / 2 + 6, b - 6, b);
    ctx.fillStyle = INK; ctx.font = `800 25px ${FONT}`;
    ctx.save(); ctx.translate(-C / 2 + (C - b) / 2 + 2, -C / 2 + b / 2); ctx.rotate(Math.PI / 2); ctx.fillText('Just', 0, 0); ctx.restore();
    ctx.fillText('visiting', C / 2 - b / 2, C / 2 - (C - b) / 2 + 2);
    ctx.translate(C / 2 - b / 2, -C / 2 + b / 2);
    ctx.rotate(Math.PI / 4);
    icon(ctx, 'bed', 0, -20, 92, { a: '#8f6fd6', b: '#ef7fb0', c: '#ffffff', k: INK, line: INK, lw: 4 });
    ctx.fillStyle = INK; block(ctx, c.text, 32, 150, 34, 1);
    return;
  }
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = '#ffffff';
  if (i === 0) {
    icon(ctx, 'paw', 0, -52, 76, { a: '#ffffff', k: INK });
    block(ctx, c.text, -18, 200, 100, 1);
    block(ctx, 'Collect £200', 78, 150, 25, 1);
  } else if (i === 30) block(ctx, c.text, 66, 190, 38, 1); // the bed itself stands here, see town.js
  else {
    icon(ctx, ICON_AT[i], 0, -26, 108, { a: '#ffd24a', b: '#ef7fb0', c: '#ffffff', k: INK, line: INK, lw: 4 });
    block(ctx, c.text, 36, i === 20 ? 150 : 190, 36, 2);
  }
}

const PARK = [C + 200, S - 2 * C - 400]; // the lawn's near edge and size
function drawPark(ctx) {
  const L = S - 2 * C, [p, n] = PARK;
  ctx.save();
  ctx.beginPath(); ctx.rect(C, C, L, L); ctx.clip();
  ctx.fillStyle = '#d9cdb6'; ctx.fillRect(C, C, L, L);
  ctx.beginPath(); ctx.roundRect(p, p, n, n, 90); ctx.clip();
  ctx.fillStyle = '#8fc866'; ctx.fillRect(p, p, n, n);
  for (let k = 0; k < 26; k++) { // mown patches, the same every time
    const u = (k * 0.618) % 1, v = (k * 0.377 + 0.13) % 1;
    ctx.globalAlpha = 0.25; ctx.fillStyle = k % 2 ? '#a6da78' : '#7db858';
    ctx.beginPath(); ctx.ellipse(p + u * n, p + v * n, 90, 50, k, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const river = (colour, width, dash = []) => {
    ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(C + 100, 760);
    ctx.bezierCurveTo(700, 560, 820, 980, 1100, 760);
    ctx.bezierCurveTo(1300, 600, 1400, 760, S - C - 100, 640);
    ctx.stroke(); ctx.setLineDash([]);
  };
  ctx.lineCap = 'round';
  river('#e9dcb4', 170); river('#62b7dc', 138); river('#8fd0ea', 6, [46, 60]);
  // the path up to the bandstand
  ctx.strokeStyle = ctx.fillStyle = '#f0e3c0';
  ctx.lineWidth = 46; ctx.beginPath(); ctx.moveTo(S / 2, p + n); ctx.lineTo(S / 2, 1290); ctx.stroke();
  ctx.beginPath(); ctx.arc(S / 2, 1130, 212, 0, 7); ctx.fill();
  ctx.restore();
}

// drawn sharper on big screens; everything above works in S x S units whatever the real size
const SCALE = Math.min(innerWidth, innerHeight) >= 700 ? 1.5 : 1;

async function baseTexture() {
  await document.fonts.load(`800 20px 'Bricolage Grotesque'`).catch(() => {});
  const dogImg = await dogReady;
  const cv = document.createElement('canvas'); cv.width = cv.height = S * SCALE;
  const ctx = cv.getContext('2d');
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = '#f4ead6'; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 40; i++) inTile(ctx, i, () => (i % 10 ? drawTile(ctx, i, dogImg) : drawCorner(ctx, i)));
  drawPark(ctx);
  return cv;
}

// Which tile a point on the canvas falls in (corners included), or -1 for the middle.
export function tileAt(x, y) {
  const k = (d) => Math.min(9, Math.max(1, Math.floor((d - C) / W) + 1));
  const b = y > S - C, t = y < C, l = x < C, r = x > S - C;
  if (b && r) return 0;
  if (b && l) return 10;
  if (t && l) return 20;
  if (t && r) return 30;
  if (b) return k(S - x);
  if (l) return 10 + k(S - y);
  if (t) return 20 + k(x);
  if (r) return 30 + k(y);
  return -1;
}

// A point given in a tile's own frame (x across the tile, y from its inner edge (-C/2)
// to its outer edge (+C/2)) in canvas pixels.
export function tilePoint(i, x, y) {
  const [cx, cy] = tileCentre(i), a = Math.floor(i / 10) * Math.PI / 2;
  return [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)];
}

let base = null;
// owners: { [space]: { colour, mortgaged } }
export async function boardTexture(owners = {}, into = null) {
  base ||= await baseTexture();
  const cv = into || document.createElement('canvas');
  cv.width = cv.height = S * SCALE;
  const ctx = cv.getContext('2d');
  ctx.scale(SCALE, SCALE);
  ctx.drawImage(base, 0, 0, S, S);
  for (const [k, o] of Object.entries(owners)) {
    const i = Number(k), side = Math.floor(i / 10);
    const [cx, cy] = tileCentre(i);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(side * Math.PI / 2);
    if (o.mortgaged) {
      ctx.fillStyle = 'rgba(32,48,63,.5)'; ctx.fillRect(-W / 2, -C / 2, W, C);
      ctx.rotate(-Math.PI / 2.6); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `800 28px ${FONT}`; ctx.fillText('Mortgaged', 0, 0); ctx.rotate(Math.PI / 2.6);
    }
    // owner strip along the outer edge
    ctx.fillStyle = o.colour; ctx.beginPath(); ctx.roundRect(-W / 2 + 8, C / 2 - 32, W - 16, 24, 10); ctx.fill();
    ctx.restore();
  }
  return cv;
}
