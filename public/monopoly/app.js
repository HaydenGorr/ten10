import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SPACES, GROUPS } from '/monopoly/board.js';
import { createPiece, createPieceEnvironment } from '/monopoly/pieces.js';

// ---------- demo state (no game logic yet: this page previews the board) ----------
const PLAYERS = [
  { id: 'hayden', name: 'Hayden', colour: '#8b5cf6', token: 'card', cash: 1180, pos: 21, owned: [1, 3, 6, 9, 15, 21, 39], photo: '/gate-dog.gif' },
  { id: 'rachel', name: 'Rachel', colour: '#ec4899', token: 'bowl', cash: 1340, pos: 7, owned: [11, 13, 14, 25, 37], photo: null },
];
const ME = PLAYERS[0];
const TURN = 0;
for (const p of PLAYERS) {
  const saved = localStorage.getItem('mono.photo.' + p.id);
  if (saved) p.photo = saved;
}
const ownerOf = (i) => PLAYERS.find((p) => p.owned.includes(i));

// ---------- board texture ----------
const S = 2048;            // canvas size
const C = 270;             // corner size
const W = (S - 2 * C) / 9; // ordinary tile width
const BOARD = 10;          // board size in world units
const FONT = "'Outfit', system-ui, sans-serif";
const CREAM = '#f6f1e4';
const INK = '#1d1a33';

function tileCentre(i) {
  const side = Math.floor(i / 10), k = i % 10;
  if (k === 0) return [[S - C / 2, S - C / 2], [C / 2, S - C / 2], [C / 2, C / 2], [S - C / 2, C / 2]][side];
  const t = C + (k - 0.5) * W;
  return [[S - t, S - C / 2], [C / 2, S - t], [t, C / 2], [S - C / 2, t]][side];
}
const toWorld = ([x, y]) => new THREE.Vector3((x / S - 0.5) * BOARD, 0, (y / S - 0.5) * BOARD);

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
  const owner = ownerOf(i);
  if (owner) { // owner strip along the outer edge
    ctx.fillStyle = owner.colour; ctx.fillRect(-W / 2 + 6, C / 2 - 12, W - 12, 7);
  }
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

async function boardTexture() {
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

// ---------- three.js scene ----------
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.environment = createPieceEnvironment(renderer);

const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false;
controls.enableDamping = true;
controls.minPolarAngle = 0.15;
controls.maxPolarAngle = 1.05;
controls.target.set(0, 0, 0);

const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-4, 10, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
sun.shadow.bias = -0.0005;
sun.shadow.radius = 4;
scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x3a3060, 0.6));

const tex = new THREE.CanvasTexture(await boardTexture());
tex.colorSpace = THREE.SRGBColorSpace;
tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
const slab = new THREE.Mesh(
  new THREE.BoxGeometry(BOARD + 0.3, 0.22, BOARD + 0.3),
  new THREE.MeshStandardMaterial({ color: 0x2a2552, roughness: 0.55, metalness: 0.1 })
);
slab.position.y = -0.11;
slab.receiveShadow = true;
const top = new THREE.Mesh(new THREE.PlaneGeometry(BOARD, BOARD), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
top.rotation.x = -Math.PI / 2;
top.position.y = 0.002;
top.receiveShadow = true;
scene.add(slab, top);

// pieces come from pieces.js (token + floating profile marker), already sized for this board
const pieces = PLAYERS.map((p) => {
  const g = createPiece({ id: p.id, name: p.name, colour: p.colour, token: p.token, avatarUrl: p.photo });
  scene.add(g);
  return { p, mesh: g };
});
function placePieces() {
  const byTile = {};
  for (const pc of pieces) (byTile[pc.p.pos] ||= []).push(pc);
  for (const group of Object.values(byTile)) {
    group.forEach((pc, n) => {
      const v = toWorld(tileCentre(pc.p.pos));
      const side = Math.floor(pc.p.pos / 10);
      // share a tile by standing one behind the other, across the tile's depth
      const off = (n - (group.length - 1) / 2) * 0.55;
      const inward = [[0, -1], [1, 0], [0, 1], [-1, 0]][side];
      v.x += inward[0] * off; v.z += inward[1] * off;
      pc.mesh.position.copy(v);
    });
  }
}
function paintFaces() {
  for (const pc of pieces) pc.mesh.userData.setAvatar(pc.p.photo);
}
placePieces();

// fit the whole board in view for any screen shape
const corners = [];
for (const x of [-1, 1]) for (const z of [-1, 1]) corners.push(new THREE.Vector3(x * BOARD / 2 * 1.02, 0, z * BOARD / 2 * 1.02), new THREE.Vector3(x * BOARD / 2, 1.2, z * BOARD / 2));
function fit() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // portrait screens look more from above so the board fills the height
  const tilt = THREE.MathUtils.clamp(0.55 + (camera.aspect - 0.6) * 0.5, 0.42, 0.68);
  const VIEW_DIR = new THREE.Vector3(0, Math.cos(tilt), Math.sin(tilt));
  const fits = (d) => {
    camera.position.copy(VIEW_DIR).multiplyScalar(d);
    camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    return corners.every((c) => { const p = c.clone().project(camera); return Math.abs(p.x) < 0.96 && Math.abs(p.y) < 0.94; });
  };
  let lo = 4, hi = 80;
  for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
  fits(hi);
  controls.minDistance = hi * 0.45;
  controls.maxDistance = hi * 1.3;
  controls.update();
}
new ResizeObserver(fit).observe(stage);
fit();

renderer.setAnimationLoop((t) => {
  controls.update();
  for (const pc of pieces) pc.mesh.userData.update(camera, t / 1000);
  renderer.render(scene, camera);
});

// ---------- players ----------
const playersEl = document.getElementById('players');
const photoInput = document.getElementById('photo');
let photoFor = null;
function renderPlayers() {
  playersEl.innerHTML = '';
  PLAYERS.forEach((p, n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'player' + (n === TURN ? ' turn' : '');
    b.style.setProperty('--c', p.colour);
    b.innerHTML = `<span class="avatar" style="${p.photo ? `background-image:url('${p.photo}')` : ''}"></span>
      <span><div class="name">${p.name}</div><div class="cash">£${p.cash.toLocaleString('en-GB')}</div></span>
      <span class="owned">${p.owned.map((i) => `<i style="--g:${colourOf(SPACES[i])}"></i>`).join('')}</span>
      <span class="hint">Tap to change photo</span>`;
    b.onclick = () => { photoFor = p; photoInput.click(); };
    playersEl.append(b);
  });
}
photoInput.onchange = async () => {
  const file = photoInput.files[0];
  photoInput.value = '';
  if (!file || !photoFor) return;
  const img = new Image();
  img.src = URL.createObjectURL(file);
  await img.decode();
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const s = Math.min(img.width, img.height);
  cv.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
  photoFor.photo = cv.toDataURL('image/jpeg', 0.85);
  localStorage.setItem('mono.photo.' + photoFor.id, photoFor.photo);
  renderPlayers(); paintFaces();
};

// ---------- deeds ----------
function colourOf(sp) {
  if (sp.kind === 'property') return GROUPS[sp.group].colour;
  if (sp.kind === 'station') return '#2b2840';
  return '#7c7a8f';
}
const LIGHT = new Set([2, 6]);
const money = (n) => '£' + n.toLocaleString('en-GB');
function deedHTML(i) {
  const sp = SPACES[i];
  const light = sp.kind === 'property' && LIGHT.has(sp.group);
  const band = (sub) => `<div class="band${light ? ' light' : ''}"><small>${sub}</small><b>${sp.name}</b></div>`;
  const row = (a, b) => `<div class="row"><span>${a}</span><b>${b}</b></div>`;
  const foot = `<div class="foot"><span>Mortgage ${money(sp.price / 2)}</span><span>Price ${money(sp.price)}</span></div>`;
  const card = (sub, body) => `<div class="deed" style="--g:${colourOf(sp)}"><div class="face"><div class="inner">${band(sub)}<div class="body">${body}</div>${foot}</div></div></div>`;
  if (sp.kind === 'property') {
    const r = sp.rent, h = GROUPS[sp.group].house;
    return card('TITLE DEED', `<div class="row lead"><span>Rent ${money(r[0])}</span></div>
      ${row('Whole colour set', money(r[0] * 2))}
      ${row('With 1 house', money(r[1]))}${row('With 2 houses', money(r[2]))}
      ${row('With 3 houses', money(r[3]))}${row('With 4 houses', money(r[4]))}
      ${row('With a hotel', money(r[5]))}${row('Houses cost', money(h) + ' each')}`);
  }
  if (sp.kind === 'station') {
    return card('STATION', `<div class="icon">🚆</div>` + sp.rent.map((v, n) => row(`${n + 1} station${n ? 's' : ''} owned`, money(v))).join(''));
  }
  return card('UTILITY', `<div class="icon">${sp.icon === 'tv' ? '📺' : '🛵'}</div>
    <div class="note">One utility owned: rent is 4 × the dice.</div><div class="note">Both owned: 10 × the dice.</div>`);
}
const mine = [...ME.owned].sort((a, b) => a - b);
document.getElementById('deedlist').innerHTML = mine.map(deedHTML).join('');
document.getElementById('stubs').innerHTML = mine.map((i) => `<span class="stub"><i style="--g:${colourOf(SPACES[i])}"></i></span>`).join('');

// ---------- mobile card stack ----------
const PEEKING = 5;        // cards visible behind the top one
const sheet = document.getElementById('sheet');
const scroller = document.getElementById('stackscroll');
const view = document.getElementById('stackview');
view.innerHTML = mine.map(deedHTML).join('');
const stackCards = [...view.children];
document.getElementById('snaps').innerHTML = mine.map(() => '<div class="snap"></div>').join('');
let geo = null;
function layoutStack() {
  const vh = scroller.clientHeight, vw = scroller.clientWidth;
  if (!vh) return;
  // the top card plus five colour strips above it must fit the height
  const peekFrac = 0.1;
  const reserve = 70; // keep the top bar and close button clear
  const cw = Math.min(vw - 40, 420, (vh - reserve - 16) / (1 + peekFrac * PEEKING) * 5 / 7);
  const ch = cw * 7 / 5, peek = ch * peekFrac;
  const behind = peek * Math.min(PEEKING, mine.length - 1);
  const top = vh - 16 - ch; // front card sits at the bottom, the others rise above it
  void behind;
  geo = { vh, cw, ch, peek, top, step: Math.round(ch * 0.55) };
  scroller.style.setProperty('--vh', vh + 'px');
  scroller.style.setProperty('--cw', cw + 'px');
  scroller.style.setProperty('--top', top + 'px');
  scroller.style.setProperty('--step', geo.step + 'px');
  paintStack();
}
// dragging down pulls the front card off: the stack starts scrolled to the bottom,
// and each step back up toward the top reveals the next card
function stackProgress() {
  const last = mine.length - 1;
  return Math.min(last, Math.max(0, last - scroller.scrollTop / geo.step));
}
function paintStack() {
  if (!geo) return;
  const progress = stackProgress();
  stackCards.forEach((el, k) => {
    const r = k - progress;
    let y, scale = 1, opacity = 1, rot = 0;
    if (r < 0) { // dropping off the bottom
      y = -r * (geo.vh - geo.top + 40);
      rot = -r * 6;
    } else {
      y = -Math.min(r, PEEKING + 1) * geo.peek;
      scale = 1 - Math.min(r, PEEKING + 1) * 0.035;
      opacity = r <= PEEKING ? 1 : Math.max(0, PEEKING + 1 - r);
    }
    el.style.transform = `translateY(${y}px) scale(${scale}) rotate(${rot}deg)`;
    el.style.opacity = opacity;
    el.style.visibility = opacity > 0 ? '' : 'hidden';
    el.style.zIndex = 1000 - k;
  });
}
scroller.addEventListener('scroll', () => requestAnimationFrame(paintStack), { passive: true });
new ResizeObserver(layoutStack).observe(scroller);
document.getElementById('stubs').onclick = () => { sheet.hidden = false; layoutStack(); scroller.scrollTop = (mine.length - 1) * geo.step; paintStack(); };
function closeStack() {
  sheet.classList.add('closing');
  setTimeout(() => { sheet.hidden = true; sheet.classList.remove('closing'); }, 200);
}
document.getElementById('sheetclose').onclick = closeStack;
// tapping anywhere that isn't the front card puts the cards away
scroller.addEventListener('click', (e) => {
  const front = stackCards[Math.round(stackProgress())];
  const r = front && front.getBoundingClientRect();
  if (!r || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeStack();
});
renderPlayers();
