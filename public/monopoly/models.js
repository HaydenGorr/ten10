// Little models for the places that aren't a building. Each one is drawn round its plot's
// middle with +z facing the tile, and looks right from behind too, since the board spins.
// `b` is the builder in town.js: b.put(geometry, colour, position, { rot, scale, tex }).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { INK, mix } from '/monopoly/icons.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const soft = new RoundedBoxGeometry(1, 1, 1, 2, 0.12);
const ball = new THREE.SphereGeometry(1, 16, 12);
const plane = new THREE.PlaneGeometry(1, 1);
const tube = (r1, r2, h, n = 20) => new THREE.CylinderGeometry(r1, r2, h, n);
const ring = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 24, arc);
const HALF = Math.PI / 2;
const STEEL = '#9aa7b3', WOOD = '#a0623a', GOLD = '#ffc93c';

// a bar between two points
function bar(b, colour, [x1, y1, z1], [x2, y2, z2], r = 0.012) {
  const a = new THREE.Vector3(x1, y1, z1), d = new THREE.Vector3(x2, y2, z2).sub(a), len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  const e = new THREE.Euler().setFromQuaternion(q), m = a.addScaledVector(d, 0.5);
  b.put(tube(r, r, len, 6), colour, m.toArray(), { rot: [e.x, e.y, e.z] });
}
const plinth = (b, colour, r = 0.3, depth = 1) => b.put(tube(r, r * 1.06, 0.05, 32), colour, [0, 0.025, 0], { scale: [1, 1, depth] });

/* ---------- food and drink ---------- */

function taco(b, atlas, colour) {
  plinth(b, colour, 0.365, 0.65);
  const shell = new THREE.ExtrudeGeometry(new THREE.Shape().absarc(0, 0, 0.34, 0, Math.PI), { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 24 });
  b.put(shell, '#f2b544', [0, 0.07, 0.085], { rot: [0.2, 0, 0] });
  b.put(shell, '#e5a235', [0, 0.07, -0.115], { rot: [-0.2, 0, 0] });
  for (let n = 0; n < 17; n++) { // lettuce, tomato and cheese poking out along the top
    const a = 0.25 + (n / 16) * (Math.PI - 0.5), out = 0.33 + (n % 3) * 0.02;
    b.put(ball, ['#6fbf4b', '#e8473f', '#ffe08a', '#57a83c'][n % 4], [Math.cos(a) * out, 0.08 + Math.sin(a) * out, ((n * 7) % 5 - 2) * 0.03], { scale: [0.055, 0.045, 0.06] });
  }
}

function cocktail(b, atlas, colour) {
  plinth(b, colour, 0.3);
  b.put(tube(0.15, 0.16, 0.025, 28), '#e8f6fb', [0, 0.065, 0]);
  b.put(tube(0.018, 0.018, 0.28, 10), '#e8f6fb', [0, 0.2, 0]);
  b.put(tube(0.27, 0.02, 0.27, 32), '#ff7d6e', [0, 0.465, 0]);
  b.put(tube(0.272, 0.2, 0.07, 32), '#ffb14d', [0, 0.57, 0]);
  b.put(ring(0.272, 0.014), '#ffffff', [0, 0.607, 0], { rot: [HALF, 0, 0] });
  b.put(tube(0.09, 0.09, 0.02, 20), '#7cc94f', [0.25, 0.63, 0.03], { rot: [HALF, 0, 0] }); // a slice of lime
  b.put(tube(0.07, 0.07, 0.026, 20), '#d8f2a8', [0.25, 0.63, 0.03], { rot: [HALF, 0, 0] });
  bar(b, '#ef7fb0', [0.02, 0.55, 0.05], [0.13, 0.88, 0.1], 0.014);
  bar(b, WOOD, [-0.05, 0.55, 0], [-0.13, 0.84, 0], 0.008); // and a paper umbrella
  b.put(new THREE.ConeGeometry(0.17, 0.09, 10), '#3c66c9', [-0.13, 0.84, 0], { rot: [0, 0, 0.24] });
  b.put(ball, '#e8473f', [-0.05, 0.62, 0.1], { scale: [0.045, 0.045, 0.045] });
}

function burrito(b, atlas, colour) { // stands on the small corner plot, so it's tall and slim
  plinth(b, colour, 0.17, 0.8);
  b.put(tube(0.125, 0.1, 0.34, 24), '#d5dde3', [0, 0.22, 0]);
  for (let n = 0; n < 9; n++) { // the torn edge of the foil
    const a = (n / 9) * Math.PI * 2;
    b.put(new THREE.ConeGeometry(0.05, 0.1, 4), n % 2 ? '#eef3f6' : '#c3cdd5', [Math.cos(a) * 0.112, 0.4, Math.sin(a) * 0.112], { rot: [0, -a, 0] });
  }
  b.put(tube(0.118, 0.12, 0.3, 24), '#f3d9a4', [0, 0.5, 0]);
  for (const [x, y, z, s] of [[0.06, 0.45, 0.102, 0.02], [-0.05, 0.56, 0.108, 0.024], [0.02, 0.6, 0.114, 0.014], [-0.06, 0.47, -0.1, 0.022], [0.05, 0.57, -0.106, 0.02]]) b.put(ball, '#c98f4e', [x, y, z], { scale: [s, s, 0.008] });
  b.put(ring(0.1, 0.03), '#f3d9a4', [0, 0.65, 0], { rot: [HALF, 0, 0] });
  for (let n = 0; n < 9; n++) b.put(ball, ['#6fbf4b', '#8a4b2f', '#ffffff', '#e8473f'][n % 4], [Math.cos(n * 2.4) * 0.062, 0.655 + (n % 3) * 0.012, Math.sin(n * 2.4) * 0.062], { scale: [0.036, 0.034, 0.036] });
}

/* ---------- things round town ---------- */

function moped(b, atlas, colour) {
  const teal = '#1fb8ab', body = '#ffd24a';
  for (const x of [-0.24, 0.27]) {
    b.put(ring(0.088, 0.032), '#2b3640', [x, 0.12, 0]);
    b.put(tube(0.05, 0.05, 0.05), '#e3e9ed', [x, 0.12, 0], { rot: [HALF, 0, 0] });
  }
  b.put(soft, body, [-0.19, 0.24, 0], { scale: [0.34, 0.17, 0.17] });
  b.put(soft, mix(body, '#000000', 0.12), [0.04, 0.145, 0], { scale: [0.26, 0.05, 0.16] });
  b.put(soft, body, [0.185, 0.27, 0], { scale: [0.06, 0.3, 0.2], rot: [0, 0, 0.22] }); // leg shield
  b.put(soft, body, [0.27, 0.215, 0], { scale: [0.2, 0.05, 0.1], rot: [0, 0, -0.1] });
  bar(b, STEEL, [0.27, 0.12, 0.045], [0.16, 0.46, 0.03], 0.014);
  bar(b, STEEL, [0.27, 0.12, -0.045], [0.16, 0.46, -0.03], 0.014);
  bar(b, '#2b3640', [0.14, 0.47, -0.15], [0.14, 0.47, 0.15], 0.018);
  for (const z of [-1, 1]) { bar(b, STEEL, [0.14, 0.47, z * 0.11], [0.15, 0.56, z * 0.14], 0.008); b.put(ball, '#cfe6f2', [0.15, 0.57, z * 0.14], { scale: [0.015, 0.03, 0.035] }); }
  b.put(ball, '#fff6cf', [0.2, 0.42, 0], { scale: [0.04, 0.045, 0.045] });
  b.put(soft, '#2b3640', [-0.1, 0.345, 0], { scale: [0.24, 0.055, 0.15] }); // seat
  b.put(soft, teal, [-0.28, 0.49, 0], { scale: [0.26, 0.25, 0.27] }); // the food box
  b.put(box, '#ffffff', [-0.28, 0.54, 0], { scale: [0.265, 0.025, 0.275] });
  b.put(ball, '#e8473f', [-0.37, 0.27, 0], { scale: [0.02, 0.03, 0.05] });
}

function telly(b, atlas) {
  const screen = atlas.add(320, 190, 1, (c, w, h) => { // someone's settling in for a film
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#3b1d5e'); g.addColorStop(0.55, '#c23a5b'); g.addColorStop(1, '#ff9d4d');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffe9ae'; c.beginPath(); c.arc(238, 62, 26, 0, 7); c.fill();
    c.fillStyle = '#2a1440'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, 140); c.lineTo(60, 98); c.lineTo(128, 150); c.lineTo(190, 112); c.lineTo(w, 160); c.lineTo(w, h); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(134, 62); c.lineTo(194, 97); c.lineTo(134, 132); c.fill();
  });
  b.put(soft, '#ffffff', [0, 0.05, 0], { scale: [0.72, 0.1, 0.26] }); // on its own little cabinet
  b.put(box, INK, [0, 0.11, 0], { scale: [0.34, 0.02, 0.16] });
  b.put(box, INK, [0, 0.15, 0], { scale: [0.06, 0.08, 0.05] });
  b.put(box, '#1a242e', [0, 0.42, 0], { scale: [0.78, 0.48, 0.05] });
  for (const s of [1, -1]) b.put(plane, '#ffffff', [0, 0.42, s * 0.027], { scale: [0.73, 0.43, 1], rot: [0, s > 0 ? 0 : Math.PI, 0], tex: screen });
}

function radioTower(b) {
  b.put(box, '#d9d3c4', [0, 0.02, 0], { scale: [0.52, 0.04, 0.46] });
  const levels = [[0.04, 0.19], [0.24, 0.145], [0.44, 0.105], [0.62, 0.072], [0.78, 0.045], [0.92, 0.022]];
  const legs = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (let n = 0; n < levels.length - 1; n++) {
    const [y1, r1] = levels[n], [y2, r2] = levels[n + 1], colour = n % 2 ? '#ffffff' : '#ea4f47';
    legs.forEach(([x, z], k) => {
      const [u, v] = legs[(k + 1) % 4];
      bar(b, colour, [x * r1, y1, z * r1], [x * r2, y2, z * r2], 0.014);
      bar(b, colour, [x * r2, y2, z * r2], [u * r2, y2, v * r2], 0.009);
      bar(b, colour, [x * r1, y1, z * r1], [u * r2, y2, v * r2], 0.007);
      bar(b, colour, [u * r1, y1, v * r1], [x * r2, y2, z * r2], 0.007);
    });
  }
  bar(b, '#ffffff', [0, 0.92, 0], [0, 1.1, 0], 0.014);
  b.put(ball, '#ff3b30', [0, 1.11, 0], { scale: [0.032, 0.032, 0.032] });
  for (const [y, a] of [[0.56, 0.5], [0.72, 2.7], [0.5, 4.2]]) { // dishes
    const x = Math.sin(a) * 0.12, z = Math.cos(a) * 0.12;
    b.put(tube(0.06, 0.03, 0.035, 18), '#f4f7f9', [x, y, z], { rot: [HALF, 0, -a] });
  }
  b.put(box, '#f6e3c5', [0.17, 0.09, 0.0], { scale: [0.1, 0.1, 0.14] }); // the engineers' hut
  b.put(box, '#566173', [0.17, 0.148, 0.0], { scale: [0.12, 0.016, 0.16] });
}

function ticketGates(b) {
  b.put(box, '#cfd6dc', [0, 0.012, 0], { scale: [0.79, 0.024, 0.5] });
  for (let n = 0; n < 4; n++) {
    const x = -0.33 + n * 0.22;
    b.put(soft, '#e9eef2', [x, 0.17, 0], { scale: [0.085, 0.31, 0.44] });
    b.put(box, '#7d8b98', [x, 0.06, 0], { scale: [0.09, 0.07, 0.445] });
    for (const s of [1, -1]) { // the yellow card reader at each end, tipped towards you
      b.put(tube(0.05, 0.05, 0.03, 20), '#2c4a9a', [x, 0.335, s * 0.15], { rot: [s * 0.35, 0, 0] });
      b.put(tube(0.041, 0.041, 0.036, 20), '#ffd400', [x, 0.337, s * 0.15], { rot: [s * 0.35, 0, 0] });
      b.put(box, (n + (s > 0)) % 2 ? '#35b56a' : '#e8473f', [x, 0.25, s * 0.222], { scale: [0.045, 0.045, 0.006] });
    }
    if (n < 3) for (const s of [1, -1]) { // the paddles; the middle gate is open
      const open = n === 1, px = x + 0.11 - s * 0.072;
      if (open) b.put(box, '#e8473f', [x + 0.11 - s * 0.07, 0.2, 0.055], { scale: [0.012, 0.16, 0.1] });
      else b.put(box, '#e8473f', [px + s * 0.018, 0.2, 0], { scale: [0.075, 0.16, 0.014] });
    }
  }
  // someone's card, just touching in
  b.put(box, '#3c66c9', [-0.11, 0.43, 0.15], { scale: [0.13, 0.085, 0.01], rot: [-0.5, 0.2, 0.1] });
  b.put(box, '#7cc4ea', [-0.11, 0.43, 0.15], { scale: [0.131, 0.02, 0.012], rot: [-0.5, 0.2, 0.1] });
}

function chest(b) {
  const w = 0.62, d = 0.38, h = 0.24;
  b.put(box, WOOD, [0, h / 2 + 0.01, 0], { scale: [w, h, d] });
  b.put(box, '#5b3520', [0, h + 0.012, 0], { scale: [w - 0.05, 0.006, d - 0.05] });
  for (let n = 0; n < 26; n++) { // heaped with coins
    const a = n * 2.4, r = Math.sqrt(n / 26);
    b.put(tube(0.045, 0.045, 0.016, 14), n % 3 ? GOLD : '#ffe08a', [Math.cos(a) * r * 0.24, h + 0.02 + (1 - r) * 0.07, Math.sin(a) * r * 0.13], { rot: [Math.sin(n) * 0.5, 0, Math.cos(n * 1.7) * 0.5] });
  }
  for (const [x, z, c] of [[-0.14, 0.05, '#e8473f'], [0.13, 0.04, '#58c4d8'], [0.02, -0.03, '#ef7fb0']]) b.put(new THREE.OctahedronGeometry(0.045), c, [x, h + 0.1, z]);
  // the lid, propped open on its hinge at the back
  const tilt = -1.0, lid = (geo, colour, x, y, z, scale) => {
    const c = Math.cos(tilt), s = Math.sin(tilt);
    b.put(geo, colour, [x, h + 0.02 + y * c - z * s, -d / 2 + y * s + z * c], { rot: [tilt, 0, 0], scale });
  };
  const dome = new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 1, false, 0, Math.PI).rotateZ(HALF);
  lid(dome, WOOD, 0, 0, d / 2, [w, 0.34, d]);
  lid(box, '#7a4a2c', 0, -0.006, d / 2, [w, 0.012, d]); // its underside
  for (const x of [-0.22, 0.22]) { lid(dome, GOLD, x, 0, d / 2, [0.05, 0.37, d + 0.02]); lid(box, GOLD, x, -0.008, d / 2, [0.05, 0.016, d + 0.02]); b.put(box, GOLD, [x, h / 2 + 0.01, 0], { scale: [0.05, h + 0.004, d + 0.014] }); }
  b.put(box, GOLD, [0, h - 0.04, d / 2 + 0.006], { scale: [0.1, 0.11, 0.02] });
  b.put(box, '#5b3520', [0, h - 0.045, d / 2 + 0.018], { scale: [0.02, 0.045, 0.004] });
}

/* ---------- stations ---------- */

// each on its own line's colour: Stratford, Romford, Ealing Common, Hammersmith
const LINE = { 5: '#e0453c', 15: '#7a5bc7', 25: '#2f9b6b', 35: '#ef7fb0' };

function station(b, atlas, colour, i) {
  b.put(box, '#b9ab92', [0, 0.01, 0.1], { scale: [0.8, 0.02, 0.26] }); // ballast
  for (let n = 0; n < 10; n++) b.put(box, '#7a5236', [-0.36 + n * 0.08, 0.026, 0.1], { scale: [0.035, 0.014, 0.23] });
  for (const z of [0.03, 0.17]) b.put(box, STEEL, [0, 0.042, z], { scale: [0.8, 0.02, 0.016] });
  b.put(box, '#dfe3e6', [0, 0.045, -0.15], { scale: [0.79, 0.09, 0.2] }); // the platform
  b.put(box, '#ffd24a', [0, 0.092, -0.065], { scale: [0.79, 0.004, 0.016] });
  for (const x of [-0.33, -0.09]) bar(b, INK, [x, 0.09, -0.17], [x, 0.34, -0.17], 0.012);
  b.put(box, LINE[i], [-0.21, 0.35, -0.16], { scale: [0.36, 0.025, 0.17] });
  b.put(box, WOOD, [-0.21, 0.13, -0.18], { scale: [0.2, 0.015, 0.06] }); // a bench to wait on
  bar(b, INK, [0.3, 0.09, -0.19], [0.3, 0.32, -0.19], 0.01); // and a clock
  b.put(tube(0.05, 0.05, 0.025, 20), '#ffffff', [0.3, 0.35, -0.19], { rot: [HALF, 0, 0] });
  for (const s of [1, -1]) b.put(box, INK, [0.3, 0.36, -0.19 + s * 0.014], { scale: [0.007, 0.032, 0.003] });
}

// two carriages, built round its own middle so town.js can move it
export function train(b, i) {
  const c = LINE[i], y = 0.05;
  for (const s of [-1, 1]) {
    const x = s * 0.168;
    b.put(soft, '#f4f7f9', [x, y + 0.155, 0], { scale: [0.315, 0.22, 0.19] });
    b.put(box, c, [x, y + 0.085, 0], { scale: [0.3, 0.06, 0.196] });
    b.put(soft, mix(c, '#000000', 0.15), [x, y + 0.262, 0], { scale: [0.29, 0.03, 0.15] });
    for (const z of [-1, 1]) {
      for (const u of [-0.095, 0, 0.095]) b.put(box, u ? '#3c5c74' : c, [x + u, y + (u ? 0.18 : 0.15), z * 0.096], { scale: [u ? 0.065 : 0.05, u ? 0.07 : 0.15, 0.004] });
      for (const u of [-0.09, 0.09]) b.put(tube(0.032, 0.032, 0.02, 14), '#2b3640', [x + u, y + 0.032, z * 0.07], { rot: [HALF, 0, 0] });
    }
    b.put(soft, c, [s * 0.318, y + 0.13, 0], { scale: [0.03, 0.15, 0.175] }); // the cab
    b.put(box, '#3c5c74', [s * 0.327, y + 0.19, 0], { scale: [0.014, 0.06, 0.14] });
    for (const z of [-0.055, 0.055]) b.put(ball, '#fff6cf', [s * 0.334, y + 0.09, z], { scale: [0.008, 0.016, 0.016] });
  }
  b.put(box, '#2b3640', [0, y + 0.14, 0], { scale: [0.04, 0.15, 0.13] });
}

/* ---------- things that move, and the bed ---------- */

export function question(b) {
  const pts = [[-0.15, 0.56], [-0.12, 0.68], [0, 0.735], [0.125, 0.68], [0.15, 0.56], [0.08, 0.45], [0.01, 0.38], [0, 0.26]].map(([x, y]) => new THREE.Vector3(x, y, 0));
  const hook = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.062, 12);
  b.put(hook, '#ff8a2e');
  for (const p of [pts[0], pts[pts.length - 1]]) b.put(ball, '#ff8a2e', p.toArray(), { scale: [0.062, 0.062, 0.062] });
  b.put(ball, '#ff8a2e', [0, 0.085, 0], { scale: [0.08, 0.08, 0.08] });
}

export function boat(b) { // a little river cruiser, bow towards +x
  const hull = (w, l, h) => {
    const s = new THREE.Shape();
    s.moveTo(-l / 2, -w / 2); s.lineTo(l * 0.18, -w / 2); s.quadraticCurveTo(l * 0.42, -w * 0.42, l / 2, 0); s.quadraticCurveTo(l * 0.42, w * 0.42, l * 0.18, w / 2); s.lineTo(-l / 2, w / 2); s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-HALF);
  };
  b.put(hull(0.2, 0.56, 0.03), '#2c4a7c', [0, 0, 0]);
  b.put(hull(0.22, 0.6, 0.05), '#ea4f47', [0, 0.03, 0]);
  b.put(hull(0.235, 0.62, 0.014), '#ffffff', [0, 0.08, 0]);
  b.put(hull(0.19, 0.55, 0.004), '#d9a066', [0, 0.094, 0]); // the deck
  b.put(box, '#ffffff', [-0.06, 0.145, 0], { scale: [0.28, 0.095, 0.13] });
  b.put(box, '#3c66c9', [-0.06, 0.2, 0], { scale: [0.31, 0.014, 0.155] });
  for (const z of [-1, 1]) for (const x of [-0.15, -0.09, -0.03, 0.03]) b.put(box, '#3c5c74', [x, 0.153, z * 0.066], { scale: [0.038, 0.042, 0.003] });
  b.put(box, '#ffffff', [0.0, 0.24, 0], { scale: [0.1, 0.07, 0.1] }); // wheelhouse
  b.put(box, '#3c5c74', [0.051, 0.25, 0], { scale: [0.003, 0.034, 0.08] });
  b.put(box, '#ea4f47', [0.0, 0.281, 0], { scale: [0.125, 0.012, 0.12] });
  b.put(tube(0.024, 0.027, 0.09, 14), '#ffd24a', [-0.12, 0.25, 0]);
  b.put(tube(0.026, 0.026, 0.02, 14), INK, [-0.12, 0.3, 0]);
  for (const z of [-1, 1]) { // rails round the bow, and a lifebelt each side
    for (const [x, w] of [[0.12, 0.085], [0.19, 0.065]]) bar(b, '#ffffff', [x, 0.095, z * w], [x, 0.15, z * w], 0.005);
    bar(b, '#ffffff', [0.1, 0.15, z * 0.088], [0.19, 0.15, z * 0.065], 0.005);
    bar(b, '#ffffff', [0.19, 0.15, z * 0.065], [0.27, 0.15, 0], 0.005);
    b.put(ring(0.022, 0.009), '#ff8a2e', [0.055, 0.15, z * 0.07]);
  }
  bar(b, '#ffffff', [-0.27, 0.095, 0], [-0.3, 0.25, 0], 0.006); // the flag at the back
  b.put(box, '#ef7fb0', [-0.34, 0.225, 0], { scale: [0.085, 0.05, 0.005], rot: [0, 0.25, 0] });
}

export function bed(b) { // lies across the corner, pillow to the left
  const w = 0.8, d = 0.52;
  b.put(box, WOOD, [0, 0.08, 0], { scale: [w, 0.07, d] });
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.put(box, '#7a4a2c', [x * (w / 2 - 0.03), 0.03, z * (d / 2 - 0.03)], { scale: [0.05, 0.06, 0.05] });
  b.put(soft, WOOD, [-w / 2, 0.2, 0], { scale: [0.05, 0.4, d + 0.04] });
  b.put(soft, WOOD, [w / 2, 0.13, 0], { scale: [0.045, 0.24, d + 0.02] });
  b.put(soft, '#ffffff', [0, 0.15, 0], { scale: [w - 0.05, 0.12, d - 0.03] });
  b.put(soft, '#b9a3e6', [0.11, 0.185, 0], { scale: [w - 0.26, 0.11, d + 0.025] }); // the duvet
  b.put(soft, '#f3ecff', [-0.155, 0.212, 0], { scale: [0.09, 0.07, d + 0.03] });
  for (const [x, z] of [[0, -0.15], [0.08, 0.06], [0.2, -0.08], [0.28, 0.14], [0.02, 0.18], [0.3, -0.18]]) b.put(tube(0.025, 0.025, 0.006, 5), '#ffd24a', [x, 0.243, z]);
  for (const z of [-0.12, 0.12]) b.put(soft, '#ffffff', [-0.295, 0.24, z], { scale: [0.14, 0.08, 0.2], rot: [0, 0, 0.3] });
}

/* ---------- which space gets what ---------- */

const at = (i) => (b, atlas, colour) => station(b, atlas, colour, i);
export const MODELS = {
  2: chest, 17: chest, 33: chest,
  4: radioTower, 38: ticketGates,
  5: at(5), 15: at(15), 25: at(25), 35: at(35),
  12: moped, 28: telly,
  16: taco, 18: cocktail, 19: burrito,
};
