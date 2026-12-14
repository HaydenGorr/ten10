// Draws the flat board (tiles, corners, centre art) onto a canvas used as the board's texture.
import { SPACES, GROUPS } from '/monopoly/board.js';

export const S = 2048;            // canvas size
export const C = 270;             // corner size
export const W = (S - 2 * C) / 9; // ordinary tile width
export const BOARD = 10;          // board size in world units
const FONT = "'Outfit', system-ui, sans-serif";
const CREAM = '#f6f1e4';
const INK = '#1d1a33';

export function tileCentre(i) {
  const side = Math.floor(i / 10), k = i % 10;
  if (k === 0) return [[S - C / 2, S - C / 2], [C / 2, S - C / 2], [C / 2, C / 2], [S - C / 2, C / 2]][side];
  const t = C + (k - 0.5) * W;
  return [[S - t, S - C / 2], [C / 2, S - t], [t, C / 2], [S - C / 2, t]][side];
}

function wrap(ctx, text, maxW) {
  const words = text.split(' '), lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
function textBlock(ctx, text, y, size, maxW, weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  let lines = wrap(ctx, text, maxW);
  while (lines.length > 3 && size > 14) { size -= 2; ctx.font = `${weight} ${size}px ${FONT}`; lines = wrap(ctx, text, maxW); }
  lines.forEach((l, n) => ctx.fillText(l, 0, y + n * size * 1.08));
  return lines.length * size * 1.08;
}

function drawIcon(ctx, kind, y, s) {
  ctx.save(); ctx.translate(0, y); ctx.lineWidth = s * 0.09; ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = INK; ctx.fillStyle = INK;
  if (kind === 'station') { // front of a train
    ctx.beginPath(); ctx.roundRect(-s * 0.32, -s * 0.45, s * 0.64, s * 0.72, s * 0.14); ctx.stroke();
    ctx.fillRect(-s * 0.22, -s * 0.32, s * 0.44, s * 0.22);
    ctx.beginPath(); ctx.arc(-s * 0.15, s * 0.1, s * 0.06, 0, 7); ctx.arc(s * 0.15, s * 0.1, s * 0.06, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-s * 0.2, s * 0.3); ctx.lineTo(-s * 0.34, s * 0.48); ctx.moveTo(s * 0.2, s * 0.3); ctx.lineTo(s * 0.34, s * 0.48); ctx.stroke();
  } else if (kind === 'bike') {
    ctx.beginPath(); ctx.arc(-s * 0.28, s * 0.15, s * 0.18, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(s * 0.28, s * 0.15, s * 0.18, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-s * 0.28, s * 0.15); ctx.lineTo(-s * 0.05, -s * 0.15); ctx.lineTo(s * 0.18, -s * 0.15); ctx.lineTo(s * 0.28, s * 0.15); ctx.moveTo(-s * 0.05, -s * 0.15); ctx.lineTo(s * 0.02, s * 0.15); ctx.lineTo(s * 0.18, -s * 0.15); ctx.moveTo(-s * 0.1, -s * 0.3); ctx.lineTo(s * 0.02, -s * 0.3); ctx.stroke();
    ctx.fillStyle = '#00ccbc'; ctx.fillRect(-s * 0.36, -s * 0.5, s * 0.3, s * 0.24);
  } else if (kind === 'tv') {
    ctx.beginPath(); ctx.roundRect(-s * 0.42, -s * 0.36, s * 0.84, s * 0.56, s * 0.08); ctx.stroke();
    ctx.fillStyle = '#e50914'; ctx.font = `800 ${s * 0.36}px ${FONT}`; ctx.fillText('N', 0, -s * 0.2);
    ctx.beginPath(); ctx.moveTo(-s * 0.18, s * 0.36); ctx.lineTo(s * 0.18, s * 0.36); ctx.stroke();
  } else if (kind === 'chest') {
    ctx.fillStyle = '#c98b3c'; ctx.beginPath(); ctx.roundRect(-s * 0.4, -s * 0.3, s * 0.8, s * 0.6, s * 0.06); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-s * 0.4, -s * 0.06); ctx.lineTo(s * 0.4, -s * 0.06); ctx.stroke();
    ctx.fillStyle = '#f4d23c'; ctx.fillRect(-s * 0.07, -s * 0.12, s * 0.14, s * 0.16);
  } else if (kind === 'chance') {
    ctx.fillStyle = '#f28c28'; ctx.font = `800 ${s * 1.05}px ${FONT}`; ctx.fillText('?', 0, -s * 0.5);
  } else if (kind === 'tax') {
    ctx.beginPath(); ctx.arc(0, 0, s * 0.36, 0, 7); ctx.stroke();
    ctx.font = `800 ${s * 0.42}px ${FONT}`; ctx.fillText('£', 0, -s * 0.24);
  }
  ctx.restore();
}

function drawTile(ctx, i) {
  const sp = SPACES[i], side = Math.floor(i / 10);
  const [cx, cy] = tileCentre(i);
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(side * Math.PI / 2);
  ctx.strokeStyle = 'rgba(29,26,51,.55)'; ctx.lineWidth = 2.5;
  ctx.strokeRect(-W / 2, -C / 2, W, C);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = INK;
  const top = -C / 2, maxW = W - 14;
  if (sp.kind === 'property') {
    const g = GROUPS[sp.group];
    ctx.fillStyle = g.colour; ctx.fillRect(-W / 2, top, W, C * 0.22);
    ctx.strokeRect(-W / 2, top, W, C * 0.22);
    ctx.fillStyle = INK; textBlock(ctx, sp.name.toUpperCase(), top + C * 0.26, 30, maxW, 800);
  } else {
    const label = sp.kind === 'chest' ? 'COMMUNITY CHEST' : sp.name.toUpperCase();
    textBlock(ctx, label, top + 12, 26, maxW, 800);
    drawIcon(ctx, sp.icon || sp.kind, top + C * 0.6, 78);
  }
  ctx.fillStyle = INK; ctx.font = `700 30px ${FONT}`;
  const price = sp.price ? '£' + sp.price : sp.kind === 'tax' ? 'Pay £' + sp.amount : '';
  if (price) ctx.fillText(price, 0, C / 2 - 48);
  ctx.restore();
}

function drawCorner(ctx, i) {
  const sp = SPACES[i], side = i / 10;
  const [cx, cy] = tileCentre(i);
  ctx.save(); ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(29,26,51,.55)'; ctx.lineWidth = 2.5; ctx.strokeRect(-C / 2, -C / 2, C, C);
  ctx.rotate(side * Math.PI / 2 - Math.PI / 4);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK;
  if (i === 0) {
    ctx.font = `600 22px ${FONT}`; ctx.fillText('COLLECT £200', 0, -70); ctx.fillText('AS YOU PASS', 0, -44);
    ctx.font = `800 110px ${FONT}`; ctx.fillStyle = '#e0322f'; ctx.fillText('GO', 0, 26);
    ctx.fillStyle = '#e0322f'; ctx.beginPath(); ctx.moveTo(70, 100); ctx.lineTo(-40, 100); ctx.lineTo(-40, 84); ctx.lineTo(-80, 108); ctx.lineTo(-40, 132); ctx.lineTo(-40, 116); ctx.lineTo(70, 116); ctx.fill();
  } else if (i === 10) {
    // bed sits in the inner square; "just visiting" runs round the outside
    ctx.rotate(Math.PI / 4);
    const b = C * 0.66;
    ctx.fillStyle = '#e9e1f7'; ctx.fillRect(C / 2 - b, -C / 2, b, b); ctx.strokeRect(C / 2 - b, -C / 2, b, b);
    ctx.save(); ctx.translate(C / 2 - b / 2, -C / 2 + b / 2); ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = '#8b5cf6'; ctx.beginPath(); ctx.roundRect(-58, -6, 116, 44, 10); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(-52, -22, 40, 24, 8); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = INK; ctx.fillRect(-62, -26, 8, 72); ctx.fillRect(54, 6, 8, 40);
    ctx.font = `800 26px ${FONT}`; ctx.fillText('IN BED', 0, -50); ctx.font = `700 22px ${FONT}`; ctx.fillText('z z z', 30, -18);
    ctx.restore();
    ctx.fillStyle = INK; ctx.font = `700 24px ${FONT}`;
    ctx.save(); ctx.translate(-C / 2 + (C - b) / 2, -C / 2 + b / 2); ctx.rotate(Math.PI / 2); ctx.fillText('JUST', 0, 0); ctx.restore();
    ctx.save(); ctx.translate(C / 2 - b / 2 - (C - b) / 2 + 10, C / 2 - (C - b) / 2); ctx.fillText('VISITING', 0, 0); ctx.restore();
  } else if (i === 20) {
    ctx.font = `800 30px ${FONT}`; ctx.fillText('FREE', 0, -78); ctx.fillText('PARKING', 0, 82);
    ctx.fillStyle = '#1f4fa3'; ctx.beginPath(); ctx.roundRect(-46, -46, 92, 92, 16); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `800 72px ${FONT}`; ctx.fillText('P', 0, 4);
  } else {
    ctx.font = `800 30px ${FONT}`; ctx.fillText('GO TO', 0, -80); ctx.fillText('BED', 0, 84);
    ctx.font = `800 64px ${FONT}`; ctx.fillStyle = '#8b5cf6'; ctx.fillText('Z', -30, 20); ctx.font = `800 46px ${FONT}`; ctx.fillText('Z', 12, -6); ctx.font = `800 32px ${FONT}`; ctx.fillText('Z', 44, -26);
  }
  ctx.restore();
}

async function baseTexture() {
  await document.fonts.load(`700 20px Outfit`).catch(() => {});
  await document.fonts.load(`800 20px Outfit`).catch(() => {});
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = CREAM; ctx.fillRect(0, 0, S, S);
  // centre
  const g = ctx.createRadialGradient(S / 2, S / 2, 50, S / 2, S / 2, S * 0.5);
  g.addColorStop(0, '#efe7f9'); g.addColorStop(1, '#e3d8f2');
  ctx.fillStyle = g; ctx.fillRect(C, C, S - 2 * C, S - 2 * C);
  ctx.save(); ctx.translate(S / 2, S / 2); ctx.rotate(-Math.PI / 4);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const dog = new Image(); dog.src = '/gate-dog.gif';
  await dog.decode().catch(() => {});
  if (dog.naturalWidth) { ctx.save(); ctx.beginPath(); ctx.arc(0, -60, 150, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.clip(); ctx.drawImage(dog, -150, -210, 300, 300); ctx.restore(); ctx.lineWidth = 10; ctx.strokeStyle = '#8b5cf6'; ctx.beginPath(); ctx.arc(0, -60, 150, 0, 7); ctx.stroke(); }
  ctx.fillStyle = INK; ctx.font = `800 120px ${FONT}`; ctx.fillText('Hayden & Rachel', 0, 190);
  ctx.font = `600 44px ${FONT}`; ctx.fillStyle = '#6b5f8f'; ctx.fillText('THE DANCING DOG EDITION', 0, 270);
  ctx.restore();
  // card piles
  const pile = (x, y, rot, colour, label, kind) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.beginPath(); ctx.roundRect(-150 + 8, -95 + 8, 300, 190, 18); ctx.fill();
    ctx.fillStyle = colour; ctx.beginPath(); ctx.roundRect(-150, -95, 300, 190, 18); ctx.fill();
    ctx.setLineDash([10, 8]); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.roundRect(-136, -81, 272, 162, 12); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `800 38px ${FONT}`;
    ctx.fillText(label, 0, kind === 'chance' ? 0 : -18); if (kind !== 'chance') ctx.fillText('CHEST', 0, 24);
    ctx.restore();
  };
  pile(C + 330, C + 330, Math.PI * 0.75, '#f28c28', 'CHANCE', 'chance');
  pile(S - C - 330, S - C - 330, -Math.PI * 0.25, '#4aa3c7', 'COMMUNITY', 'chest');
  ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.strokeRect(C, C, S - 2 * C, S - 2 * C); ctx.strokeRect(2, 2, S - 4, S - 4);
  for (let i = 0; i < 40; i++) (i % 10 === 0 ? drawCorner : drawTile)(ctx, i);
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
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.drawImage(base, 0, 0);
  for (const [k, o] of Object.entries(owners)) {
    const i = Number(k), side = Math.floor(i / 10);
    const [cx, cy] = tileCentre(i);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(side * Math.PI / 2);
    if (o.mortgaged) {
      ctx.fillStyle = 'rgba(40,36,70,.45)'; ctx.fillRect(-W / 2, -C / 2, W, C);
      ctx.rotate(-Math.PI / 2.6); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `800 28px ${FONT}`; ctx.fillText('MORTGAGED', 0, 0); ctx.rotate(Math.PI / 2.6);
    }
    // owner strip along the outer edge
    ctx.fillStyle = o.colour; ctx.fillRect(-W / 2 + 3, C / 2 - 30, W - 6, 26);
    ctx.restore();
  }
  return cv;
}
