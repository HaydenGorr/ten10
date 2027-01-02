import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// The blanket's surroundings: a snowy wood at twilight on Christmas Eve, with the toys come to life.
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const matt = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...extra });
const shiny = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: .28, clearcoat: 1, clearcoatRoughness: .12 });
const gold = new THREE.MeshStandardMaterial({ color: '#f3b93f', metalness: .6, roughness: .28 });
const mesh = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
const ball = new THREE.SphereGeometry(1, 32, 24);
const blob = (mat, x, y, z, sx, sy, sz, parent) => { const m = mesh(ball, mat, x, y, z, parent); m.scale.set(sx, sy, sz); return m; };
const box = (w, h, d, r, mat, x, y, z, parent) => mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat, x, y, z, parent);
const rod = (r1, r2, h, mat, x, y, z, parent) => mesh(new THREE.CylinderGeometry(r1, r2, h, 40), mat, x, y, z, parent);
const group = (x, y, z, parent, turn = 0, size = 1) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = turn; g.scale.setScalar(size); parent.add(g); return g; };

const SNOW = '#8ea6ea', snow = matt('#f4f7ff'), RED = '#d3262f', GREEN = '#17624a';

function ground(scene) {
  const geo = new THREE.PlaneGeometry(50, 40, 200, 160).rotateX(-Math.PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { // flat under the blanket, drifting up into soft mounds further out
    const x = p.getX(i), z = p.getZ(i), out = Math.min(1, Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 3.1) / 1.5);
    p.setY(i, -.07 + out * (.13 + .16 * Math.sin(x * 1.1 + z * .6) * Math.cos(z * 1.3 - x * .4) + .05 * Math.sin(x * 2.9 - z * 2.1)));
  }
  geo.computeVertexNormals();
  mesh(geo, matt(SNOW, { roughness: 1 }), 0, 0, 0, scene).castShadow = false;
  const glint = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.022), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 900), m = new THREE.Object3D();
  for (let i = 0; i < 900; i++) { let x, z; do { x = (rnd() - .5) * 24; z = (rnd() - .5) * 17 - 1; } while (Math.max(Math.abs(x), Math.abs(z)) < 3.3); m.position.set(x, .22, z); m.scale.setScalar(.4 + rnd() * 1.1); m.updateMatrix(); glint.setMatrixAt(i, m.matrix); }
  scene.add(glint);
}

function soldier(scene, x, z, turn, size, coat) {
  const g = group(x, .05, z, scene, turn, size); g.rotation.order = 'YXZ'; g.rotation.x = -.5; // leaning back in the snow, so you can see the face from above
  const red = shiny(coat), white = shiny('#fffaf0'), black = shiny('#1c1a26'), skin = shiny('#f6c9a4'), hair = matt('#ffffff');
  box(.95, .2, .7, .06, shiny(GREEN), 0, .1, 0, g);
  for (const s of [-1, 1]) {
    rod(.17, .18, .5, black, s * .21, .42, 0, g); blob(black, s * .21, .24, .12, .18, .1, .26, g); rod(.185, .185, .05, gold, s * .21, .66, 0, g);
    rod(.16, .165, .4, white, s * .21, .86, 0, g);
    rod(.115, .12, .72, red, s * .56, 1.45, 0, g); rod(.13, .13, .07, gold, s * .56, 1.16, 0, g); blob(white, s * .56, 1.06, .02, .11, .12, .11, g);
    blob(gold, s * .52, 1.86, 0, .2, .09, .2, g);
    for (let i = 0; i < 6; i++) rod(.022, .022, .12, gold, s * .52 + Math.sin(i * 1.05) * .15, 1.77, Math.cos(i * 1.05) * .15, g);
  }
  rod(.42, .36, .85, red, 0, 1.46, 0, g); rod(.42, .47, .16, red, 0, 1.03, 0, g); rod(.385, .385, .1, black, 0, 1.14, 0, g); box(.17, .13, .05, .02, gold, 0, 1.14, .385, g);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { blob(gold, s * .13, 1.3 + i * .17, .375 + i * .012, .038, .038, .03, g); }
  for (let i = 0; i < 3; i++) box(.24, .025, .03, .01, gold, 0, 1.3 + i * .17, .385 + i * .012, g);
  // head: the big square grin is what makes it a nutcracker
  rod(.34, .33, .62, skin, 0, 2.22, 0, g);
  for (let i = 0; i < 11; i++) { const a = Math.PI / 2 + .55 + i * (Math.PI - 1.1 + Math.PI) / 10 * .74 + .05; blob(hair, Math.cos(a) * .35, 2.12, -Math.abs(Math.sin(a)) * .3, .11, .26, .11, g); }
  box(.36, .17, .08, .02, black, 0, 2.06, .3, g);
  for (let i = 0; i < 4; i++) { box(.072, .062, .04, .01, white, -.12 + i * .08, 2.1, .335, g); box(.072, .062, .04, .01, white, -.12 + i * .08, 2.026, .335, g); }
  blob(hair, 0, 1.83, .27, .17, .2, .1, g);
  for (const s of [-1, 1]) { const m = blob(hair, s * .12, 2.18, .345, .14, .045, .05, g); m.rotation.z = s * .35; blob(black, s * .13, 2.34, .315, .04, .055, .03, g); blob(white, s * .118, 2.36, .34, .013, .016, .012, g); const b = blob(hair, s * .14, 2.44, .31, .085, .026, .04, g); b.rotation.z = s * -.2; blob(shiny('#f08a80'), s * .22, 2.24, .265, .06, .05, .03, g); }
  blob(skin, 0, 2.27, .36, .05, .065, .07, g);
  rod(.35, .36, .1, gold, 0, 2.55, 0, g); rod(.4, .345, .62, black, 0, 2.88, 0, g); rod(.41, .41, .06, gold, 0, 3.19, 0, g); box(.5, .03, .24, .012, black, 0, 2.54, .36, g);
  blob(gold, 0, 2.86, .36, .1, .12, .03, g); blob(shiny(coat), 0, 3.38, .2, .09, .24, .09, g);
}

function tree(scene, x, z, size, dressed) {
  const g = group(x, 0, z, scene, rnd() * 6, size), fir = matt(GREEN);
  rod(.16, .2, .6, matt('#6b4028'), 0, .25, 0, g);
  const tiers = dressed ? 5 : 3, H = dressed ? .62 : .58;
  for (let i = 0; i < tiers; i++) {
    const r = 1.25 - i * (1.02 / tiers), y = .75 + i * H;
    const c = new THREE.ConeGeometry(r, .95, 48, 6, true), p = c.attributes.position; // scalloped boughs
    for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), f = (.475 - p.getY(k)) / .95; p.setX(k, p.getX(k) * (1 + .09 * f * Math.cos(a * 12))); p.setZ(k, p.getZ(k) * (1 + .09 * f * Math.cos(a * 12))); p.setY(k, p.getY(k) + .06 * f * Math.cos(a * 12)); }
    c.computeVertexNormals(); mesh(c, fir, 0, y, 0, g);
    const cap = mesh(new THREE.ConeGeometry(r * .62, .5, 32), snow, 0, y + .255, 0, g); cap.castShadow = false;
    if (!dressed) continue;
    for (let k = 0; k < 9 - i; k++) { const a = k / (9 - i) * 6.283 + i; blob([shiny(RED), gold, shiny('#8d4fe0'), shiny('#f0629c')][(k + i) % 4], Math.cos(a) * r * .98, y - .42, Math.sin(a) * r * .98, .1, .1, .1, g); }
  }
  if (dressed) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) s.lineTo(Math.sin(i * .6283) * (i % 2 ? .15 : .36), Math.cos(i * .6283) * (i % 2 ? .15 : .36)); const st = mesh(new THREE.ExtrudeGeometry(s, { depth: .08, bevelSize: .02, bevelThickness: .02 }), gold, 0, .75 + tiers * H + .32, 0, g); st.rotation.set(-.7, -g.rotation.y, 0, 'YXZ'); }
}

function cane(scene, x, z, turn, size, lean = 0) {
  const path = new THREE.CurvePath(); path.add(new THREE.LineCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.3, 0)));
  const arc = []; for (let i = 0; i <= 16; i++) arc.push(new THREE.Vector3(.3 - Math.cos(i / 16 * 3.3) * .3, 1.3 + Math.sin(i / 16 * 3.3) * .3, 0)); path.add(new THREE.CatmullRomCurve3(arc));
  const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'); q.fillStyle = '#fffaf2'; q.fillRect(0, 0, 64, 64); q.fillStyle = RED; for (let k = -1; k < 2; k++) { q.beginPath(); q.moveTo(k * 64, 0); q.lineTo(k * 64 + 32, 0); q.lineTo(k * 64 + 96, 64); q.lineTo(k * 64 + 64, 64); q.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 1);
  const g = group(x, 0, z, scene, turn, size); g.rotation.order = 'YXZ'; g.rotation.x = lean;
  mesh(new THREE.TubeGeometry(path, 80, .1, 16), new THREE.MeshPhysicalMaterial({ map: t, roughness: .25, clearcoat: 1 }), 0, 0, 0, g);
}

function gift(scene, x, z, turn, w, h, paper, ribbon) {
  const g = group(x, 0, z, scene, turn), r = shiny(ribbon);
  box(w, h, w, .04, shiny(paper), 0, h / 2, 0, g); box(w * 1.06, h * .2, w * 1.06, .03, shiny(paper), 0, h * .95, 0, g);
  box(w * .17, h * 1.1, w * 1.09, .02, r, 0, h * .53, 0, g); box(w * 1.09, h * 1.1, w * .17, .02, r, 0, h * .53, 0, g);
  for (const s of [-1, 1]) { const b = mesh(new THREE.TorusGeometry(w * .17, w * .055, 10, 30), r, s * w * .17, h * 1.16, 0, g); b.scale.y = .7; b.rotation.set(-.5, 0, s * .4); } blob(r, 0, h * 1.13, 0, w * .09, w * .08, w * .09, g);
}

function sweets(scene) {
  for (const [x, z, s, c] of [[3.72, .75, .25, '#8d4fe0'], [4.12, 1.12, .2, '#f0629c'], [3.66, 1.3, .17, '#f3b93f'], [3.6, -.2, .2, '#f0629c']]) { // sugar plums
    blob(new THREE.MeshPhysicalMaterial({ color: c, roughness: .55, sheen: 1, sheenColor: new THREE.Color('#fff'), sheenRoughness: .25 }), x, s * .85 + .03, z, s, s * .95, s, scene); const l = blob(matt(GREEN), x + .05, s * 1.8, z, s * .45, s * .1, s * .2, scene); l.rotation.z = .4;
  }
  const g = group(-3.95, .12, 2.6, scene, 0, .8), dough = matt('#b8682f'), ice = matt('#fffaf2'); g.rotation.set(-Math.PI / 2 + .25, 0, .35); // gingerbread man, lying down
  const part = (x, y, sx, sy, a = 0) => { const m = blob(dough, x, y, 0, sx, sy, .085, g); m.rotation.z = a; };
  part(0, .5, .28, .28); part(0, 0, .27, .36); part(.3, .12, .28, .115, .35); part(-.3, .12, .28, .115, -.35); part(.17, -.42, .13, .32, .22); part(-.17, -.42, .13, .32, -.22);
  for (const [x, y] of [[-.09, .56], [.09, .56]]) blob(shiny('#1c1a26'), x, y, .08, .03, .035, .02, g);
  const smile = mesh(new THREE.TorusGeometry(.11, .016, 8, 24, 2.2), ice, 0, .49, .083, g); smile.rotation.z = Math.PI + .47;
  for (const [y, c] of [[.15, RED], [0, GREEN], [-.15, RED]]) blob(shiny(c), 0, y, .09, .045, .045, .025, g);
  for (const s of [-1, 1]) { box(.03, .2, .03, .01, ice, s * .45, .18, .07, g).rotation.z = s * .35; box(.2, .03, .03, .01, ice, s * .22, -.6, .06, g).rotation.z = s * .22; }
}

export function wood(scene) {
  ground(scene);
  const phone = innerWidth <= 800;
  tree(scene, -5.9, -3.7, 1, true);
  for (const [x, z, s] of [[-2.9, -4.75, .5], [-1.6, -5, .7], [-.1, -4.8, .5], [1.3, -5.1, .75], [2.7, -4.75, .55], [4.1, -4.9, .8], [5.7, -4.6, .7], [7.3, -4.9, .9], [-8.3, -1, .9], [-8, 2.4, 1], [6.9, 3.9, .8]]) tree(scene, x, z, s, false);
  if (phone) { // there is only room at the back corners
    soldier(scene, -3.3, -2.75, .2, .5, RED); soldier(scene, 3.35, -2.75, -.2, .5, '#2f49b8');
  } else {
    soldier(scene, -3.62, .95, .2, .6, RED); soldier(scene, -3.95, -1.25, .2, .6, '#2f49b8');
    soldier(scene, -5.9, .9, .35, .66, '#2f49b8'); cane(scene, -3.45, -3.1, .2, .7, -.3);
  }
  cane(scene, 3.45, 3.1, 2.9, .6, -.3); cane(scene, -5.3, 3.6, .4, .8, -.3); cane(scene, 3.6, -2.2, -.3, .8, -.3);
  gift(scene, -5.7, -.9, .9, .8, .6, GREEN, RED); gift(scene, 3.65, 2.05, .3, .42, .38, GREEN, '#f3b93f'); gift(scene, 3.7, -1.5, .5, .5, .42, '#8d4fe0', '#f3b93f');
  sweets(scene);
}
