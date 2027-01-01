import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DANCES, cardSVG } from '/paw-de-deux/cards.js';
import { dancer } from '/paw-de-deux/dancer.js';
import { picnic, EDGE } from '/paw-de-deux/picnic.js';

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
scene.background = new THREE.Color('#6cae44');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .03).texture;
scene.environmentIntensity = .58;
const sun = new THREE.DirectionalLight('#fff1d6', 2.5);
sun.position.set(-5, 11, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); sun.shadow.normalBias = .02; sun.shadow.radius = 5;
scene.add(sun);

picnic(scene); // the blanket's top is y = 0 and each square is one unit

/* ---------- dancers ---------- */
const at = ([c, r]) => [c - 2, 0, 2 - r];
const place = (spots, p, turn) => spots.map((s, i) => { const d = dancer({ color: p.color, lead: !i, pose: i % 2 ? 1 : -1 }); d.position.set(...at(s)); d.rotation.y = turn(i); d.userData = { i, mine: p === ME }; scene.add(d); return d; });
// yours are turned to face you and theirs look across the floor, so every face can be seen
const mine = place(MINE, ME, (i) => [.25, .5, .55, -.45, -.5][i]), theirs = place(THEIRS, RIVAL, (i) => [-.15, .35, -.4, -.3][i]);

const glow = new THREE.Group(); scene.add(glow);
const discGeo = new THREE.CylinderGeometry(.37, .37, .03, 48), ringGeo = new THREE.TorusGeometry(.43, .045, 12, 64);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
/** Every square the dancer may step to with this card: on the floor and not on its own troupe. */
const steps = (from, id) => DANCES[id].spots.map(([x, y]) => [from[0] + x, from[1] + y]).filter((t) => t.every((n) => n >= 0 && n < 5) && !MINE.some((m) => same(m, t)));
const lamp = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });

function choose() {
  glow.clear();
  const ring = (spot, color) => { const m = new THREE.Mesh(ringGeo, lamp(color)); m.rotation.x = Math.PI / 2; m.position.set(...at(spot)).y = .04; glow.add(m); };
  ring(MINE[chosen], ME.color);
  const to = steps(MINE[chosen], card);
  for (const t of to) if (THEIRS.some((s) => same(s, t))) ring(t, '#ff9d00'); else { const m = new THREE.Mesh(discGeo, lamp('#ff9d00')); m.position.set(...at(t)).y = .02; glow.add(m); }
  mine.forEach((d, i) => { d.position.y = i === chosen ? .14 : 0; });
  $('mine').innerHTML = who(ME, 'Your turn') + `<div class="cards">${HANDS.mine.map((id) => `<button class="card ${id === card ? 'on' : ''}" data-id="${id}" aria-pressed="${id === card}">${cardSVG(id, { lit: id === card })}</button>`).join('')}</div>`;
  $('say').textContent = to.length ? `${DANCES[card].name}: step to a glowing spot` : 'No room for that step';
}
$('rival').innerHTML = who(RIVAL, '4 dancers left') + `<div class="cards">${HANDS.rival.map((id) => `<div class="card">${cardSVG(id, { rival: true, small: true })}</div>`).join('')}</div>`;
$('next').innerHTML = `<div class="card">${cardSVG(HANDS.next, { small: true })}</div><p>You get this one next</p>`;
$('mine').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) { card = b.dataset.id; choose(); draw(); } });
const TALL = innerWidth < 800, ray = new THREE.Raycaster();
addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, a')) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const hit = ray.intersectObjects(mine)[0]; if (!hit) return;
  chosen = mine.indexOf(hit.object.parent); choose(); draw();
});

/* ---------- camera: fit the blanket inside #frame, and let the lawn run on behind everything ---------- */
function draw() { renderer.render(scene, camera); }
function fit() {
  const f = $('frame').getBoundingClientRect();
  renderer.setSize(innerWidth, innerHeight);
  const aim = new THREE.Vector3(0, .2, 0), dir = new THREE.Vector3(0, 1.35, 1).normalize(), edge = [];
  const side = TALL ? 2.75 : EDGE; // on a phone the hem may run off the sides, so the squares stay big enough to tap
  for (const x of [-side, side]) edge.push([x, 0, EDGE + .15], [x, .9, -EDGE]);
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
