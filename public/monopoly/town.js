// Little London: the toy town standing on the board. A building for every place you can
// buy (or a model of the thing itself: a taco, a telly, a train), lined up behind its own
// tile, round a park where the dog dances on the bandstand. Everything that never moves is
// baked into one mesh (one texture, colours per vertex); the few moving things get their own.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SPACES, GROUPS } from '/monopoly/board.js';
import { S, C, BOARD, tilePoint } from '/monopoly/texture.js';
import { MODELS, bed, boat, question, train, trainHome } from '/monopoly/models.js';
import { icon, ICON_AT, INK, mix, dogReady } from '/monopoly/icons.js';

const FONT = "'Bricolage Grotesque', system-ui, sans-serif";
const X = (v) => (v / S - 0.5) * BOARD; // board canvas pixels to world units
const SLATE = '#566173';
const WALLS = ['#f6e3c5', '#e9a98b', '#cfe0e8', '#f3c9cf', '#fff4dd', '#d78f6b', '#c8d8b4'];
// height and shape where a place isn't just a shop
const LOOKS = {
  21: [0.62, 'shop'], 23: [0.5, 'house'], 24: [0.72, 'house'], 29: [0.5, 'church'], 32: [0.62, 'theatre'],
  34: [0, 'dome'], 37: [0.58, 'house'], 39: [0.85, 'flats'],
};
const BANDSTAND = [X(1024), X(1130)];

/* ---------- one texture for every shopfront and sign ---------- */

const ATLAS = 2048;
function createAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, ATLAS, ATLAS);
  let x = 16, y = 0, row = 16; // the first corner stays white, for plain coloured parts
  // paints a w x h picture at `scale` and returns where it landed, in texture coordinates
  const add = (w, h, scale, paint) => {
    const pw = Math.ceil(w * scale), ph = Math.ceil(h * scale);
    if (x + pw > ATLAS) { x = 0; y += row + 6; row = 0; }
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    paint(ctx, w, h);
    ctx.restore();
    const r = [(x + 1) / ATLAS, 1 - (y + ph - 1) / ATLAS, (pw - 2) / ATLAS, (ph - 2) / ATLAS];
    x += pw + 6; row = Math.max(row, ph);
    return r;
  };
  return { canvas, add, white: [4 / ATLAS, 1 - 4 / ATLAS, 0, 0] };
}

/* ---------- the builder ---------- */

function createBuilder(atlas) {
  let parts = [];
  const local = new THREE.Object3D();
  const world = new THREE.Matrix4();
  return {
    at(m) { world.copy(m); },
    size: () => parts.length,
    // how much room everything since part `from` takes up
    bounds(from) {
      const all = new THREE.Box3();
      for (const g of parts.slice(from)) { g.computeBoundingBox(); all.union(g.boundingBox); }
      return all;
    },
    // o: { pos, rot, scale, tex }; colour tints the texture, or is the whole colour without one
    put(geo, colour, pos = [0, 0, 0], { rot = [0, 0, 0], scale = [1, 1, 1], tex = null } = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      local.position.set(...pos); local.rotation.set(...rot); local.scale.set(...scale); local.updateMatrix();
      g.applyMatrix4(local.matrix).applyMatrix4(world);
      const n = g.attributes.position.count, uv = g.attributes.uv, col = new Float32Array(n * 3);
      const [u, v, w, h] = tex || atlas.white, c = new THREE.Color(colour);
      for (let i = 0; i < n; i++) { uv.setXY(i, u + uv.getX(i) * w, v + uv.getY(i) * h); c.toArray(col, i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.clearGroups();
      parts.push(g);
    },
    // everything put down since the last build, as one mesh
    build(material) {
      const mesh = new THREE.Mesh(mergeGeometries(parts), material);
      parts = [];
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    },
  };
}
const box = new THREE.BoxGeometry(1, 1, 1);
const plane = new THREE.PlaneGeometry(1, 1);
const disc = new THREE.CircleGeometry(1, 32);
// a pitched roof 1 wide, 1 high and 1 deep, standing on y = 0
const gable = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1);
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
})();
const blob = new THREE.IcosahedronGeometry(1, 1);

function tree(b, x, z, s, shade = 0) {
  const green = shade % 2 ? '#4f9e4a' : '#69b455';
  b.put(new THREE.CylinderGeometry(0.03, 0.04, 0.22, 6), '#8a5a3c', [x, 0.11 * s, z], { scale: [s, s, s] });
  b.put(blob, green, [x, 0.36 * s, z], { scale: [0.2 * s, 0.2 * s, 0.2 * s] });
  b.put(blob, green, [x + 0.08 * s, 0.52 * s, z], { scale: [0.14 * s, 0.14 * s, 0.14 * s] });
}

/* ---------- buildings ---------- */

function paintWindow(c, x, y, w, h) {
  c.fillStyle = '#fff'; c.fillRect(x - 3, y - 3, w + 6, h + 6);
  c.fillStyle = '#5d86a3'; c.fillRect(x, y, w, h);
  c.fillStyle = '#a5cbe0'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x, y + h); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x + w / 2, y); c.lineTo(x + w / 2, y + h); c.stroke();
}
// a front drawn 168 wide and as tall as the building is
function paintFront(c, H, { kind, wall, colour, i }) {
  c.fillStyle = wall; c.fillRect(0, 0, 168, H);
  if (kind === 'church') {
    c.fillStyle = '#4b3a55'; c.beginPath(); c.roundRect(64, H - 58, 40, 70, 20); c.fill();
    c.fillStyle = '#ffd24a';
    for (const x of [18, 126]) { c.beginPath(); c.roundRect(x, H - 88, 24, 48, 12); c.fill(); }
    return;
  }
  for (let y = H - 110; y > 4; y -= 46) for (const x of [18, 70, 122]) paintWindow(c, x, y, 28, 28);
  if (kind === 'house' || kind === 'flats') {
    const mews = i === 23; // the mews has a stable door
    c.fillStyle = colour; c.beginPath();
    if (mews) c.roundRect(18, H - 56, 76, 64, 20); else c.roundRect(66, H - 54, 36, 62, 8);
    c.fill();
    if (mews) paintWindow(c, 116, H - 52, 30, 30);
    else for (const x of [18, 122]) paintWindow(c, x, H - 52, 28, 30);
  } else {
    c.fillStyle = mix(wall, INK, 0.75); c.fillRect(8, H - 60, 152, 60);
    c.fillStyle = '#ffe9ae'; c.fillRect(16, H - 48, 80, 40);
    c.fillStyle = colour; c.fillRect(108, H - 48, 40, 48);
  }
}

function building(b, atlas, i, dogImg) {
  const sp = SPACES[i], k = i % 10;
  const colour = sp.kind === 'property' ? GROUPS[sp.group].colour : SLATE;
  // two rows meet at each corner of the park, so the end plots are smaller: each building
  // keeps to its own side of the corner and they stand next to each other
  const end = k === 1 ? -1 : k === 9 ? 1 : 0;
  const w = end ? 0.44 : 0.76, d = end ? 0.26 : 0.5;
  const [px, py] = tilePoint(i, end * 37, -C / 2 - (end ? 39 : 92));
  b.at(new THREE.Matrix4().makeRotationY(-Math.floor(i / 10) * Math.PI / 2).setPosition(X(px), 0, X(py)));

  if (MODELS[i]) return MODELS[i](b, atlas, colour);
  if (!sp.price) return;
  const [h, kind] = LOOKS[i] || [0.46 + ((i * 7) % 4) * 0.05, 'shop'];

  if (kind === 'dome') {
    b.put(new THREE.SphereGeometry(0.4, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#fdfdf8', [0, 0, -0.04], { scale: [1, 0.6, 0.8] });
    for (let n = 0; n < 8; n++) {
      const a = n * Math.PI / 4;
      b.put(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 6), '#ffc93c', [Math.cos(a) * 0.28, 0.27, Math.sin(a) * 0.22 - 0.04], { rot: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35] });
    }
    b.put(box, colour, [0, 0.08, 0.3], { scale: [0.3, 0.16, 0.12] });
    return;
  }

  const wall = WALLS[i % 7];
  const H = (h / w) * 168;
  const front = atlas.add(168, H, 1.5, (c) => paintFront(c, H, { kind, wall, colour, i }));
  b.put(box, mix(wall, '#000000', 0.06), [0, h / 2, 0], { scale: [w, h, d] });
  b.put(plane, '#ffffff', [0, h / 2, d / 2 + 0.004], { scale: [w, h, 1], tex: front });
  b.put(plane, '#ffffff', [0, h / 2, -d / 2 - 0.004], { scale: [w, h, 1], rot: [0, Math.PI, 0], tex: front });

  const brick = '#b5563c', lead = '#6b6f86';
  if (kind === 'house') {
    b.put(gable, brick, [0, h, 0], { scale: [w * 1.05, 0.24, d * 1.08] });
    b.put(box, brick, [w * 0.27, h + 0.18, -0.08], { scale: [0.09, 0.2, 0.09] });
  } else if (kind === 'church') {
    b.put(gable, lead, [0, h, 0], { scale: [w * 1.06, 0.2, d * 1.06] });
    b.put(box, wall, [-w * 0.3, 0.36, 0.04], { scale: [0.15, 0.72, 0.15] });
    b.put(new THREE.ConeGeometry(0.12, 0.38, 4), lead, [-w * 0.3, 0.91, 0.04], { rot: [0, Math.PI / 4, 0] });
  } else if (kind === 'theatre') b.put(gable, '#fff4dd', [0, h, 0], { scale: [w, 0.16, d] });
  else b.put(box, kind === 'flats' ? '#3c66c9' : colour, [0, h + 0.025, 0], { scale: [w * 1.04, 0.05, d * 1.06] });

  if (kind === 'shop' || kind === 'theatre') {
    const stripes = atlas.add(128, 24, 1, (c) => { for (let n = 0; n < 8; n++) { c.fillStyle = n % 2 ? '#fff' : colour; c.fillRect(n * 16, 0, 16, 24); } });
    const out = end ? 0.1 : 0.17; // the corner shops have shorter awnings
    b.put(box, '#ffffff', [0, 0.25, d / 2 + out * 0.35], { scale: [w * 0.98, 0.02, out], rot: [0.5, 0, 0], tex: stripes });
    // a round sign with the place's picture, readable from both sides
    const sign = atlas.add(128, 128, 1, (c) => {
      c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 128, 128);
      c.strokeStyle = colour; c.lineWidth = 9; c.beginPath(); c.arc(64, 64, 59, 0, 7); c.stroke();
      icon(c, ICON_AT[i], 64, 64, 76, { a: colour, b: mix(colour, '#ffffff', 0.4), c: '#ffffff', k: INK, line: INK, lw: 5, dogImg });
    });
    const r = end ? 0.14 : 0.19, y = h + 0.16;
    b.put(disc, '#ffffff', [0, y, d / 2 - 0.06], { scale: [r, r, 1], tex: sign });
    b.put(disc, '#ffffff', [0, y, d / 2 - 0.08], { scale: [r, r, 1], rot: [0, Math.PI, 0], tex: sign });
  }
}

// the middle of the plot behind a tile
const plot = (i) => { const [x, y] = tilePoint(i, 0, -C / 2 - 92); return new THREE.Vector3(X(x), 0, X(y)); };

/* ---------- the park ---------- */

export function paintDeck(c, w, h, chance) {
  c.fillStyle = chance ? '#ff9d4d' : '#3c66c9'; c.fillRect(0, 0, w, h);
  c.fillStyle = chance ? '#ffd24a' : '#7cc4ea'; c.beginPath(); c.arc(w / 2, h * 0.42, h * 0.32, 0, 7); c.fill();
  icon(c, chance ? 'question' : 'chest', w / 2, h * 0.42, h * 0.42, { a: chance ? '#ea4f47' : '#a66b4a', b: chance ? '#ea4f47' : '#ffd24a', c: '#ffffff', k: INK, line: INK, lw: 4 });
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `800 ${h * 0.14}px ${FONT}`;
  c.fillText(chance ? 'Chance' : 'Community Chest', w / 2, h * 0.87);
}

function park(b, atlas) {
  b.at(new THREE.Matrix4());
  const [bx, bz] = BANDSTAND;
  b.put(new THREE.CylinderGeometry(0.82, 0.9, 0.2, 8), '#fffaf0', [bx, 0.1, bz]);
  b.put(new THREE.CylinderGeometry(0.76, 0.76, 0.03, 8), '#ef7fb0', [bx, 0.21, bz]);
  for (let k = 0; k < 16; k++) { // a ring of party lamps, with a gap at the front for the path
    const a = Math.PI / 2 + 0.35 + (k / 15) * (Math.PI * 2 - 0.7);
    const x = bx + Math.cos(a) * 0.98, z = bz + Math.sin(a) * 0.98;
    b.put(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6), INK, [x, 0.21, z]);
    b.put(new THREE.SphereGeometry(0.045, 10, 8), ['#ffd24a', '#ef7fb0', '#7cc4ea'][k % 3], [x, 0.45, z]);
  }
  [[530, 930], [600, 1000], [520, 1090], [530, 1400], [620, 1490], [1480, 890], [1530, 970], [1440, 1030], [1520, 1480], [1440, 1420], [850, 540], [960, 520], [1080, 540], [1190, 520]]
    .forEach(([x, y], n) => tree(b, X(x), X(y), 0.9 + (n * 0.37) % 0.5, n));
  for (let k = 0; k < 9; k++) { // a humpback bridge
    const a = (k - 4) / 4, z = X(700) + a * 0.5, y = 0.05 + 0.2 * (1 - a * a);
    b.put(box, '#f6e3c5', [X(1290), y, z], { scale: [0.4, 0.05, 0.15], rot: [a * 0.7, 0, 0] });
    for (const s of [-1, 1]) b.put(box, '#e9a98b', [X(1290) + s * 0.2, y + 0.05, z], { scale: [0.05, 0.17, 0.15], rot: [a * 0.7, 0, 0] });
  }
  // the two packs of cards, lying on the grass
  for (const [x, y, rot, chance] of [[610, 570, 0.25, true], [1440, 1225, -0.25, false]]) {
    const face = atlas.add(150, 98, 2, (c, w, h) => paintDeck(c, w, h, chance));
    for (let n = 0; n < 5; n++) b.put(box, n % 2 ? '#fffaf0' : '#e6dcc6', [X(x), 0.012 + n * 0.022, X(y)], { scale: [1.02, 0.022, 0.67], rot: [0, rot + Math.sin(n * 7.3) * 0.03, 0] });
    b.put(plane, '#ffffff', [X(x), 0.114, X(y)], { scale: [1.02, 0.67, 1], rot: [-Math.PI / 2, 0, rot + Math.sin(4 * 7.3) * 0.03], tex: face });
  }
}

/* ---------- the dancing dog ---------- */

const FRAMES = 20, COLS = 5, ROWS = 4;
function dancingDog(img) {
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1 / COLS, 1 / ROWS);
  tex.needsUpdate = true;
  const size = 1.6;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size).translate(0, size * 0.46, 0),
    new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 })
  );
  mesh.castShadow = true;
  mesh.position.set(BANDSTAND[0], 0.22, BANDSTAND[1]);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  mesh.userData.update = (camera, t, ms) => {
    const f = still.matches ? 5 : Math.floor((t * 1000) / ms) % FRAMES;
    tex.offset.set((f % COLS) / COLS, 1 - (Math.floor(f / COLS) + 1) / ROWS);
    // it always turns to whoever's watching
    mesh.rotation.y = Math.atan2(camera.position.x - mesh.position.x, camera.position.z - mesh.position.z);
  };
  return mesh;
}

/* ---------- seeing through to the names ---------- */

const FADED = 0.2; // how solid a row is while it's in the way
const LINE_UP = 3.3; // how far a row stands from the middle of the board

// Whether a row's buildings lean over their own names, seen from `p`. They stand on the park
// side of their tiles, so it's the rows across the board that do it. `was` stops it flickering.
function inTheWay(side, p, was) {
  const out = [p.z, -p.x, -p.z, p.x][side], above = p.y - 0.5;
  if (above <= 0) return false; // level with the board or under it, no names to read
  return (0.6 * (LINE_UP - out)) / above > (was ? 0.29 : 0.34);
}

// One side of the town. Its meshes share a material so they fade together. Each has a twin that
// only writes depth, drawn first, so a faded building shows the board and not its own insides.
function createRow(side, paint) {
  const material = paint.clone(), meshes = [], twins = [];
  const depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  let solid = 1, hiding = false;
  return {
    material,
    add(mesh) {
      const twin = new THREE.Mesh(mesh.geometry, depth);
      twin.visible = false; twin.renderOrder = 1; mesh.renderOrder = 2;
      mesh.add(twin); meshes.push(mesh); twins.push(twin);
    },
    get hiding() { return hiding; },
    update(p, dt) {
      hiding = inTheWay(side, p, hiding);
      const to = hiding ? FADED : 1;
      if (solid === to) return;
      solid = Math.abs(to - solid) < 0.01 ? to : solid + (to - solid) * (1 - Math.exp(-dt * 9));
      const faded = solid < 1;
      if (material.transparent !== faded) { material.transparent = faded; material.needsUpdate = true; }
      material.opacity = solid;
      for (const twin of twins) twin.visible = faded;
    },
  };
}

/* ---------- public ---------- */

/** The town, its base and its dog. userData.update(camera, t) every frame; userData.hits() gives the boxes to tap. */
export async function createTown(renderer) {
  await document.fonts.load(`800 20px 'Bricolage Grotesque'`).catch(() => {});
  const img = await dogReady;
  const town = new THREE.Group();
  const atlas = createAtlas();
  const b = createBuilder(atlas), sides = [0, 1, 2, 3].map(() => createBuilder(atlas));

  const hits = [];
  for (let i = 1; i < 40; i++) {
    if (i % 10 === 0) continue;
    const own = sides[Math.floor(i / 10)], from = own.size();
    building(own, atlas, i, img);
    const room = own.size() > from ? own.bounds(from) : new THREE.Box3().setFromCenterAndSize(plot(i).setY(0.35), new THREE.Vector3(0.5, 0.7, 0.5));
    const size = room.getSize(new THREE.Vector3());
    const hit = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z));
    room.getCenter(hit.position);
    hit.updateMatrixWorld();
    hit.userData.space = i;
    hits.push(hit); // only for raycasting: never added to the scene
  }
  // a proper bed on the Go to bed corner, turned to match the writing
  b.at(new THREE.Matrix4().makeRotationY(-Math.PI * 5 / 4).setPosition(X(S - C / 2 - 26), 0.004, X(C / 2 + 26)));
  bed(b);
  park(b, atlas);
  // the ground the board stands on: turf, then earth
  b.at(new THREE.Matrix4());
  b.put(new RoundedBoxGeometry(10.44, 0.24, 10.44, 3, 0.09), '#7fb95a', [0, -0.128, 0]);
  b.put(new RoundedBoxGeometry(10.56, 0.5, 10.56, 3, 0.16), '#9a7350', [0, -0.44, 0]);

  // and a paw print for anyone who looks underneath
  const paw = atlas.add(200, 200, 1, (c) => { c.fillStyle = '#9a7350'; c.fillRect(0, 0, 200, 200); icon(c, 'paw', 100, 100, 170, { a: '#c9a27c', k: INK }); });
  b.put(plane, '#ffffff', [0, -0.695, 0], { scale: [4, 4, 1], rot: [Math.PI / 2, 0, 0], tex: paw });

  const map = new THREE.CanvasTexture(atlas.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const paint = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.82 });
  town.add(b.build(paint));
  const rows = sides.map((own, side) => {
    const row = createRow(side, paint), mesh = own.build(row.material);
    row.add(mesh); town.add(mesh);
    return row;
  });

  // the things that move
  b.at(new THREE.Matrix4());
  const movers = [];
  const mover = (x, y, z, turn, move, row) => {
    const mesh = b.build(row ? row.material : paint);
    if (row) row.add(mesh);
    mesh.position.set(x, y, z); mesh.rotation.y = turn;
    town.add(mesh);
    movers.push((camera, t) => move(mesh, t, camera));
  };
  SPACES.forEach((sp, i) => {
    const row = rows[Math.floor(i / 10)], at = plot(i), turn = -Math.floor(i / 10) * Math.PI / 2;
    if (sp.kind === 'station') { // easing in and out along its own bit of track
      train(b);
      const spin = new THREE.Vector3(0, 1, 0), [tx, tz] = trainHome;
      const home = new THREE.Vector3(tx, 0, tz).applyAxisAngle(spin, turn).add(at), along = new THREE.Vector3(0, 0, 1).applyAxisAngle(spin, turn);
      mover(home.x, 0, home.z, turn, (m, t) => m.position.copy(home).addScaledVector(along, Math.sin(t * 0.7 + i) * 0.045), row);
    } else if (sp.kind === 'chance') { // bounces, squashing as it lands, and faces whoever's watching
      question(b);
      mover(at.x, 0, at.z, 0, (m, t, camera) => {
        const up = Math.abs(Math.sin(t * 2.6 + i)), squash = Math.max(0, 1 - up * 5) * 0.16;
        m.position.y = up * 0.24;
        m.scale.set(1 + squash, 1 - squash, 1 + squash);
        if (camera) m.rotation.y = Math.atan2(camera.position.x - at.x, camera.position.z - at.z);
      }, row);
    }
  });
  boat(b);
  mover(X(745), 0.012, X(732), -0.1, (m, t) => { m.position.y = 0.012 + Math.sin(t * 1.4) * 0.008; m.rotation.z = Math.sin(t * 1.1) * 0.025; });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // a soft shadow under the board; it can't be seen from below
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.16, color: 0x1d4b66 }));
  shade.rotation.x = -Math.PI / 2; shade.position.y = -0.9; shade.receiveShadow = true;
  town.add(shade);

  const dog = img && dancingDog(img);
  if (dog) town.add(dog);
  let last = null;
  town.userData = {
    hits: () => hits.filter((h) => !rows[Math.floor(h.userData.space / 10)].hiding), // taps go through a faded row
    update(camera, t) {
      const dt = last === null ? Infinity : t - last; // start off already faded
      last = t;
      if (dog) dog.userData.update(camera, t, 50);
      for (const m of movers) m(camera, calm.matches ? 0 : t);
      for (const row of rows) row.update(camera.position, dt);
    },
  };
  return town;
}
