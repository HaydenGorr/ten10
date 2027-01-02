// The Free parking pot in the middle of the board: a pile of banknote bundles that comes
// in three sizes, with the amount floating above it.
//
//   import { createCashPile } from '/monopoly/cashpile.js';
//   const pile = createCashPile();
//   scene.add(pile);
//   pile.userData.set(450);                       // whenever the pot changes
//   pile.userData.update(camera, seconds, dt);    // every frame
//
// Sizes: nothing for £0, then small (under £250), medium (under £750) and large.
import * as THREE from 'three';

export const PILE_SIZES = [
  { name: 'small', from: 1 },
  { name: 'medium', from: 250 },
  { name: 'large', from: 750 },
];
export const pileSizeFor = (amount) => {
  let size = null;
  for (const s of PILE_SIZES) if (amount >= s.from) size = s.name;
  return size;
};

const PILE_SCALE = 1.3;
const FONT = "'Bricolage Grotesque', system-ui, sans-serif";
const NOTE_W = 0.62, NOTE_D = 0.32;

/* ---------- textures ---------- */

function noteTexture(colour, ink, value) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 264;
  const x = c.getContext('2d');
  x.fillStyle = colour; x.fillRect(0, 0, 512, 264);
  // fine guilloche-ish lines
  x.strokeStyle = 'rgba(255,255,255,.28)'; x.lineWidth = 2;
  for (let k = 0; k < 14; k++) {
    x.beginPath();
    for (let t = 0; t <= 512; t += 8) x.lineTo(t, 132 + Math.sin(t / 30 + k) * (20 + k * 6));
    x.stroke();
  }
  x.strokeStyle = ink; x.lineWidth = 8; x.strokeRect(14, 14, 484, 236);
  x.lineWidth = 2; x.strokeRect(26, 26, 460, 212);
  // portrait medallion: a little paw
  x.fillStyle = 'rgba(255,255,255,.55)';
  x.beginPath(); x.ellipse(372, 132, 74, 82, 0, 0, 7); x.fill();
  x.fillStyle = ink;
  x.beginPath(); x.ellipse(372, 150, 26, 22, 0, 0, 7); x.fill();
  for (const [dx, dy] of [[-30, -14], [-11, -36], [11, -36], [30, -14]]) { x.beginPath(); x.ellipse(372 + dx, 140 + dy, 9, 12, 0, 0, 7); x.fill(); }
  x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `800 96px ${FONT}`; x.fillText('£' + value, 150, 140);
  x.font = `700 22px ${FONT}`; x.fillText('BANK OF THE DANCING DOG', 256, 46);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function edgeTexture(colour) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = colour; x.fillRect(0, 0, 64, 256);
  // the edges of a stack of paper: thin light and dark stripes
  for (let y = 0; y < 256; y += 4) {
    x.fillStyle = (y / 4) % 2 ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.12)';
    x.fillRect(0, y, 64, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function labelCanvas() {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 240;
  return c;
}
function drawLabel(c, amount) {
  const x = c.getContext('2d');
  x.clearRect(0, 0, c.width, c.height);
  const text = '£' + Number(amount).toLocaleString('en-GB');
  x.font = `800 112px ${FONT}`;
  const w = Math.max(300, x.measureText(text).width + 90);
  const left = (c.width - w) / 2;
  x.fillStyle = 'rgba(29,26,51,.25)';
  x.beginPath(); x.roundRect(left + 4, 30, w, 150, 75); x.fill();
  x.fillStyle = '#fff';
  x.beginPath(); x.roundRect(left, 22, w, 150, 75); x.fill();
  x.lineWidth = 10; x.strokeStyle = '#ea4f47'; x.stroke();
  x.fillStyle = '#20303f'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, 101);
  // little pointer under the pill
  x.fillStyle = '#ea4f47';
  x.beginPath(); x.moveTo(c.width / 2 - 22, 176); x.lineTo(c.width / 2 + 22, 176); x.lineTo(c.width / 2, 212); x.fill();
}

/* ---------- pieces of money ---------- */

const NOTES = [
  { colour: '#a7d8a0', ink: '#1f5d3a', value: 50, band: '#8b5cf6' },
  { colour: '#f3c98b', ink: '#7a4310', value: 20, band: '#e0457b' },
  { colour: '#a9c8ef', ink: '#1f3f73', value: 100, band: '#8b5cf6' },
];
let mats = null;
function materials() {
  if (mats) return mats;
  mats = NOTES.map((n) => {
    const face = new THREE.MeshStandardMaterial({ map: noteTexture(n.colour, n.ink, n.value), roughness: 0.8 });
    const edge = new THREE.MeshStandardMaterial({ map: edgeTexture(n.colour), roughness: 0.9 });
    const band = new THREE.MeshStandardMaterial({ color: n.band, roughness: 0.5 });
    // box faces: +x, -x, +y, -y, +z, -z
    return { box: [edge, edge, face, face, edge, edge], face, band };
  });
  mats.coin = new THREE.MeshStandardMaterial({ color: 0xffd257, metalness: 0.85, roughness: 0.3, emissive: 0x3a2600 });
  return mats;
}

const bundleGeo = new Map();
function bundle(kind, h = 0.07) {
  const m = materials()[kind];
  if (!bundleGeo.has(h)) bundleGeo.set(h, new THREE.BoxGeometry(NOTE_W, h, NOTE_D));
  const g = new THREE.Group();
  const box = new THREE.Mesh(bundleGeo.get(h), m.box);
  box.position.y = h / 2;
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.1, h + 0.006, NOTE_D + 0.006), m.band);
  strap.position.y = h / 2;
  g.add(box, strap);
  return g;
}
// a single loose note, slightly curled
function looseNote(kind) {
  const m = materials()[kind];
  const geo = new THREE.PlaneGeometry(NOTE_W, NOTE_D, 12, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.025 * Math.sin((p.getX(i) / NOTE_W + 0.5) * Math.PI));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, m.face.clone());
  mesh.material.side = THREE.DoubleSide;
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.004;
  const g = new THREE.Group();
  g.add(mesh);
  return g;
}
function coinStack(n) {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(0.075, 0.075, 0.022, 28);
  for (let i = 0; i < n; i++) {
    const c = new THREE.Mesh(geo, materials().coin);
    c.position.set((i % 2) * 0.006, 0.011 + i * 0.023, 0);
    g.add(c);
  }
  return g;
}
const put = (parent, obj, x, y, z, rot = 0) => { obj.position.set(x, y, z); obj.rotation.y = rot; parent.add(obj); return obj; };

// Each size is laid out by hand so it reads as a casual pile, not a grid.
function buildSize(name) {
  const g = new THREE.Group();
  if (name === 'small') {
    put(g, looseNote(1), 0.18, 0, 0.1, 0.5);
    put(g, looseNote(0), -0.1, 0.012, -0.02, -0.25);
    put(g, bundle(0, 0.06), 0.02, 0.02, 0.05, 0.12);
    put(g, coinStack(3), 0.38, 0, -0.14);
  } else if (name === 'medium') {
    put(g, looseNote(1), -0.42, 0, 0.18, 0.7);
    put(g, looseNote(2), 0.4, 0, 0.22, -0.5);
    put(g, bundle(0), -0.2, 0, 0, 0.08);
    put(g, bundle(2), 0.24, 0, -0.04, -0.12);
    put(g, bundle(1), 0.0, 0.07, 0.0, 0.3);
    put(g, coinStack(5), 0.5, 0, -0.28);
    put(g, coinStack(3), -0.5, 0, -0.22);
  } else {
    put(g, looseNote(1), -0.5, 0, 0.3, 0.8);
    put(g, looseNote(0), 0.52, 0, 0.3, -0.6);
    put(g, looseNote(2), 0.05, 0, 0.42, 0.15);
    // bottom layer of four, a layer of three, a pair, and one on top
    const layers = [
      [[-0.33, -0.18, 0.05], [0.33, -0.18, -0.06], [-0.33, 0.18, -0.04], [0.33, 0.18, 0.07]],
      [[-0.18, -0.1, 0.25], [0.32, 0.02, -0.2], [-0.2, 0.2, -0.1]],
      [[-0.08, -0.02, 0.5], [0.18, 0.1, 0.1]],
      [[0.04, 0.04, -0.35]],
    ];
    layers.forEach((layer, li) => layer.forEach(([x, z, r], k) => put(g, bundle((li + k) % 3), x, li * 0.072, z, r)));
    put(g, coinStack(7), 0.68, 0, 0.0);
    put(g, coinStack(5), -0.68, 0, 0.02);
    put(g, coinStack(3), 0.5, 0, -0.42);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
const SIZE_TOP = { small: 0.1, medium: 0.16, large: 0.31 };

export function createCashPile() {
  const root = new THREE.Group();
  const sizes = {};
  for (const s of PILE_SIZES) { sizes[s.name] = buildSize(s.name); sizes[s.name].visible = false; root.add(sizes[s.name]); }

  const canvas = labelCanvas();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  label.renderOrder = 10;
  label.center.set(0.5, 0.1);
  root.add(label);

  let amount = null, size = null, pop = 0;
  root.userData = {
    get amount() { return amount; },
    get size() { return size; },
    set(n) {
      n = Math.max(0, Math.round(Number(n) || 0));
      if (n === amount) return;
      const grew = amount != null && n > amount;
      amount = n;
      const next = pileSizeFor(n);
      for (const k in sizes) sizes[k].visible = k === next;
      if (next !== size || grew) pop = 1;
      size = next;
      drawLabel(canvas, n);
      tex.needsUpdate = true;
    },
    update(camera, t, dt = 0.016) {
      pop = Math.max(0, pop - dt * 2.2);
      const s = 1 + Math.sin(pop * Math.PI) * 0.12;
      for (const k in sizes) sizes[k].scale.setScalar(s * PILE_SCALE);
      const top = size ? SIZE_TOP[size] : 0;
      label.position.y = top * PILE_SCALE + 0.3 + Math.sin(t * 2) * 0.03;
      // keep the label the same size on screen whatever the zoom
      const d = camera.position.distanceTo(root.getWorldPosition(_v));
      const h = d * 0.052;
      label.scale.set(h * (canvas.width / canvas.height), h, 1);
      label.material.opacity = amount ? 1 : 0.75;
    },
  };
  root.userData.set(0);
  return root;
}
const _v = new THREE.Vector3();
