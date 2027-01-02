import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Everything on the table: biscuits, enamel tray, tin, tea and cloth. All drawn in code.
export const STEP = 1.5, THICK = .33;
export const cellPos = (c) => [(c % 4 - 1.5) * STEP, ((c >> 2) - 1.5) * STEP];
const COLOUR = { H: '#7440c9', R: '#f0428c', N: '#e9bd78' };

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const range = (a, b) => a + rnd() * (b - a);
const canvas = (w, h = w) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); return [c, c.getContext('2d')]; };
const texture = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const add = (to, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
const lathe = (pts, n = 64) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);

/* ---------- biscuits ---------- */
function bakedMap(docked) {
  const [c, x] = canvas(512), g = x.createRadialGradient(256, 256, 90, 256, 256, 256);
  g.addColorStop(0, '#f0bf74'); g.addColorStop(.72, '#e2a455'); g.addColorStop(1, '#a9642a');
  x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) { x.fillStyle = i % 3 ? `rgba(120,62,20,${range(.04, .2)})` : `rgba(255,232,180,${range(.1, .35)})`; x.beginPath(); x.arc(rnd() * 512, rnd() * 512, range(.8, 4), 0, 7); x.fill(); }
  if (docked) for (const [r, n] of [[0, 1], [78, 6], [158, 12]]) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, px = 256 + Math.cos(a) * r, py = 256 + Math.sin(a) * r;
    x.fillStyle = 'rgba(255,226,165,.8)'; x.beginPath(); x.arc(px, py + 3, 13, 0, 7); x.fill();
    x.fillStyle = '#77401a'; x.beginPath(); x.arc(px, py, 11, 0, 7); x.fill();
  }
  return texture(c);
}
// a flat shape stood up as a disc lying on the table, textured from above
function slab(shape, depth, bevel, steps = 1) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 10, steps });
  g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.26 + .5, .5 - p.getZ(i) / 1.26);
  return g;
}
const ring = (r, wave, n) => { const s = new THREE.Shape(); for (let i = 0; i <= 168; i++) { const a = (i / 168) * Math.PI * 2, q = r + wave * Math.cos(a * n); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return s; };
const heart = () => { const s = new THREE.Shape(); s.moveTo(0, -.27); s.bezierCurveTo(-.46, .02, -.26, .36, 0, .14); s.bezierCurveTo(.26, .36, .46, .02, 0, -.27); return s; };
const bone = () => { const s = new THREE.Shape(); s.moveTo(-.16, -.065); s.bezierCurveTo(-.2, -.25, -.42, -.16, -.34, 0); s.bezierCurveTo(-.42, .16, -.2, .25, -.16, .065); s.lineTo(.16, .065); s.bezierCurveTo(.2, .25, .42, .16, .34, 0); s.bezierCurveTo(.42, -.16, .2, -.25, .16, -.065); s.closePath(); return s; };

const wafer = slab(ring(.6, .016, 21), .1, .03), cream = lathe([[0, 0], [.58, 0], [.625, .035], [.625, .085], [.58, .12], [0, .12]]), icing = slab(ring(.5, .013, 7), .05, .024);
const piped = { H: slab(bone(), .05, .022), R: slab(heart(), .05, .022) };
const baked = new THREE.MeshStandardMaterial({ map: bakedMap(false), roughness: .9 }), docked = new THREE.MeshStandardMaterial({ map: bakedMap(true), roughness: .9 });
const sugar = new THREE.MeshPhysicalMaterial({ color: '#fffaf0', roughness: .35, clearcoat: .5 });
const iced = Object.fromEntries(Object.entries(COLOUR).map(([k, c]) => [k, new THREE.MeshPhysicalMaterial({ color: c, roughness: .3, clearcoat: .8, clearcoatRoughness: .25 })]));

export function biscuit(id) {
  const g = new THREE.Group(), who = id[0], spin = new THREE.Group();
  add(spin, wafer, baked); add(spin, cream, iced[who], 0, .085); add(spin, wafer, who === 'N' ? docked : baked, 0, .19);
  spin.rotation.y = range(-3, 3); g.add(spin);
  if (who !== 'N') { add(g, icing, iced[who], 0, .272); add(g, piped[who], sugar, 0, .3).rotation.y = range(-.25, .25); }
  g.userData.id = id;
  return g;
}

/* ---------- table ---------- */
function rounded(w, r) { const s = new THREE.Shape(), h = w / 2; s.moveTo(-h + r, -h); s.lineTo(h - r, -h); s.absarc(h - r, -h + r, r, -Math.PI / 2, 0); s.lineTo(h, h - r); s.absarc(h - r, h - r, r, 0, Math.PI / 2); s.lineTo(-h + r, h); s.absarc(-h + r, h - r, r, Math.PI / 2, Math.PI); s.lineTo(-h, -h + r); s.absarc(-h + r, -h + r, r, Math.PI, Math.PI * 1.5); return s; }

function tray() {
  const g = new THREE.Group(), [c, x] = canvas(1536), px = 1536 / 6.6;
  x.fillStyle = '#fbfaf4'; x.fillRect(0, 0, 1536, 1536);
  for (let i = 0; i < 16; i++) { // a shallow pressed dish for each space
    const [cx, cz] = cellPos(i), u = 768 + cx * px, v = 768 + cz * px, r = .67 * px, d = x.createLinearGradient(u - r, v - r, u + r, v + r);
    d.addColorStop(0, '#b9c4dc'); d.addColorStop(.45, '#eceff5'); d.addColorStop(1, '#ffffff');
    x.fillStyle = d; x.beginPath(); x.arc(u, v, r, 0, 7); x.fill(); x.strokeStyle = '#2b49ad'; x.lineWidth = 6; x.stroke();
  }
  const enamel = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: texture(c), roughness: .22, clearcoat: 1, clearcoatRoughness: .1 }), blue = new THREE.MeshPhysicalMaterial({ color: '#2444ad', roughness: .25, clearcoat: 1 });
  const floor = add(g, new THREE.PlaneGeometry(6.6, 6.6), enamel, 0, .1); floor.rotation.x = -Math.PI / 2; floor.castShadow = false;
  const wall = rounded(7, .75); wall.holes.push(rounded(6.5, .55));
  const lip = new THREE.ExtrudeGeometry(wall, { depth: .24, bevelThickness: .07, bevelSize: .07, bevelSegments: 5, curveSegments: 20 }); lip.rotateX(-Math.PI / 2);
  add(g, lip, new THREE.MeshPhysicalMaterial({ color: '#fbfaf4', roughness: .22, clearcoat: 1 }), 0, .07);
  const edge = rounded(7.14, .82); edge.holes.push(rounded(6.86, .7));
  const rim = new THREE.ExtrudeGeometry(edge, { depth: .03, bevelThickness: .04, bevelSize: .04, bevelSegments: 4, curveSegments: 20 }); rim.rotateX(-Math.PI / 2);
  add(g, rim, blue, 0, .36);
  return g;
}

function cloth() {
  const [c, x] = canvas(512);
  x.fillStyle = '#fff6d6'; x.fillRect(0, 0, 512, 512);
  x.fillStyle = 'rgba(255,196,20,.62)'; x.fillRect(0, 0, 256, 512); x.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 512; i += 4) { x.fillStyle = 'rgba(255,255,255,.13)'; x.fillRect(i, 0, 2, 512); x.fillStyle = 'rgba(150,95,0,.06)'; x.fillRect(0, i, 512, 2); }
  const t = texture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
  return m;
}

function tin() {
  const g = new THREE.Group(), [c, x] = canvas(1024, 256);
  x.fillStyle = '#2444ad'; x.fillRect(0, 0, 1024, 256); x.fillStyle = '#fffaf0';
  for (let i = 0; i < 16; i++) { x.save(); x.translate(i * 64 + 32, 128); x.beginPath(); x.ellipse(0, 12, 13, 11, 0, 0, 7); x.fill(); for (const k of [-1, 0, 1]) { x.beginPath(); x.ellipse(k * 14, -9 - (k ? 0 : 6), 5.5, 8, k * .3, 0, 7); x.fill(); } x.restore(); }
  x.fillRect(0, 50, 1024, 7); x.fillRect(0, 199, 1024, 7);
  const blue = new THREE.MeshPhysicalMaterial({ color: '#2444ad', roughness: .3, clearcoat: .7 });
  add(g, new THREE.CylinderGeometry(1.05, 1.05, .85, 64, 1, true), new THREE.MeshPhysicalMaterial({ map: texture(c), roughness: .3, clearcoat: .7 }), 0, .43);
  add(g, lathe([[1.05, 0], [1.11, 0], [1.1, .16], [1, .2], [0, .2]]), blue, 0, .82);
  return g;
}

function tea() {
  const g = new THREE.Group(), china = new THREE.MeshPhysicalMaterial({ color: '#fffdf6', roughness: .2, clearcoat: 1, side: THREE.DoubleSide }), blue = new THREE.MeshPhysicalMaterial({ color: '#2444ad', roughness: .3, clearcoat: 1 });
  add(g, lathe([[0, .06], [.8, .06], [1.45, .2], [1.45, .24], [.8, .12], [0, .12]]), china);
  add(g, lathe([[0, .15], [.5, .15], [.8, .45], [.98, 1.05], [.93, 1.05], [.76, .5], [0, .3]]), china);
  add(g, new THREE.CylinderGeometry(.9, .9, .02, 48), new THREE.MeshPhysicalMaterial({ color: '#b5622a', roughness: .08, clearcoat: 1 }), 0, .9);
  for (const [r, y] of [[.955, 1.05], [1.45, .22]]) add(g, new THREE.TorusGeometry(r, .03, 10, 72), blue, 0, y).rotation.x = Math.PI / 2;
  const h = add(g, new THREE.TorusGeometry(.3, .07, 14, 30, Math.PI * 1.15), china, .84, .68); h.rotation.z = -Math.PI * .6;
  return g;
}

/** A sprinkle of crumbs along the last trail. lay() takes the places it visited. */
export function crumbs() {
  const most = 240, m = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.05), baked, most), at = new THREE.Matrix4();
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0;
  let laid = '';
  m.userData.lay = (path) => {
    if (path.join() === laid) return;
    laid = path.join(); m.count = 0;
    for (let i = 1; i < path.length; i++) {
      const [x0, z0] = cellPos(path[i - 1]), [x1, z1] = cellPos(path[i]);
      for (let k = 0; k < 10 && m.count < most; k++) {
        const t = range(.3, .7), s = range(.6, 1.5);
        at.makeRotationY(range(0, 6)).scale(new THREE.Vector3(s, s * .7, s)).setPosition(x0 + (x1 - x0) * t + range(-.1, .1), .13, z0 + (z1 - z0) * t + range(-.1, .1));
        m.setMatrixAt(m.count++, at);
      }
    }
    m.instanceMatrix.needsUpdate = true;
  };
  return m;
}

export function createDog() {
  const t = new THREE.TextureLoader().load('/monopoly/dog.png'); t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(1 / 5, 1 / 4);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), new THREE.MeshStandardMaterial({ map: t, alphaTest: .5, side: THREE.DoubleSide, roughness: 1, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: .25 }));
  m.castShadow = true;
  m.userData.frame = (n) => t.offset.set((n % 5) / 5, 1 - (Math.floor(n / 5) + 1) / 4);
  m.userData.frame(0);
  return m;
}

export function setTable(scene) {
  scene.add(cloth(), tray());
  const t = tin(), cup = tea(); t.position.set(-2.55, 0, -5.15); cup.position.set(6.1, 0, -2.1); cup.rotation.y = -.5; scene.add(t, cup);
  const crumb = new THREE.DodecahedronGeometry(.05), dust = new THREE.InstancedMesh(crumb, baked, 70), m = new THREE.Matrix4();
  for (let i = 0; i < 70; i++) { // crumbs on the cloth, thicker near the players' rows
    const a = range(0, 6.3), s = range(.4, 1.5), near = i % 2 ? 1 : -1;
    m.makeRotationY(a).scale(new THREE.Vector3(s, s * .7, s)).setPosition(range(-4.2, 4.2), .03, near * range(3.85, 5.9)); dust.setMatrixAt(i, m);
  }
  dust.castShadow = dust.receiveShadow = true; scene.add(dust);
  // window bars that only show up as shadow
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  for (const [w, h, x, y] of [[.5, 30, 0, 0], [30, .5, 0, 0]]) { const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, .2, 1, .05), ghost); b.position.set(-9.2 + x, 15 + y, -5.5); b.lookAt(0, 0, 0); b.castShadow = true; scene.add(b); }
}
