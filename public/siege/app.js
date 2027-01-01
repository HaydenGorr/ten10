import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCastle, laneX, YARD } from '/siege/castle.js';
import { cardCanvas, backCanvas } from '/siege/cards.js';

// LAYOUT MOCKUP: a made-up mid-game position with no rules behind it yet.
// ?view=defender shows the other side, ?oil=0..1 freezes the pour at that point.
const q = new URLSearchParams(location.search);
const WALLS = [{ slots: 3 }, { slots: 4 }, { slots: 3, rule: 'colour' }, { slots: 2, kind: 'gate' }, { slots: 3 }, { slots: 4 }, { slots: 3 }];
const ATTACK = [['ember 7', 'ember 8'], ['tide 9', 'tide 10', 'plum 8'], ['moss 6'], ['honey 11'], ['plum 4', 'plum 5', 'plum 6'], ['ember 3'], []];
const DEFEND = [['honey 9', 'moss 9', 'tide 9'], ['ember 5', 'ember 6'], ['plum 10', 'plum 2'], [], ['moss 10', 'honey 10'], ['tide 1', 'moss 2', 'honey 3', 'ember 4'], ['plum 7']];
const HANDS = { attacker: ['ember 9', 'honey 8', 'tide 11', 'moss 5', 'plum 0', 'ember 2'], defender: ['tide 8', 'honey 0', 'moss 11', 'ember 10', 'plum 9', 'honey 4'] };
const POUR = 4;
let view = q.get('view') === 'defender' ? 'defender' : 'attacker', picked = 0, cauldrons = 2;

const $ = (id) => document.getElementById(id);
const face = (s) => { const [pack, n] = s.split(' '); return cardCanvas(pack, Number(n)); };
await document.fonts.load('800 122px Outfit', '0123456789').catch(() => {});

/* ---------- scene ---------- */
const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
stage.append(renderer.domElement);
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
scene.environmentIntensity = .32;
scene.fog = new THREE.Fog(0x80578f, 26, 62);
const sky = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 });
{
  const x = sky.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 1024);
  [[0, '#15123a'], [.28, '#3a2a70'], [.5, '#93508f'], [.64, '#f0946f'], [1, '#f0946f']].forEach((s) => g.addColorStop(...s));
  x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
  for (let k = 0; k < 130; k++) { x.fillStyle = `rgba(255,255,255,${.25 + (k % 7) / 10})`; x.beginPath(); x.arc((k * 397) % 1024, (k * k * 31) % 330, .7 + (k % 3) * .5, 0, 7); x.fill(); }
}
scene.background = new THREE.CanvasTexture(sky); scene.background.colorSpace = THREE.SRGBColorSpace;
const sun = new THREE.DirectionalLight(0xffdfba, 3);
sun.position.set(-7, 12, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -9, far: 40 });
scene.add(sun, new THREE.HemisphereLight(0xc4b6ff, 0x4b4a66, 1.3));

const castle = createCastle(WALLS);
scene.add(castle.group); castle.setPots(cauldrons);

/* ---------- cards on the table ---------- */
const CW = 1.13, CH = CW * 1.4, STEP = .5, FRONT = 1.06;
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
{ const x = slotCanvas.getContext('2d'); x.fillStyle = 'rgba(20,14,50,.34)'; x.beginPath(); x.roundRect(6, 6, 288, 408, 26); x.fill(); x.strokeStyle = 'rgba(255,243,214,.8)'; x.lineWidth = 7; x.setLineDash([26, 18]); x.stroke(); }
const slotMat = new THREE.MeshBasicMaterial({ map: texOf(slotCanvas), transparent: true, depthWrite: false });
WALLS.forEach((w, i) => {
  for (let k = w.slots - 1; k >= 0; k--) {
    const a = ATTACK[i][k], d = DEFEND[i][k];
    // the first card sits against the wall; later ones step away from it, top edges always showing
    const A = a ? card(a) : new THREE.Mesh(cardGeo, slotMat); A.position.set(laneX(i), a ? .03 + k * .022 : .012 + k * .002, FRONT + CH / 2 + k * STEP); A.renderOrder = k; scene.add(A);
    const D = d ? card(d) : new THREE.Mesh(cardGeo, slotMat); D.position.set(laneX(i), d ? .05 + (4 - k) * .022 : .026 + k * .002, -.06 - CH / 2 - k * STEP); D.renderOrder = 4 - k; castle.yard.add(D);
  }
});

/* ---------- camera: fit lanes and tower between the header and the hand ---------- */
const camera = new THREE.PerspectiveCamera(30, 1, .5, 120);
const must = [[-5.3, 0, 4.2], [5.3, 0, 4.2], [-5.9, 2.4, -.1], [5.9, 2.4, -.1], [0, 8.5, -5.7]].map((p) => new THREE.Vector3(...p));
let sway = 0;
function fit() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  const tall = w / h < .8, top = tall ? 64 : 10, bottom = $('foot').offsetHeight + (tall ? 2 : 14), room = h - top - bottom;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.clearViewOffset();
  const el = tall ? .87 : .66, dir = new THREE.Vector3(Math.sin(sway) * Math.cos(el), Math.sin(el), Math.cos(sway) * Math.cos(el));
  let lo = 8, hi = 90, box;
  for (let k = 0; k < 24; k++) {
    const d = (lo + hi) / 2; camera.position.copy(dir).multiplyScalar(d).add(new THREE.Vector3(0, 2, -1)); camera.lookAt(0, 2, -1); camera.updateMatrixWorld();
    const p = must.map((v) => v.clone().project(camera)), ys = p.map((v) => (1 - v.y) / 2 * h), xs = p.map((v) => Math.abs(v.x));
    box = [Math.min(...ys), Math.max(...ys)];
    if (Math.max(...xs) < (tall ? .985 : .95) && box[1] - box[0] < room) hi = d; else lo = d;
  }
  const far = camera.position.length(); scene.fog.near = far + 5; scene.fog.far = far + 24;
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
const PEOPLE = { attacker: ['Hayden', '#8b5cf6', 'Attacking'], defender: ['Rachel', '#ec4899', 'Defending'] };
const back = `url(${backCanvas().toDataURL()})`;
function who(el, role, text) { const [n, c] = PEOPLE[role]; el.style.setProperty('--c', c); el.innerHTML = `<span class="avatar">${n[0]}</span><span><b>${n}</b><small>${text}</small></span>`; }
function panels() {
  const other = view === 'attacker' ? 'defender' : 'attacker';
  who($('foe'), other, `${PEOPLE[other][2]}, 6 cards`); who($('me'), view, 'Your turn');
  $('swap').textContent = view === 'attacker' ? 'See defender' : 'See attacker';
  $('score').innerHTML = `<small>Walls broken</small><div class="pips">${[1, 0, 0, 0].map((n) => `<span class="pip${n ? ' on' : ''}"></span>`).join('')}</div>`;
  $('piles').innerHTML = `<div class="pile"><i style="background-image:${back}"></i><span><b>21</b><small>Deck</small></span></div><button class="pile" type="button"><i style="background-image:url(${face('moss 8').toDataURL()})"></i><span><b>7</b><small>Discards</small></span></button>`;
  $('acts').innerHTML = view === 'attacker' ? '<button class="btn" type="button">Retreat</button><button class="btn hot" type="button">Break wall</button>' : `<button id="pour" class="btn hot" type="button">Pour oil, ${cauldrons} left</button>`;
  if ($('pour')) $('pour').onclick = () => { started = null; pouring = true; };
  $('hand').replaceChildren(...HANDS[view].map((s, k) => {
    const b = document.createElement('button'), o = k - 2.5; b.type = 'button'; b.setAttribute('aria-label', s); b.setAttribute('aria-pressed', k === picked);
    b.style.cssText = `background-image:url(${face(s).toDataURL()});--r:${o * 2.6}deg;--y:${o * o * 1.9}px`; b.onclick = () => { picked = picked === k ? -1 : k; panels(); }; return b;
  }));
}
$('swap').onclick = () => { view = view === 'attacker' ? 'defender' : 'attacker'; picked = 0; panels(); fit(); };
let pouring = false, started = null;
panels(); fit();

/* ---------- loop ---------- */
const still = q.has('oil') ? Number(q.get('oil')) : null;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (still !== null) castle.setOil(POUR, still);
renderer.setAnimationLoop((ms) => {
  const t = ms / 1000;
  if (!calm) castle.tick(t);
  if (pouring) { started ??= t; const u = (t - started) / 3.2; castle.setOil(POUR, Math.min(1, u)); if (u > 2) { pouring = false; castle.setOil(null, 0); } }
  renderer.render(scene, camera);
  window.ready = (window.ready || 0) + 1;
});
