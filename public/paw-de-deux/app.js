import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { TUNES, cardSVG } from '/paw-de-deux/cards.js';
import { dancer, brass } from '/paw-de-deux/dancer.js';

// LAYOUT MOCKUP: a made-up mid-game position. You can pick a card and a dancer to see where
// it may step, but nothing moves yet and there is no table behind it.
const ME = { name: 'Hayden', color: '#6d3df0' }, RIVAL = { name: 'Rachel', color: '#f0348c' };
const HANDS = { mine: ['foxtrot', 'moonwalk'], rival: ['waltz', 'cancan'], next: 'limbo' };
// [column, row], with row 0 nearest you; the lead comes first
const MINE = [[2, 0], [1, 2], [0, 1], [3, 1], [4, 0]], THEIRS = [[2, 4], [1, 4], [3, 3], [4, 4]];
let card = HANDS.mine[0], chosen = 1;

const $ = (id) => document.getElementById(id);
const who = (p, note) => `<div class="who" style="--c:${p.color}"><i></i>${p.name}<small>${note}</small></div>`;

/* ---------- scene ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
$('stage').append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, .1, 100);
scene.background = new THREE.Color('#f2b632');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .03).texture;
scene.environmentIntensity = .58;
const sun = new THREE.DirectionalLight('#fff1d6', 2.5);
sun.position.set(-5, 11, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); sun.shadow.normalBias = .02; sun.shadow.radius = 5;
scene.add(sun);

const mesh = (geo, mat, x, y, z, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
const block = (w, h, d, r, mat, x, y, z, parent) => mesh(new RoundedBoxGeometry(w, h, d, 5, r), mat, x, y, z, parent);
const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; };

// The box. The dance floor's top is y = 0 and each square is one unit.
const table = mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ color: '#7a4300', opacity: .38 }), 0, -1.25, 0); table.rotation.x = -Math.PI / 2; table.castShadow = false;
const lacquer = new THREE.MeshPhysicalMaterial({ color: '#0b6b58', roughness: .35, clearcoat: 1, clearcoatRoughness: .06 });
const W = 6.35, IN = 2.5;
block(W, 1.0, W, .12, lacquer, 0, -.72, 0);
for (const s of [-1, 1]) { block(W, .5, .3, .1, lacquer, 0, .02, s * (W / 2 - .15)); block(.3, .5, W, .1, lacquer, s * (W / 2 - .15), .02, 0); }
for (const s of [-1, 1]) for (const y of [-1.02, -.12]) { block(W + .05, .05, .06, .02, brass, 0, y, s * W / 2); block(.06, .05, W + .05, .02, brass, s * W / 2, y, 0); }
for (const x of [-1, 1]) for (const z of [-1, 1]) mesh(new THREE.SphereGeometry(.2, 24, 16), brass, x * 2.9, -1.15, z * 2.9);

// buttoned satin: each diamond swells in the middle and pinches at its corners
const quilt = (nx, ny) => { const t = paint(256, 256, (g) => { const im = g.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const u = (i % 256) / 128 * Math.PI, v = (i >> 8) / 128 * Math.PI, h = Math.sqrt(Math.abs(Math.sin((u + v) / 2) * Math.sin((u - v) / 2))); im.data.set([h * 255, h * 255, h * 255, 255], i * 4); } g.putImageData(im, 0, 0); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(nx, ny); return t; };
const satin = (nx, ny) => new THREE.MeshPhysicalMaterial({ color: '#ffb08a', roughness: .42, sheen: 1, sheenColor: new THREE.Color('#fff0e0'), sheenRoughness: .3, bumpMap: quilt(nx, ny), bumpScale: 7 });
const padding = satin(1, 1); padding.bumpMap = null;
for (const s of [-1, 1]) { block(W - .55, .5, .42, .2, padding, 0, -.08, s * (IN + .19)); block(.42, .5, 5.2, .2, padding, s * (IN + .19), -.09, 0); for (let i = -2; i <= 2; i++) { mesh(new THREE.SphereGeometry(.055, 16, 12), brass, i, .17, s * (IN + .19)); mesh(new THREE.SphereGeometry(.055, 16, 12), brass, s * (IN + .19), .16, i); } }

// the floor, with a gold star on each lead's home spot
const floorPic = paint(1280, 1280, (g) => {
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) { g.fillStyle = (r + c) % 2 ? '#6fb89f' : '#fff3da'; g.fillRect(c * 256, r * 256, 256, 256); }
  g.strokeStyle = '#c48a25'; g.lineWidth = 7; for (let i = 0; i <= 5; i++) { g.beginPath(); g.moveTo(i * 256, 0); g.lineTo(i * 256, 1280); g.moveTo(0, i * 256); g.lineTo(1280, i * 256); g.stroke(); }
  for (const y of [128, 1152]) { g.fillStyle = '#d99a24'; g.beginPath(); for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16, d = i % 2 ? 78 : 118; g.lineTo(640 + Math.sin(a) * d, y + Math.cos(a) * d); } g.fill(); g.fillStyle = '#fff3da'; g.beginPath(); g.arc(640, y, 62, 0, 7); g.fill(); }
});
floorPic.colorSpace = THREE.SRGBColorSpace;
mesh(new THREE.BoxGeometry(5, .2, 5), [0, 0, 1, 0, 0, 0].map((t) => (t ? new THREE.MeshPhysicalMaterial({ map: floorPic, roughness: .3, clearcoat: .7, clearcoatRoughness: .15 }) : brass)), 0, -.1, 0);

// the lid, with a real mirror in it
const TALL = innerWidth < 800, LID = TALL ? 3.9 : 5.4; // a shallower lid on a phone, to leave room for the cards
const lid = new THREE.Group(); lid.position.set(0, .3, -W / 2 + .05); lid.rotation.x = -.06; scene.add(lid);
block(W, LID, .45, .12, lacquer, 0, LID / 2, -.1, lid);
block(W - .5, LID - .5, .3, .14, satin(5, LID * .72), 0, LID / 2, .1, lid);
const MX = 2.3, MY = LID / 2 - .62, oval = new THREE.CircleGeometry(1, 72); oval.scale(MX, MY, 1);
const mirror = new Reflector(oval, { textureWidth: 1024, textureHeight: 1024, color: '#949494', clipBias: .003 }); mirror.position.set(0, LID / 2, .27); lid.add(mirror);
const rim = mesh(new THREE.TorusGeometry(1, .03, 16, 96), brass, 0, LID / 2, .27, lid); rim.scale.set(MX + .03, MY + .03, 2);

// winding key
const key = new THREE.Group(); key.position.set(-W / 2, -.6, 1.2); scene.add(key);
mesh(new THREE.CylinderGeometry(.09, .09, .6, 20), brass, -.3, 0, 0, key).rotation.z = Math.PI / 2;
for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(.24, .075, 14, 36), brass, -.66, s * .24, 0, key).rotation.y = Math.PI / 2;
key.rotation.x = .9;

/* ---------- dancers ---------- */
const at = ([c, r]) => [c - 2, 0, 2 - r];
const place = (spots, p, turn) => spots.map((s, i) => { const d = dancer({ color: p.color, lead: !i, pose: i % 2 ? 1 : -1 }); d.position.set(...at(s)); d.rotation.y = turn(i); d.userData = { i, mine: p === ME }; scene.add(d); return d; });
// yours are turned to face you and theirs look across the floor, so every face can be seen
const mine = place(MINE, ME, (i) => [.25, .5, .55, -.45, -.5][i]), theirs = place(THEIRS, RIVAL, (i) => [-.15, .35, -.4, -.3][i]);

const glow = new THREE.Group(); scene.add(glow);
const discGeo = new THREE.CylinderGeometry(.37, .37, .03, 48), ringGeo = new THREE.TorusGeometry(.43, .045, 12, 64);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
/** Every square the dancer may step to with this card: on the floor and not on its own troupe. */
const steps = (from, id) => TUNES[id].holes.map(([x, y]) => [from[0] + x, from[1] + y]).filter((t) => t.every((n) => n >= 0 && n < 5) && !MINE.some((m) => same(m, t)));
const lamp = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });

function choose() {
  glow.clear();
  const ring = (spot, color) => { const m = new THREE.Mesh(ringGeo, lamp(color)); m.rotation.x = Math.PI / 2; m.position.set(...at(spot)).y = .04; glow.add(m); };
  ring(MINE[chosen], ME.color);
  const to = steps(MINE[chosen], card);
  for (const t of to) if (THEIRS.some((s) => same(s, t))) ring(t, '#ff9d00'); else { const m = new THREE.Mesh(discGeo, lamp('#ff9d00')); m.position.set(...at(t)).y = .02; glow.add(m); }
  mine.forEach((d, i) => { d.position.y = i === chosen ? .14 : 0; });
  $('mine').innerHTML = who(ME, 'Your turn') + `<div class="cards">${HANDS.mine.map((id) => `<button class="card ${id === card ? 'on' : ''}" data-id="${id}" aria-pressed="${id === card}">${cardSVG(id, { lit: id === card })}</button>`).join('')}</div>`;
  $('say').textContent = to.length ? `${TUNES[card].name}: step to a glowing spot` : 'No room for that step';
}
$('rival').innerHTML = who(RIVAL, '4 dancers left') + `<div class="cards">${HANDS.rival.map((id) => `<div class="card">${cardSVG(id, { rival: true, small: true })}</div>`).join('')}</div>`;
$('next').innerHTML = `<div class="card">${cardSVG(HANDS.next, { small: true })}</div><p>You get this one next</p>`;
$('mine').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) { card = b.dataset.id; choose(); draw(); } });
const ray = new THREE.Raycaster();
addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, a')) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const hit = ray.intersectObjects(mine)[0]; if (!hit) return;
  chosen = mine.indexOf(hit.object.parent); choose(); draw();
});

/* ---------- camera: fit the box inside #frame, and let the lid run on behind the cards ---------- */
function draw() { renderer.render(scene, camera); }
function fit() {
  const f = $('frame').getBoundingClientRect();
  renderer.setSize(innerWidth, innerHeight);
  const aim = new THREE.Vector3(0, TALL ? .6 : 1, -.5), dir = new THREE.Vector3(0, TALL ? 1.4 : 1.25, 1).normalize();
  const edge = []; for (const x of [-3.2, 3.2]) edge.push([x, -1.2, 3.2], [x, .2, 3.2], [x, TALL ? 2.2 : LID + .3, -3.3]);
  camera.clearViewOffset(); camera.aspect = f.width / f.height;
  for (let d = 9; d < 60; d += .25) {
    camera.position.copy(aim).addScaledVector(dir, d); camera.lookAt(aim); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    if (edge.every((p) => { const v = new THREE.Vector3(...p).project(camera); return Math.abs(v.x) < .99 && Math.abs(v.y) < .99; })) break;
  }
  camera.setViewOffset(f.width, f.height, -f.left, -f.top, innerWidth, innerHeight);
  draw();
}
choose(); fit(); addEventListener('resize', fit);
document.fonts.ready.then(fit);
document.body.dataset.ready = '1';
