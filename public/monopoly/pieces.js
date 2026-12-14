// Metallic player pieces plus the floating profile marker that points at each one.
//
//   import { createPiece, createPieceEnvironment, TOKENS } from '/monopoly/pieces.js';
//   scene.environment = createPieceEnvironment(renderer);
//   const piece = createPiece({ id: 'h', name: 'Hayden', colour: '#e0457b', token: 'heart', avatarUrl: null });
//   scene.add(piece);
//   // every frame:
//   piece.userData.update(camera, clock.elapsedTime);
//
// A piece's origin is the centre of its base. Pieces are already sized for the board
// (10 units square, ordinary tiles 0.82 wide x 1.32 deep): add them at scale 1.
// A token is up to ~0.8 wide and ~0.85 tall; the marker tip floats at ~1.0.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Hayden's own designs first; the four metal ones stay available as spares.
export const TOKENS = ['card', 'bowl', 'pills', 'trainer', 'heart', 'teacup', 'rocket', 'crown'];

/* ---------- materials ---------- */

const METALS = {
  silver: { color: 0xd9dde2, roughness: 0.18 },
  gold: { color: 0xf1c45c, roughness: 0.22 },
  rose: { color: 0xeaa58f, roughness: 0.22 },
  gunmetal: { color: 0x8c949c, roughness: 0.28 },
};
const TOKEN_METAL = { heart: 'rose', teacup: 'silver', rocket: 'gunmetal', crown: 'gold', card: 'silver', bowl: 'silver', pills: 'silver', trainer: 'silver' };

function metal(name) {
  const m = METALS[name] || METALS.silver;
  return new THREE.MeshPhysicalMaterial({
    color: m.color,
    metalness: 1,
    roughness: m.roughness,
    clearcoat: 0.6,
    clearcoatRoughness: 0.12,
  });
}

/** A neutral studio reflection map; without one, metal renders almost black. */
export function createPieceEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return env;
}

/* ---------- token shapes (all original designs) ---------- */

const lathe = (pts, segs = 48) =>
  new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs);

// Shared plinth every token stands on: a chamfered disc 0.08 tall.
function plinth(mat) {
  const g = lathe([[0, 0], [0.3, 0], [0.32, 0.02], [0.32, 0.05], [0.29, 0.08], [0.2, 0.09], [0, 0.09]], 64);
  return new THREE.Mesh(g, mat);
}

function heart(mat) {
  const s = new THREE.Shape();
  // classic two-lobed heart, point at the bottom, ~0.6 wide
  s.moveTo(0, -0.3);
  s.bezierCurveTo(-0.08, -0.2, -0.3, -0.08, -0.3, 0.1);
  s.bezierCurveTo(-0.3, 0.25, -0.18, 0.3, -0.12, 0.3);
  s.bezierCurveTo(-0.05, 0.3, 0, 0.25, 0, 0.18);
  s.bezierCurveTo(0, 0.25, 0.05, 0.3, 0.12, 0.3);
  s.bezierCurveTo(0.18, 0.3, 0.3, 0.25, 0.3, 0.1);
  s.bezierCurveTo(0.3, -0.08, 0.08, -0.2, 0, -0.3);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 6, curveSegments: 32,
  });
  g.center();
  const m = new THREE.Mesh(g, mat);
  m.scale.setScalar(1.25);
  m.position.y = 0.09 + 0.3 * 1.25 + 0.02;
  const stem = new THREE.Mesh(lathe([[0, 0], [0.07, 0], [0.04, 0.06], [0, 0.06]]), mat);
  stem.position.y = 0.08;
  return [m, stem];
}

function teacup(mat) {
  // cup wall with real thickness, lip rolled outward
  const cup = new THREE.Mesh(
    lathe([[0, 0], [0.12, 0], [0.14, 0.02], [0.2, 0.12], [0.25, 0.32], [0.27, 0.36], [0.255, 0.37],
      [0.23, 0.33], [0.18, 0.14], [0.0, 0.1]]),
    mat
  );
  cup.position.y = 0.16;
  const saucer = new THREE.Mesh(
    lathe([[0, 0], [0.14, 0], [0.2, 0.03], [0.33, 0.05], [0.35, 0.07], [0.32, 0.07], [0.2, 0.06], [0, 0.04]]),
    mat
  );
  saucer.position.y = 0.09;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 16, 32, Math.PI * 1.3), mat);
  handle.rotation.z = -Math.PI * 0.65;
  handle.position.set(0.25, 0.4, 0);
  return [cup, saucer, handle];
}

function rocket(mat) {
  const body = new THREE.Mesh(
    lathe([[0, 0], [0.1, 0], [0.13, 0.08], [0.14, 0.3], [0.13, 0.5], [0.09, 0.66], [0.04, 0.75], [0, 0.78]]),
    mat
  );
  body.position.y = 0.14;
  const nozzle = new THREE.Mesh(lathe([[0, 0], [0.09, 0], [0.07, 0.06], [0, 0.06]]), mat);
  nozzle.position.y = 0.09;
  const parts = [body, nozzle];
  const fin = new THREE.Shape();
  fin.moveTo(0, 0); fin.lineTo(0.14, -0.04); fin.lineTo(0.12, 0.08); fin.lineTo(0, 0.24); fin.lineTo(0, 0);
  const finGeo = new THREE.ExtrudeGeometry(fin, {
    depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2,
  });
  finGeo.translate(0, 0, -0.01);
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(finGeo, mat);
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    f.position.set(Math.cos(a) * 0.12, 0.13, Math.sin(a) * 0.12);
    f.rotation.y = -a;
    parts.push(f);
  }
  const port = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 12, 32), mat);
  port.position.set(0, 0.62, 0.125);
  port.rotation.x = -0.12;
  parts.push(port);
  return parts;
}

function crown(mat) {
  // a band with five points, built as a lathe-free custom ring so the points are crisp
  const points = 5, segs = points * 16, r = 0.24, base = 0.12, peak = 0.42, valley = 0.26, t = 0.03;
  const outer = [], inner = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, a = u * Math.PI * 2;
    const k = (u * points) % 1; // 0..1 across one point
    const top = valley + (peak - valley) * Math.pow(1 - Math.abs(k - 0.5) * 2, 1.6);
    outer.push([Math.cos(a), Math.sin(a), top]);
  }
  const pos = [];
  const push = (x, y, z) => pos.push(x, y, z);
  for (let i = 0; i < segs; i++) {
    const [c0, s0, h0] = outer[i], [c1, s1, h1] = outer[i + 1];
    for (const [rad, flip] of [[r, false], [r - t, true]]) {
      const a = [c0 * rad, base, s0 * rad], b = [c1 * rad, base, s1 * rad];
      const c = [c1 * rad, h1, s1 * rad], d = [c0 * rad, h0, s0 * rad];
      if (!flip) { push(...a); push(...c); push(...b); push(...a); push(...d); push(...c); }
      else { push(...a); push(...b); push(...c); push(...a); push(...c); push(...d); }
    }
    // rim along the top edge
    push(c0 * r, h0, s0 * r); push(c0 * (r - t), h0, s0 * (r - t)); push(c1 * r, h1, s1 * r);
    push(c1 * r, h1, s1 * r); push(c0 * (r - t), h0, s0 * (r - t)); push(c1 * (r - t), h1, s1 * (r - t));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const ring = new THREE.Mesh(g, mat);
  ring.material.side = THREE.DoubleSide;
  const band = new THREE.Mesh(new THREE.TorusGeometry(r - 0.005, 0.025, 12, 64), mat);
  band.rotation.x = Math.PI / 2;
  band.position.y = base + 0.03;
  const parts = [ring, band];
  for (let i = 0; i < points; i++) {
    const a = ((i + 0.5) / points) * Math.PI * 2;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 14), mat);
    ball.position.set(Math.cos(a) * (r - t / 2), peak + 0.025, Math.sin(a) * (r - t / 2));
    parts.push(ball);
  }
  const cap = new THREE.Mesh(lathe([[0, 0], [0.22, 0], [0.18, 0.12], [0.1, 0.2], [0, 0.22]]), mat);
  cap.position.y = base;
  parts.push(cap);
  const stem = new THREE.Mesh(lathe([[0, 0], [0.2, 0], [0.24, 0.03], [0, 0.03]]), mat);
  stem.position.y = 0.09;
  parts.push(stem);
  return parts;
}

/* ---------- Hayden's designs ---------- */

function canvasTexture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function star(ctx, cx, cy, ro, ri, n) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? ri : ro;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
}

// An ID-style card standing upright in a little silver stand.
function card(mat) {
  const W = 0.68, H = W / 1.586, T = 0.016, R = 0.05;
  const shape = roundedRect(W, H, R);
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 12 }),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1 })
  );
  body.geometry.translate(0, 0, -T / 2);

  const face = (tex, z, flip) => {
    const g = new THREE.ShapeGeometry(shape, 12);
    const uv = g.attributes.uv, pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + W / 2) / W, (pos.getY(i) + H / 2) / H);
    const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.1, envMapIntensity: 0.6 }));
    m.position.z = z;
    if (flip) m.rotation.y = Math.PI;
    return m;
  };
  const front = canvasTexture(1024, 646, (ctx, w, h) => {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    // big blue disc bleeding off the top right
    const g = ctx.createLinearGradient(w * 0.45, h * 0.75, w, 0);
    g.addColorStop(0, '#0b1f8f'); g.addColorStop(0.55, '#1f5fd6'); g.addColorStop(1, '#38c8f5');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(w * 0.8, h * 0.2, w * 0.36, 0, Math.PI * 2); ctx.fill();
    const navy = '#1b1f9c';
    // emblem: an eight-point star with a ring
    ctx.fillStyle = navy; star(ctx, w * 0.12, h * 0.25, 82, 52, 8); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(w * 0.12, h * 0.25, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = navy; ctx.beginPath(); ctx.arc(w * 0.12, h * 0.25, 28, 0, Math.PI * 2); ctx.fill();
    ctx.font = '900 64px system-ui, Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ['BLUE', 'LIGHT', 'CARD'].forEach((t, i) => ctx.fillText(t, w * 0.225, h * 0.12 + i * 64));
    ctx.font = '800 50px system-ui, Arial, sans-serif';
    ctx.fillText('Here for you', w * 0.06, h * 0.8);
    ctx.font = '500 26px system-ui, Arial, sans-serif';
    ctx.fillText('because you\'re here for all of us', w * 0.06, h * 0.89);
  });
  const back = canvasTexture(512, 323, (ctx, w, h) => {
    ctx.fillStyle = '#f4f6fb'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#222'; ctx.fillRect(0, h * 0.12, w, h * 0.17);
    ctx.fillStyle = '#fff'; ctx.fillRect(w * 0.06, h * 0.42, w * 0.6, h * 0.12);
  });
  const cardGroup = new THREE.Group();
  cardGroup.add(body, face(front, T / 2 + 0.0045, false), face(back, -T / 2 - 0.0045, true));
  cardGroup.position.y = 0.1 + H / 2;
  cardGroup.rotation.x = -0.12; // leans back a touch in its stand
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.05), mat);
  stand.position.set(0, 0.1, -0.01);
  return [cardGroup, stand];
}

// A small hand-thrown bowl with a scalloped, petal-shaped rim in a blue glaze.
function bowl() {
  const prof = [[0, 0.0], [0.12, 0.0], [0.13, 0.025], [0.15, 0.03], [0.24, 0.09], [0.29, 0.17], [0.31, 0.24],
    [0.315, 0.255], [0.3, 0.26], [0.285, 0.24], [0.26, 0.17], [0.2, 0.09], [0.1, 0.05], [0, 0.045]];
  const n = prof.length, segs = 120;
  const g = lathe(prof, segs);
  const pos = g.attributes.position, colors = [];
  const clay = new THREE.Color('#cdb08a'), outer = new THREE.Color('#123c9c'), inner = new THREE.Color('#2f6fd0'), rim = new THREE.Color('#9fc0f5');
  const petals = 7, c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const j = i % n, x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const k = Math.min(1, y / 0.26);
    const petal = Math.pow(Math.abs(Math.cos((a * petals) / 2)), 0.8); // 1 at petal tips
    const wobble = 1 + 0.025 * Math.sin(a * 2 + 1.3) + 0.015 * Math.sin(a * 5); // hand-made, not perfect
    const flare = 1 + 0.12 * petal * k * k;
    pos.setX(i, x * flare * wobble);
    pos.setZ(i, z * flare * wobble);
    pos.setY(i, y + 0.045 * petal * k * k * k - 0.02 * k * k * k);
    if (j <= 2) c.copy(clay); // unglazed foot
    else if (j <= 6) c.copy(outer).lerp(rim, Math.max(0, (j - 5) / 2) * 0.6);
    else if (j <= 8) c.copy(rim);
    else c.copy(inner).lerp(outer, (j - 9) / (n - 9) * 0.3);
    // glaze pools darker toward the base outside
    if (j > 2 && j <= 5) c.lerp(new THREE.Color('#132f78'), 0.35 * (1 - j / 5));
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const glaze = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.2, envMapIntensity: 0.7 });
  const b = new THREE.Mesh(g, glaze);
  b.position.y = 0.09;
  b.scale.setScalar(1.15);
  // a little painted flower in the bottom of the bowl
  const parts = [b];
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xf4f7ff, roughness: 0.3, clearcoat: 1 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 8), paint);
    p.scale.set(1, 0.12, 0.55);
    p.position.set(Math.cos(a) * 0.04, 0.09 + 0.06, Math.sin(a) * 0.04);
    p.rotation.y = -a;
    parts.push(p);
  }
  const middle = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), new THREE.MeshPhysicalMaterial({ color: 0xf2c94c, roughness: 0.3, clearcoat: 1 }));
  middle.scale.y = 0.3;
  middle.position.y = 0.155;
  parts.push(middle);
  return parts;
}

// A pharmacy-style amber pill bottle with a ridged white cap and an "Elvanse" label.
function pills() {
  const amber = new THREE.MeshPhysicalMaterial({ color: 0x9a4a0c, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 });
  const body = new THREE.Mesh(
    lathe([[0, 0], [0.14, 0], [0.155, 0.015], [0.16, 0.04], [0.16, 0.4], [0.15, 0.43], [0.13, 0.445], [0.13, 0.47], [0, 0.47]], 64),
    amber
  );
  body.position.y = 0.09;
  const capGeo = new THREE.CylinderGeometry(0.168, 0.168, 0.11, 96, 1);
  const cp = capGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) { // vertical grip ridges
    const x = cp.getX(i), z = cp.getZ(i), a = Math.atan2(z, x);
    const f = 1 + 0.03 * Math.max(0, Math.cos(a * 48));
    cp.setX(i, x * f); cp.setZ(i, z * f);
  }
  capGeo.computeVertexNormals();
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf7f7f4, roughness: 0.45, clearcoat: 0.4 });
  const cap = new THREE.Mesh(capGeo, white);
  cap.position.y = 0.09 + 0.47 + 0.035;
  const top = new THREE.Mesh(lathe([[0, 0], [0.168, 0], [0.16, 0.015], [0, 0.018]], 64), white);
  top.position.y = cap.position.y + 0.055;
  const label = canvasTexture(1024, 400, (ctx, w, h) => {
    ctx.fillStyle = '#fdfdfb'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2a6ac8'; ctx.fillRect(0, 0, w, 26); ctx.fillRect(0, h - 26, w, 26);
    ctx.fillStyle = '#1c1c1c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 118px system-ui, Arial, sans-serif';
    ctx.fillText('Elvanse', w / 2, h * 0.42);
    ctx.font = '500 38px system-ui, Arial, sans-serif';
    ctx.fillStyle = '#444';
    ctx.fillText('Take ONE capsule each morning', w / 2, h * 0.72);
  });
  const wrap = Math.PI * 1.5;
  const lab = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1625, 0.1625, 0.24, 96, 1, true, -wrap / 2, wrap),
    new THREE.MeshPhysicalMaterial({ map: label, roughness: 0.55 })
  );
  lab.position.y = 0.09 + 0.22;
  return [body, cap, top, lab];
}

// A chunky retro running trainer: white mesh, grey suede toe and heel, navy N on the side.
function trainer() {
  const shoe = new THREE.Group();
  // side-on planar UVs so the colour zones can be painted crisply on a canvas
  const planar = (geo) => {
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + 0.33) / 0.66, pos.getY(i) / 0.33);
  };
  const U = (x) => ((x + 0.33) / 0.66) * 1024, V = (y) => 512 - (y / 0.33) * 512; // shoe coords -> canvas px
  const taper = (geo, k) => {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const f = 1 - k * Math.pow(Math.max(0, (x - 0.08) / 0.22), 2) - 0.12 * Math.pow(Math.max(0, (-x - 0.18) / 0.12), 2);
      pos.setZ(i, pos.getZ(i) * f);
    }
    // keep ExtrudeGeometry's own normals: recomputing them on its unindexed faces makes it look faceted
  };

  // sole: side profile extruded across the width
  const sp = new THREE.Shape();
  sp.moveTo(-0.29, 0.01);
  sp.quadraticCurveTo(-0.3, 0, -0.27, 0);
  sp.lineTo(0.2, 0);
  sp.quadraticCurveTo(0.3, 0.0, 0.315, 0.04);
  sp.lineTo(0.3, 0.06);
  sp.lineTo(0.0, 0.065);
  sp.lineTo(-0.29, 0.09);
  sp.lineTo(-0.29, 0.01);
  const soleGeo = new THREE.ExtrudeGeometry(sp, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 3, curveSegments: 12 });
  soleGeo.translate(0, 0, -0.1);
  taper(soleGeo, 0.25);
  planar(soleGeo);
  const soleTex = canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f3f1ea'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#8f9399'; // grey heel insert
    ctx.beginPath(); ctx.moveTo(U(-0.35), V(0.1)); ctx.lineTo(U(-0.1), V(0.1)); ctx.lineTo(U(-0.16), V(0.025)); ctx.lineTo(U(-0.35), V(0.025)); ctx.fill();
    ctx.fillStyle = '#c9c6bd'; ctx.fillRect(0, V(0.04), w, 4); // mould line
    ctx.fillStyle = '#56595f'; ctx.fillRect(0, V(0.016), w, h); // outsole
  });
  const sole = new THREE.Mesh(soleGeo, new THREE.MeshPhysicalMaterial({ map: soleTex, roughness: 0.55, clearcoat: 0.2 }));

  // upper
  const up = new THREE.Shape();
  up.moveTo(-0.28, 0.07);
  up.bezierCurveTo(-0.3, 0.15, -0.29, 0.24, -0.25, 0.27); // heel counter
  up.quadraticCurveTo(-0.19, 0.225, -0.11, 0.24); // collar dip
  up.lineTo(-0.07, 0.29); // tongue
  up.lineTo(-0.04, 0.27);
  up.quadraticCurveTo(0.1, 0.2, 0.2, 0.14); // lacing slope
  up.bezierCurveTo(0.26, 0.12, 0.3, 0.1, 0.29, 0.06); // toe
  up.lineTo(-0.28, 0.07);
  const upGeo = new THREE.ExtrudeGeometry(up, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.025, bevelSegments: 6, curveSegments: 16 });
  upGeo.translate(0, 0, -0.065);
  taper(upGeo, 0.45);
  planar(upGeo);
  const upTex = canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#efefec'; ctx.fillRect(0, 0, w, h); // white mesh
    ctx.globalAlpha = 0.12; ctx.fillStyle = '#000';
    for (let y = 0; y < h; y += 6) for (let x = (y / 6) % 2 ? 3 : 0; x < w; x += 6) ctx.fillRect(x, y, 2, 2);
    ctx.globalAlpha = 1;
    const zone = (pts, colour) => {
      ctx.fillStyle = colour; ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(U(x), V(y)) : ctx.moveTo(U(x), V(y))));
      ctx.closePath(); ctx.fill();
      ctx.setLineDash([6, 6]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.stroke(); ctx.setLineDash([]);
    };
    const suede = '#9a9ea5', suedeDark = '#74787f';
    zone([[-0.33, 0.0], [0.35, 0.0], [0.35, 0.085], [0.1, 0.095], [-0.12, 0.11], [-0.33, 0.12]], suede); // mudguard
    zone([[0.17, 0.0], [0.35, 0.0], [0.35, 0.2], [0.21, 0.16], [0.16, 0.1]], suede); // toe cap
    zone([[-0.33, 0.0], [-0.2, 0.0], [-0.18, 0.12], [-0.21, 0.3], [-0.33, 0.3]], suedeDark); // heel counter
    zone([[-0.07, 0.3], [-0.03, 0.3], [0.17, 0.18], [0.15, 0.15], [-0.04, 0.24], [-0.08, 0.26]], suede); // eyestay
    ctx.fillStyle = '#e9e9e5'; ctx.fillRect(U(-0.33), V(0.3), U(-0.07) - U(-0.33), V(0.245) - V(0.3)); // padded collar
  });
  const upper = new THREE.Mesh(upGeo, new THREE.MeshPhysicalMaterial({ map: upTex, roughness: 0.85, sheen: 0.5, sheenRoughness: 0.6, sheenColor: 0xffffff, envMapIntensity: 0.35 }));
  upper.position.y = -0.005;

  // collar opening
  const hole = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 12), new THREE.MeshStandardMaterial({ color: 0x23252b, roughness: 0.9 }));
  hole.scale.set(1.2, 0.2, 0.85);
  hole.position.set(-0.17, 0.235, 0);

  // laces
  const laceMat = new THREE.MeshPhysicalMaterial({ color: 0xf6f6f2, roughness: 0.6 });
  const laces = [];
  for (let i = 0; i < 4; i++) {
    const x = -0.02 + i * 0.055;
    const y = 0.27 - i * 0.03 - (i * i) * 0.002;
    const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.11, 4, 8), laceMat);
    l.rotation.x = Math.PI / 2;
    l.rotation.y = 0.25;
    l.position.set(x, y + 0.012, 0);
    laces.push(l);
  }

  // the "N" on each side
  const logo = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.transform(1, 0, -0.3, 1, 0, 0); // forward slant
    ctx.font = '900 230px system-ui, Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 14; ctx.strokeStyle = '#ffffff'; ctx.strokeText('N', 0, 8);
    ctx.fillStyle = '#1d2a5a'; ctx.fillText('N', 0, 8);
    ctx.restore();
  });
  const logoMat = new THREE.MeshStandardMaterial({ map: logo, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4 });
  const sides = [1, -1].map((side) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), logoMat);
    m.position.set(0.02, 0.15, side * (0.065 + 0.035 + 0.002));
    if (side < 0) m.rotation.y = Math.PI;
    return m;
  });

  shoe.add(sole, upper, hole, ...laces, ...sides);
  shoe.position.y = 0.09;
  shoe.rotation.y = 0.0;
  return [shoe];
}

const BUILDERS = { card, bowl, pills, trainer, heart, teacup, rocket, crown };

/* ---------- profile marker ---------- */

// Canvas layout: a circle of radius R; the border's bottom comes to a point where the
// two tangent lines meet at exactly 90 degrees, which happens at R*sqrt(2) below centre.
const PX = 256;
const R = 116;
const BORDER = 16;
const CX = PX / 2, CY = PX / 2;
const TIP_Y = CY + R * Math.SQRT2;
const CANVAS_H = Math.ceil(TIP_Y + 4);
const MARKER_W = 0.8; // world units
const TOKEN_SCALE = 1.2; // tokens are modelled ~0.65 wide; this makes them fill most of a tile
const MARKER_Y = 1.0; // just above the tallest token

function markerPath(ctx, r, tipY) {
  const a = Math.PI / 4;
  ctx.beginPath();
  ctx.moveTo(CX, tipY);
  ctx.lineTo(CX - r * Math.cos(a), CY + r * Math.sin(a));
  ctx.arc(CX, CY, r, Math.PI - a, a, false);
  ctx.closePath();
}

function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, f);
  return '#' + c.getHexString();
}

// Animated GIFs: ImageDecoder gives real frames where it exists; otherwise fall back to
// drawing an <img> kept in the DOM, which browsers keep animating.
async function loadAvatar(url) {
  if ('ImageDecoder' in window) {
    try {
      const res = await fetch(url);
      const type = res.headers.get('content-type') || 'image/gif';
      if (await ImageDecoder.isTypeSupported(type)) {
        const dec = new ImageDecoder({ data: await res.arrayBuffer(), type });
        await dec.tracks.ready;
        await dec.completed;
        const count = dec.tracks.selectedTrack.frameCount;
        const grab = async (i) => {
          const { image } = await dec.decode({ frameIndex: i });
          const f = { bmp: await createImageBitmap(image), ms: (image.duration || 100000) / 1000 };
          image.close();
          return f;
        };
        // show the first frame straight away; the rest decode in the background
        const first = await grab(0);
        let frames = null, total = 1;
        (async () => {
          const all = [first];
          for (let i = 1; i < count; i++) all.push(await grab(i));
          total = all.reduce((s, f) => s + f.ms, 0) || 1;
          frames = all;
        })().catch(() => {});
        return {
          w: first.bmp.width, h: first.bmp.height,
          frameAt(t) {
            if (!frames) return first.bmp;
            let ms = (t * 1000) % total;
            for (const f of frames) { if ((ms -= f.ms) < 0) return f.bmp; }
            return frames[frames.length - 1].bmp;
          },
        };
      }
    } catch (e) { /* fall through */ }
  }
  const img = new Image();
  img.src = url;
  img.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none';
  document.body.appendChild(img);
  await img.decode();
  return { w: img.naturalWidth, h: img.naturalHeight, frameAt: () => img, live: true };
}

function createMarker(player) {
  const canvas = document.createElement('canvas');
  canvas.width = PX;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const h = (MARKER_W * CANVAS_H) / PX;
  const geo = new THREE.PlaneGeometry(MARKER_W, h);
  geo.translate(0, h / 2, 0); // origin at the canvas bottom edge (just under the tip)
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 10; // markers stay readable even when a piece is behind another
  mesh.name = 'marker';

  let colour = player.colour || '#4a90e2';
  let avatar = null, lastFrame = null, token = 0;

  function draw(frame) {
    ctx.clearRect(0, 0, PX, CANVAS_H);
    // soft drop shadow so it lifts off any board colour
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    markerPath(ctx, R, TIP_Y - 3);
    const grad = ctx.createLinearGradient(0, CY - R, 0, TIP_Y);
    grad.addColorStop(0, shade(colour, 0.08));
    grad.addColorStop(1, shade(colour, -0.08));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    // inner picture or flat colour
    const ir = R - BORDER;
    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, ir, 0, Math.PI * 2);
    ctx.clip();
    if (frame && avatar) {
      const s = Math.max((ir * 2) / avatar.w, (ir * 2) / avatar.h); // cover-fit
      const w = avatar.w * s, hh = avatar.h * s;
      ctx.fillStyle = '#fff';
      ctx.fillRect(CX - ir, CY - ir, ir * 2, ir * 2);
      ctx.drawImage(frame, CX - w / 2, CY - hh / 2, w, hh);
    } else {
      ctx.fillStyle = shade(colour, 0.22);
      ctx.fillRect(CX - ir, CY - ir, ir * 2, ir * 2);
    }
    ctx.restore();
    // thin white keyline between border and picture
    ctx.beginPath();
    ctx.arc(CX, CY, ir, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.stroke();
    tex.needsUpdate = true;
  }

  draw(null);

  return {
    mesh,
    setColour(c) { colour = c; lastFrame = null; draw(avatar && avatar.frameAt(0)); },
    async setAvatar(url) {
      const mine = ++token;
      avatar = null; lastFrame = null;
      draw(null);
      if (!url) return;
      try {
        const a = await loadAvatar(url);
        if (mine !== token) return;
        avatar = a;
      } catch (e) { console.warn('avatar failed to load', url, e); }
    },
    tick(t) {
      if (!avatar) return;
      const f = avatar.frameAt(t);
      if (f !== lastFrame || avatar.live) { lastFrame = f; draw(f); }
    },
  };
}

/* ---------- public ---------- */

export function createPiece(player) {
  const group = new THREE.Group();
  group.name = 'piece:' + (player.id || player.name || '');
  const tokenName = BUILDERS[player.token] ? player.token : TOKENS[0];
  const mat = metal(player.metal || TOKEN_METAL[tokenName]);

  const token = new THREE.Group();
  token.name = 'token';
  token.add(plinth(mat), ...BUILDERS[tokenName](mat));
  token.scale.setScalar(TOKEN_SCALE);
  token.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  group.add(token);

  const marker = createMarker(player);
  marker.mesh.position.y = MARKER_Y;
  group.add(marker.mesh);
  if (player.avatarUrl) marker.setAvatar(player.avatarUrl);

  const tmp = new THREE.Quaternion();
  group.userData = {
    player,
    token,
    marker: marker.mesh,
    setAvatar: (url) => marker.setAvatar(url),
    setColour: (c) => marker.setColour(c),
    /** Call every frame: billboards the marker toward the camera and animates GIFs. */
    update(camera, t = performance.now() / 1000) {
      // face the camera, cancelling any rotation/scale on the piece's parents
      group.getWorldQuaternion(tmp).invert();
      marker.mesh.quaternion.copy(tmp).multiply(camera.quaternion);
      // gentle hover so it feels alive
      marker.mesh.position.y = MARKER_Y + Math.sin(t * 2 + (group.id % 7)) * 0.03;
      marker.tick(t);
    },
  };
  return group;
}
