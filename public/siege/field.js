import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// A flat highland field with a dry-stone wall across the middle: +z is your side, -z is theirs.
export const LANE = 1.5;
export const laneX = (i) => (i - 3) * LANE;

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const range = (a, b) => a + rnd() * (b - a);
const canvas = (w, h) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); return [c, c.getContext('2d')]; };
const texture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };

// dry brush marks, multiplied over every painted surface
const [brushC, bx] = canvas(512, 512);
bx.fillStyle = '#eee'; bx.fillRect(0, 0, 512, 512);
for (let k = 0; k < 900; k++) { bx.strokeStyle = k % 2 ? `rgba(255,255,255,${range(.1, .4)})` : `rgba(95,75,70,${range(.04, .16)})`; bx.lineWidth = range(2, 11); bx.lineCap = 'round'; const x = rnd() * 512, y = rnd() * 512, a = range(-.5, .3), l = range(15, 70); bx.beginPath(); bx.moveTo(x, y); bx.quadraticCurveTo(x + l / 2, y + range(-7, 7), x + Math.cos(a) * l, y + Math.sin(a) * l); bx.stroke(); }
const brush = texture(brushC); brush.wrapS = brush.wrapT = THREE.RepeatWrapping;
const paint = (o = {}) => new THREE.MeshStandardMaterial({ map: brush, roughness: .95, ...o });

// one chunky hand-hewn stone; light is painted into it: pale on top, cool and dark underneath
const WARM = [new THREE.Color('#b5a793'), new THREE.Color('#a39a90'), new THREE.Color('#c0ad8d'), new THREE.Color('#948d8b')];
const LIT = new THREE.Color('#f2e6c9'), DEEP = new THREE.Color('#4b4247');
function stone(w, h, d, x, y, z, ry = 0, rz = 0) {
  let g = new THREE.BoxGeometry(1, 1, 1, 6, 5, 5); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, col = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2), base = WARM[Math.floor(rnd() * 4)], c = new THREE.Color(), s = rnd() * 50, v = new THREE.Vector3();
  for (let k = 0; k < p.count; k++) {
    v.fromBufferAttribute(p, k).multiplyScalar(2);
    v.multiplyScalar(1 / Math.pow(Math.abs(v.x) ** 5 + Math.abs(v.y) ** 5 + Math.abs(v.z) ** 5, 1 / 5));
    const n = Math.sin(v.x * 3.1 + s) * Math.cos(v.y * 2.7 + s * 2) * .07 + Math.sin(v.z * 5 + v.x * 4.3 + s * 3) * .045;
    v.multiplyScalar(.5 * (1 + n));
    const edge = Math.max(0, n) * 3;
    c.copy(base).lerp(LIT, THREE.MathUtils.clamp(v.y * .95 + edge + .05, 0, .72)).lerp(DEEP, THREE.MathUtils.clamp(-v.y * 1.15 - .02, 0, .62));
    col.set([c.r, c.g, c.b], k * 3); p.setXYZ(k, v.x * w, v.y * h, v.z * d); uv.set([v.x * w * .7 + v.z * d * .5 + s, v.y * h * .8 + v.z * .4], k * 2);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z); g.computeVertexNormals();
  return g;
}

function tartan(a, b, line) {
  const [c, x] = canvas(128, 128); x.fillStyle = a; x.fillRect(0, 0, 128, 128);
  for (const r of [0, 1]) { x.save(); if (r) { x.translate(128, 0); x.rotate(Math.PI / 2); } x.globalAlpha = .55; x.fillStyle = b; x.fillRect(14, 0, 40, 128); x.globalAlpha = .9; x.fillStyle = line; x.fillRect(84, 0, 5, 128); x.fillRect(97, 0, 3, 128); x.restore(); }
  const t = texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// wooden marker for each stretch: one painted card per card it takes, carrying a symbol when only some sets count
// (rising bars: a run, '=': same number, '+': highest total, '-': lowest total, filled: same colour)
function marker(slots, rule, broken) {
  const [c, x] = canvas(384, 150);
  x.fillStyle = '#4a2c1b'; x.beginPath(); x.moveTo(8, 18); x.lineTo(372, 6); x.lineTo(380, 132); x.lineTo(196, 144); x.lineTo(4, 134); x.fill();
  x.fillStyle = broken ? '#d9793a' : '#a8703f'; x.beginPath(); x.moveTo(16, 26); x.lineTo(364, 15); x.lineTo(371, 124); x.lineTo(196, 135); x.lineTo(13, 126); x.fill(); x.save(); x.clip();
  for (let k = 0; k < 34; k++) { x.strokeStyle = k % 2 ? 'rgba(255,225,165,.28)' : 'rgba(70,35,15,.25)'; x.lineWidth = range(1, 5); const y = range(15, 135); x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(120, y + range(-8, 8), 260, y + range(-8, 8), 384, y + range(-5, 5)); x.stroke(); } x.restore();
  const w = 56, g = 15, t = slots * w + (slots - 1) * g;
  for (let k = 0; k < slots; k++) {
    x.save(); x.translate(192 - t / 2 + k * (w + g) + w / 2, 75); x.rotate(range(-.05, .05)); x.fillStyle = '#4a2c1b'; x.fillRect(-w / 2 - 3, -42, w + 6, 84); x.fillStyle = rule === 'colour' ? '#c4462f' : '#fff3d6'; x.fillRect(-w / 2 + 1, -38, w - 2, 76); x.fillStyle = '#4a2c1b';
    if (rule === 'sum') { x.fillRect(-18, -5, 36, 10); x.fillRect(-5, -18, 10, 36); }
    if (rule === 'low') x.fillRect(-18, -5, 36, 10);
    if (rule === 'same') { x.fillRect(-18, -14, 36, 9); x.fillRect(-18, 6, 36, 9); }
    if (rule === 'run') for (let j = 0; j <= k; j++) x.fillRect(-17, 20 - j * 19, 34, 11);
    x.restore();
  }
  return texture(c);
}

// grass, in curved blades with sunlit tips
function grass(spots, hue) {
  const g = new THREE.PlaneGeometry(.075, 1, 1, 4), p = g.attributes.position, col = new Float32Array(p.count * 3);
  g.translate(0, .5, 0);
  for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setX(k, p.getX(k) * (1 - y * .93)); p.setZ(k, y * y * .38); const q = .5 + y * .62; col.set([q, q, q * .9], k * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const n = g.attributes.normal; for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, .25);
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), spots.length), o = new THREE.Object3D(), c = new THREE.Color();
  spots.forEach(([x, z, h, y = 0], k) => { o.position.set(x, y, z); o.rotation.set(0, rnd() * 6.3, 0); o.scale.set(range(.8, 1.5), h * range(.6, 1.25), h * 1.3); o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, c.set(hue[Math.floor(rnd() * hue.length)])); });
  m.receiveShadow = true; return m;
}

function ground() {
  const W = 2048, H = 1536, [c, x] = canvas(W, H), U = W / 32; // 32 x 24 units
  x.fillStyle = '#f3efdf'; x.fillRect(0, 0, W, H);
  // greens thin out towards the edges, like a painting left unfinished
  const greens = ['#7f9443', '#93a550', '#6d8540', '#a8b25f', '#5e7a41', '#b7b970'];
  for (let k = 0; k < 15000; k++) {
    const a = rnd() * 6.283, r = Math.pow(rnd(), .62), px = Math.cos(a) * r * 14.5, pz = Math.sin(a) * r * 10.4;
    if (r > .72 && rnd() < (r - .72) * 3.4) continue;
    x.globalAlpha = range(.18, .6) * (r > .78 ? .7 : 1); x.strokeStyle = greens[Math.floor(rnd() * 6)]; x.lineWidth = range(4, 20); x.lineCap = 'round';
    const X = W / 2 + px * U, Y = H / 2 + pz * U, l = range(14, 60); x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + l / 2, Y + range(-14, 4), X + l, Y + range(-9, 9)); x.stroke();
  }
  for (let k = 0; k < 9000; k++) { const a = rnd() * 6.283, r = Math.pow(rnd(), .6) * .82, X = W / 2 + Math.cos(a) * r * 14.5 * U, Y = H / 2 + Math.sin(a) * r * 10.4 * U; x.globalAlpha = range(.2, .55); x.strokeStyle = greens[k % 6]; x.lineWidth = range(1.2, 3); x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + 1, Y - 7, X + range(-5, 6), Y - range(9, 19)); x.stroke(); }
  // worn paths either side of the wall where the cards go
  for (const s of [-1, 1]) for (let k = 0; k < 1500; k++) { const px = range(-5.5, 5.5), pz = s * range(.9, 4.6); x.globalAlpha = range(.05, .2); x.strokeStyle = ['#d9cf94', '#c4bd78', '#e6dfae'][k % 3]; x.lineWidth = range(5, 20); const X = W / 2 + px * U, Y = H / 2 + pz * U; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + range(20, 60), Y + range(-5, 5)); x.stroke(); }
  for (let k = 0; k < 60; k++) { x.globalAlpha = .05; x.fillStyle = '#26351d'; x.beginPath(); x.ellipse(W / 2 + range(-6.3, 6.3) * U, H / 2 + range(-.2, .4) * U, 70, 34, 0, 0, 7); x.fill(); }
  x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.save(); x.translate(W / 2, H / 2); x.scale(W / 2, H / 2);
  const fade = x.createRadialGradient(0, 0, .55, 0, 0, .98); fade.addColorStop(0, '#000'); fade.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = fade; x.fillRect(-1, -1, 2, 2); x.restore();
  const m = mesh(new THREE.PlaneGeometry(32, 24), new THREE.MeshStandardMaterial({ map: texture(c), roughness: 1, transparent: true })); m.rotation.x = -Math.PI / 2; m.castShadow = false; m.renderOrder = -5;
  return m;
}

function dancingDog() {
  const g = new THREE.Group(), fur = paint({ color: 0xfff6e6 }), ink = paint({ color: 0x3a2a2c }), scarf = new THREE.MeshStandardMaterial({ map: tartan('#8b5cf6', '#3b2370', '#ffd98a'), roughness: 1 });
  const ball = (m, x, y, z, a, b, c) => { const s = mesh(new THREE.SphereGeometry(1, 20, 14), m, x, y, z); s.scale.set(a, b, c); g.add(s); return s; };
  ball(fur, 0, .32, 0, .21, .27, .19); ball(fur, 0, .76, .03, .28, .25, .24); ball(ink, -.27, .75, 0, .08, .2, .11).rotation.z = -.15; ball(ink, .27, .75, 0, .08, .2, .11).rotation.z = .15;
  ball(ink, -.1, .8, .25, .032, .038, .02); ball(ink, .1, .8, .25, .032, .038, .02); ball(ink, 0, .71, .275, .05, .034, .03); ball(fur, -.1, .07, .03, .085, .1, .11); ball(fur, .1, .07, .03, .085, .1, .11);
  ball(fur, -.24, .52, .05, .07, .17, .07).rotation.z = .8; ball(fur, .24, .52, .05, .07, .17, .07).rotation.z = -.8; 
  const t = mesh(new THREE.TorusGeometry(.17, .055, 10, 24), scarf, 0, .54, .02); t.rotation.x = Math.PI / 2; g.add(t);
  return g;
}

// oil: { lane, toMe } is the stretch the pour is aimed at, and whether it falls on this side of the wall
export function createField(walls, { pots: potLanes, oil, dogAt, shine }) {
  const g = new THREE.Group(), rocks = [], blades = [], ticks = [];
  g.add(ground());
  const wood = paint({ color: 0x8c5a35 }), darkWood = paint({ color: 0x5d3a24 }), iron = new THREE.MeshStandardMaterial({ color: 0x6f6a72, roughness: .5, metalness: .5 }), core = new THREE.MeshStandardMaterial({ color: 0x3d3336, roughness: 1 });
  // a run of stones from x0 to x1, in courses
  const course = (x0, x1, y, h, d, z = 0) => { let x = x0; while (x < x1 - .05) { let w = range(.34, .68); if (x1 - x - w < .26) w = x1 - x; rocks.push(stone(w * 1.07, h * range(1.04, 1.16), d * range(.95, 1.1), x + w / 2, y + h / 2, z + range(-.03, .03), range(-.06, .06), range(-.05, .05))); x += w; } };
  walls.forEach((w, i) => {
    const X = laneX(i), L = X - LANE / 2, R = X + LANE / 2;
    if (w.broken) {
      course(L, L + .42, 0, .34, .62); course(R - .42, R, 0, .34, .62); course(L, L + .32, .32, .32, .58); course(R - .3, R, .32, .32, .58); course(L, L + .2, .62, .28, .52);
      for (let k = 0; k < 15; k++) { const s = range(.12, .32); rocks.push(stone(s * 1.2, s, s, X + range(-.5, .5), s * .4, range(-.5, .5), rnd() * 3, range(-.4, .4))); }
    } else if (w.slots === 4) { // round bastion
      for (let r = 0; r < 4; r++) for (let k = 0; k < 9; k++) { const a = (k + (r % 2) / 2) / 9 * Math.PI * 2, q = .56 - r * .015; rocks.push(stone(.46, .34, .34, X + Math.sin(a) * q, .15 + r * .29, Math.cos(a) * q, a, range(-.05, .05))); }
      for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; rocks.push(stone(.25, .25, .25, X + Math.sin(a) * .55, 1.28, Math.cos(a) * .55, a)); }
      const f = mesh(new THREE.CylinderGeometry(.55, .55, 1.1, 20), core, X, .55, 0); g.add(f); rocks.push(stone(.8, .2, .8, X, 1.06, 0, .4));
      course(L, L + .28, 0, .36, .56); course(R - .28, R, 0, .36, .56); course(L, L + .26, .34, .34, .54); course(R - .26, R, .34, .34, .54);
    } else if (w.kind === 'gate') {
      for (const s of [-1, 1]) for (let r = 0; r < 4; r++) rocks.push(stone(.36, .33, .68, X + s * .57, .16 + r * .3, 0, range(-.07, .07), range(-.05, .05)));
      for (const s of [-1, 1]) rocks.push(stone(.42, .2, .74, X + s * .57, 1.3, 0));
      for (let k = 0; k < 5; k++) g.add(mesh(new THREE.BoxGeometry(.155, 1.02 + [0, .07, .1, .06, .01][k], .12), k % 2 ? wood : darkWood, X + (k - 2) * .165, .52, 0));
      for (const y of [.3, .8]) g.add(mesh(new THREE.BoxGeometry(.84, .08, .17), iron, X, y, 0));
    } else {
      g.add(mesh(new THREE.BoxGeometry(LANE, .78, .36), core, X, .39, 0));
      course(L, R, 0, .34, .62); course(L, R, .32, .31, .57); course(L, R, .61, .28, .52);
      for (let k = 0; k < 4; k++) rocks.push(stone(.33, .2, .46, L + .2 + k * .37, .96, 0, range(-.2, .2), range(-.1, .1))); // cope stones
    }
    const m = mesh(new THREE.PlaneGeometry(.94, .37), new THREE.MeshStandardMaterial({ map: marker(w.slots, w.rule, w.broken), transparent: true, alphaTest: .4, roughness: 1 }), X, .33, w.slots === 4 ? .98 : w.broken ? .74 : .62); m.rotation.x = -.62; g.add(m);
  });
  const end = LANE * 3.5;
  for (const s of [-1, 1]) { for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) rocks.push(stone(.44, .35, .78, s * (end + .28 + (k - .5) * .38), .17 + r * .31, 0, range(-.08, .08), range(-.06, .06))); rocks.push(stone(.86, .22, .86, s * (end + .28), 1.36, 0)); course(s > 0 ? end + .66 : -end - 2.6, s > 0 ? end + 2.6 : -end - .66, 0, .34, .6); course(s > 0 ? end + .66 : -end - 1.9, s > 0 ? end + 1.9 : -end - .66, .32, .3, .55); course(s > 0 ? end + .66 : -end - 1.2, s > 0 ? end + 1.2 : -end - .66, .6, .27, .5); }
  for (let k = 0; k < 16; k++) { const s = range(.14, .42), x = (rnd() > .5 ? 1 : -1) * range(6.4, 10), z = range(-5, 4.5); rocks.push(stone(s * 1.4, s, s * 1.1, x, s * .3, z, rnd() * 3)); }
  g.add(mesh(mergeGeometries(rocks), paint({ vertexColors: true })));

  // grass hugs the foot of the wall, the gaps between lanes and the open field
  for (const s of [-1, 1]) for (let k = 0; k < 1500; k++) blades.push([range(-7.8, 7.8), s * range(.34, .66) + (s > 0 ? .08 : 0), range(.14, .34)]);
  for (let k = 0; k < 1300; k++) { const e = Math.floor(rnd() * 8) - 3.5; blades.push([e * LANE + range(-.09, .09), (rnd() > .5 ? 1 : -1) * range(.8, 4.4), range(.1, .24)]); }
  for (let c = 0; c < 150; c++) { const x = (rnd() > .5 ? 1 : -1) * range(5.75, 12), z = range(-7.5, 7), n = range(20, 48), h = range(.22, .6); for (let k = 0; k < n; k++) blades.push([x + range(-.26, .26), z + range(-.16, .16), h]); }
  for (let c = 0; c < 36; c++) { const x = range(-6, 6), z = c % 2 ? range(-8.6, -6.7) : range(6.5, 8.4); for (let k = 0; k < 30; k++) blades.push([x + range(-.25, .25), z + range(-.15, .15), range(.2, .45)]); }
  for (let c = 0; c < 26; c++) { const x = range(-7, 7); for (let k = 0; k < 6; k++) blades.push([x + range(-.1, .1), range(-.2, .2), .16, Math.abs(Math.abs(x) - 3) < .8 || Math.abs(x) < .8 || (x < -.7 && x > -2.3) ? -1 : .9]); }
  g.add(grass(blades, ['#8fa548', '#a9b85a', '#748f42', '#c2c56d', '#62803f']));

  // thistles
  const stem = paint({ color: 0x6f8a4a }), bulb = paint({ color: 0x8b9a58 }), bloom = paint({ color: 0xb8479c });
  for (const [x, z, h] of [[-6.5, .9, .8], [-6.8, 1.2, .55], [6.9, 1.5, .85], [6.6, 1.9, .6], [7.2, -2.3, .75], [-7.2, -3, .8], [-6.6, 3.9, .6], [-8.4, 2.4, .7], [8.6, 3.5, .8], [-7, -3.4, .5]]) {
    const t = new THREE.Group(); t.position.set(x, 0, z); t.rotation.set(range(-.1, .25), rnd() * 6, range(-.15, .15));
    t.add(mesh(new THREE.CylinderGeometry(.018, .028, h, 6), stem, 0, h / 2, 0)); const b = mesh(new THREE.SphereGeometry(.1, 14, 10), bulb, 0, h, 0); b.scale.y = .9; t.add(b);
    for (let k = 0; k < 16; k++) { const a = k * 2.4, q = Math.sqrt(k / 16), s = mesh(new THREE.ConeGeometry(.022, .22, 5), bloom, Math.sin(a) * q * .08, h + .15, Math.cos(a) * q * .08); s.rotation.set(Math.cos(a) * q * .7, 0, -Math.sin(a) * q * .7); t.add(s); }
    for (let k = 0; k < 4; k++) { const l = mesh(new THREE.ConeGeometry(.05, .3, 4), stem, 0, h * (.25 + k * .13), 0); l.rotation.set(1.1, k * 2, 0, 'YXZ'); l.translateY(.12); t.add(l); } g.add(t);
  }
  // arrows left over from the last round
  const feather = new THREE.MeshStandardMaterial({ color: 0xd8472f, side: THREE.DoubleSide, roughness: 1 });
  for (const [x, y, z, rx, rz] of [[-4.9, .55, .3, 1, .25], [3.4, .5, .3, .9, -.3], [-.95, .5, .34, .95, .15], [6.5, 0, 3.2, .35, -.4], [7.1, 0, 2.9, .3, -.15], [-6.3, 0, 2.6, .3, .45], [-7.6, 0, -1.5, -.2, .4], [7.9, 0, -3.4, .2, -.5]]) {
    const a = new THREE.Group(); a.position.set(x, y, z); a.rotation.set(rx, 0, rz); a.add(mesh(new THREE.CylinderGeometry(.024, .024, .95, 7), wood, 0, .44, 0));
    for (let k = 0; k < 3; k++) { const f = mesh(new THREE.PlaneGeometry(.1, .3), feather, 0, .8, 0); f.rotation.y = k * 2.09; f.translateX(.055); a.add(f); } g.add(a);
  }
  // round shields leaning on the wall ends, in each player's tartan
  for (const [s, z, a, b] of [[1, .62, '#8b5cf6', '#3b2370'], [-1, -.62, '#ec4899', '#7a1b4c'], [-1, .62, '#8b5cf6', '#3b2370'], [1, -.62, '#ec4899', '#7a1b4c']]) {
    const d = new THREE.Group(); d.position.set(s * 6.55, .42, z * 1.05); d.rotation.x = z > 0 ? 1.0 : 2.15;
    d.add(mesh(new THREE.CylinderGeometry(.42, .42, .07, 30), new THREE.MeshStandardMaterial({ map: tartan(a, b, '#ffe2a0'), roughness: .9 })), mesh(new THREE.TorusGeometry(.42, .045, 10, 34).rotateX(Math.PI / 2), darkWood), mesh(new THREE.SphereGeometry(.11, 16, 10), iron, 0, .04, 0)); g.add(d);
  }
  const spot = dogAt || [end + .28, 1.49, 0], pup = dancingDog(); pup.position.set(...spot); pup.rotation.y = -.25; g.add(pup);
  if (dogAt) { pup.scale.setScalar(1.35); g.add(mesh(stone(1.3, .5, .95, spot[0], spot[1] - .22, spot[2]), paint({ vertexColors: true }))); }
  ticks.push((t) => { pup.position.y = spot[1] + Math.abs(Math.sin(t * 5)) * .13; pup.rotation.z = Math.sin(t * 5) * .15; });

  /* oil cauldrons along the top of the wall */
  const oilMat = new THREE.MeshPhysicalMaterial({ color: 0xc96a12, emissive: 0x8a3200, emissiveIntensity: .5, roughness: .3, clearcoat: .5, clearcoatRoughness: .08, envMap: shine, envMapIntensity: .2, side: THREE.DoubleSide });
  const black = paint({ color: 0x4a4246, roughness: .6, side: THREE.DoubleSide }), flame = new THREE.MeshBasicMaterial({ color: 0xffa63d });
  const shape = new THREE.LatheGeometry([[0, 0], [.18, .01], [.33, .12], [.37, .27], [.32, .4], [.38, .45], [.38, .5], [.31, .48]].map(([u, v]) => new THREE.Vector2(u, v)), 30), pots = new Map();
  for (const lane of potLanes) {
    const c = new THREE.Group(), body = new THREE.Group(); c.position.set(laneX(lane), 1.0, 0); body.position.y = .1; c.add(body); g.add(c);
    const top = mesh(new THREE.CircleGeometry(.32, 28), oilMat, 0, .42, 0); top.rotation.x = -Math.PI / 2; top.castShadow = false;
    body.add(mesh(shape, black), top, mesh(new THREE.TorusGeometry(.37, .035, 8, 30).rotateX(Math.PI / 2), black, 0, .47, 0));
    for (const s of [-1, 1]) { const ring = mesh(new THREE.TorusGeometry(.08, .022, 8, 18), black, s * .42, .33, 0); body.add(ring); c.add(mesh(new THREE.BoxGeometry(.09, .5, .12), darkWood, s * .46, .2, 0)); }
    for (let k = 0; k < 5; k++) { const f = mesh(new THREE.ConeGeometry(.06, .2, 7), flame, (k - 2) * .11, .04, .2); f.castShadow = false; c.add(f); ticks.push((t) => { f.scale.y = 1 + Math.sin(t * 11 + k * 2) * .3; }); }
    const bub = [0, 1, 2].map((k) => { const m = mesh(new THREE.SphereGeometry(.05, 10, 8), oilMat); body.add(m); ticks.push((t) => { const u = (t * .8 + k / 3) % 1; m.position.set(Math.sin(k * 2.4) * .17, .42, Math.cos(k * 2.4) * .17); m.scale.setScalar(Math.sin(u * Math.PI) + .01); }); return m; });
    bub.forEach((m, k) => m.position.set(Math.sin(k * 2.4) * .17, .42, Math.cos(k * 2.4) * .17));
    pots.set(lane, body);
  }
  /* the spill: a thick sheet in fingers, over the top, down the face and out towards the nearest card */
  const dir = oil.toMe ? 1 : -1, X = laneX(oil.lane), A = 56, B = 60, geo = new THREE.PlaneGeometry(1, 1, A, B), pos = geo.attributes.position;
  const prof = [[.28, 1.36], [.4, 1.16], [.44, .9], [.46, .5], [.5, .12], [.66, .07], [oil.toMe ? 1.4 : 2.35, oil.toMe ? .05 : .17]], cum = [0];
  for (let k = 1; k < prof.length; k++) cum.push(cum[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]));
  const sheet = mesh(geo, oilMat), total = cum[cum.length - 1]; sheet.visible = false; sheet.frustumCulled = false; g.add(sheet);
  const bone = paint({ color: 0xfff3dc }), bones = [0, 1, 2, 3].map((k) => { const o = new THREE.Group(); o.add(mesh(new THREE.CylinderGeometry(.035, .035, .26, 8).rotateZ(Math.PI / 2), bone)); for (const u of [-1, 1]) for (const v of [-1, 1]) o.add(mesh(new THREE.SphereGeometry(.055, 10, 8), bone, u * .14, 0, v * .045)); o.visible = false; g.add(o); return o; });
  function setOil(q) { // 0 nothing, 1 landed
    const body = pots.get(oil.lane); if (body) { body.rotation.x = dir * THREE.MathUtils.clamp(q * 6, 0, 1) * .95; body.position.z = dir * THREE.MathUtils.clamp(q * 6, 0, 1) * .1; }
    sheet.visible = q > .1; const run = THREE.MathUtils.clamp((q - .1) / .9, .001, 1);
    for (let a = 0; a <= A; a++) {
      const u = a / A * 2 - 1, finger = .5 + .5 * Math.cos(u * 11 + Math.sin(u * 4)), len = total * run * (1 - Math.abs(u) ** (oil.toMe ? 2.4 : 4) * (oil.toMe ? .42 : .3)) * (oil.toMe ? .78 + .22 * finger : .9 + .1 * finger);
      for (let b = 0; b <= B; b++) {
        const v = b / B, l = v * len; let k = 1; while (k < prof.length - 1 && cum[k] < l) k++;
        const f = (l - cum[k - 1]) / (cum[k] - cum[k - 1]), rim = Math.sqrt(Math.max(0, 1 - u ** 6)), tip = Math.sqrt(Math.max(0, 1 - Math.max(0, (v - .88) / .12) ** 2)), fat = rim * tip * (.04 + .05 * finger), flat = THREE.MathUtils.clamp((l - cum[3]) / (cum[5] - cum[3]), 0, 1);
        const spread = .2 + .2 * THREE.MathUtils.smoothstep(l, 0, .5) + (oil.toMe ? .1 : .16) * flat;
        pos.setXYZ(b * (A + 1) + a, X + u * spread, THREE.MathUtils.lerp(prof[k - 1][1], prof[k][1], f) + fat * (.25 + flat * .6) - .01, dir * (THREE.MathUtils.lerp(prof[k - 1][0], prof[k][0], f) + fat * (1 - flat)));
      }
    }
    pos.needsUpdate = true; geo.computeVertexNormals();
    bones.forEach((o, k) => { const d = THREE.MathUtils.clamp(q * 1.5 - .2 - k * .08, 0, 1), fall = THREE.MathUtils.clamp(d * 1.6, 0, 1); o.visible = d > 0; o.position.set(X + [-.34, .3, -.12, .42][k] * (.5 + d * .6), 1.4 - fall * fall * 1.28, dir * (.35 + d * [.45, .62, .75, .35][k])); o.rotation.set(d * 2 * k, k * 1.3 + d * 2, d * 6.28); });
  }
  return { group: g, setOil, tick: (t) => ticks.forEach((f) => f(t)) };
}
