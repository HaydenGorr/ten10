import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SPACES, GROUPS } from '/monopoly/board.js';
import { createPiece, createPieceEnvironment } from '/monopoly/pieces.js';
import { S, C, W, BOARD, tileCentre, tileAt, tilePoint, boardTexture } from '/monopoly/texture.js';
import { createCashPile } from '/monopoly/cashpile.js';
import { createTown, paintDeck } from '/monopoly/town.js';
import { icon, ICON_AT, INK, mix, dogReady } from '/monopoly/icons.js';

// The page is a view of the server's game: every change comes back as a fresh state
// (see lib/monopoly/room.js), and every button sends one engine action.

const $ = (id) => document.getElementById(id);
const money = (n) => '£' + Number(n).toLocaleString('en-GB');
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const TOKEN_LABEL = { card: ['💳', 'Blue Light card'], bowl: ['🪴', 'Flower bowl'], pills: ['💊', 'Elvanse'], trainer: ['👟', 'Trainer'] };
const colourOf = (sp) => (sp.kind === 'property' ? GROUPS[sp.group].colour : sp.kind === 'station' ? '#566173' : '#8a94a3');

let V = null;         // latest state from the server
let prev = null;      // the one before, for animating what changed
const photos = {};
for (const id of ['player-hayden', 'player-rachel']) photos[id] = localStorage.getItem('mono.photo.' + id);
for (const id of ['bot-1', 'bot-2', 'bot-3']) photos[id] = '/gate-dog.gif'; // bots are all dancing dogs

const game = () => V && V.game;
const meP = () => game() && game().players.find((p) => p.id === V.me);
const playerById = (id) => game() && game().players.find((p) => p.id === id);
const seatInfo = (id) => V.people.find((p) => p.id === id) || V.bots.find((p) => p.id === id);
const isBot = (id) => V.bots.some((b) => b.id === id);
const nameOf = (id) => (id ? (seatInfo(id) || playerById(id) || { name: id }).name : 'the bank');
const colourFor = (id) => (seatInfo(id) || {}).colour || '#888';
// "a", "a and b", "a, b and c"
const listOf = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' : '') + a[a.length - 1];
const youOr = (id) => (id === V.me ? 'You' : nameOf(id));
const legal = (type, extra = {}) => V.legal.find((a) => a.type === type && Object.entries(extra).every(([k, v]) => a[k] === v));

/* ---------- connection ---------- */

let ws = null;
let backoff = 500;
function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/mono/ws');
  ws.onopen = () => { backoff = 500; ws.send(JSON.stringify({ type: 'hello', id: new URLSearchParams(location.search).get('as') })); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'state') onState(m);
    else if (m.type === 'error') toast(m.error);
  };
  ws.onclose = () => { setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 8000); };
}
const send = (m) => ws && ws.readyState === 1 && ws.send(JSON.stringify(m));
const act = (action) => send({ type: 'act', action });

/* ---------- three.js scene ---------- */

const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.environment = createPieceEnvironment(renderer);
scene.environmentIntensity = 0.55;
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
const controls = new OrbitControls(camera, renderer.domElement);
// a free camera: orbit to any angle (underneath too), slide along the table, zoom to the pointer
controls.enableDamping = true;
controls.screenSpacePanning = false;
controls.zoomToCursor = true;
controls.minDistance = 0.8;
controls.maxDistance = 80;

// late afternoon over the park
const sun = new THREE.DirectionalLight(0xffe9c4, 3);
sun.position.set(-6, 8, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -7.5, right: 7.5, top: 7.5, bottom: -7.5 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 4;
scene.add(sun, new THREE.HemisphereLight(0xdff1ff, 0x9fc07a, 1.1));

const boardCanvas = await boardTexture();
const tex = new THREE.CanvasTexture(boardCanvas);
tex.colorSpace = THREE.SRGBColorSpace;
tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
const top = new THREE.Mesh(new THREE.PlaneGeometry(BOARD, BOARD), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
top.rotation.x = -Math.PI / 2;
top.position.y = 0.002;
top.receiveShadow = true;
const town = await createTown(renderer);
scene.add(top, town);

const toWorld = ([x, y]) => new THREE.Vector3((x / S - 0.5) * BOARD, 0, (y / S - 0.5) * BOARD);

// Fit the whole board in view for any screen shape, but only until the player moves the camera.
// The stage changes size whenever the action bar does (every turn), so after that leave the view alone.
let fitted = null; // where fit() last put the camera
const viewMoved = () => !!fitted && (camera.position.distanceTo(fitted) > 1e-3 || controls.target.length() > 1e-3);
const corners = [];
for (const x of [-1, 1]) for (const z of [-1, 1]) corners.push(new THREE.Vector3(x * BOARD / 2 * 1.02, 0, z * BOARD / 2 * 1.02), new THREE.Vector3(x * BOARD / 2, 1.2, z * BOARD / 2));
function fit() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = w / h;
  camera.clearViewOffset();
  // the canvas fills the page behind the panels; the view is framed on the free space between them
  const at = stage.getBoundingClientRect();
  const frame = () => camera.setViewOffset(w, h, -at.left, -at.top, innerWidth, innerHeight);
  if (viewMoved()) { frame(); renderer.render(scene, camera); return; }
  const tilt = THREE.MathUtils.clamp(0.5 + (camera.aspect - 0.6) * 0.4, 0.4, 0.6);
  const dir = new THREE.Vector3(0, Math.cos(tilt), Math.sin(tilt));
  const fits = (d) => {
    camera.position.copy(dir).multiplyScalar(d);
    camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    return corners.every((c) => { const p = c.clone().project(camera); return Math.abs(p.x) < 0.96 && Math.abs(p.y) < 0.94; });
  };
  let lo = 4, hi = 80;
  for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
  fits(hi);
  frame();
  controls.update();
  fitted = camera.position.clone();
  renderer.render(scene, camera); // resizing wipes the canvas: redraw now, or the board blinks
}
new ResizeObserver(fit).observe(stage);
addEventListener('resize', fit);
fit();

/* ---------- pieces ---------- */

const pieces = new Map(); // player id -> { mesh, shown: board index, path: [] }
// where a piece stands: tiles are shared by standing in a line across the tile's depth;
// in bed, pieces lie in the bed square instead of the "just visiting" strip
function spot(i, n, count, inBed) {
  if (i === 10) {
    const gap = Math.min(0.2, 0.7 / Math.max(1, count - 1)) * C;
    const [x, y] = inBed ? [C * 0.62, S - C * 0.62] : [C * 0.18 + n * gap, S - C * 0.18];
    return toWorld(inBed ? [x + (n - (count - 1) / 2) * gap, y] : [x, y]);
  }
  if (count > 2) { // a crowd stands in two columns
    const corner = i % 10 === 0;
    const row = Math.floor(n / 2), rows = Math.ceil(count / 2);
    const alone = n === count - 1 && count % 2;
    const x = alone ? 0 : (n % 2 ? 1 : -1) * (corner ? C * 0.24 : W * 0.24);
    return toWorld(tilePoint(i, x, (row - (rows - 1) / 2) * C * 0.31 + (corner ? 0 : C * 0.08)));
  }
  const off = (n - (count - 1) / 2) * C * 0.27;
  return toWorld(tilePoint(i, 0, i % 10 === 0 ? off : off + C * 0.08));
}
function syncPieces() {
  const g = game();
  const want = new Set(g ? g.players.filter((p) => !p.bankrupt).map((p) => p.id) : []);
  for (const [id, pc] of pieces) if (!want.has(id)) { scene.remove(pc.mesh); pieces.delete(id); }
  if (!g) return;
  for (const p of g.players) {
    if (!want.has(p.id) || pieces.has(p.id)) continue;
    const mesh = createPiece({ id: p.id, name: p.name, colour: colourFor(p.id), token: p.token, avatarUrl: photos[p.id] });
    scene.add(mesh);
    pieces.set(p.id, { mesh, shown: p.pos, path: [], from: null, to: null, t: 0 });
  }
}
// queue the hops a piece makes: forward one tile at a time, straight there when sent to bed
function queueMoves(events, before) {
  for (const [id, pc] of pieces) {
    if (isBot(id)) continue; // see placeBots
    let at = before ? (before.players.find((p) => p.id === id) || {}).pos : pc.shown;
    if (at == null) continue;
    for (const e of events) {
      if (e.player !== id) continue;
      if (e.type === 'jailed') { pc.path.push({ to: 10, glide: true }); at = 10; }
      if (e.type === 'moved') {
        const d = (e.to - at + 40) % 40;
        if (d > 30) for (let k = 1; k <= 40 - d; k++) pc.path.push({ to: (at - k + 40) % 40 });
        else for (let k = 1; k <= d; k++) pc.path.push({ to: (at + k) % 40 });
        at = e.to;
      }
    }
  }
}
// bots play out of sight, so their pieces are just put down where they ended up
function placeBots() {
  for (const [id, pc] of pieces) {
    const at = playerById(id).pos;
    if (!isBot(id) || pc.shown === at) continue;
    pc.shown = at;
    pc.placed = true;
  }
}
function layoutPieces(dt) {
  const g = game();
  if (!g) return;
  const byTile = {};
  for (const [id, pc] of pieces) {
    if (!pc.to && pc.path.length) { pc.from = pc.shown; pc.to = pc.path.shift(); pc.t = 0; }
    const p = playerById(id);
    const key = pc.to ? 'moving' : pc.shown + (pc.shown === 10 && p.inJail ? 'bed' : '');
    (byTile[key] ||= []).push(pc);
  }
  for (const [key, list] of Object.entries(byTile)) {
    list.forEach((pc, n) => {
      if (key === 'moving') {
        pc.mesh.scale.setScalar(THREE.MathUtils.lerp(pc.mesh.scale.x, 1, Math.min(1, dt * 10)));
        pc.t += dt / (pc.to.glide ? 0.7 : pc.path.length > 8 ? 0.11 : 0.2);
        const k = Math.min(1, pc.t);
        const a = spot(pc.from, 0, 1), b = spot(pc.to.to, 0, 1, pc.to.glide);
        pc.mesh.position.lerpVectors(a, b, k);
        pc.mesh.position.y = Math.sin(k * Math.PI) * (pc.to.glide ? 0.9 : 0.35);
        if (k >= 1) { pc.shown = pc.to.to; pc.to = null; }
        return;
      }
      const target = spot(pc.shown, n, list.length, key.endsWith('bed'));
      pc.mesh.position.lerp(target, pc.placed ? 1 : Math.min(1, dt * 10));
      pc.placed = false;
      pc.mesh.scale.setScalar(THREE.MathUtils.lerp(pc.mesh.scale.x, list.length > 2 ? 0.72 : 1, Math.min(1, dt * 10)));
      pc.mesh.position.y = 0;
    });
  }
}

/* ---------- houses and hotels ---------- */

const buildings = new THREE.Group();
scene.add(buildings);
const houseMat = new THREE.MeshStandardMaterial({ color: 0x2f9b57, roughness: 0.6 });
const hotelMat = new THREE.MeshStandardMaterial({ color: 0xd8342c, roughness: 0.6 });
const unit = BOARD / S;
function houseMesh(mat, wide) {
  const g = new THREE.Group();
  const w = (wide ? 0.34 : 0.15), h = 0.12;
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.15), mat);
  box.position.y = h / 2;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0, 0.115, 0.09, 4, 1).rotateY(Math.PI / 4), mat);
  roof.scale.x = wide ? 2.2 : 1;
  roof.position.y = h + 0.045;
  g.add(box, roof);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
let buildKey = '';
function syncBuildings() {
  const g = game();
  const key = g ? Object.entries(g.props).map(([i, p]) => i + ':' + p.buildings).join(',') : '';
  if (key === buildKey) return;
  buildKey = key;
  buildings.clear();
  if (!g) return;
  for (const [k, pr] of Object.entries(g.props)) {
    const i = Number(k);
    if (!pr.buildings) continue;
    const a = -Math.floor(i / 10) * Math.PI / 2;
    const at = (x) => { const v = toWorld(tilePoint(i, x, -C / 2 + C * 0.11)); return v; };
    if (pr.buildings === 5) {
      const m = houseMesh(hotelMat, true); m.position.copy(at(0)); m.rotation.y = a; buildings.add(m);
    } else {
      for (let j = 0; j < pr.buildings; j++) {
        const m = houseMesh(houseMat, false); m.position.copy(at((j - (pr.buildings - 1) / 2) * W * 0.23)); m.rotation.y = a; buildings.add(m);
      }
    }
  }
  void unit;
}

/* ---------- the Free parking pot in the middle ---------- */

// sits on the lawn nearest the camera, clear of the bandstand and the cards
const cashPile = createCashPile();
cashPile.position.copy(toWorld([C + 440, S - C - 400]));
cashPile.rotation.y = Math.PI / 4;
cashPile.visible = false;
scene.add(cashPile);
function syncPot() {
  const g = game();
  cashPile.visible = !!(g && g.options && g.options.freeParking);
  if (cashPile.visible) cashPile.userData.set(g.pot || 0);
}

/* ---------- owner strips and mortgages on the board ---------- */

let ownKey = '';
async function syncOwners() {
  const g = game();
  const owners = {};
  if (g) for (const [i, pr] of Object.entries(g.props)) if (pr.owner) owners[i] = { colour: colourFor(pr.owner), mortgaged: pr.mortgaged };
  const key = JSON.stringify(owners);
  if (key === ownKey) return;
  ownKey = key;
  await boardTexture(owners, boardCanvas);
  tex.needsUpdate = true;
}

/* ---------- tapping a tile shows its card ---------- */

const ray = new THREE.Raycaster();
let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => { down = e.isPrimary && e.button === 0 ? [e.clientX, e.clientY] : null; } /* not a pinch or a right-drag */);
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const hit = ray.intersectObjects([top, ...town.userData.hits()])[0]; // a tile, or the building behind it
  if (!hit) return;
  const i = hit.object.userData.space ?? tileAt(hit.uv.x * S, (1 - hit.uv.y) * S);
  if (i >= 0) showSpace(i);
});

/* ---------- render loop ---------- */

let last = performance.now();
renderer.setAnimationLoop((t) => {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  controls.update();
  layoutPieces(dt);
  town.userData.update(camera, t / 1000);
  if (cashPile.visible) cashPile.userData.update(camera, t / 1000, dt);
  for (const pc of pieces.values()) pc.mesh.userData.update(camera, t / 1000);
  renderer.render(scene, camera);
});

/* ---------- deed cards ---------- */

// each place's picture, drawn once
const dogImg = await dogReady;
const arts = {};
function artOf(i) {
  if (arts[i]) return arts[i];
  const [w, h] = [260, 120], cv = document.createElement('canvas');
  cv.width = w * 2; cv.height = h * 2;
  const c = cv.getContext('2d'), g = colourOf(SPACES[i]);
  c.scale(2, 2);
  c.fillStyle = mix(g, '#ffffff', 0.62); c.fillRect(0, 0, w, h);
  c.fillStyle = '#8fc866'; c.beginPath(); c.ellipse(w / 2, h + 34, w * 0.8, 60, 0, 0, 7); c.fill();
  c.fillStyle = '#fff';
  for (const [x, y] of [[14, 34], [210, 26]]) { c.beginPath(); c.arc(x, y, 11, 0, 7); c.arc(x + 14, y - 5, 14, 0, 7); c.arc(x + 30, y, 10, 0, 7); c.fill(); }
  icon(c, ICON_AT[i], w / 2, h / 2 + 7, h * 0.78, { a: g, b: mix(g, '#ffffff', 0.45), c: '#ffffff', k: INK, line: INK, lw: 3.6, dogImg });
  return (arts[i] = cv.toDataURL());
}
const deckArt = {};
function deckPic(deck) {
  if (deckArt[deck]) return deckArt[deck];
  const cv = document.createElement('canvas');
  cv.width = 640; cv.height = 400;
  paintDeck(cv.getContext('2d'), 640, 400, deck === 'chance');
  return (deckArt[deck] = cv.toDataURL());
}

function deedHTML(i) {
  const sp = SPACES[i];
  const pr = game() && game().props[i];
  const band = () => `<div class="art" style="background-image:url('${artOf(i)}')"></div><div class="band"><b>${esc(sp.name)}</b><span>${money(sp.price)}</span></div>`;
  const row = (a, b, on) => `<div class="row${on ? ' on' : ''}"><span>${a}</span><b>${b}</b></div>`;
  const foot = `<div class="foot"><span>Mortgage ${money(sp.price / 2)}</span>${sp.kind === 'property' ? `<span>Houses ${money(GROUPS[sp.group].house)}</span>` : ''}</div>`;
  const b = pr ? pr.buildings : 0;
  const stamp = pr && pr.mortgaged ? '<div class="stamp">Mortgaged</div>' : '';
  const owner = pr && pr.owner ? `<div class="ownerdot" style="--c:${colourFor(pr.owner)}" title="${esc(nameOf(pr.owner))}"></div>` : '';
  const card = (body) => `<div class="deed" data-space="${i}" style="--g:${colourOf(sp)}"><div class="face"><div class="inner">${band()}<div class="body">${body}</div>${foot}</div>${stamp}${owner}</div></div>`;
  let html;
  if (sp.kind === 'property') {
    const r = sp.rent;
    const set = pr && pr.owner && SPACES.every((s, k) => s.kind !== 'property' || s.group !== sp.group || game().props[k].owner === pr.owner);
    html = card(`${row('Rent', money(r[0]), pr && pr.owner && !b && !set)}
      ${row('Whole colour set', money(r[0] * 2), set && !b)}
      ${row('With 1 house', money(r[1]), b === 1)}${row('With 2 houses', money(r[2]), b === 2)}
      ${row('With 3 houses', money(r[3]), b === 3)}${row('With 4 houses', money(r[4]), b === 4)}
      ${row('With a hotel', money(r[5]), b === 5)}`);
  } else if (sp.kind === 'station') {
    const n = pr && pr.owner ? SPACES.filter((s, k) => s.kind === 'station' && game().props[k].owner === pr.owner).length : 0;
    html = card(sp.rent.map((v, k) => row(`${k + 1} station${k ? 's' : ''} owned`, money(v), n === k + 1)).join(''));
  } else {
    html = card(`<div class="note">One utility owned: rent is 4 × the dice.</div><div class="note">Both owned: 10 × the dice.</div>`);
  }
  return html;
}
// wide screens: your cards are tucked behind each other, and the one you tap opens out
let openDeed = null;
function handHTML(i) {
  const sp = SPACES[i], pr = game().props[i];
  const note = pr.mortgaged ? 'Mortgaged' : pr.buildings === 5 ? 'Hotel' : pr.buildings ? `${pr.buildings} house${pr.buildings > 1 ? 's' : ''}` : '';
  const open = i === openDeed;
  return `<div class="deedwrap${open ? ' open' : ''}${pr.mortgaged ? ' mort' : ''}">${open ? deedHTML(i) + `<div class="deedacts">${deedActions(i)}</div>`
    : `<button type="button" class="tucked" data-open="${i}" aria-label="Open ${esc(sp.name)}"><span class="art" style="background-image:url('${artOf(i)}')"></span><b>${esc(sp.name)}</b><span>${note || money(sp.price)}</span></button>`}</div>`;
}
$('deedlist').addEventListener('click', (e) => {
  const b = e.target.closest('[data-open]');
  if (!b) return;
  openDeed = Number(b.dataset.open);
  renderHand();
});
function renderHand() {
  if (!mine.includes(openDeed)) openDeed = mine[mine.length - 1];
  $('deedlist').innerHTML = mine.length ? mine.map(handHTML).join('') : '<p class="empty">Buy a property and its card lands here.</p>';
}
// the build / sell / mortgage buttons for one of your cards, only the ones allowed right now
function deedActions(i) {
  const sp = SPACES[i];
  const out = [];
  const btn = (a, label, cls = '') => out.push(`<button class="mini ${cls}" data-act='${JSON.stringify(a)}'>${label}</button>`);
  const pr = game().props[i];
  if (legal('build', { space: i })) btn({ type: 'build', space: i }, (pr.buildings === 4 ? 'Hotel ' : 'House ') + money(GROUPS[sp.group].house), 'go');
  if (legal('sellBuilding', { space: i })) btn({ type: 'sellBuilding', space: i }, 'Sell ' + (pr.buildings === 5 ? 'hotel' : 'house') + ' +' + money(GROUPS[sp.group].house / 2));
  else if (pr.buildings && game().phase !== 'over') {
    // buildings sell evenly, so say which site has to go first
    const set = SPACES.map((s, k) => k).filter((k) => SPACES[k].kind === 'property' && SPACES[k].group === sp.group);
    const top = Math.max(...set.map((k) => game().props[k].buildings));
    const first = set.filter((k) => game().props[k].buildings === top).map((k) => esc(SPACES[k].name));
    if (pr.buildings < top) out.push(`<span class="actnote">${pr.buildings} house${pr.buildings > 1 ? 's' : ''} here. To sell, first sell the ${top === 5 ? 'hotel' : 'extra house'} on ${first.join(' and ')}.</span>`);
    // the bank can't swap a hotel for 4 houses: the whole colour group can still be sold
    else if (legal('sellAllBuildings', { group: sp.group })) {
      const count = set.reduce((n, k) => n + game().props[k].buildings, 0);
      btn({ type: 'sellAllBuildings', group: sp.group }, 'Sell all on this colour +' + money(count * GROUPS[sp.group].house / 2));
      const left = game().bank.houses;
      out.push(`<span class="actnote">The bank needs 4 houses to swap for a hotel and has ${left || 'none'}. Selling any ${left === 3 ? 'house' : 4 - left + ' houses'} on another colour frees them up.</span>`);
    }
  }
  if (legal('mortgage', { space: i })) btn({ type: 'mortgage', space: i }, 'Mortgage +' + money(sp.price / 2));
  if (legal('unmortgage', { space: i })) btn({ type: 'unmortgage', space: i }, 'Unmortgage ' + money(sp.price / 2 + Math.ceil(sp.price / 20)));
  return out.join('');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  e.stopPropagation();
  act(JSON.parse(b.dataset.act));
}, true);

let mine = [];
function renderDeeds() {
  const g = game(), had = mine;
  mine = g ? Object.entries(g.props).filter(([, p]) => p.owner === V.me).map(([i]) => Number(i)).sort((a, b) => a - b) : [];
  const fresh = mine.find((i) => !had.includes(i));
  if (had.length && fresh !== undefined) openDeed = fresh; // show what you just got
  renderHand();
  $('stubs').innerHTML = mine.map((i) => `<span class="stub"><i style="--g:${colourOf(SPACES[i])}"></i></span>`).join('');
  $('tray').hidden = !mine.length;
  renderStack();
}

/* ---------- mobile card stack ---------- */

const PEEKING = 5;
const sheet = $('sheet');
const scroller = $('stackscroll');
const view = $('stackview');
let stackCards = [];
let geo = null;
let frontShown = -1;
function renderStack() {
  const keep = geo ? stackProgress() : null;
  view.innerHTML = mine.map((i) => deedHTML(i)).join('');
  stackCards = [...view.children];
  $('snaps').innerHTML = mine.map(() => '<div class="snap"></div>').join('');
  frontShown = -1;
  if (!sheet.hidden) {
    if (!mine.length) return closeStack();
    layoutStack();
    if (keep != null) scroller.scrollTop = (mine.length - 1 - Math.min(Math.round(keep), mine.length - 1)) * geo.step;
    paintStack();
  }
}
function layoutStack() {
  const vh = scroller.clientHeight, vw = scroller.clientWidth;
  if (!vh) return;
  const peekFrac = 0.1;
  const reserve = 70, below = 88; // close button above; the card's buttons below
  const cw = Math.min(vw - 40, 420, (vh - reserve - below) / (1 + peekFrac * PEEKING) * 5 / 7);
  const ch = cw * 7 / 5, peek = ch * peekFrac;
  const topY = vh - below - ch;
  geo = { vh, cw, ch, peek, top: topY, step: Math.round(ch * 0.55) };
  scroller.style.setProperty('--vh', vh + 'px');
  scroller.style.setProperty('--cw', cw + 'px');
  scroller.style.setProperty('--top', topY + 'px');
  scroller.style.setProperty('--step', geo.step + 'px');
  paintStack();
}
function stackProgress() {
  const lastI = mine.length - 1;
  return Math.min(lastI, Math.max(0, lastI - scroller.scrollTop / geo.step));
}
function paintStack() {
  if (!geo || !mine.length) return;
  const progress = stackProgress();
  stackCards.forEach((el, k) => {
    const r = k - progress;
    let y, scale = 1, opacity = 1, rot = 0;
    if (r < 0) { y = -r * (geo.vh - geo.top + 40); rot = -r * 6; }
    else {
      y = -Math.min(r, PEEKING + 1) * geo.peek;
      scale = 1 - Math.min(r, PEEKING + 1) * 0.035;
      opacity = r <= PEEKING ? 1 : Math.max(0, PEEKING + 1 - r);
    }
    el.style.transform = `translateY(${y}px) scale(${scale}) rotate(${rot}deg)`;
    el.style.opacity = opacity;
    el.style.visibility = opacity > 0 ? '' : 'hidden';
    el.style.zIndex = 1000 - k;
  });
  const front = Math.round(progress);
  if (front !== frontShown) { frontShown = front; $('stackacts').innerHTML = deedActions(mine[front]); }
}
scroller.addEventListener('scroll', () => requestAnimationFrame(paintStack), { passive: true });
new ResizeObserver(layoutStack).observe(scroller);
$('stubs').onclick = () => { if (!mine.length) return; sheet.hidden = false; layoutStack(); scroller.scrollTop = (mine.length - 1) * geo.step; paintStack(); };
function closeStack() {
  sheet.classList.add('closing');
  setTimeout(() => { sheet.hidden = true; sheet.classList.remove('closing'); }, 200);
}
$('sheetclose').onclick = closeStack;
scroller.addEventListener('click', (e) => {
  const front = stackCards[Math.round(stackProgress())];
  const r = front && front.getBoundingClientRect();
  if (!r || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeStack();
});

/* ---------- players ---------- */

const photoInput = $('photo');
let photoFor = null;
function renderPlayers() {
  const g = game();
  const list = g ? g.players : V.seats.map((id) => ({ ...seatInfo(id), cash: null }));
  $('players').classList.toggle('many', list.length > 2);
  $('players').style.setProperty('--n', list.length);
  $('players').innerHTML = list.map((p, n) => {
    const owned = g ? Object.entries(g.props).filter(([, pr]) => pr.owner === p.id).map(([i]) => Number(i)) : [];
    const turn = g && g.phase !== 'over' && n === g.current;
    const badges = g ? [p.inJail ? (list.length > 2 ? '😴' : '😴 in bed') : '', p.jailCards.length ? `💊×${p.jailCards.length}` : '', p.bankrupt ? 'bankrupt' : '', p.bankrupt ? '' : isBot(p.id) ? '🤖' : V.online.includes(p.id) ? '' : 'away'].filter(Boolean) : [];
    return `<button type="button" class="player${turn ? ' turn' : ''}${p.bankrupt ? ' out' : ''}" data-id="${p.id}" style="--c:${colourFor(p.id)}">
      <span class="avatar" style="${photos[p.id] ? `background-image:url('${photos[p.id]}')` : ''}"></span>
      <span class="who"><div class="name">${esc(p.name)}${p.id === V.me ? ' <small>(you)</small>' : ''}</div>
      <div class="cash">${p.cash == null ? (isBot(p.id) ? '🤖 bot' : V.online.includes(p.id) ? 'here' : 'away') : money(p.cash)}${badges.length ? `<span class="badges"><span class="dot"> · </span>${badges.join(' · ')}</span>` : ''}</div></span>
      <span class="owned">${owned.map((i) => `<i style="--g:${colourOf(SPACES[i])}"></i>`).join('')}</span>
      ${p.id === V.me ? '<span class="hint">Tap to change photo</span>' : ''}
      ${g && p.id !== V.me && !p.bankrupt && canTrade() ? '<span class="tradebtn">⇄ Trade</span>' : ''}</button>`;
  }).join('');
}
$('players').addEventListener('click', (e) => {
  const b = e.target.closest('.player');
  if (b && b.dataset.id !== V.me && game()) return openTrade(b.dataset.id);
  if (!b || b.dataset.id !== V.me) return;
  photoFor = b.dataset.id; photoInput.click();
});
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
  photos[photoFor] = cv.toDataURL('image/jpeg', 0.85);
  localStorage.setItem('mono.photo.' + photoFor, photos[photoFor]);
  const pc = pieces.get(photoFor);
  if (pc) pc.mesh.userData.setAvatar(photos[photoFor]);
  renderPlayers();
};

/* ---------- dice ---------- */

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const dieHTML = (n) => `<span class="die">${Array.from({ length: 9 }, (_, k) => `<i${PIPS[n].includes(k) ? ' class="on"' : ''}></i>`).join('')}</span>`;
let rollingUntil = 0;
function diceHTML(d) { return d ? `<span class="dice${performance.now() < rollingUntil ? ' rolling' : ''}">${dieHTML(d[0])}${dieHTML(d[1])}</span>` : ''; }

/* ---------- the action panel ---------- */

function button(label, action, cls = '') {
  return action ? `<button class="act ${cls}" data-act='${JSON.stringify(action)}'>${label}</button>` : '';
}
function renderHud() {
  const hud = $('hud');
  const g = game();
  if (!g && sliding) return; // don't swap the slider out from under a finger
  if (!g) { hud.innerHTML = lobbyHTML(); return; }
  const cur = g.players[g.current];
  const mine = cur.id === V.me;
  const me = meP();
  let msg = '', btns = '';
  const dice = isBot(cur.id) ? '' : diceHTML(g.turn.lastRoll);
  switch (g.phase) {
    case 'over':
      msg = `<b>${g.winner === V.me ? 'You win! 🎉' : esc(nameOf(g.winner)) + ' wins!'}</b>`;
      btns = `<button class="act go" data-new>New game</button><button class="act" data-win>See who won</button>`;
      break;
    case 'preRoll':
      if (mine) {
        msg = me.inJail ? `You’re in bed (${me.jailTurns}/3 tries). Roll a double, pay ${money(50)}, or take an Elvanse.` : (g.turn.doubles ? 'Doubles! Roll again.' : 'Your turn.');
        btns = button(me.inJail ? 'Roll for a double' : 'Roll', legal('roll') && { type: 'roll' }, 'go') +
          button('Pay £50', legal('payJailFine') && { type: 'payJailFine' }) + button('Use Elvanse', legal('useJailCard') && { type: 'useJailCard' });
      } else msg = `${esc(cur.name)}’s turn.`;
      break;
    case 'postRoll':
      msg = mine ? 'Build, mortgage, or end your turn.' : `${esc(cur.name)} is finishing their turn.`;
      if (mine) btns = button('End turn', legal('endTurn') && { type: 'endTurn' }, 'go');
      break;
    case 'buy': {
      const sp = SPACES[g.pendingBuy];
      msg = mine ? `Buy <b>${esc(sp.name)}</b> for ${money(sp.price)}?` : `${esc(cur.name)} is deciding on ${esc(sp.name)}.`;
      if (mine) btns = button('Buy ' + money(sp.price), legal('buy') && { type: 'buy' }, 'go') + button('Auction it', { type: 'decline' }) + `<button class="act ghost" data-show="${sp.index}">Card</button>`;
      break;
    }
    case 'auction': {
      const a = g.auction, sp = SPACES[a.space];
      msg = `Auction: <b>${esc(sp.name)}</b>. ${a.highBidder ? `Top bid ${money(a.highBid)} by ${esc(youOr(a.highBidder))}` : 'No bids yet'}.`;
      if (a.active.includes(V.me)) {
        const cash = me.cash;
        btns = [1, 10, 50, 100].map((k) => a.highBid + k).filter((v) => v <= cash).map((v) => button(money(v), { type: 'bid', amount: v }, 'go')).join('') +
          button('Pass', legal('pass') && { type: 'pass' }) + `<button class="act ghost" data-show="${sp.index}">Card</button>`;
      } else if (me) msg += ' You’re out.';
      break;
    }
    case 'debt': {
      const d = g.debts[0];
      if (d.from === V.me) {
        msg = `You owe ${money(d.amount)} to ${esc(nameOf(d.to))}${d.to ? '' : ''}. ${legal('payDebt') ? '' : 'Mortgage or sell to raise it.'}`;
        btns = button('Pay ' + money(d.amount), legal('payDebt') && { type: 'payDebt' }, 'go') + button('Go bankrupt', legal('bankrupt') && { type: 'bankrupt' }, 'bad') +
          `<button class="act ghost" data-cards>Your cards</button>` + (others().length ? '<button class="act ghost" data-trade>Trade</button>' : '');
      } else msg = `${esc(nameOf(d.from))} owes ${money(d.amount)} and is raising the money.`;
      break;
    }
    case 'mortgageChoice': {
      const c = g.mortgageChoices.find((x) => x.player === V.me);
      if (c) {
        const sp = SPACES[c.space];
        msg = `${esc(sp.name)} came to you mortgaged. Lift it now, or pay 10% interest and keep it mortgaged.`;
        btns = button('Lift for ' + money(sp.price / 2 + Math.ceil(sp.price / 20)), legal('mortgageChoice', { space: c.space, unmortgage: true }) && { type: 'mortgageChoice', space: c.space, unmortgage: true }, 'go') +
          button('Pay ' + money(Math.ceil(sp.price / 20)), { type: 'mortgageChoice', space: c.space, unmortgage: false });
      } else msg = 'Waiting for a mortgage decision.';
      break;
    }
  }
  if (!me && g.phase !== 'over') msg += ' <small>You’re watching this one.</small>';
  if (isBot(cur.id) && ['preRoll', 'postRoll', 'buy'].includes(g.phase)) msg = 'The bots are playing.';
  hud.innerHTML = offersBarHTML() + `<div class="hudrow">${dice}<div class="msg">${msg}</div></div>${btns ? `<div class="btns">${btns}</div>` : ''}${recap.length ? recapHTML() : lastLine ? `<div class="last">${lastLine}</div>` : ''}`;
}
$('hud').addEventListener('click', (e) => {
  if (e.target.closest('[data-new]')) return confirmNew();
  if (e.target.closest('[data-win]')) return showWin(true);
  if (e.target.closest('[data-cards]')) return innerWidth >= 900 ? null : $('stubs').click();
  const s = e.target.closest('[data-show]');
  if (s) return showSpace(Number(s.dataset.show));
  const o = e.target.closest('[data-offer]');
  if (o) return showOffer(Number(o.dataset.offer));
  if (e.target.closest('[data-trade]')) return openTrade();
  const t = e.target.closest('[data-token]');
  if (t) return send({ type: 'pick', token: t.dataset.token });
  if (e.target.closest('[data-limit]')) return send({ type: 'rules', limitedBuildings: !V.rules.limitedBuildings });
  const seat = e.target.closest('[data-seat]');
  if (seat) return send({ type: 'seat', id: seat.dataset.seat, playing: seat.getAttribute('aria-checked') !== 'true' });
  const bots = e.target.closest('[data-bots]');
  if (bots) return send({ type: 'bots', count: Number(bots.dataset.bots) });
  if (e.target.closest('[data-start]')) return send({ type: 'start' });
});

/* ---------- lobby ---------- */

// the bot intelligence slider: the label follows the thumb, the server hears on release
let sliding = false;
// bands from bot-against-bot games: most of the difference in strength is above 50%
const skillNote = (pct) => (pct === 100 ? 'At their best: always the best move they can find' : pct >= 85 ? 'Hard: the odd slip'
  : pct >= 65 ? 'Medium: some good moves, some slips' : pct >= 40 ? 'Easy: as many bad ideas as good ones' : 'Hopeless: mostly bad ideas');
$('hud').addEventListener('input', (e) => {
  if (!e.target.matches('[data-skill]')) return;
  sliding = true;
  const pct = Number(e.target.value);
  e.target.style.setProperty('--v', pct + '%');
  e.target.setAttribute('aria-valuetext', `${pct}%, ${skillNote(pct)}`);
  $('skillpct').textContent = pct + '%';
  $('skillnote').textContent = skillNote(pct);
});
$('hud').addEventListener('change', (e) => {
  if (!e.target.matches('[data-skill]')) return;
  sliding = false;
  send({ type: 'skill', skill: Number(e.target.value) / 100 });
});

function lobbyHTML() {
  const playing = (id) => V.seats.includes(id);
  const taken = (t) => Object.entries(V.picks).find(([, v]) => v === t);
  const tokens = V.tokens.map((t) => {
    const by = taken(t);
    const cls = by ? (by[0] === V.me ? 'picked' : 'taken') : '';
    return `<button class="token ${cls}" data-token="${t}" ${(by && by[0] !== V.me) || !playing(V.me) ? 'disabled' : ''} style="${by ? `--c:${colourFor(by[0])}` : ''}">
      <span class="emoji">${TOKEN_LABEL[t][0]}</span><span>${TOKEN_LABEL[t][1]}</span>${by && by[0] !== V.me ? `<small>${esc(nameOf(by[0]))}</small>` : ''}</button>`;
  }).join('');
  const people = [...V.people].sort((a, b) => (b.id === V.me) - (a.id === V.me)).map((p) => {
    const where = p.id === V.me ? 'You' : V.online.includes(p.id) ? 'Here now' : 'Not here yet, can join any time';
    return `<button type="button" class="rule seat" role="switch" aria-checked="${playing(p.id)}" data-seat="${p.id}" style="--c:${p.colour}">
      <span class="avatar" style="${photos[p.id] ? `background-image:url('${photos[p.id]}')` : ''}"></span>
      <span><b>${esc(p.name)}</b><small>${playing(p.id) ? where : 'Sitting this one out'}</small></span><i class="switch"></i></button>`;
  }).join('');
  const bots = V.bots.filter((b) => playing(b.id));
  const pct = Math.round(V.skill * 100);
  const canAdd = bots.length < V.bots.length && V.seats.length < V.maxSeats;
  const canDrop = bots.length > 0 && V.seats.length > 2;
  return `<div class="lobby"><h2>New game</h2>
    <div class="seats">${people}
      <div class="rule botrow"><span class="botpics">${bots.length ? bots.map((b) => `<span class="avatar" style="--c:${b.colour};background-image:url('${photos[b.id]}')"></span>`).join('') : '<span class="avatar none">🤖</span>'}</span>
        <span><b>${bots.length ? `${bots.length} bot${bots.length > 1 ? 's' : ''}` : 'No bots'}</b><small>${bots.length ? listOf(bots.map((b) => esc(b.name))) : 'Add up to 3 to play against'}</small></span>
        <span class="stepper"><button type="button" data-bots="${bots.length - 1}" aria-label="Remove a bot" ${canDrop ? '' : 'disabled'}>−</button><button type="button" data-bots="${bots.length + 1}" aria-label="Add a bot" ${canAdd ? '' : 'disabled'}>+</button></span>
        ${bots.length ? `<label class="skill"><span><b>Bot intelligence</b><b id="skillpct">${pct}%</b></span>
          <input type="range" min="0" max="100" step="5" value="${pct}" data-skill style="--v:${pct}%" aria-valuetext="${pct}%, ${skillNote(pct)}">
          <small id="skillnote">${skillNote(pct)}</small></label>` : ''}</div></div>
    <p>${playing(V.me) ? 'Pick your piece.' : 'You’re sitting out, so you’ll be watching.'}</p>
    <div class="tokens">${tokens}</div>
    <button type="button" class="rule" role="switch" aria-checked="${!V.rules.limitedBuildings}" data-limit>
      <span><b>Unlimited houses and hotels</b><small>${V.rules.limitedBuildings ? 'Off: the bank has 32 houses and 12 hotels' : 'On: the bank never runs out'}</small></span><i class="switch"></i></button>
    <button class="act go wide" data-start>Start with ${V.seats.length} players</button>
    <p class="small">UK rules with £2,000 each, £200 for passing GO. Unpicked pieces are handed out.</p></div>`;
}

/* ---------- popups: a tile's card, a drawn card, confirm ---------- */

const pop = $('pop');
function openPop(html) { pop.innerHTML = `<div class="popcard">${html}</div>`; pop.hidden = false; }
pop.addEventListener('click', (e) => {
  if (e.target.closest('[data-new-yes]')) { send({ type: 'newGame' }); pop.hidden = true; return; }
  if (e.target.closest('[data-act]')) return;
  if (e.target.closest('.offer') && !e.target.closest('[data-closeoffer]')) return;
  pop.hidden = true;
});
function showSpace(i) {
  const sp = SPACES[i];
  if (['property', 'station', 'utility'].includes(sp.kind)) {
    const pr = game() && game().props[i];
    const who = pr && pr.owner ? `<p class="popnote">Owned by ${esc(youOr(pr.owner))}${pr.buildings === 5 ? ' · hotel' : pr.buildings ? ` · ${pr.buildings} house${pr.buildings > 1 ? 's' : ''}` : ''}</p>` : '<p class="popnote">Not owned yet</p>';
    openPop(`<div class="popdeed">${deedHTML(i)}</div>${who}`);
  } else {
    const sub = sp.kind === 'tax' ? 'Pay ' + money(sp.amount) : sp.kind === 'chance' || sp.kind === 'chest' ? 'Take a card' : sp.sub || '';
    openPop(`<div class="note-card"><b>${esc(sp.kind === 'chest' ? 'Community Chest' : sp.name)}</b><span>${esc(sub)}</span></div>`);
  }
}
function showDrawn(e) {
  const deck = e.deck === 'chance' ? 'Chance' : 'Community Chest';
  openPop(`<div class="drawn ${e.deck}"><img src="${deckPic(e.deck)}" alt=""><small>${esc(youOr(e.player))} drew</small><b>${deck}</b><p>${esc(e.text)}</p><span class="tapclose">Tap to close</span></div>`);
}
function confirmNew() {
  const g = game();
  if (g && g.phase === 'over') return send({ type: 'newGame' });
  openPop(`<div class="note-card"><b>Start a new game?</b><span>This game ends for everyone.</span><div class="btns"><button class="act bad" data-new-yes>End it</button><button class="act">Keep playing</button></div></div>`);
}
$('menu').onclick = () => (game() ? confirmNew() : null);

/* ---------- event log ---------- */

let lastLine = '';
const log = [];
function describe(e) {
  const who = e.player && youOr(e.player);
  const sp = (i) => esc(SPACES[i].name);
  switch (e.type) {
    case 'rolled': return `${who} rolled ${e.dice[0]} + ${e.dice[1]}`;
    case 'passedGo': return `${who} passed GO, +${money(e.amount)}`;
    case 'bought': return `${who} bought ${sp(e.space)} for ${money(e.amount)}`;
    case 'paid': return `${youOr(e.from)} paid ${e.to ? esc(youOr(e.to).replace(/^You$/, 'you')) + ' ' : ''}${money(e.amount)}${e.reason === 'rent' ? ' rent' : e.reason && e.reason !== 'card' ? ' (' + esc(e.reason) + ')' : ''}${e.fine && game() && game().options.freeParking ? ' into the pot' : ''}`;
    case 'potWon': return `${who} landed on Free parking and scooped ${money(e.amount)} 💰`;
    case 'jailed': return `${who} went to bed 😴`;
    case 'threeDoubles': return `${who} rolled three doubles`;
    case 'leftJail': return `${who} got out of bed${e.how === 'card' ? ' with an Elvanse' : e.how === 'paid' || e.how === 'fine' ? ' for £50' : ' with a double'}`;
    case 'card': return `${who} drew “${esc(e.text)}”`;
    case 'auctionStart': return `${sp(e.space)} is up for auction`;
    case 'auctionWon': return `${who} won ${sp(e.space)} for ${money(e.amount)}`;
    case 'auctionUnsold': return `Nobody bid on ${sp(e.space)}`;
    case 'built': return `${who} built ${e.buildings === 5 ? 'a hotel' : 'a house'} on ${sp(e.space)}`;
    case 'sold': return `${who} sold a building on ${sp(e.space)}`;
    case 'mortgaged': return `${who} mortgaged ${sp(e.space)}`;
    case 'unmortgaged': return `${who} unmortgaged ${sp(e.space)}`;
    case 'bankrupt': return `${who} went bankrupt`;
    case 'gameOver': return `${esc(youOr(e.winner))} won the game!`;
    case 'started': return 'New game! Good luck 🐶';
    case 'abandoned': return `${esc(youOr(e.by))} ended the game`;
    case 'tradeProposed': return `${esc(youOr(e.from))} sent ${esc(youOr(e.to).replace(/^You$/, 'you'))} ${e.counter ? 'a counter-offer' : 'a trade offer'}`;
    case 'tradeDone': { const [a, b] = e.to === V.me ? [e.to, e.from] : [e.from, e.to]; return `${esc(youOr(a))} and ${esc(youOr(b).replace(/^You$/, 'you'))} traded 🤝`; }
    case 'tradeDeclined': return e.countered ? '' : 'Trade offer declined';
    case 'tradeCancelled': return 'Trade offer withdrawn';
  }
  return '';
}
// What the bots got up to while you weren't looking: what touched you first, then what
// they bought, built and lost. Cleared when you next roll. The log has every move.
let recap = [];
function noteRecap(events) {
  const botsTurn = prev && isBot(prev.players[prev.current].id);
  for (const e of events) {
    if (['started', 'abandoned', 'gameOver'].includes(e.type) || (e.type === 'rolled' && (e.player === V.me || (!meP() && !isBot(e.player))))) recap = [];
    else if (botsTurn) recap.push(e);
  }
}
function recapHTML() {
  const out = [];
  const sites = (list) => listOf(list.map((e) => esc(SPACES[e.space].name)));
  const isMe = (id) => id === V.me;
  const paidYou = {}, youPaid = {};
  for (const e of recap) if (e.type === 'paid') {
    if (isMe(e.to)) paidYou[e.from] = (paidYou[e.from] || 0) + e.amount;
    if (isMe(e.from) && e.to) youPaid[e.to] = (youPaid[e.to] || 0) + e.amount;
  }
  for (const [id, n] of Object.entries(paidYou)) out.push(`<b>${esc(nameOf(id))} paid you ${money(n)}</b>`);
  for (const [id, n] of Object.entries(youPaid)) out.push(`<b>You paid ${esc(nameOf(id))} ${money(n)}</b>`);
  for (const e of recap) if (['bankrupt', 'potWon', 'tradeDone'].includes(e.type)) out.push(describe(e));
  for (const b of V.bots) {
    const own = (...types) => recap.filter((e) => e.player === b.id && types.includes(e.type));
    const bits = [];
    const got = own('bought', 'auctionWon'), built = own('built'), sold = own('sold', 'soldGroup'), mort = own('mortgaged');
    if (got.length) bits.push('bought ' + sites(got));
    if (built.length) {
      // the last thing built on each site says where it ended up
      const now = Object.values(Object.fromEntries(built.map((e) => [e.space, e])));
      bits.push('built on ' + listOf(now.map((e) => `${esc(SPACES[e.space].name)} (${e.buildings === 5 ? 'hotel' : e.buildings + (e.buildings > 1 ? ' houses' : ' house')})`)));
    }
    if (sold.length) bits.push('sold buildings');
    if (mort.length) bits.push('mortgaged ' + sites(mort));
    if (bits.length) out.push(`${esc(b.name)} ${listOf(bits)}`);
  }
  return out.length ? `<div class="recap"><small>While the bots played</small>${out.map((l) => `<p>${l}</p>`).join('')}</div>` : '';
}
function renderLog() {
  $('log').innerHTML = log.slice(-40).reverse().map((l) => `<li>${l}</li>`).join('');
}
const toasts = $('toasts');
function toast(text) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = text;
  toasts.append(el);
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3000);
}

/* ---------- trading ---------- */

// The trade screen: pick what each side puts in (cash, sites, Elvanse cards), send it,
// and the other player accepts, declines or sends a counter-offer back. The engine
// checks every rule again (no sites from a group with buildings; a mortgaged site is
// lifted as part of the deal, and the offer says which of the two pays for that).
const tradeEl = $('trade');
let T = null;           // the offer being written: { to, give, get, lift, counter }
let viewing = null;     // id of the offer open in the reader
const seenOffers = new Set();
const blank = () => ({ cash: 0, spaces: [], jailCards: [] });
const others = () => (game() ? game().players.filter((p) => p.id !== V.me && !p.bankrupt) : []);
const canTrade = () => game() && game().phase !== 'over' && meP() && !meP().bankrupt;
const ownedBy = (pid) => Object.entries(game().props).filter(([, pr]) => pr.owner === pid).map(([i]) => Number(i)).sort((a, b) => a - b);
// sites in a colour group with any houses can't change hands until they're sold
const hasHouses = (i) => SPACES[i].kind === 'property' && SPACES.some((s, k) => s.kind === 'property' && s.group === SPACES[i].group && game().props[k].buildings);
const blocked = hasHouses;
const liftCost = (i) => SPACES[i].price / 2 + Math.ceil(SPACES[i].price / 20); // mortgage + 10%

function chipHTML(i, { on = false, pick = null, off = false } = {}) {
  const sp = SPACES[i];
  const pr = game().props[i];
  const tag = off ? '<em>Has houses</em>' : pr.mortgaged ? '<em>Mortgaged</em>' : `<small>${money(sp.price)}</small>`;
  const why = 'Sell the houses on this colour group first';
  const attrs = pick && !off ? `data-pick="${pick}" data-space="${i}"` : '';
  return `<${pick ? 'button type="button"' : 'div'} class="tchip${on ? ' on' : ''}${off ? ' off' : ''}${pr.mortgaged ? ' mort' : ''}" ${attrs} style="--g:${colourOf(sp)}" ${off ? `disabled title="${why}"` : ''}>
    <i></i><span>${esc(sp.name)}</span>${tag}</${pick ? 'button' : 'div'}>`;
}
const pillHTML = (id, { on = false, pick = null } = {}) => `<${pick ? `button type="button" data-pick="${pick}" data-card="${id}"` : 'div'} class="tchip pill${on ? ' on' : ''}" style="--g:#b9a3e6"><i>💊</i><span>Elvanse card</span><small>Get out of bed free</small></${pick ? 'button' : 'div'}>`;

function sideHTML(key, pid) {
  const side = T[key];
  const p = playerById(pid);
  const spaces = ownedBy(pid);
  const who = pid === V.me ? 'You give' : `${esc(p.name)} gives`;
  return `<section class="tside" style="--c:${colourFor(pid)}">
    <header><span class="avatar" style="${photos[pid] ? `background-image:url('${photos[pid]}')` : ''}"></span><b>${who}</b><small>has ${money(p.cash)}</small></header>
    <label class="tcash"><span>£</span><input type="number" inputmode="numeric" min="0" max="${p.cash}" step="10" value="${side.cash || ''}" placeholder="0" data-cash="${key}" aria-label="${who}: cash">
      <button type="button" data-bump="${key}" data-by="-50">−50</button><button type="button" data-bump="${key}" data-by="50">+50</button></label>
    <div class="tchips">${spaces.map((i) => chipHTML(i, { on: side.spaces.includes(i), pick: key, off: blocked(i) })).join('')}
      ${p.jailCards.map((c) => pillHTML(c, { on: side.jailCards.includes(c), pick: key })).join('')}
      ${!spaces.length && !p.jailCards.length ? '<p class="tnone">No properties yet</p>' : ''}</div>
  </section>`;
}

function summary(side) {
  const bits = [];
  if (side.cash) bits.push(money(side.cash));
  for (const i of side.spaces) bits.push(esc(SPACES[i].name));
  if (side.jailCards.length) bits.push(side.jailCards.length > 1 ? `${side.jailCards.length} Elvanse cards` : 'an Elvanse card');
  return bits.length ? bits.join(', ') : 'nothing';
}

function openTrade(to, counterOf = null) {
  if (!canTrade()) return;
  const list = others();
  if (!list.length) return;
  T = { to: to || list[0].id, give: blank(), get: blank(), lift: {}, counter: null };
  if (counterOf) {
    // start the counter from the offer as it stands, seen from your side
    const t = game().trades.find((x) => x.id === counterOf);
    if (t) T = { to: t.from, give: structuredClone(t.get), get: structuredClone(t.give), lift: { ...(t.lift || {}) }, counter: t.id };
  }
  pop.hidden = true;
  renderTrade();
  tradeEl.hidden = false;
}
function closeTrade() { T = null; tradeEl.hidden = true; }

function renderTrade() {
  if (!T) return;
  if (!playerById(T.to) || playerById(T.to).bankrupt) return closeTrade();
  // drop anything that has changed hands since you picked it
  for (const [key, pid] of [['give', V.me], ['get', T.to]]) {
    const s = T[key], p = playerById(pid);
    s.spaces = s.spaces.filter((i) => game().props[i].owner === pid && !blocked(i));
    s.jailCards = s.jailCards.filter((c) => p.jailCards.includes(c));
    s.cash = Math.min(s.cash, p.cash);
  }
  const them = playerById(T.to);
  const tabs = others().length > 1 && !T.counter
    ? `<div class="ttabs">${others().map((p) => `<button type="button" class="${p.id === T.to ? 'on' : ''}" data-to="${p.id}" style="--c:${colourFor(p.id)}">${esc(p.name)}</button>`).join('')}</div>` : '';
  tradeEl.innerHTML = `<div class="tpanel" role="dialog" aria-label="Trade">
    <div class="thead"><h2>${T.counter ? `Counter ${esc(them.name)}’s offer` : `Trade with ${esc(them.name)}`}</h2><button type="button" class="tclose" data-tclose aria-label="Close">✕</button></div>
    ${tabs}
    <div class="tsides">${sideHTML('give', V.me)}<div class="tswap" aria-hidden="true">⇄</div>${sideHTML('get', T.to)}</div>
    <div class="tfoot"><div class="tlift"></div><p class="tsum"></p><div class="btns"><button type="button" class="act" data-tclose>Cancel</button><button type="button" class="act go" data-send>${T.counter ? 'Send counter-offer' : 'Send offer'}</button></div></div>
  </div>`;
  updateTradeSummary();
}
function updateTradeSummary() {
  const sum = tradeEl.querySelector('.tsum');
  if (!sum) return;
  const them = playerById(T.to);
  const empty = !T.give.cash && !T.get.cash && !T.give.spaces.length && !T.get.spaces.length && !T.give.jailCards.length && !T.get.jailCards.length;
  sum.innerHTML = empty ? 'Tap what each of you puts in.' :
    `You give <b>${summary(T.give)}</b> and get <b>${summary(T.get)}</b> from ${esc(them.name)}.`;
  // every mortgaged site in the deal is lifted on the spot; someone has to pay for it
  const inDeal = [...T.give.spaces, ...T.get.spaces].filter((i) => game().props[i].mortgaged);
  for (const k of Object.keys(T.lift)) if (!inDeal.includes(Number(k))) delete T.lift[k];
  for (const i of inDeal) if (T.lift[i] !== V.me && T.lift[i] !== T.to) T.lift[i] = T.give.spaces.includes(i) ? T.to : V.me; // receiver by default
  tradeEl.querySelector('.tlift').innerHTML = inDeal.map((i) => `<div class="tliftrow">
      <span><b>${esc(SPACES[i].name)}</b> is mortgaged. Lifting it costs <b>${money(liftCost(i))}</b>. Who pays?</span>
      <div class="seg">${[V.me, T.to].map((pid) => `<button type="button" class="${T.lift[i] === pid ? 'on' : ''}" data-lift="${i}" data-payer="${pid}" style="--c:${colourFor(pid)}">${pid === V.me ? 'You' : esc(them.name)}</button>`).join('')}</div>
    </div>`).join('');
  const short = [[V.me, T.give, T.get], [T.to, T.get, T.give]].find(([pid, out, inn]) => {
    const owed = inDeal.filter((i) => T.lift[i] === pid).reduce((a, i) => a + liftCost(i), 0);
    return owed && playerById(pid).cash - out.cash + inn.cash < owed;
  });
  if (short) sum.innerHTML += `<br><small>${short[0] === V.me ? 'You can’t' : `${esc(them.name)} can’t`} afford to lift ${inDeal.length > 1 ? 'those mortgages' : 'that mortgage'}.</small>`;
  tradeEl.querySelector('[data-send]').disabled = empty || !!short;
}
tradeEl.addEventListener('click', (e) => {
  if (e.target === tradeEl || e.target.closest('[data-tclose]')) return closeTrade();
  const to = e.target.closest('[data-to]');
  if (to) { T.to = to.dataset.to; T.get = blank(); return renderTrade(); }
  const pick = e.target.closest('[data-pick]');
  if (pick) {
    const side = T[pick.dataset.pick];
    const [list, v] = pick.dataset.space != null ? [side.spaces, Number(pick.dataset.space)] : [side.jailCards, pick.dataset.card];
    const k = list.indexOf(v);
    if (k >= 0) list.splice(k, 1); else list.push(v);
    pick.classList.toggle('on', k < 0);
    return updateTradeSummary();
  }
  const lift = e.target.closest('[data-lift]');
  if (lift) { T.lift[lift.dataset.lift] = lift.dataset.payer; return updateTradeSummary(); }
  const bump = e.target.closest('[data-bump]');
  if (bump) {
    const key = bump.dataset.bump;
    const max = playerById(key === 'give' ? V.me : T.to).cash;
    T[key].cash = Math.max(0, Math.min(max, (T[key].cash || 0) + Number(bump.dataset.by)));
    tradeEl.querySelector(`[data-cash="${key}"]`).value = T[key].cash || '';
    return updateTradeSummary();
  }
  if (e.target.closest('[data-send]')) {
    const offer = { give: T.give, get: T.get, lift: T.lift };
    act(T.counter ? { type: 'counterTrade', id: T.counter, ...offer } : { type: 'proposeTrade', to: T.to, ...offer });
    closeTrade();
  }
});
tradeEl.addEventListener('input', (e) => {
  const key = e.target.dataset.cash;
  if (!key) return;
  const max = playerById(key === 'give' ? V.me : T.to).cash;
  T[key].cash = Math.max(0, Math.min(max, Math.floor(Number(e.target.value) || 0)));
  updateTradeSummary();
});
tradeEl.addEventListener('change', (e) => { const key = e.target.dataset.cash; if (key) e.target.value = T[key].cash || ''; });

// reading an offer: what you'd get, what you'd give, and the three answers
function offerHTML(t) {
  const mineOut = t.from === V.me;
  const them = playerById(mineOut ? t.to : t.from);
  const youGet = mineOut ? t.get : t.give, youGive = mineOut ? t.give : t.get;
  const list = (side) => {
    const items = [side.cash ? `<div class="tchip cash"><i>£</i><span>${money(side.cash)}</span><small>cash</small></div>` : '',
      ...side.spaces.map((i) => chipHTML(i)), ...side.jailCards.map((c) => pillHTML(c))].filter(Boolean);
    return items.length ? items.join('') : '<p class="tnone">Nothing</p>';
  };
  const canAccept = legal('acceptTrade', { id: t.id });
  const btns = mineOut
    ? `<button type="button" class="act" data-act='${JSON.stringify({ type: 'cancelTrade', id: t.id })}'>Withdraw offer</button><button type="button" class="act ghost" data-closeoffer>Close</button>`
    : `<button type="button" class="act go" ${canAccept ? `data-act='${JSON.stringify({ type: 'acceptTrade', id: t.id })}'` : 'disabled'}>Accept</button>
       <button type="button" class="act" data-counter="${t.id}">Counter</button>
       <button type="button" class="act bad" data-act='${JSON.stringify({ type: 'declineTrade', id: t.id })}'>Decline</button>`;
  return `<div class="offer" style="--c:${colourFor(them.id)}">
    <header><span class="avatar" style="${photos[them.id] ? `background-image:url('${photos[them.id]}')` : ''}"></span>
      <b>${mineOut ? `Your offer to ${esc(them.name)}` : `${esc(them.name)} ${t.counterOf ? 'sent a counter-offer' : 'wants to trade'}`}</b></header>
    <div class="ocols"><div><h3>You get</h3><div class="tchips">${list(youGet)}</div></div><div><h3>You give</h3><div class="tchips">${list(youGive)}</div></div></div>
    ${Object.entries(t.lift || {}).map(([i, pid]) => `<p class="oliftnote">🏦 <b>${pid === V.me ? 'You pay' : `${esc(nameOf(pid))} pays`} ${money(liftCost(Number(i)))}</b> to lift the mortgage on ${esc(SPACES[i].name)}.</p>`).join('')}
    ${!mineOut && !canAccept ? '<p class="onote">You can accept once the current step (auction, buying) is done.</p>' : ''}
    ${mineOut ? `<p class="onote">Waiting for ${esc(them.name)} to answer.</p>` : ''}
    <div class="btns">${btns}</div></div>`;
}
function showOffer(id) {
  const t = game().trades.find((x) => x.id === id);
  if (!t) return;
  viewing = id;
  openPop(offerHTML(t));
  pop.firstChild.classList.add('wide');
}
function refreshOffer() {
  if (viewing == null || pop.hidden) { viewing = null; return; }
  const t = game() && game().trades.find((x) => x.id === viewing);
  if (!t) { pop.hidden = true; viewing = null; return; }
  pop.firstChild.innerHTML = offerHTML(t);
}
pop.addEventListener('click', (e) => {
  const c = e.target.closest('[data-counter]');
  if (c) { e.stopPropagation(); viewing = null; return openTrade(null, Number(c.dataset.counter)); }
}, true);

// the strip above the action panel listing open offers
function offersBarHTML() {
  const g = game();
  if (!g || !g.trades.length) return '';
  return g.trades.filter((t) => t.to === V.me || t.from === V.me).map((t) => {
    const inbound = t.to === V.me;
    const other = inbound ? t.from : t.to;
    return `<button type="button" class="offerbar${inbound ? ' in' : ''}" data-offer="${t.id}" style="--c:${colourFor(other)}">
      <span>${inbound ? `🤝 <b>${esc(nameOf(other))}</b> sent you an offer` : `Offer sent to <b>${esc(nameOf(other))}</b>, waiting…`}</span><u>${inbound ? 'Look' : 'View'}</u></button>`;
  }).join('');
}

function onTradeState(events) {
  const g = game();
  if (!g) { closeTrade(); return; }
  if (T) renderTrade();
  refreshOffer();
  // a new offer for you pops straight up
  for (const t of g.trades) {
    if (seenOffers.has(t.id)) continue;
    seenOffers.add(t.id);
    const fresh = events.some((e) => e.type === 'tradeProposed' && e.id === t.id);
    if (fresh && t.to === V.me && !T && pop.hidden) showOffer(t.id);
  }
}

/* ---------- state ---------- */

/* ---------- win screen + confetti ---------- */

// When the last rival goes bankrupt everyone sees who won, with confetti fired out of
// both bottom corners. "See the board" hides it; the action panel can bring it back.
const winEl = $('win');
const confettiCv = $('confetti');
let winShown = false;   // showing now
let winSeen = false;    // already shown for this finished game
function winHTML(g) {
  const w = playerById(g.winner);
  const mine = g.winner === V.me;
  const owned = Object.values(g.props).filter((pr) => pr.owner === w.id);
  const houses = owned.reduce((n, pr) => n + (pr.buildings === 5 ? 0 : pr.buildings), 0);
  const hotels = owned.filter((pr) => pr.buildings === 5).length;
  const out = listOf(g.eliminated.map((id) => esc(youOr(id).replace(/^You$/, 'you'))));
  const beat = g.eliminated.length > 1 ? 'outlasted' : 'bankrupted';
  const stat = (n, label) => `<div><b>${n}</b><span>${label}</span></div>`;
  return `<div class="wincard" style="--c:${colourFor(w.id)}">
    <div class="winpics"><span class="avatar big" style="${photos[w.id] ? `background-image:url('${photos[w.id]}')` : ''}"><i>👑</i></span><img class="windog" src="/gate-dog.gif" alt="" data-again></div>
    <small>Game over</small>
    <h2>${mine ? 'You win!' : esc(w.name) + ' wins!'}</h2>
    <p>${mine ? `You ${beat} ${out}.` : `${esc(w.name)} ${beat} ${out}.`} ${mine ? 'Dance it out 🐶' : 'Next time! 🐶'}</p>
    <div class="winstats">${stat(money(w.cash), 'cash')}${stat(owned.length, owned.length === 1 ? 'property' : 'properties')}${stat(houses + hotels, hotels ? `house${houses === 1 ? '' : 's'} & hotels` : houses === 1 ? 'house' : 'houses')}</div>
    <div class="btns"><button class="act go" data-new>New game</button><button class="act" data-board>See the board</button></div>
  </div>`;
}
function showWin(party = true) {
  const g = game();
  if (!g || g.phase !== 'over' || !g.winner) return;
  winEl.innerHTML = winHTML(g);
  winEl.style.setProperty('--c', colourFor(g.winner));
  winEl.hidden = false;
  winShown = winSeen = true;
  if (party) setTimeout(fireConfetti, 250);
}
function hideWin() { winEl.hidden = true; winShown = false; }
winEl.addEventListener('click', (e) => {
  if (e.target.closest('[data-new]')) { hideWin(); return send({ type: 'newGame' }); }
  if (e.target.closest('[data-again]')) return fireConfetti();
  if (e.target.closest('[data-board]') || e.target === winEl) hideWin();
});

const CONFETTI = ['#8b5cf6', '#ec4899', '#facc15', '#22d3ee', '#4ade80', '#fb923c', '#f87171', '#ffffff'];
const bits = [];
let confettiRaf = 0, confettiLast = 0;
function burst(x, y, angle, spread, count, speed) {
  for (let k = 0; k < count; k++) {
    const a = angle + (Math.random() - 0.5) * spread;
    const v = speed * (0.55 + Math.random() * 0.6);
    bits.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      w: 7 + Math.random() * 7, h: 4 + Math.random() * 5, round: Math.random() < 0.2,
      spin: Math.random() * 6.3, vspin: (Math.random() - 0.5) * 14, flip: Math.random() * 6.3, vflip: 4 + Math.random() * 8,
      colour: CONFETTI[(Math.random() * CONFETTI.length) | 0], life: 0,
    });
  }
}
function fireConfetti() {
  const W = innerWidth, H = innerHeight, sp = Math.max(W, H) * 1.5;
  const n = matchMedia('(prefers-reduced-motion: reduce)').matches ? 40 : W < 600 ? 110 : 170;
  const waves = [0, 450, 900];
  waves.forEach((t, k) => setTimeout(() => {
    burst(0, H, -Math.PI / 3.1, 0.7, n * (k ? 0.5 : 1), sp);
    burst(W, H, -Math.PI + Math.PI / 3.1, 0.7, n * (k ? 0.5 : 1), sp);
    if (k === 1) burst(W / 2, -20, Math.PI / 2, 2.2, n * 0.6, sp * 0.25);
    if (!confettiRaf) { confettiLast = performance.now(); confettiRaf = requestAnimationFrame(drawConfetti); }
  }, t));
}
function drawConfetti(now) {
  const dt = Math.min(0.033, (now - confettiLast) / 1000);
  confettiLast = now;
  const dpr = Math.min(devicePixelRatio, 2), W = innerWidth, H = innerHeight;
  if (confettiCv.width !== W * dpr || confettiCv.height !== H * dpr) { confettiCv.width = W * dpr; confettiCv.height = H * dpr; }
  const ctx = confettiCv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  for (let k = bits.length - 1; k >= 0; k--) {
    const b = bits[k];
    b.life += dt;
    const drag = Math.exp(-dt * (b.vy > 0 ? 2.6 : 1.4)); // air slows them, more once they tumble down
    b.vx *= drag; b.vy = b.vy * drag + 900 * dt;
    b.vy = Math.min(b.vy, 260 + 40 * Math.sin(b.flip));
    b.x += (b.vx + Math.sin(b.life * 3 + b.spin) * 30) * dt; b.y += b.vy * dt;
    b.spin += b.vspin * dt; b.flip += b.vflip * dt;
    if (b.y > H + 30 || b.life > 9) { bits.splice(k, 1); continue; }
    ctx.save();
    ctx.translate(b.x, b.y); ctx.rotate(b.spin); ctx.scale(1, Math.cos(b.flip));
    ctx.globalAlpha = Math.min(1, (9 - b.life) * 2);
    ctx.fillStyle = b.colour;
    if (b.round) { ctx.beginPath(); ctx.arc(0, 0, b.h * 0.8, 0, 6.3); ctx.fill(); } else ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.restore();
  }
  confettiRaf = bits.length ? requestAnimationFrame(drawConfetti) : 0;
  if (!bits.length) ctx.clearRect(0, 0, W, H);
}

function onState(m) {
  prev = V && V.game;
  V = m;
  // the server's own numbers win (e.g. the Oyster fare is an engine option)
  for (const sp of m.spaces) if (SPACES[sp.index] && sp.amount != null) SPACES[sp.index].amount = sp.amount;
  if (!m.game) { for (const pc of pieces.values()) scene.remove(pc.mesh); pieces.clear(); }
  syncPieces();
  if (m.events.some((e) => e.type === 'started')) for (const pc of pieces.values()) { pc.path = []; pc.shown = 0; }
  placeBots();
  noteRecap(m.events);
  const personRolled = m.events.some((e) => e.type === 'rolled' && !isBot(e.player));
  if (personRolled) rollingUntil = performance.now() + 500;
  // let the dice tumble before the pieces set off
  const go = () => queueMoves(m.events, prev);
  if (personRolled) setTimeout(go, 500); else go();
  for (const e of m.events) {
    const line = describe(e);
    if (line) { log.push(line); lastLine = line; }
    if (e.type === 'card' && !isBot(e.player)) setTimeout(() => showDrawn(e), 900);
    if (e.type === 'tradeDeclined' && !((prev && prev.trades) || []).some((t) => t.id === e.id && [t.from, t.to].includes(V.me))) continue; // not your offer
    if (['gameOver', 'bankrupt', 'started', 'abandoned', 'tradeDone', 'tradeDeclined', 'potWon'].includes(e.type) && line) toast(line);
  }
  if (m.events.some((e) => e.type === 'started' || e.type === 'abandoned')) { pop.hidden = true; }
  $('menu').hidden = !m.game;
  syncBuildings();
  syncPot();
  syncOwners();
  renderPlayers();
  renderDeeds();
  renderHud();
  renderLog();
  onTradeState(m.events);
  const g = m.game;
  if (!g || g.phase !== 'over') { winSeen = false; if (winShown) hideWin(); }
  else if (m.events.some((e) => e.type === 'gameOver')) setTimeout(() => showWin(true), 700); // once the last move settles
  else if (!winSeen) showWin(true); // opening the page on a finished game
  if (performance.now() < rollingUntil) setTimeout(renderHud, 520);
}

connect();
