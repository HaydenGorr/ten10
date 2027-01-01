import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createField, laneX } from '/siege/field.js';
import { cardCanvas, backCanvas } from '/siege/cards.js';

// LAYOUT MOCKUP: a made-up mid-game position with no rules behind it yet.
// ?view=defender sits you on the other side of the wall; ?oil=0..1 freezes the pour at that point.
const q = new URLSearchParams(location.search), defending = q.get('view') === 'defender', TALL = innerWidth / innerHeight < .8;
// as the attacker sees it, left to right
const LANES = [
  { slots: 3, rule: 'sum', attack: 'ember 7,ember 8', defend: 'honey 9,moss 9,tide 9' },
  { slots: 4, attack: 'tide 9,tide 10,plum 8', defend: 'ember 5,ember 6' },
  { slots: 3, attack: 'moss 6', defend: 'plum 10,plum 2' },
  { slots: 2, kind: 'gate', attack: 'honey 11', defend: '' },
  { slots: 3, attack: 'plum 4,plum 5,plum 6', defend: 'moss 10,honey 10' },
  { slots: 4, attack: 'ember 3', defend: 'tide 1,moss 2,honey 3,ember 4' },
  { slots: 3, rule: 'run', broken: true, attack: 'honey 5,tide 6', defend: 'plum 7' },
].map((l) => ({ ...l, attack: l.attack.split(',').filter(Boolean), defend: l.defend.split(',').filter(Boolean) }));
const seat = (i) => (defending ? 6 - i : i); // the defender looks from the other side, so left and right swap
if (defending) LANES.reverse();
const HAND = defending ? ['tide 8', 'honey 0', 'moss 11', 'ember 10', 'plum 9', 'honey 4'] : ['ember 9', 'honey 8', 'tide 11', 'moss 5', 'plum 0', 'ember 2'];
let picked = 0;

const $ = (id) => document.getElementById(id);
const face = (s) => { const [pack, n] = s.split(' '); return cardCanvas(pack, Number(n)); };
await document.fonts.load('400 122px Skranji', '0123456789').catch(() => {});

/* ---------- scene ---------- */
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
stage.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#f3efdf');
scene.fog = new THREE.Fog('#f3efdf', 20, 40);
const sun = new THREE.DirectionalLight(0xfff0cf, 2.7);
sun.position.set(-6, 11, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; sun.shadow.radius = 5;
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, far: 40 });
scene.add(sun, new THREE.HemisphereLight(0xfdf6ff, 0x9aa06a, 1.75));

// something for the oil to reflect
const shine = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
const field = createField(LANES, { shine, pots: [2, 4].map(seat), oil: { lane: seat(4), toMe: !defending }, dogAt: TALL ? [4, .42, -7.9] : null });
scene.add(field.group);

/* ---------- cards on the table ---------- */
const CW = 1.13, CH = CW * 1.4, STEP = TALL ? 1.08 : .52, FRONT = 1.16, BACK = 1.42;
const cardGeo = (() => {
  const r = .1, w = CW / 2, h = CH / 2, s = new THREE.Shape();
  s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
  const g = new THREE.ShapeGeometry(s), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) g.attributes.uv.setXY(k, p.getX(k) / CW + .5, p.getY(k) / CH + .5);
  return g.rotateX(-Math.PI / 2);
})();
const texOf = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };
// lit partly by themselves, so numbers stay readable wherever the shadows fall
function card(s) { const map = texOf(face(s)), m = new THREE.Mesh(cardGeo, new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .38, color: 0xbdbdbd, roughness: .7 })); m.castShadow = m.receiveShadow = true; return m; }
const slotCanvas = Object.assign(document.createElement('canvas'), { width: 300, height: 420 });
{ const x = slotCanvas.getContext('2d'); x.fillStyle = 'rgba(92,74,34,.2)'; x.beginPath(); x.roundRect(6, 6, 288, 408, 26); x.fill(); x.strokeStyle = 'rgba(255,250,228,.95)'; x.lineWidth = 7; x.setLineDash([26, 18]); x.stroke(); }
const slotMat = new THREE.MeshBasicMaterial({ map: texOf(slotCanvas), transparent: true, depthWrite: false });
LANES.forEach((l, i) => {
  const near = defending ? l.defend : l.attack, far = defending ? l.attack : l.defend;
  for (let k = l.slots - 1; k >= 0; k--) for (const [c, s, gap, up] of [[near[k], 1, FRONT, k], [far[k], -1, BACK, 4 - k]]) {
    // the first card sits against the wall; later ones step away from it, top edges always showing
    const m = c ? card(c) : new THREE.Mesh(cardGeo, slotMat); m.position.set(laneX(i), c ? .03 + up * .022 : .012 + k * .002, s * (gap + CH / 2 + k * STEP)); m.renderOrder = up; scene.add(m);
  }
});

/* ---------- camera: fit the lanes between the header and the hand ---------- */
const camera = new THREE.PerspectiveCamera(30, 1, .5, 120);
const EDGE = TALL ? 5.3 : 6, DEEP = CH + STEP * 3, must = [[-5.3, 0, FRONT + DEEP], [5.3, 0, FRONT + DEEP], [-EDGE, 1.5, 0], [EDGE, 2.2, 0], [-5.3, 0, -BACK - DEEP], [5.3, 0, -BACK - DEEP]].map((p) => new THREE.Vector3(...p));
let sway = 0;
function fit() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  const tall = w / h < .8, top = tall ? 122 : 22, bottom = $('foot').offsetHeight + (tall ? 8 : 14), room = h - top - bottom;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.clearViewOffset();
  const el = tall ? 1.08 : .98, dir = new THREE.Vector3(Math.sin(sway) * Math.cos(el), Math.sin(el), Math.cos(sway) * Math.cos(el));
  let lo = 8, hi = 90, box;
  for (let k = 0; k < 24; k++) {
    const d = (lo + hi) / 2; camera.position.copy(dir).multiplyScalar(d).add(new THREE.Vector3(0, 0, 0)); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const p = must.map((v) => v.clone().project(camera)), ys = p.map((v) => (1 - v.y) / 2 * h), xs = p.map((v) => Math.abs(v.x));
    box = [Math.min(...ys), Math.max(...ys)];
    if (Math.max(...xs) < (tall ? .985 : .95) && box[1] - box[0] < room) hi = d; else lo = d;
  }
  const far = camera.position.length(); scene.fog.near = far + 7; scene.fog.far = far + 17;
  const slack = Math.max(0, room - (box[1] - box[0]));
  camera.setViewOffset(w, h, 0, box[1] - (h - bottom - slack * (tall ? .25 : .5)), w, h);
}
new ResizeObserver(fit).observe(stage);
let drag = null;
stage.addEventListener('pointerdown', (e) => { drag = [e.clientX, sway]; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', (e) => { if (drag) { sway = THREE.MathUtils.clamp(drag[1] - (e.clientX - drag[0]) * .002, -.45, .45); fit(); } });
stage.addEventListener('pointerup', () => { drag = null; });
stage.addEventListener('pointercancel', () => { drag = null; });

/* ---------- panels ---------- */
const back = `url(${backCanvas().toDataURL()})`;
const who = (n, c, text) => `<span class="avatar" style="--c:${c}">${n[0]}</span><span><b>${n}</b><small>${text}</small></span>`;
const seats = { attacker: ['Hayden', '#7450c9', 'Attacking, 1 of 4 broken'], defender: ['Rachel', '#c93c7e', 'Defending, 2 oil left'] };
$('foe').innerHTML = who(...seats[defending ? 'attacker' : 'defender']);
$('me').innerHTML = who(...seats[defending ? 'defender' : 'attacker']);
$('swap').textContent = defending ? 'See attacker' : 'See defender'; $('swap').href = defending ? '/siege/' : '/siege/?view=defender';
$('acts').innerHTML = defending ? '<button id="pour" class="btn hot" type="button">Pour oil</button>' : '<button class="btn" type="button">Retreat</button><button class="btn hot" type="button">Break wall</button>';
let poured = null; // seconds since the pour began
if (defending) $('pour').onclick = () => { poured = 0; };
$('piles').innerHTML = `<div class="pile"><i style="background-image:${back}"></i><span><b>21</b><small>Deck</small></span></div><div class="pile"><i style="background-image:url(${face('moss 8').toDataURL()})"></i><span><b>7</b><small>Discards</small></span></div>`;
function hand() {
  $('hand').replaceChildren(...HAND.map((s, k) => {
    const b = document.createElement('button'), o = k - 2.5; b.type = 'button'; b.setAttribute('aria-label', s); b.setAttribute('aria-pressed', k === picked);
    b.style.cssText = `background-image:url(${face(s).toDataURL()});--r:${o * 2.6}deg;--y:${o * o * 1.9}px`; b.onclick = () => { picked = picked === k ? -1 : k; hand(); }; return b;
  }));
}
hand(); fit();

/* ---------- loop ---------- */
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (q.has('oil')) field.setOil(Number(q.get('oil')));
let last = 0;
renderer.setAnimationLoop((ms) => {
  const dt = Math.min(.1, (ms - last) / 1000); last = ms;
  if (poured !== null) { poured += dt; field.setOil(Math.min(1, poured / 1.6)); if (poured > 4) { poured = null; field.setOil(0); } }
  if (!calm) field.tick(ms / 1000);
  renderer.render(scene, camera);
  window.ready = (window.ready || 0) + 1;
});
