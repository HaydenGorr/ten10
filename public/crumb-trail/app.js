import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { biscuit, cellPos, createDog, setTable, STEP, THICK } from '/crumb-trail/bakery.js';
import { choices, drop, lift, owner, start } from '/crumb-trail/rules.js';

// MOCKUP: one screen plays both sides and nothing is saved.
// ?moves=5>6>7,... opens part-way through: each move is the stack's cell, then where each biscuit goes.
const NAME = { H: 'Hayden', R: 'Rachel' };
const ICON = {
  H: '<svg viewBox="0 0 24 24"><path d="M7 10C6 4 0 6 2.500 12 0 18 6 20 7 14h10c1 6 7 4 4.500-2C24 6 18 4 17 10z"/></svg>',
  R: '<svg viewBox="0 0 24 24"><path d="M12 21C-3 11 5 0 12 7c7-7 15 4 0 14z"/></svg>',
  N: '',
};
const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let game = start(), before = null;
for (const m of (new URLSearchParams(location.search).get('moves') || '').split(',').filter(Boolean)) {
  const [from, ...to] = m.split('>').map(Number);
  before = game; game = lift(game, from);
  for (const c of to) game = drop(game, c);
}

/* ---------- scene ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
$('stage').append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#ffd84f');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .55;
const sun = new THREE.DirectionalLight('#fff0cf', 2.6);
sun.position.set(-11, 18, -6.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 4;
scene.add(sun);
setTable(scene);
const dog = createDog(); dog.position.set(-2.55, 1.96, -5.15); dog.rotation.order = 'YXZ'; scene.add(dog);

const pieces = new Map();
for (const s of [...game.stacks, game.left.H, game.left.R, game.carry?.ids || []]) for (const id of s) { const b = biscuit(id); pieces.set(id, b); scene.add(b); }
const glows = Array.from({ length: 16 }, (_, c) => {
  const m = new THREE.Mesh(new THREE.RingGeometry(.57, .74, 56), new THREE.MeshBasicMaterial({ color: '#ff9d00', transparent: true, depthWrite: false }));
  const [x, z] = cellPos(c); m.rotation.x = -Math.PI / 2; m.position.set(x, .12, z); scene.add(m); return m;
});

const camera = new THREE.PerspectiveCamera(28, 1, .1, 120);
const orbit = new OrbitControls(camera, renderer.domElement);
Object.assign(orbit, { enablePan: false, enableDamping: !calm, minDistance: 9, maxDistance: 46, maxPolarAngle: 1.4 });
let above = false;
// Pull back until everything that matters fits between the panels.
function fit() {
  const w = innerWidth, h = innerHeight, slim = w < 700;
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  const pitch = above ? 1.565 : slim ? 1.02 : .88, dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
  const pad = slim ? { t: 140, b: 205, x: 10 } : { t: 76, b: 30, x: 250 };
  const pts = [[-3.6, .4, 3.6], [3.6, .4, 3.6], [-3.6, .4, -3.6], [3.6, .4, -3.6], [-3, .3, 5], [3, .3, 5], [-3.5, above ? 1 : 2.9, -5.6], [3, .3, -5.6]].map((p) => new THREE.Vector3(...p));
  orbit.target.set(0, 0, 0);
  const box = () => { camera.updateMatrixWorld(); const q = pts.map((p) => p.clone().project(camera)); return [Math.min(...q.map((p) => p.x)), Math.max(...q.map((p) => p.x)), Math.min(...q.map((p) => p.y)), Math.max(...q.map((p) => p.y))]; };
  camera.clearViewOffset();
  for (let d = 12; d < 46; d += .25) {
    camera.position.copy(dir).multiplyScalar(d); camera.lookAt(orbit.target);
    const [l, r, b, t] = box();
    if ((r - l) / 2 * w <= w - pad.x * 2 && (t - b) / 2 * h <= h - pad.t - pad.b) {
      const mid = h / 2 - (t + b) / 2 * h / 2, want = pad.t + (h - pad.t - pad.b) / 2;
      camera.setViewOffset(w, h, 0, mid - want, w, h); break;
    }
  }
  orbit.update();
}
addEventListener('resize', fit); fit();

/* ---------- where each biscuit should be ---------- */
const goals = new Map();
function place(jump) {
  const set = (id, x, y, z, tilt = 0) => {
    const b = pieces.get(id), was = goals.get(id);
    if (was && was.x === x && was.y === y && was.z === z) return;
    goals.set(id, { x, y, z, tilt, from: b.position.clone(), tiltFrom: b.rotation.z, t: jump || calm ? 1 : 0 });
  };
  game.stacks.forEach((s, c) => { const [x, z] = cellPos(c); s.forEach((id, i) => set(id, x, .1 + i * THICK, z)); });
  // the unplayed rows overlap, each propped on the one before it
  for (const [who, z, x0] of [['H', 4.65, -1.9], ['R', -4.75, -.55]]) game.left[who].forEach((id, i) => set(id, x0 + i * .52, i ? .41 : .02, z, i ? -.72 : 0));
  if (game.carry) {
    const at = game.carry.path[game.carry.path.length - 1], [x, z] = cellPos(at), base = .75 + game.stacks[at].length * THICK;
    game.carry.ids.forEach((id, i) => set(id, x, base + i * (THICK + .05), z));
  }
}

/* ---------- panels ---------- */
function panels() {
  const open = choices(game), { over, carry, turn } = game;
  for (const p of ['H', 'R']) {
    const n = game.left[p].length;
    $(p).className = `plate${p === 'R' ? ' rival' : ''}${!over && turn === p ? ' on' : ''}`;
    $(p).innerHTML = `<span class="dot ${p}">${ICON[p]}</span><span><b>${NAME[p]}</b>${n} biscuit${n === 1 ? '' : 's'} left</span>`;
  }
  glows.forEach((g, c) => (g.visible = !!carry && open.includes(c)));
  $('status').textContent = over ? (over.winner ? `${NAME[over.winner]} wins with four in a row!` : 'No biscuits left. It’s a draw.')
    : carry ? `Drop ${carry.ids.length === 1 ? 'the last one' : `${carry.ids.length} biscuits, one at a time`}`
      : `${NAME[turn]}, tap a stack to add your biscuit`;
  $('queue').innerHTML = carry ? carry.ids.map((id) => `<span class="dot ${owner(id)}">${ICON[owner(id)]}</span>`).join('') : '';
  $('act').hidden = !over && !carry;
  $('act').textContent = over ? 'Play again' : 'Put back';
}
function show(jump) { place(jump); panels(); }

function tap(c) {
  if (c == null || !choices(game).includes(c)) return;
  if (game.carry) game = drop(game, c); else { before = game; game = lift(game, c); }
  show();
}
$('act').onclick = () => { game = game.over ? start(game.turn) : before; show(); };
$('view').onclick = () => { above = !above; $('view').textContent = above ? 'Side view' : 'Top view'; fit(); };

/* ---------- tapping: a drag turns the table instead ---------- */
const ray = new THREE.Raycaster(), table = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.1);
function cellAt(e) {
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  const ok = choices(game), stacked = game.stacks.flatMap((s, c) => (ok.includes(c) ? s.map((id) => pieces.get(id)) : []));
  const hit = ray.intersectObjects(stacked)[0];
  if (hit) { let o = hit.object; while (!o.userData.id) o = o.parent; return game.stacks.findIndex((s) => s.includes(o.userData.id)); }
  const p = ray.ray.intersectPlane(table, new THREE.Vector3()); if (!p) return null;
  const x = Math.round(p.x / STEP + 1.5), y = Math.round(p.z / STEP + 1.5);
  return x >= 0 && x < 4 && y >= 0 && y < 4 ? y * 4 + x : null;
}
let down = null;
const el = renderer.domElement;
el.addEventListener('pointerdown', (e) => (down = e.isPrimary ? [e.clientX, e.clientY] : null));
el.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 8) tap(cellAt(e)); down = null; });
el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) el.style.cursor = choices(game).includes(cellAt(e)) ? 'pointer' : 'grab'; });

/* ---------- motion ---------- */
let last = performance.now();
const ease = (t) => 1 - (1 - t) ** 3;
renderer.setAnimationLoop((now) => {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  for (const [id, g] of goals) {
    const b = pieces.get(id); g.t = Math.min(1, g.t + dt / .38); const k = ease(g.t);
    b.position.set(THREE.MathUtils.lerp(g.from.x, g.x, k), THREE.MathUtils.lerp(g.from.y, g.y, k) + Math.sin(k * Math.PI) * Math.min(.9, Math.hypot(g.x - g.from.x, g.z - g.from.z) * .35), THREE.MathUtils.lerp(g.from.z, g.z, k));
    b.rotation.z = THREE.MathUtils.lerp(g.tiltFrom, g.tilt, k);
  }
  const won = game.over?.line || [];
  won.forEach((c, i) => { const s = game.stacks[c], b = pieces.get(s[s.length - 1]); if (!calm) b.position.y += Math.max(0, Math.sin(now / 170 - i * .8)) * .4; });
  glows.forEach((g) => (g.material.opacity = calm ? 1 : .72 + .28 * Math.sin(now / 200)));
  if (!calm) dog.userData.frame(Math.floor(now / (won.length ? 55 : 95)) % 20);
  dog.rotation.y = above ? 0 : Math.atan2(camera.position.x - dog.position.x, camera.position.z - dog.position.z);
  dog.rotation.x = above ? -1.4 : 0; // lies back on the lid so the top view still sees it dance
  orbit.update();
  renderer.render(scene, camera);
});
show(true);
