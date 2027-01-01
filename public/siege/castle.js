import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The layout: seven lanes side by side. Attackers' cards lie on the field (+z, near the camera),
// defenders' cards lie on a sloping yard behind the wall, and the great tower stands over both.
export const LANE = 1.5;
export const laneX = (i) => (i - 3) * LANE;
export const YARD = { y: 1.08, z: -0.46, slope: 0.52, len: 3.2 };
const TOP = { y: YARD.y + Math.sin(YARD.slope) * YARD.len, z: YARD.z - Math.cos(YARD.slope) * YARD.len };
const KEEP = { z: -5.2, r: 1.25, gr: 1.72, gy: TOP.y + 2.35 };

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };

// blockwork, drawn once as a colour map and a matching bump map
function stone(cols, rows, hue = [112, 104, 150]) {
  const S = 512, c = [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: S, height: S }));
  const [x, b] = c.map((k) => k.getContext('2d'));
  x.fillStyle = `rgb(${hue.map((v) => v * .42).join()})`; x.fillRect(0, 0, S, S); b.fillStyle = '#000'; b.fillRect(0, 0, S, S);
  const w = S / cols, h = S / rows;
  for (let r = 0; r < rows; r++) for (let k = 0; k <= cols; k++) {
    const px = (k - (r % 2) / 2) * w, t = .8 + ((k % cols) * 37 + r * 53) % 17 / 17 * .42;
    for (const [q, f] of [[x, `rgb(${hue.map((v) => Math.min(255, v * t)).join()})`], [b, `rgb(${Array(3).fill(150 + t * 60).join()})`]]) { q.fillStyle = f; q.beginPath(); q.roundRect(px + 3, r * h + 3, w - 6, h - 6, 8); q.fill(); }
  }
  for (let k = 0; k < 2600; k++) { const px = rnd() * S, py = rnd() * S; x.fillStyle = rnd() > .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'; x.fillRect(px, py, 2 + rnd() * 5, 2 + rnd() * 3); }
  return c.map((k, n) => { const t = new THREE.CanvasTexture(k); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (!n) t.colorSpace = THREE.SRGBColorSpace; return t; });
}
function stoneMat(tex, rx, ry, color = 0xffffff) {
  const [map, bumpMap] = tex.map((t) => { const k = t.clone(); k.repeat.set(rx, ry); return k; });
  return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 2.2, roughness: .92, color });
}
function merlons(r, n, w, h, d, y) {
  const list = [];
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, g = new THREE.BoxGeometry(w, h, d); g.translate(0, y + h / 2, r - d / 2); g.rotateY(a); list.push(g); }
  return mergeGeometries(list);
}

// the wall's label: how many cards this stretch takes, and what wins it once broken
function plaque(slots, rule) {
  const c = Object.assign(document.createElement('canvas'), { width: 320, height: 128 }), x = c.getContext('2d');
  x.fillStyle = rule ? '#ffb347' : '#fff3d6'; x.beginPath(); x.roundRect(4, 4, 312, 120, 26); x.fill();
  const w = 46, gap = 12, total = slots * w + (slots - 1) * gap;
  for (let k = 0; k < slots; k++) { x.fillStyle = rule === 'colour' ? '#c42f45' : '#372d72'; x.beginPath(); x.roundRect(160 - total / 2 + k * (w + gap), 30, w, 68, 8); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(.92, .37), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
}

function dogStatue() { // the one dancing on the tower
  const g = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .6 }), ink = new THREE.MeshStandardMaterial({ color: 0x1b1730, roughness: .5 });
  const ball = (m, x, y, z, a, b, c) => { const s = mesh(new THREE.SphereGeometry(1, 20, 14), m, x, y, z); s.scale.set(a, b, c); return s; };
  const arms = [-1, 1].map((s) => ball(white, s * .2, .42, .05, .07, .17, .07));
  arms.forEach((a, k) => { a.rotation.z = k ? -2.3 : 2.3; a.position.y = .5; a.position.x *= 1.15; });
  g.add(ball(white, 0, .32, 0, .2, .26, .18), ball(white, 0, .74, .03, .27, .24, .23), ball(ink, -.26, .74, 0, .08, .19, .11), ball(ink, .26, .74, 0, .08, .19, .11),
    ball(ink, -.1, .77, .24, .03, .035, .02), ball(ink, .1, .77, .24, .03, .035, .02), ball(ink, 0, .69, .265, .045, .03, .03), ball(white, -.1, .07, .03, .08, .1, .1), ball(white, .1, .07, .03, .08, .1, .1), ...arms);
  return g;
}

export function createCastle(walls) {
  const g = new THREE.Group(), tick = [];
  const rough = stone(5, 9), fine = stone(8, 12, [128, 116, 166]), slab = stone(6, 6, [122, 108, 140]);
  const roof = new THREE.MeshStandardMaterial({ color: 0xd1495b, roughness: .65, flatShading: true });
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a4a2b, roughness: .85 }), iron = new THREE.MeshStandardMaterial({ color: 0x2d2a3d, roughness: .38, metalness: .75 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffc766 }), gold = new THREE.MeshStandardMaterial({ color: 0xffc94d, roughness: .3, metalness: .6 });
  const pale = stoneMat(fine, .3, .2, 0xf0e6ff);

  /* field and hills */
  const gc = Object.assign(document.createElement('canvas'), { width: 512, height: 512 }), x = gc.getContext('2d');
  x.fillStyle = '#4b6d54'; x.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 5200; k++) { x.fillStyle = ['rgba(120,165,105,.25)', 'rgba(25,45,50,.2)', 'rgba(165,185,120,.15)'][k % 3]; x.fillRect(rnd() * 512, rnd() * 512, 2, 4 + rnd() * 7); }
  const gt = new THREE.CanvasTexture(gc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(9, 9); gt.colorSpace = THREE.SRGBColorSpace;
  const field = mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ map: gt, roughness: 1 })); field.rotation.x = -Math.PI / 2; field.castShadow = false; g.add(field);
  const hill = new THREE.MeshStandardMaterial({ color: 0x4d5a80, roughness: 1 });
  for (let k = 0; k < 11; k++) { const h = mesh(new THREE.SphereGeometry(1, 24, 12), hill, (k - 5) * 8 + rnd() * 3, -1, -27 - rnd() * 9); h.scale.set(8 + rnd() * 4, 5 + rnd() * 5, 5); g.add(h); }
  // trees either side
  const leaf = [0x2f5f57, 0x3c7560, 0x28504f].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }));
  for (let k = 0; k < 46; k++) {
    const s = k % 2 ? 1 : -1, px = s * (7.6 + rnd() * 9), pz = 2 - rnd() * 17, h = 1 + rnd() * 1.1;
    g.add(mesh(new THREE.CylinderGeometry(.09, .12, .5, 6), wood, px, .25, pz));
    for (let j = 0; j < 3; j++) g.add(mesh(new THREE.ConeGeometry(.75 * h * (1 - j * .24), .95 * h, 7), leaf[k % 3], px, .55 + j * .5 * h + h * .3, pz));
  }

  /* the castle mound, the sloping yard and its oil gutters */
  const span = LANE * 7, yard = new THREE.Group();
  const prof = new THREE.Shape([[0, 0], [0, YARD.y], [YARD.z - TOP.z, TOP.y], [8.2, TOP.y], [8.9, 0]].map(([a, b]) => new THREE.Vector2(a, b)));
  const mound = mesh(new THREE.ExtrudeGeometry(prof, { depth: span + 1.3, bevelEnabled: false }), stoneMat(rough, .34, .34)); mound.rotation.y = Math.PI / 2; mound.position.set(-(span + 1.3) / 2, 0, YARD.z); g.add(mound);
  yard.position.set(0, YARD.y, YARD.z); yard.rotation.x = YARD.slope; g.add(yard);
  const pave = mesh(new THREE.BoxGeometry(span, .04, YARD.len), stoneMat(slab, 7, 2.2), 0, .0, -YARD.len / 2); yard.add(pave);
  const gutter = new THREE.MeshStandardMaterial({ color: 0x3a3157, roughness: .7 });
  for (let k = 0; k <= 7; k++) { const gx = (k - 3.5) * LANE; yard.add(mesh(new THREE.BoxGeometry(.14, .05, YARD.len), gutter, gx, .01, -YARD.len / 2)); for (const s of [-1, 1]) yard.add(mesh(new THREE.BoxGeometry(.05, .1, YARD.len), pale, gx + s * .09, .03, -YARD.len / 2)); }
  g.add(mesh(new THREE.BoxGeometry(span, .05, .22), gutter, 0, TOP.y + .01, TOP.z - .12));

  /* the seven stretches of wall */
  const WH = 1.3, spouts = [];
  walls.forEach((w, i) => {
    const px = laneX(i), sec = new THREE.Group(); sec.position.x = px; g.add(sec);
    const broken = !!w.rule, tower = w.slots === 4, gate = w.kind === 'gate';
    if (broken) { // a stepped breach with rubble spilling out
      for (const s of [-1, 1]) [[.62, .3, 1.15], [.38, .22, .72], [.17, .24, .42]].forEach(([bx, bw, bh]) => { const m = mesh(new THREE.BoxGeometry(bw, bh, .62), stoneMat(rough, .3, .35, 0xd0bfb8), s * bx, bh / 2, 0); m.rotation.z = s * -.03; sec.add(m); });
      for (let k = 0; k < 22; k++) { const r = .05 + rnd() * .1, m = mesh(new THREE.DodecahedronGeometry(r), pale, (rnd() - .5) * 1.1, r * .7 + rnd() * .18, .3 + rnd() * .36); m.rotation.set(rnd() * 3, rnd() * 3, 0); sec.add(m); }
      const ember = new THREE.PointLight(0xff7a2a, 5, 3, 2); ember.position.set(0, .6, .5); sec.add(ember); tick.push((t) => { ember.intensity = 5 + Math.sin(t * 9) + Math.sin(t * 5.3) * 1.2; });
    } else {
      sec.add(mesh(new THREE.BoxGeometry(LANE, WH, .62), stoneMat(rough, .5, .42), 0, WH / 2, 0));
      for (let k = 0; k < 4; k++) sec.add(mesh(new THREE.BoxGeometry(.2, .2, .16), pale, (k - 1.5) * LANE / 4, WH + .1, .23));
      if (tower) {
        sec.add(mesh(new THREE.CylinderGeometry(.56, .64, 1.26, 28), stoneMat(rough, 1.2, .45), 0, .63, .2), mesh(new THREE.CylinderGeometry(.62, .56, .14, 28), pale, 0, 1.3, .2));
        const m = mesh(merlons(.62, 10, .19, .14, .11, 1.36), pale, 0, 0, .2); sec.add(m);
      }
      if (gate) {
        for (const s of [-1, 1]) sec.add(mesh(new THREE.BoxGeometry(.24, 1.55, .8), stoneMat(rough, .2, .5), s * .6, .775, .06), mesh(new THREE.ConeGeometry(.2, .32, 4), roof, s * .6, 1.7, .06));
        const arch = new THREE.Shape(); arch.moveTo(-.44, 0); arch.lineTo(-.44, .5); arch.absarc(0, .5, .44, Math.PI, 0, true); arch.lineTo(.44, 0);
        sec.add(mesh(new THREE.ExtrudeGeometry(arch, { depth: .06, bevelEnabled: false }), wood, 0, 0, .31));
      }
      // a stone dog's head: the spout the oil comes out of
      const z = tower ? .76 : .36, h = new THREE.Group(); h.position.set(0, WH - .16, z);
      const ball = (X, Y, Z, a, b, c, m = pale) => { const s = mesh(new THREE.SphereGeometry(1, 14, 10), m, X, Y, Z); s.scale.set(a, b, c); h.add(s); };
      ball(0, 0, 0, .15, .14, .13); ball(0, -.04, .13, .08, .065, .11); ball(-.14, .01, 0, .04, .1, .06); ball(.14, .01, 0, .04, .1, .06); ball(0, 0, .24, .03, .025, .02, iron);
      sec.add(h);
    }
    const p = plaque(w.slots, w.rule); p.position.set(0, broken ? .3 : .52, tower ? .84 : broken ? .8 : .42); p.rotation.x = broken ? -.5 : -.12; sec.add(p);
    spouts.push(new THREE.Vector3(px, broken ? .7 : WH - .2, tower ? 1.05 : .68));
  });
  // corner turrets, outside the lanes
  for (const s of [-1, 1]) {
    const t = new THREE.Group(); t.position.set(s * (span / 2 + .55), 0, -.1); g.add(t);
    t.add(mesh(new THREE.CylinderGeometry(.55, .64, 2.1, 24), stoneMat(rough, 1.3, .7), 0, 1.05, 0), mesh(new THREE.CylinderGeometry(.66, .56, .2, 24), pale, 0, 2.16, 0), mesh(new THREE.ConeGeometry(.74, 1.05, 24), roof, 0, 2.78, 0));
    const win = mesh(new THREE.BoxGeometry(.15, .3, .05), glow, -s * .1, 1.45, .58); t.add(win);
  }

  /* inner ward: back wall, turrets and little kennels */
  g.add(mesh(new THREE.BoxGeometry(span + 1, 1.25, .5), stoneMat(rough, 3.6, .42), 0, TOP.y + .62, -7.6));
  for (let k = 0; k < 23; k++) g.add(mesh(new THREE.BoxGeometry(.28, .22, .5), pale, (k - 11) * .5, TOP.y + 1.35, -7.6));
  for (const [a, b, h, r] of [[-4.7, -7, 2.3, .62], [4.7, -7, 2.3, .62], [-2.7, -6.9, 3.1, .5], [2.7, -6.9, 3.1, .5]]) {
    g.add(mesh(new THREE.CylinderGeometry(r * .9, r, h, 22), stoneMat(rough, 1.2, h / 3), a, TOP.y + h / 2, b), mesh(new THREE.CylinderGeometry(r * 1.12, r * .92, .18, 22), pale, a, TOP.y + h, b), mesh(new THREE.ConeGeometry(r * 1.25, r * 2.1, 22), roof, a, TOP.y + h + r * 1.1, b), mesh(new THREE.BoxGeometry(.13, .28, .05), glow, a, TOP.y + h * .68, b + r * .93));
  }
  const kennelWall = new THREE.MeshStandardMaterial({ color: 0xe9d5b5, roughness: .9 });
  for (const [a, b, s] of [[-4.5, -4.7, 1], [-3, -4.9, .85], [3, -4.9, .85], [4.5, -4.7, 1]]) {
    const k = new THREE.Group(); k.position.set(a, TOP.y, b); k.scale.setScalar(s); k.rotation.y = -a * .05; g.add(k);
    const tri = new THREE.Shape([[-.64, 0], [.64, 0], [0, .62]].map(([X, Y]) => new THREE.Vector2(X, Y))), r = mesh(new THREE.ExtrudeGeometry(tri, { depth: 1.16, bevelEnabled: false }), roof, 0, .68, -.58);
    k.add(mesh(new THREE.BoxGeometry(.95, .72, 1), kennelWall, 0, .36, 0), r, mesh(new THREE.CircleGeometry(.2, 20), glow, 0, .34, .505));
  }

  /* the great tower */
  const K = new THREE.Group(); K.position.set(0, 0, KEEP.z); g.add(K);
  const sh = KEEP.gy - TOP.y;
  K.add(mesh(new THREE.CylinderGeometry(KEEP.r, KEEP.r + .16, sh, 48), stoneMat(fine, 2.4, 1), 0, TOP.y + sh / 2, 0), mesh(new THREE.CylinderGeometry(KEEP.r + .26, KEEP.r + .34, .24, 48), pale, 0, TOP.y + .12, 0));
  K.add(mesh(new THREE.CylinderGeometry(KEEP.gr, KEEP.r, .42, 48), pale, 0, KEEP.gy + .1, 0), mesh(new THREE.CylinderGeometry(KEEP.gr, KEEP.gr, .42, 48), stoneMat(fine, 3, .2), 0, KEEP.gy + .5, 0));
  K.add(mesh(merlons(KEEP.gr, 18, .32, .27, .2, KEEP.gy + .7), pale));
  const ty = KEEP.gy + .7;
  K.add(mesh(new THREE.CylinderGeometry(.84, .9, 1.35, 36), stoneMat(fine, 1.7, .5), 0, ty + .67, -.5), mesh(new THREE.CylinderGeometry(1.02, .86, .2, 36), pale, 0, ty + 1.42, -.5), mesh(new THREE.ConeGeometry(1.12, 1.35, 36), roof, 0, ty + 2.18, -.5));
  for (const s of [-1, 1]) { // ears and eyes, so the tower itself looks a little like a dog
    const ear = mesh(new THREE.ConeGeometry(.34, 1.05, 4), roof, s * .88, ty + 1.75, -.42); ear.rotation.set(0, Math.PI / 4, 0); ear.scale.z = .55; ear.rotation.z = -s * .3; K.add(ear);
    const eye = mesh(new THREE.CircleGeometry(.17, 24), glow, s * .33, ty + .95, .3); eye.rotation.y = s * .38; K.add(eye);
    for (const [a, y] of [[.62, 1.9], [.95, 1.05]]) { const w = mesh(new THREE.BoxGeometry(.17, .4, .08), glow); const r = KEEP.r + .05; w.position.set(Math.sin(s * a) * r, TOP.y + y, Math.cos(a) * r); w.rotation.y = s * a; K.add(w); }
  }
  K.add(mesh(new THREE.CylinderGeometry(.025, .025, .9, 8), wood, 0, ty + 3.2, -.5), mesh(new THREE.SphereGeometry(.07, 12, 8), gold, 0, ty + 3.66, -.5));
  const flagGeo = new THREE.PlaneGeometry(.95, .5, 14, 1), flag = mesh(flagGeo, new THREE.MeshStandardMaterial({ color: 0xffc94d, side: THREE.DoubleSide, roughness: .8 }), .48, ty + 3.35, -.5); K.add(flag);
  const fp = flagGeo.attributes.position, fx = Float32Array.from({ length: fp.count }, (_, k) => fp.getX(k) + .475);
  tick.push((t) => { for (let k = 0; k < fp.count; k++) fp.setZ(k, Math.sin(fx[k] * 7 - t * 5) * .09 * fx[k]); fp.needsUpdate = true; });

  // three cauldrons round the front of the gallery
  const oilMat = new THREE.MeshPhysicalMaterial({ color: 0xd66a00, emissive: 0x9a3400, emissiveIntensity: .6, roughness: .24, clearcoat: .45, clearcoatRoughness: .1, envMapIntensity: .8, side: THREE.DoubleSide });
  const pot = new THREE.LatheGeometry([[0, 0], [.2, .01], [.34, .12], [.39, .28], [.34, .42], [.4, .47], [.4, .51], [.33, .5]].map(([a, b]) => new THREE.Vector2(a, b)), 28);
  const pots = [-.78, 0, .78].map((a) => {
    const c = new THREE.Group(); c.position.set(Math.sin(a) * 1.28, ty + .05, Math.cos(a) * 1.28); c.rotation.y = a; K.add(c);
    const body = new THREE.Group(); body.position.y = .12; c.add(body); body.add(mesh(pot, iron)); const o = mesh(new THREE.CircleGeometry(.335, 24), oilMat, 0, .43, 0); o.rotation.x = -Math.PI / 2; body.add(o);
    for (const s of [-1, 1]) c.add(mesh(new THREE.BoxGeometry(.06, .5, .06), wood, s * .43, .2, 0));
    c.userData.body = body; return c;
  });
  const pup = dogStatue(); pup.position.set(-.62, ty + .02, .95); pup.scale.setScalar(.98); pup.position.x = -.52; pup.position.z = .78; K.add(pup);
  pots[0].userData.home = true;
  tick.push((t) => { const b = Math.abs(Math.sin(t * 5)); pup.position.y = ty + .02 + b * .13; pup.rotation.set(0, Math.sin(t * 2.5) * .35, Math.sin(t * 5) * .14); });
  const warm = new THREE.PointLight(0xffa850, 7, 6, 2); warm.position.set(0, ty + 1, KEEP.z + 2.4); g.add(warm);

  /* oil: down the tower, along a gutter, out of a dog's mouth */
  const V = (a, b, c) => new THREE.Vector3(a, b, c);
  const front = KEEP.z + KEEP.r + .1, lipZ = KEEP.z + KEEP.gr + .07;
  const yardPt = (X, d) => V(X, YARD.y + Math.sin(YARD.slope) * d + .07, YARD.z - Math.cos(YARD.slope) * d + .03);
  function flow(pts, r, seg = 220) {
    const path = new THREE.CurvePath(); // straight runs with rounded corners
    let at = pts[0];
    for (let k = 1; k < pts.length - 1; k++) { const p = pts[k], A = p.clone().sub(at), B = pts[k + 1].clone().sub(p), c = Math.min(.14, A.length() / 2.2, B.length() / 2.2), s = p.clone().addScaledVector(A.normalize(), -c), e = p.clone().addScaledVector(B.normalize(), c); path.add(new THREE.LineCurve3(at, s)); path.add(new THREE.QuadraticBezierCurve3(s, p, e)); at = e; }
    path.add(new THREE.LineCurve3(at, pts[pts.length - 1]));
    const geo = new THREE.TubeGeometry(path, seg, r, 10), pos = geo.attributes.position, n = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) { const ring = Math.floor(k / 11), c = path.getPointAt(Math.min(1, ring / seg)); n.fromBufferAttribute(pos, k).sub(c).multiplyScalar(.95 + .12 * Math.sin(ring * .09) + .06 * Math.sin(ring * .23)); pos.setXYZ(k, c.x + n.x, c.y + n.y, c.z + n.z); }
    geo.computeVertexNormals();
    const m = mesh(geo, oilMat); m.receiveShadow = false; m.userData.show = (q) => { m.visible = q > 0; geo.setDrawRange(0, Math.floor(seg * Math.min(1, q)) * 60); };
    return m;
  }
  // the thick sheet of oil that hugs the front of the tower, longer and shorter in fingers
  function curtain() {
    const A = 72, B = 48, half = .5, geo = new THREE.PlaneGeometry(1, 1, A, B), pos = geo.attributes.position, G = KEEP.gr + .02, R = KEEP.r + .02;
    const prof = [[1.2, ty + .3], [G, ty + .16], [G, KEEP.gy + .3], [R, KEEP.gy - .12], [R + .13, TOP.y + .22]], cum = [0];
    for (let k = 1; k < prof.length; k++) cum.push(cum[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]));
    const m = mesh(geo, oilMat), total = cum[cum.length - 1]; m.receiveShadow = false;
    m.userData.show = (q) => {
      m.visible = q > 0;
      for (let a = 0; a <= A; a++) {
        const u = a / A * 2 - 1, finger = .5 + .5 * Math.cos(u * 15 + Math.sin(u * 5)), len = total * Math.min(1, q * (1 - Math.abs(u) ** 2.6 * .5) * (.72 + .3 * finger)), ang = u * half * (1 + .0 * u);
        for (let b = 0; b <= B; b++) {
          const v = b / B, s = v * len; let k = 1; while (k < prof.length - 1 && cum[k] < s) k++;
          const f = (s - cum[k - 1]) / (cum[k] - cum[k - 1]), rim = Math.sqrt(Math.max(0, 1 - u ** 6)), tip = Math.sqrt(Math.max(0, 1 - Math.max(0, (v - .86) / .14) ** 2));
          const r = THREE.MathUtils.lerp(prof[k - 1][0], prof[k][0], f) + rim * tip * (.05 + .055 * finger + (v > .7 ? .05 * finger * Math.sin((v - .7) / .3 * Math.PI) : 0)) - .02;
          pos.setXYZ(b * (A + 1) + a, Math.sin(ang) * r, THREE.MathUtils.lerp(prof[k - 1][1], prof[k][1], f), KEEP.z + Math.cos(ang) * r);
        }
      }
      pos.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
    };
    return m;
  }
  let pour = null;
  function setOil(lane, q) { // q: 0 nothing, 1 landed
    if (pour && pour.lane !== lane) { g.remove(pour.group); pour.group.traverse((o) => o.geometry && o.geometry.dispose()); pour = null; }
    pots[1].userData.body.rotation.x = THREE.MathUtils.clamp(q * 8, 0, 1) * 1.05;
    if (lane == null) return;
    if (!pour) {
      const group = new THREE.Group(), s = spouts[lane], gx = laneX(lane) + (lane <= 3 ? .5 : -.5) * LANE;
      const main = flow([V(0, ty + .52, KEEP.z + 1.6), V(0, ty + .42, lipZ + .02), V(0, KEEP.gy + .25, lipZ), V(0, KEEP.gy - .15, front + .03), V(0, TOP.y + .09, front + .08), V(0, TOP.y + .07, TOP.z - .12), V(gx, TOP.y + .07, TOP.z - .12), yardPt(gx, YARD.len - .1), yardPt(gx, .1), V(s.x, YARD.y + .1, YARD.z - .02), V(s.x, s.y, s.z), V(s.x, .12, s.z + .2)], .075, 420);
      const runs = [[-.66, .75, .05], [-.52, 1.5, .07], [.55, 1.75, .07], [.72, 1, .05]].map(([a, l, r]) => {
        const sx = Math.sin(a), cz = Math.cos(a), R = KEEP.r + .05, G = KEEP.gr + .03;
        const end = V(sx * R, KEEP.gy - l + .05, KEEP.z + cz * (R + .07 * l / 2.7)), run = flow([V(sx * .9, ty + .2, KEEP.z + cz * (G - .03)), V(sx * G, ty + .12, KEEP.z + cz * G), V(sx * G, KEEP.gy + .25, KEEP.z + cz * G), V(sx * R, KEEP.gy - .12, KEEP.z + cz * R), end], r, 80);
        const drop = mesh(new THREE.SphereGeometry(r * 1.5, 14, 10), oilMat, end.x, end.y, end.z); drop.scale.set(1, 1.4, .8); group.add(run, drop); return { run, drop };
      });
      const sheet = curtain(); group.add(sheet);
      const puddle = mesh(new THREE.SphereGeometry(1, 30, 12), oilMat, s.x, .09, s.z + .3); puddle.receiveShadow = false;
      // other things that come down with it
      const bone = new THREE.MeshStandardMaterial({ color: 0xfff3dc, roughness: .6 }), things = [];
      for (let k = 0; k < 7; k++) {
        const o = new THREE.Group();
        if (k % 3 === 0) { o.add(mesh(new THREE.CylinderGeometry(.13, .13, .3, 14), wood), mesh(new THREE.CylinderGeometry(.14, .14, .05, 14), iron, 0, .09, 0), mesh(new THREE.CylinderGeometry(.14, .14, .05, 14), iron, 0, -.09, 0)); } else { o.add(mesh(new THREE.CylinderGeometry(.04, .04, .3, 10), bone)); for (const a of [-1, 1]) for (const b of [-1, 1]) o.add(mesh(new THREE.SphereGeometry(.065, 10, 8), bone, a * .05, b * .16, 0)); }
        group.add(o); things.push(o);
      }
      const light = new THREE.PointLight(0xff8a2a, 0, 4, 2); light.position.set(s.x, .8, s.z + .6);
      group.add(main, puddle, light); g.add(group); pour = { lane, group, main, sheet, runs, puddle, things, light };
    }
    const P = pour; P.main.userData.show(q * 1.15); P.sheet.userData.show(Math.min(1, q * 2.6));
    P.runs.forEach(({ run, drop }) => { const k = THREE.MathUtils.clamp(q * 4 - .25, 0, 1); run.userData.show(k); drop.visible = k >= 1; });
    const w = THREE.MathUtils.clamp((q - .86) / .14, 0, 1); P.puddle.visible = w > 0; P.puddle.scale.set(.46 * w, .05, .3 * w); P.light.intensity = w * 1;
    P.things.forEach((o, k) => { const u = (q * 1.5 + k * .137) % 1, a = (k - 3) * .2; o.visible = q > .05; const y = ty - .1 - u * u * 3.1; o.position.set(Math.sin(a) * (1.9 + u * .35), Math.max(TOP.y + .15, y), KEEP.z + Math.cos(a) * (1.95 + u * .3)); o.rotation.set(u * 9 + k, k * 2, u * 7); });
  }
  return { group: g, yard, setOil, tick: (t) => tick.forEach((f) => f(t)), setPots: (n) => pots.forEach((p, k) => { p.visible = k === 1 ? n > 0 : k === 2 ? n > 1 : n > 2; pup.visible = true; }) };
}
