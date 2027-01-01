import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t; };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const matt = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...extra });
const shiny = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: .3, clearcoat: 1, clearcoatRoughness: .15 });
const mesh = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
const RED = '#d9342b', CREAM = '#fff6e4';
export const EDGE = 3; // the blanket reaches this far from the middle; the 25 squares reach 2.5

const check = (g, x, y, size, n, alpha) => { // gingham: stripes both ways, darker where they cross
  g.fillStyle = RED; g.globalAlpha = alpha; const s = size / n;
  for (let i = 0; i < n; i += 2) { g.fillRect(x + i * s, y, s, size); g.fillRect(x, y + i * s, size, s); }
  g.globalAlpha = 1;
};
function blanket(scene) {
  const U = 320, pic = paint(U * 6, U * 6, (g) => {
    g.fillStyle = CREAM; g.fillRect(0, 0, U * 6, U * 6);
    check(g, 0, 0, U * 6, 48, .62);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
      const x = U * (c + .5), y = U * (r + .5);
      g.fillStyle = CREAM; g.fillRect(x, y, U, U);
      if ((r + c) % 2) check(g, x, y, U, 8, .27);
    }
    g.strokeStyle = RED; g.lineWidth = 9;
    for (let i = 0; i <= 5; i++) { const p = U * (i + .5); g.beginPath(); g.moveTo(p, U / 2); g.lineTo(p, U * 5.5); g.moveTo(U / 2, p); g.lineTo(U * 5.5, p); g.stroke(); }
    g.fillStyle = '#5a2a10'; g.globalAlpha = .05; for (let i = 0; i < U * 6; i += 6) { g.fillRect(i, 0, 2, U * 6); g.fillRect(0, i, U * 6, 2); } g.globalAlpha = 1;
  });
  // flat under the squares, gently rumpled round the hem
  const hem = (x, z) => { const o = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 2.5) * 2; return o * o * (.07 + .06 * Math.sin(x * 3.1 + z * 1.7) + .04 * Math.sin(z * 4.3 - x * 2.2)); };
  const geo = new THREE.PlaneGeometry(6, 6, 120, 120); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, hem(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  mesh(geo, new THREE.MeshStandardMaterial({ map: pic, roughness: .95, side: THREE.DoubleSide }), 0, 0, 0, scene);
  const tassel = new THREE.InstancedMesh(new THREE.CapsuleGeometry(.022, .2, 4, 8).rotateX(Math.PI / 2), matt(CREAM), 124), m = new THREE.Object3D();
  for (let i = 0; i < 124; i++) { const s = i < 62 ? 1 : -1, x = -2.96 + (i % 62) * .097; m.position.set(x, hem(x, s * 3) - .01, s * 3.1); m.rotation.y = (rnd() - .5) * .5; m.updateMatrix(); tassel.setMatrixAt(i, m.matrix); }
  tassel.castShadow = tassel.receiveShadow = true; scene.add(tassel);
  for (const z of [-2, 2]) { // a plate marks each lead's home spot
    mesh(new THREE.CylinderGeometry(.485, .4, .05, 64), shiny('#fffdf6'), 0, .025, z, scene);
    const ring = mesh(new THREE.TorusGeometry(.46, .022, 10, 64), shiny('#2d6fd6'), 0, .052, z, scene); ring.rotation.x = Math.PI / 2;
  }
}

function lawn(scene) {
  const ground = mesh(new THREE.PlaneGeometry(90, 90), matt('#5f9f3c', { roughness: 1 }), 0, -.06, 0, scene); ground.rotation.x = -Math.PI / 2; ground.castShadow = false;
  const blade = new THREE.BufferGeometry(); blade.setAttribute('position', new THREE.Float32BufferAttribute([-.025, 0, 0, .025, 0, 0, .02, .2, .03, .025, 0, 0, -.025, 0, 0, .02, .2, .03], 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 18 }, (_, i) => +(i % 3 === 1)), 3));
  const N = 42000, grass = new THREE.InstancedMesh(blade, matt('#fff', { roughness: 1 }), N), m = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    let x, z; do { x = (rnd() - .5) * 26; z = (rnd() - .5) * 20 - 1; } while (Math.max(Math.abs(x), Math.abs(z)) < EDGE - .05);
    m.position.set(x, -.06, z); m.rotation.set((rnd() - .5) * .7, rnd() * 6.3, 0); m.scale.setScalar(.6 + rnd() * .7); m.updateMatrix(); grass.setMatrixAt(i, m.matrix);
    grass.setColorAt(i, c.set(['#5f9f3a', '#6cae44', '#7abc50', '#589637'][i % 4]));
  }
  grass.receiveShadow = true; scene.add(grass);
  const petal = new THREE.SphereGeometry(.045, 8, 6), white = matt('#fff'), yolk = matt('#ffc629');
  for (const [x, z] of [[-3.7, 2.5], [-4.1, 2.9], [3.5, -2.6], [3.8, -1.2], [-5.9, .6], [3.45, 2.3], [-6.6, 3.1], [4, 3.6], [-3.5, -3.6], [1.2, -3.7], [-7.6, -1.6], [-1.9, 3.7]]) {
    mesh(petal, yolk, x, .12, z, scene); for (let i = 0; i < 7; i++) mesh(petal, white, x + Math.sin(i * .9) * .085, .11, z + Math.cos(i * .9) * .085, scene).scale.y = .4;
  }
}

function basket(scene) {
  const g = new THREE.Group(); g.position.set(-4.6, -.05, -2.3); g.rotation.y = .45; scene.add(g);
  const weave = paint(128, 128, (c) => { c.fillStyle = '#8a5424'; c.fillRect(0, 0, 128, 128); for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) { c.fillStyle = (x + y) % 2 ? '#d99a52' : '#c58543'; c.beginPath(); c.roundRect(x * 64 + ((y % 2) * 32) - 30, y * 32 + 3, 60, 26, 12); c.fill(); c.beginPath(); c.roundRect(x * 64 + ((y % 2) * 32) + 98, y * 32 + 3, 60, 26, 12); c.fill(); } });
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping; weave.repeat.set(12, 3);
  const wicker = new THREE.MeshStandardMaterial({ map: weave, roughness: .8 }), cane = matt('#c98a47');
  const oval = (o) => { o.scale.x = 1.35; return o; };
  oval(mesh(new THREE.CylinderGeometry(.95, .8, 1, 64, 1, true), wicker, 0, .5, 0, g));
  for (const [r, y, t] of [[.96, 1, .07], [.81, .04, .06]]) { const o = mesh(new THREE.TorusGeometry(r, t, 12, 64).rotateX(Math.PI / 2), cane, 0, y, 0, g); oval(o); }
  const cloth = paint(256, 256, (c) => { c.fillStyle = CREAM; c.fillRect(0, 0, 256, 256); check(c, 0, 0, 256, 16, .55); });
  const puff = oval(mesh(new THREE.SphereGeometry(.9, 48, 24), new THREE.MeshStandardMaterial({ map: cloth, roughness: .95 }), 0, .92, 0, g)); puff.scale.y = .28;
  mesh(new THREE.TorusGeometry(1.15, .065, 12, 48, Math.PI), cane, 0, .95, 0, g);
  const crust = matt('#d98f3c', { roughness: .55 }), cut = matt('#f6d08a');
  for (const [x, a] of [[-.45, .5], [-.15, .25]]) { const b = mesh(new THREE.CapsuleGeometry(.15, 1, 8, 20), crust, x, 1.4, -.1, g); b.rotation.set(-.3, 0, a); for (let i = 0; i < 3; i++) { const s = mesh(new THREE.CapsuleGeometry(.025, .14, 4, 8), cut, 0, .1 + i * .22, .14, b); s.rotation.z = .9; } }
}

function food(scene) {
  const melon = new THREE.Group(); melon.position.set(-3.85, .02, 1.2); melon.rotation.set(-Math.PI / 2 + .12, 0, .5); scene.add(melon);
  [[.72, '#2d8a3e', .2], [.65, '#eef5c8', .215], [.6, '#f0443f', .23]].forEach(([r, col, d]) => { const s = new THREE.Shape(); s.absarc(0, 0, r, Math.PI, 0, false); mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 40 }), shiny(col), 0, 0, 0, melon); });
  for (const [x, y] of [[-.35, -.14], [0, -.14], [.35, -.14], [-.18, -.34], [.18, -.34]]) mesh(new THREE.SphereGeometry(.032, 10, 8), shiny('#2a1a14'), x, y, .235, melon).scale.y = 1.6;

  const plate = new THREE.Group(); plate.position.set(-5.5, .05, .25); plate.rotation.y = .5; scene.add(plate);
  mesh(new THREE.CylinderGeometry(.72, .55, .07, 64), shiny('#fffdf6'), 0, 0, 0, plate); mesh(new THREE.TorusGeometry(.69, .025, 10, 64).rotateX(Math.PI / 2), shiny('#2d6fd6'), 0, .04, 0, plate);
  const tri = (s) => { const t = new THREE.Shape(); t.moveTo(-s, -s * .5); t.lineTo(s, -s * .5); t.lineTo(0, s * .5); return t; };
  for (const [z, a] of [[.22, 0], [-.22, Math.PI]]) { const w = new THREE.Group(); w.position.set(0, .05, z); w.rotation.y = a; plate.add(w); [[0, '#fbe3b4', .4, .09], [.09, '#5cb43c', .43, .03], [.12, '#f0443f', .39, .04], [.16, '#fbe3b4', .4, .09]].forEach(([y, c, s, d]) => mesh(new THREE.ExtrudeGeometry(tri(s), { depth: d, bevelEnabled: false }).rotateX(-Math.PI / 2), matt(c), 0, y, 0, w)); }

  for (const [x, z, a] of [[-3.55, -.35, .3], [-3.9, -.5, 2], [-3.6, -.85, 4]]) { const s = new THREE.Group(); s.position.set(x, .1, z); s.rotation.set(1.1, a, 0); scene.add(s); const b = mesh(new THREE.SphereGeometry(.16, 24, 18), shiny('#e8262f'), 0, 0, 0, s); b.scale.set(1, 1.25, 1); for (let i = 0; i < 5; i++) { const l = mesh(new THREE.SphereGeometry(.06, 10, 8), matt('#3c9a35'), Math.sin(i * 1.26) * .08, .18, Math.cos(i * 1.26) * .08, s); l.scale.y = .35; } }

  const ball = mesh(new THREE.SphereGeometry(.27, 32, 24), matt('#d6ee3c'), 3.75, .2, .7, scene); ball.rotation.set(.5, .3, .4); // somebody's ball
  const seam = new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => { const t = i / 40 * Math.PI * 2, a = .44; return new THREE.Vector3(Math.cos(t) + a * Math.cos(3 * t), Math.sin(t) - a * Math.sin(3 * t), 1.33 * Math.sin(2 * t)).normalize().multiplyScalar(.27); }), true);
  mesh(new THREE.TubeGeometry(seam, 120, .014, 6, true), matt('#fff'), 0, 0, 0, ball);
}

export function picnic(scene) { lawn(scene); blanket(scene); basket(scene); food(scene); }
