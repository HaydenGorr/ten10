import * as THREE from 'three';
import { createField, laneX } from '/siege/field.js';
import { cardCanvas, backCanvas } from '/siege/cards.js';

// LAYOUT MOCKUP: a made-up mid-game position with no rules behind it yet.
const HAND = ['ember 6', 'peat 7', 'honey 9', 'tide 7', 'plum 3', 'moss 8'];
// one entry per border stone: my cards, their cards, and who has claimed it
const LANES = [
  ['ember 7,ember 8', 'honey 5,moss 5'],
  ['plum 4,plum 5,plum 6', 'tide 9,tide 2,tide 6', 'me'],
  ['tide 8', 'peat 4'],
  ['', 'ember 9'],
  ['honey 1,moss 3,ember 2', 'peat 9,plum 9,moss 9', 'foe'],
  ['honey 8,peat 8', 'ember 3,moss 4'],
  ['moss 7', ''],
  ['tide 3,tide 4,tide 5', 'plum 2,honey 2,ember 1', 'me'],
  ['', 'plum 8'],
].map(([me, foe, won]) => ({ me: me ? me.split(',') : [], foe: foe ? foe.split(',') : [], won }));
const deck = 54 - 12 - LANES.reduce((n, l) => n + l.me.length + l.foe.length, 0);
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

const TALL = innerWidth / innerHeight < .8;
const field = createField(LANES.map((l) => l.won), TALL ? [4.3, .42, -7.4] : null);
scene.add(field.group);

/* ---------- cards on the table ---------- */
const CW = TALL ? 1.2 : 1.12, CH = CW * 1.4, STEP = TALL ? 1.25 : .62, FRONT = 1.14, BACK = 1.5;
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
  for (let k = 2; k >= 0; k--) for (const [s, near] of [['me', FRONT], ['foe', BACK]]) {
    const c = l[s][k], m = c ? card(c) : new THREE.Mesh(cardGeo, slotMat), up = s === 'me' ? k : 3 - k;
    // the first card sits by the stone; later ones step away from it, top edges always showing
    m.position.set(laneX(i), c ? .03 + up * .022 : .012 + k * .002, (s === 'me' ? 1 : -1) * (near + CH / 2 + k * STEP)); m.renderOrder = up; scene.add(m);
  }
});

/* ---------- camera: fit the cards between the header and the hand ---------- */
const camera = new THREE.PerspectiveCamera(30, 1, .5, 120);
const SIDE = TALL ? 5.75 : 5.85, EDGE = TALL ? 5.8 : 6.6, DEEP = CH + STEP * 2, must = [[-SIDE, 0, FRONT + DEEP], [SIDE, 0, FRONT + DEEP], [-EDGE, 1, 0], [EDGE, 1.9, 0], [-SIDE, 0, -BACK - DEEP], [SIDE, 0, -BACK - DEEP]].map((p) => new THREE.Vector3(...p));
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
$('foe').innerHTML = who('Rachel', '#c93c7e', '1 stone, 6 cards');
$('me').innerHTML = who('Hayden', '#7450c9', '2 stones, your turn');
$('piles').innerHTML = `<div class="pile"><i style="background-image:${back}"></i><span><b>${deck}</b><small>Deck</small></span></div>`;
function hand() {
  $('hand').replaceChildren(...HAND.map((s, k) => {
    const b = document.createElement('button'), o = k - 2.5; b.type = 'button'; b.setAttribute('aria-label', s); b.setAttribute('aria-pressed', k === picked);
    b.style.cssText = `background-image:url(${face(s).toDataURL()});--r:${o * 2.6}deg;--y:${o * o * 1.9}px`; b.onclick = () => { picked = picked === k ? -1 : k; hand(); }; return b;
  }));
}
hand(); fit();

/* ---------- loop ---------- */
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
renderer.setAnimationLoop((ms) => {
  if (!calm) field.tick(ms / 1000);
  renderer.render(scene, camera);
  window.ready = (window.ready || 0) + 1;
});
