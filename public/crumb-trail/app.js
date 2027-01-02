import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { biscuit, cellPos, createDog, crumbs, setTable, STEP, THICK } from '/crumb-trail/bakery.js';

// The server holds the game. This draws it, and builds your trail here one tap at a time:
// nothing is sent until the last biscuit is down, so a trail can be put back until then.
const R = window.CrumbTrailRules;
const ICON = {
  H: '<svg viewBox="0 0 24 24"><path d="M7 10C6 4 0 6 2.500 12 0 18 6 20 7 14h10c1 6 7 4 4.500-2C24 6 18 4 17 10z"/></svg>',
  R: '<svg viewBox="0 0 24 24"><path d="M12 21C-3 11 5 0 12 7c7-7 15 4 0 14z"/></svg>',
  N: '',
};
const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let S = null;        // the last thing the server sent
let draft = null;    // your trail so far, or the other player's while it replays
let sent = false;    // a trail is on its way, so taps wait for the answer
let replay = null;   // timer while the other player's trail plays back
const EMPTY = { ...R.setup(), phase: 'none', turn: 0 };
const game = () => (S && S.game) || null;
const board = () => draft || game() || EMPTY; // what is on the tray right now
const live = () => !!game() && game().phase === 'play';
const me = () => (S && Object.keys(S.people)[1] === S.me ? 1 : 0);
const myTurn = () => live() && !sent && !replay && game().turn === me();
const themId = () => Object.keys(S.people)[1 - me()];
const them = () => S.people[themId()];
const themHere = () => S.online.includes(themId());
const seat = (c) => (me() ? 15 - c : c); // everyone sits on their own side, so player 1 sees the tray turned round
const options = () => (myTurn() ? R.choices(board()) : []);

/* ---------- scene ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
$('stage').append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#ffd84f');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .55;
const sun = new THREE.DirectionalLight('#fff0cf', 2.6);
sun.position.set(-11, 18, -6.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 40 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 4;
scene.add(sun);
setTable(scene);
const dog = createDog(); dog.position.set(-2.55, 1.96, -5.15); dog.rotation.order = 'YXZ'; scene.add(dog);

const pieces = new Map();
for (const id of [...EMPTY.stacks.flat(), ...EMPTY.left.flat()]) { const b = biscuit(id); pieces.set(id, b); scene.add(b); }
const ringAt = (inner, outer, color, y) => Array.from({ length: 16 }, (_, c) => {
  const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 56), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
  const [x, z] = cellPos(c); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.visible = false; scene.add(m); return m;
});
const glows = ringAt(.57, .74, '#ff9d00', .12), focusRings = ringAt(.66, .76, '#1c2f78', .13); // by place on the table
const trailOfCrumbs = crumbs(); scene.add(trailOfCrumbs);

const camera = new THREE.PerspectiveCamera(28, 1, .1, 120);
const orbit = new OrbitControls(camera, renderer.domElement);
Object.assign(orbit, { enablePan: false, enableDamping: !calm, minDistance: 9, maxDistance: 46, maxPolarAngle: 1.4 });
let above = false, dirty = true;
// Pull back until everything that matters fits between the panels.
function fit() {
  const w = innerWidth, h = innerHeight, slim = w < 700;
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  const pitch = above ? 1.565 : slim ? 1.02 : .88, dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
  const pad = slim ? { t: 140, b: 210, x: 10 } : { t: 76, b: 30, x: 250 };
  const pts = [[-3.6, .4, 3.6], [3.6, .4, 3.6], [-3.6, .4, -3.6], [3.6, .4, -3.6], [-3, .3, 5], [3, .3, 5], [-3.5, above ? 1 : 2.9, -5.6], [3, .3, -5.6]].map((p) => new THREE.Vector3(...p));
  orbit.target.set(0, 0, 0);
  const box = () => { camera.updateMatrixWorld(); const q = pts.map((p) => p.clone().project(camera)); return [Math.min(...q.map((p) => p.x)), Math.max(...q.map((p) => p.x)), Math.min(...q.map((p) => p.y)), Math.max(...q.map((p) => p.y))]; };
  camera.clearViewOffset();
  for (let d = 12; d < 46; d += .25) {
    camera.position.copy(dir).multiplyScalar(d); camera.lookAt(orbit.target);
    const [l, r, b, t] = box();
    if ((r - l) / 2 * w <= w - pad.x * 2 && (t - b) / 2 * h <= h - pad.t - pad.b) {
      const mid = h / 2 - (t + b) / 2 * h / 2, want = pad.t + (h - pad.t - pad.b) / 2;
      camera.setViewOffset(w, h, 0, mid - want, w, h); break;
    }
  }
  orbit.update(); dirty = true;
}
addEventListener('resize', fit); fit();
orbit.addEventListener('change', () => (dirty = true));

/* ---------- where each biscuit should be ---------- */
const goals = new Map();
function place(jump) {
  const g = board();
  const set = (id, x, y, z, tilt = 0) => {
    const b = pieces.get(id), was = goals.get(id);
    if (was && was.x === x && was.y === y && was.z === z) return;
    goals.set(id, { x, y, z, tilt, from: b.position.clone(), tiltFrom: b.rotation.z, t: jump || calm ? 1 : 0 });
  };
  g.stacks.forEach((s, c) => { const [x, z] = cellPos(seat(c)); s.forEach((id, i) => set(id, x, .1 + i * THICK, z)); });
  // the unplayed rows overlap, each propped on the one before it: yours in front, theirs behind
  for (const [who, z, x0] of [[me(), 4.65, -1.9], [1 - me(), -4.75, -.55]]) g.left[who].forEach((id, i) => set(id, x0 + i * .52, i ? .41 : .02, z, i ? -.72 : 0));
  if (g.lifted) {
    const at = g.lifted.path[g.lifted.path.length - 1], [x, z] = cellPos(seat(at)), base = .75 + g.stacks[at].length * THICK;
    g.lifted.ids.forEach((id, i) => set(id, x, base + i * (THICK + .05), z));
  }
  dirty = true;
}

/* ---------- words and panels ---------- */
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
function plate(el, side) {
  const g = board(), p = game()?.players[side], mine = side === me(), on = live() && game().turn === side;
  el.className = `plate ${R.SIDES[side]}${mine ? '' : ' rival'}${on ? ' on' : ''}`;
  el.innerHTML = `<span class="dot ${R.SIDES[side]}">${ICON[R.SIDES[side]]}${mine ? '' : `<i class="${themHere() ? 'in' : ''}" title="${themHere() ? 'Here now' : 'Not here'}"></i>`}</span><span><b>${mine ? 'You' : them()}</b>${g.left[side].length} left, ${count(p ? p.wins : 0, 'win')}</span>`;
}
function words() {
  const g = game();
  if (!g) return '';
  if (replay) return `${them()} is laying a trail`;
  if (!live()) return g.result.winner === null ? 'It’s a draw' : g.result.winner === me() ? 'You won!' : `${them()} won`;
  if (sent) return 'Trail laid';
  if (g.turn !== me()) return `${them()}’s turn${themHere() ? '' : ', but they aren’t here. The game will keep'}`;
  if (draft) return draft.lifted.ids.length === 1 ? 'Lay the last one on a glowing space' : `Lay ${draft.lifted.ids.length} biscuits, one at a time`;
  return g.last ? 'Your turn. Tap a stack to lift it' : 'You go first. Tap a stack to add your biscuit and lift it';
}
function refresh(jump) {
  place(jump);
  const g = game(), b = board(), open = options();
  plate($('mine'), me()); plate($('rival'), 1 - me());
  glows.forEach((m, c) => (m.visible = !!b.lifted && open.includes(seat(c))));
  trailOfCrumbs.userData.lay(g && g.last && !draft ? g.last.path.map(seat) : []); // where the last trail went
  const text = words(); if ($('status').textContent !== text) $('status').textContent = text;
  $('queue').innerHTML = b.lifted ? b.lifted.ids.map((id) => `<span class="dot ${R.owner(id)}">${ICON[R.owner(id)]}</span>`).join('') : '';
  const over = g && !live() && !replay;
  $('act').hidden = !over && !(draft && myTurn());
  $('act').textContent = over ? 'See the score' : 'Put back';
  $('new').hidden = !g; $('say').hidden = !g;
  [...$('cells').children].forEach((el, i) => {
    const s = b.stacks[seat(i)], can = open.includes(seat(i)), name = (id) => (R.owner(id) === 'N' ? 'plain' : R.owner(id) === R.SIDES[me()] ? 'yours' : `${them()}’s`);
    el.setAttribute('aria-disabled', !can);
    el.setAttribute('aria-label', `Row ${(i >> 2) + 1}, column ${i % 4 + 1}: ${s.length ? `${count(s.length, 'biscuit')}, from the top ${[...s].reverse().map(name).join(', ')}` : 'empty'}${can ? (b.lifted ? '. Lay one here' : '. Lift this stack') : ''}`);
  });
  dirty = true;
}

/* ---------- taking a turn ---------- */
let path = [];
function choose(c) {
  if (!options().includes(c)) return;
  path = draft ? [...path, c] : [c];
  draft = R.tap(board(), c);
  if (!draft.lifted) {
    if (ws.readyState !== 1) { draft = null; toast('Reconnecting…'); }
    else { sent = true; send({ type: 'act', action: { type: 'trail', path } }); }
  }
  refresh();
}
$('act').onclick = () => { if (!live()) return endSheet(); draft = null; refresh(); };
$('view').onclick = () => { above = !above; $('view').textContent = above ? 'Side view' : 'Top view'; fit(); };
for (let i = 0; i < 16; i++) { // the same tray as buttons, for keyboards and screen readers
  const b = document.createElement('button');
  b.type = 'button';
  b.onclick = () => choose(seat(i));
  b.onfocus = () => { focusRings[i].visible = b.matches(':focus-visible'); dirty = true; };
  b.onblur = () => { focusRings[i].visible = false; dirty = true; };
  b.onkeydown = (e) => { const to = { ArrowLeft: i % 4 ? i - 1 : i, ArrowRight: i % 4 < 3 ? i + 1 : i, ArrowUp: i - 4, ArrowDown: i + 4 }[e.key]; if (to !== undefined) { e.preventDefault(); $('cells').children[to]?.focus(); } };
  $('cells').append(b);
}

/* ---------- tapping: a drag turns the table instead ---------- */
const ray = new THREE.Raycaster(), table = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.1);
function cellAt(e) {
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  // a biscuit still in the air may be over someone else's space, so only settled ones count
  const ok = options(), stacks = board().stacks, hit = ray.intersectObjects(ok.flatMap((c) => stacks[c].filter((id) => goals.get(id).t === 1).map((id) => pieces.get(id))))[0];
  if (hit) { let o = hit.object; while (!o.userData.id) o = o.parent; return stacks.findIndex((s) => s.includes(o.userData.id)); }
  const p = ray.ray.intersectPlane(table, new THREE.Vector3()); if (!p) return null;
  const x = Math.round(p.x / STEP + 1.5), y = Math.round(p.z / STEP + 1.5);
  return x >= 0 && x < 4 && y >= 0 && y < 4 ? seat(y * 4 + x) : null;
}
let down = null;
const el = renderer.domElement;
el.addEventListener('pointerdown', (e) => (down = e.isPrimary ? [e.clientX, e.clientY] : null));
el.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 8) choose(cellAt(e)); down = null; });
el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) el.style.cursor = options().includes(cellAt(e)) ? 'pointer' : 'grab'; });

/* ---------- motion: draw only when something moved, or the dog takes its next step ---------- */
let last = performance.now(), pose = -1;
const ease = (t) => 1 - (1 - t) ** 3;
renderer.setAnimationLoop((now) => {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  orbit.update();
  const won = (!draft && game()?.result?.line) || [];
  for (const [id, g] of goals) {
    if (g.t === 1 && g.done) continue;
    const b = pieces.get(id); g.t = Math.min(1, g.t + dt / .38); g.done = g.t === 1; dirty = true;
    const k = ease(g.t);
    b.position.set(THREE.MathUtils.lerp(g.from.x, g.x, k), THREE.MathUtils.lerp(g.from.y, g.y, k) + Math.sin(k * Math.PI) * Math.min(.9, Math.hypot(g.x - g.from.x, g.z - g.from.z) * .35), THREE.MathUtils.lerp(g.from.z, g.z, k));
    b.rotation.z = THREE.MathUtils.lerp(g.tiltFrom, g.tilt, k);
  }
  if (!calm) won.forEach((c, i) => { // the winning four hop
    const s = game().stacks[c], id = s[s.length - 1], g = goals.get(id);
    if (g.done) { pieces.get(id).position.y = g.y + Math.max(0, Math.sin(now / 170 - i * .8)) * .4; dirty = true; }
  });
  const step = calm ? 0 : Math.floor(now / (won.length ? 55 : 95)) % 20;
  if (step !== pose) { pose = step; dog.userData.frame(step); dirty = true; }
  if (!dirty) return;
  dirty = false;
  dog.rotation.y = above ? 0 : Math.atan2(camera.position.x - dog.position.x, camera.position.z - dog.position.z);
  dog.rotation.x = above ? -1.4 : 0; // lies back on the lid so the top view still sees it dance
  renderer.render(scene, camera);
});

/* ---------- sheets ---------- */
let sheet = null;
function openSheet(kind, html, actions, low) {
  sheet = kind;
  $('modal').innerHTML = `<div class="overlay ${low ? 'low' : ''}"><div class="sheet" role="dialog" aria-modal="true" aria-label="Crumb Trail">${html}</div></div>`;
  for (const [name, fn] of Object.entries(actions)) $('modal').querySelector(`[data-do="${name}"]`)?.addEventListener('click', fn);
  $('modal').querySelector('.btn.strong')?.focus({ preventScroll: true });
}
function closeSheet() { sheet = null; $('modal').innerHTML = ''; if (S && !game()) lobby(); }
addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet && sheet !== 'lobby') closeSheet(); });
const start = () => send({ type: 'start' });
const lobby = () => openSheet('lobby', `<h2>Crumb Trail</h2><p>Top a stack of biscuits with one of yours, then lay them out one by one. Four of yours in a row wins.</p>
  <button type="button" class="btn strong" data-do="start">Start a game with ${them()}</button><p class="here">${themHere() ? `${them()} is here` : `${them()} isn’t here yet`}</p>`, { start }, true);
function endSheet() {
  const g = game();
  if (!g || live()) return;
  const w = g.result.winner, mine = w === me();
  openSheet('end', `<h2>${w === null ? 'A draw!' : mine ? 'You win!' : `${them()} wins`}</h2><p>${w === null ? 'Every biscuit is down and nobody has four in a row.' : mine ? 'Four of your biscuits in a row.' : `${them()} got four in a row.`}</p>
    <div class="score">${[me(), 1 - me()].map((i) => `<span><span class="dot ${R.SIDES[i]}">${ICON[R.SIDES[i]]}</span><b>${g.players[i].wins}</b>${i === me() ? 'You' : them()}</span>`).join('')}</div>
    <div class="btns"><button type="button" class="btn" data-do="close">See the tray</button><button type="button" class="btn strong" data-do="start">Play again</button></div>`, { start, close: closeSheet }, true);
}
$('help').onclick = () => S && openSheet('help', `<h2>How to play</h2>
  <p><b>The aim.</b> Get four of your biscuits in a row, across, down or diagonally. Only the top of each stack counts.</p>
  <p><b>Your turn.</b> Tap any stack. One of your biscuits goes on top and you lift the whole lot. Even a single biscuit is a stack, but you can’t start on an empty space.</p>
  <p><b>Lay the trail.</b> Put the biscuits down one at a time, each on a space next to the last, starting beside where you lifted. The bottom biscuit goes first and yours goes last.</p>
  <p><b>Which way.</b> Never diagonally and never straight back, though you can loop round to a space again.</p>
  <p><b>The end.</b> If your trail finishes the other player’s row, they win. If it finishes both rows, you do. When all sixteen biscuits are down with no row, it’s a draw.</p>
  <div class="btns"><button type="button" class="btn strong" data-do="close">Got it</button></div>`, { close: closeSheet });
$('new').onclick = () => openSheet('new', `<h2>Start a new game?</h2><p>This one ends for both of you. Your win counts are kept.</p>
  <div class="btns"><button type="button" class="btn" data-do="fresh">New game</button><button type="button" class="btn strong" data-do="close">Keep playing</button></div>`, { close: closeSheet, fresh: () => { send({ type: 'start', fresh: true }); closeSheet(); } });

/* ---------- connection ---------- */
let ws, backoff = 500, toastTimer, endTimer, dropped = false;
const send = (m) => (ws.readyState === 1 ? ws.send(JSON.stringify(m)) : toast('Reconnecting…'));
function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2600); }

// Play the other player's trail back a biscuit at a time, then settle on the real game.
function playBack(from, steps) {
  draft = R.tap({ ...from, lifted: null }, steps[0]);
  if (!draft || calm) return settle();
  let i = 1;
  const next = () => {
    draft = R.tap(draft, steps[i++]);
    if (!draft || !draft.lifted) return settle();
    refresh(); replay = setTimeout(next, 520);
  };
  replay = setTimeout(next, 800);
  refresh();
}
function settle() {
  clearTimeout(replay); replay = null; draft = null;
  refresh();
  clearTimeout(endTimer);
  if (game() && !live()) endTimer = setTimeout(endSheet, 1800);
}
function receive(next) {
  const was = game(), first = !S;
  S = next;
  const g = game(), same = !!was === !!g && (!g || (g.id === was.id && g.seq === was.seq));
  if (first || !same || dropped) {
    dropped = false; sent = false;
    clearTimeout(replay); replay = null; draft = null; clearTimeout(endTimer);
    if (sheet === 'end' || (g && sheet === 'lobby')) closeSheet();
    if (g && was && g.id === was.id && g.seq === was.seq + 1 && g.last.by !== me()) playBack(was, g.last.path);
    else if (first) { refresh(true); if (g && !live()) endSheet(); }
    else settle();
  } else refresh();
  if (!g && (!sheet || sheet === 'lobby')) lobby();
  document.body.dataset.ready = '1';
}
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/crumb-trail/ws`);
  ws.onopen = () => { backoff = 500; send({ type: 'hello', id: new URLSearchParams(location.search).get('as') }); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'state') receive(m);
    else if (m.type === 'restarted') { if (sheet === 'new') closeSheet(); toast(`${them()} started a new game`); }
    else if (m.type === 'error') { if (sent) { sent = false; draft = null; refresh(); } toast(m.error); }
  };
  ws.onclose = () => { dropped = true; toast('Reconnecting…'); setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 5000); };
}
place(true);
connect();
