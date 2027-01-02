import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { cardSVG } from '/paw-de-deux/cards.js';
import { dancer } from '/paw-de-deux/dancer.js';
import { wood } from '/paw-de-deux/nutcracker.js';
import { blanket, EDGE } from '/paw-de-deux/blanket.js';

// The server holds the game; this draws what it sends and turns taps into one step at a time.
const R = window.PawDeDeuxRules, { DANCES, same } = R;
const COLOURS = { 'player-hayden': '#6d3df0', 'player-rachel': '#f0348c' };
const OUTFITS = { 'player-hayden': 'tails', 'player-rachel': 'tutu' };
const GLOW = '#ff9d00';
const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

let S = null;                       // the last thing the server sent
let dance = null, chosen = null;    // the card and the dancer picked so far
const game = () => S && S.game;
const live = () => !!game() && game().phase === 'play';
let sent = false;                   // a move is on its way, so further taps wait for the answer
const myTurn = () => live() && !sent && game().turn === game().me;
const themId = () => Object.keys(S.people).find((id) => id !== S.me);
const them = () => S.people[themId()];
const themHere = () => S.online.includes(themId());

/* ---------- scene ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
$('stage').append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, .1, 100);
scene.background = new THREE.Color('#93aaec');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .03).texture;
scene.environmentIntensity = .58;
const sun = new THREE.DirectionalLight('#fff1d6', 2.5);
sun.position.set(-5, 11, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); sun.shadow.normalBias = .02; sun.shadow.radius = 5;
scene.add(sun);
wood(scene); blanket(scene); // the blanket's top is y = 0 and each square is one unit

// The server counts squares from player 0's side. Everyone sees their own side nearest.
const flip = ([c, r]) => (game() && game().me === 1 ? [4 - c, 4 - r] : [c, r]);
const at = (sq) => { const [c, r] = flip(sq); return [c - 2, 0, 2 - r]; };
const glow = new THREE.Group(); scene.add(glow);
const discGeo = new THREE.CylinderGeometry(.37, .37, .03, 48), ringGeo = new THREE.TorusGeometry(.43, .045, 12, 64).rotateX(Math.PI / 2);
const lamps = {}, lamp = (color) => (lamps[color] ||= new THREE.MeshBasicMaterial({ color, toneMapped: false }));
// a faint ring drawn over everything, so a spot hidden behind a dog can still be seen and tapped
const ghost = new THREE.MeshBasicMaterial({ color: GLOW, toneMapped: false, transparent: true, opacity: .55, depthTest: false });
const mark = (geo, color, sq, y, mat = lamp(color)) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = mat === ghost ? 9 : 0; m.position.set(...at(sq)).y = y; glow.add(m); };

let troupes = null; // [player 0's five dogs, player 1's], the lead first
function cast() {
  if (troupes) return;
  const ids = Object.keys(S.people);
  troupes = ids.map((id, side) => Array.from({ length: 5 }, (_, i) => {
    const d = dancer({ color: COLOURS[id], outfit: OUTFITS[id], lead: !i, pose: i % 2 ? 1 : -1 });
    // each troupe faces the other, so yours have their backs to you; a slight turn keeps them from looking like a parade
    d.userData = { side, i, turn: (id === S.me ? Math.PI : 0) + [-.1, .2, .15, -.2, -.15][i] };
    scene.add(d);
    return d;
  }));
}

/* ---------- movement: draw only while something moves ---------- */
const tweens = new Set();
let party = null, looping = false; // party: dogs that keep dancing after a win
const draw = () => { if (!looping) { looping = true; requestAnimationFrame(tick); } };
function tick(now) {
  for (const t of tweens) {
    t.start ??= now;
    const k = Math.min(1, Math.max(0, (now - t.start - (t.delay || 0)) / t.ms));
    t.step(k);
    if (k === 1) { tweens.delete(t); if (t.done) t.done(); }
  }
  const hop = (d, k, high) => { const s = now / 190 + k; d.position.y = Math.abs(Math.sin(s)) * high; d.rotation.y = d.userData.turn + Math.sin(s) * .35; };
  const picked = !calm && myTurn() && chosen !== null && !tweens.size ? troupes[game().me][chosen] : null;
  if (picked) hop(picked, 0, .1);
  if (party && !calm && !tweens.size) party.forEach((d, i) => d.visible && hop(d, i * .6, .28));
  renderer.render(scene, camera);
  looping = !document.hidden && !!(tweens.size || picked || (party && !calm));
  if (looping) requestAnimationFrame(tick);
}
document.addEventListener('visibilitychange', () => document.hidden || draw());
const settle = () => { for (const t of tweens) { t.step(1); if (t.done) t.done(); } tweens.clear(); };
const glide = (k) => k * k * (3 - 2 * k);

/** Put every dog where the game says, then replay the last step if it has only just happened. */
function seatDogs(replay) {
  settle();
  const g = game(), spots = g ? g.troupes : [0, 4].map((r) => [2, 0, 1, 3, 4].map((c) => [c, r]));
  const mineFirst = g || Object.keys(S.people)[0] === S.me; // before a game, still sit on your own side
  troupes.forEach((troupe, side) => troupe.forEach((d, i) => {
    const sq = spots[side][i];
    d.visible = !!sq;
    d.scale.setScalar(i ? 1 : 1.2);
    d.rotation.set(0, d.userData.turn, 0);
    if (sq) d.position.set(...at(mineFirst ? sq : [4 - sq[0], 4 - sq[1]]));
  }));
  const l = g && g.last;
  if (!replay || calm || !l || l.type !== 'step') return;
  const d = troupes[l.by][l.piece], [x0, , z0] = at(l.from), [x1, , z1] = at(l.to);
  tweens.add({ ms: 620, step: (k) => { const e = glide(k); d.position.set(x0 + (x1 - x0) * e, Math.sin(Math.PI * k) * .9, z0 + (z1 - z0) * e); d.rotation.y = d.userData.turn + e * Math.PI * 2; } });
  if (l.caught === null) return;
  const c = troupes[1 - l.by][l.caught], away = x1 > 0 ? 1 : -1, size = c.scale.x; // a caught dog bounds off the blanket
  c.visible = true;
  tweens.add({ delay: 380, ms: 620, step: (k) => { c.position.set(x1 + away * 3.6 * k, Math.sin(Math.PI * k) * 1.5, z1); c.rotation.z = -away * k * 1.2; c.scale.setScalar(size * (1 - k * .55)); }, done: () => { c.visible = false; c.rotation.z = 0; } });
}

/* ---------- picking a card, a dancer and a square ---------- */
const targets = () => (myTurn() && dance && chosen !== null ? R.steps(game(), game().me, chosen, dance) : []);
const pickCard = (id) => { if (!myTurn()) return; dance = dance === id ? null : id; refresh(); };
function tapSquare(sq) {
  if (!myTurn()) return;
  settle(); // a quick tap needn't wait for the last step to land
  const g = game();
  if (targets().some((t) => same(t, sq))) return move({ type: 'step', dance, piece: chosen, to: sq });
  const i = g.troupes[g.me].findIndex((p) => same(p, sq));
  chosen = i < 0 || i === chosen ? null : i;
  refresh();
}
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!myTurn()) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  // dogs can stand in front of one another, so take the nearest thing under the tap that means something
  const g = game(), p = ray.ray.intersectPlane(ground, new THREE.Vector3());
  const under = ray.intersectObjects(troupes.flat().filter((d) => d.visible)).map((h) => h.object.parent.userData).map(({ side, i }) => g.troupes[side][i]);
  if (p && Math.abs(p.x) < 2.5 && Math.abs(p.z) < 2.5) under.push(flip([Math.floor(p.x + 2.5), Math.floor(2.5 - p.z)]));
  const spot = p && targets().find((t) => { const [x, , z] = at(t); return Math.hypot(p.x - x, p.z - z) < .45; }); // a ringed spot wins over a dog in front of it
  const sq = spot || under.find((u) => u && [...targets(), ...g.troupes[g.me]].some((t) => same(t, u)));
  if (sq) tapSquare(sq);
  else if (chosen !== null) { chosen = null; refresh(); }
});
for (let r = 4; r >= 0; r--) for (let c = 0; c < 5; c++) {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.sq = `${c},${r}`;
  b.addEventListener('click', () => tapSquare(flip([c, r])));
  $('squares').append(b);
}

/* ---------- cards and words ---------- */
const MARKS = new Map(); // each card's place on the page, so it can slide to its new one
function who(i) {
  const g = game(), p = g.players[i], left = g.troupes[i].filter(Boolean).length, mine = i === g.me;
  const wins = `${p.wins} ${p.wins === 1 ? 'win' : 'wins'}`;
  return `<div class="who" style="--c:${COLOURS[p.id]}"><i class="${mine || themHere() ? 'in' : ''}" title="${mine || themHere() ? 'Here now' : 'Not here'}"></i>${mine ? 'You' : p.name}<small>${left} ${left === 1 ? 'dancer' : 'dancers'}, ${wins}</small></div>`;
}
function lastMove() {
  const g = game(), l = g.last;
  if (!l) return '';
  const name = l.by === g.me ? 'You' : them();
  if (l.type === 'swap') return `${name} couldn’t step and passed on ${DANCES[l.dance].name}. `;
  return `${name} danced the ${DANCES[l.dance].name}${l.caught === null ? '' : ' and caught a dancer'}. `;
}
function refresh() {
  const g = game(), to = targets(), mine = myTurn(), stuck = mine && R.stuck(g, g.me);
  glow.clear();
  if (g && g.last && g.last.type === 'step') mark(ringGeo, '#fff6e4', g.last.from, .02);
  if (mine && chosen !== null) mark(ringGeo, COLOURS[S.me], g.troupes[g.me][chosen], .04);
  for (const t of to) mark(ringGeo, GLOW, t, .04, ghost);
  for (const t of to) g.troupes[1 - g.me].some((p) => same(p, t)) ? mark(ringGeo, GLOW, t, .04) : mark(discGeo, GLOW, t, .02);
  if (g && !tweens.size) troupes[g.me].forEach((d, i) => { if (i !== chosen && d.visible && !party) { d.position.y = 0; d.rotation.y = d.userData.turn; } });

  $('table').classList.toggle('empty', !g); $('new').hidden = !g;
  if (g) {
    const card = (id, opts) => `<div class="card" data-id="${id}">${cardSVG(id, { small: true, ...opts })}</div>`;
    const focus = document.activeElement?.dataset?.id;
    $('rival').innerHTML = who(1 - g.me) + `<div class="cards">${g.hands[1 - g.me].map((id) => card(id, { rival: true })).join('')}</div>`;
    $('next').innerHTML = card(g.next, { rival: live() && !mine }) + `<p>${!live() ? 'Left over' : mine ? 'You get this one next' : `${them()} gets this one next`}</p>`;
    $('mine').innerHTML = who(g.me) + `<div class="cards">${g.hands[g.me].map((id) => `<button type="button" class="card ${id === dance ? 'on' : ''}" data-id="${id}" aria-pressed="${id === dance}" ${mine ? '' : 'disabled'}>${cardSVG(id, { lit: id === dance })}</button>`).join('')}</div>`;
    $('rival').classList.toggle('turn', live() && !mine); $('mine').classList.toggle('turn', mine);
    if (focus) $('mine').querySelector(`[data-id="${focus}"]`)?.focus({ preventScroll: true });
  }

  const b = $('say').querySelector('button');
  b.hidden = true;
  let text = '';
  if (g && !live()) { text = g.result.winner === g.me ? 'You won!' : `${them()} won`; b.textContent = 'See the score'; b.hidden = false; b.onclick = endSheet; }
  else if (g && !mine) text = `${lastMove()}${them()}’s turn${themHere() ? '' : ', but they aren’t here. The game will keep'}`;
  else if (stuck) {
    text = dance ? 'No step to make, so pass a card on' : 'You have no step to make. Pick a card to pass on';
    if (dance) { b.textContent = `Pass ${DANCES[dance].name}`; b.hidden = false; b.onclick = () => move({ type: 'swap', dance }); }
  } else if (g) text = !dance && chosen === null ? `${lastMove()}Your turn: pick a card and a dancer` : !dance ? 'Now pick a card' : chosen === null ? `${DANCES[dance].name}: now pick a dancer` : to.length ? `${DANCES[dance].name}: step to a glowing spot` : 'No room for that step. Try another';
  const p = $('say').querySelector('p'); if (p.textContent !== text) p.textContent = text;

  for (const sq of $('squares').children) {
    const s = flip(sq.dataset.sq.split(',').map(Number)), [c, r] = sq.dataset.sq.split(',').map(Number);
    const side = g ? g.troupes.findIndex((t) => t.some((p) => same(p, s))) : -1;
    const lead = side >= 0 && same(g.troupes[side][0], s);
    sq.tabIndex = mine && (side === g.me || to.some((t) => same(t, s))) ? 0 : -1;
    sq.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}: ${side < 0 ? 'empty' : `${side === g.me ? 'your' : `${them()}’s`} ${lead ? 'lead' : 'dancer'}`}${to.some((t) => same(t, s)) ? ', you can step here' : ''}`);
  }
  draw();
}
$('mine').addEventListener('click', (e) => { const b = e.target.closest('button[data-id]'); if (b) pickCard(b.dataset.id); });

const turned = (el) => el.querySelector('svg').classList.contains('turned');
const note = () => { MARKS.clear(); document.querySelectorAll('.card[data-id]').forEach((el) => MARKS.set(el.dataset.id, { box: el.getBoundingClientRect(), turned: turned(el) })); };
function slideCards() {
  if (calm) return;
  document.querySelectorAll('.card[data-id]').forEach((el) => {
    const was = MARKS.get(el.dataset.id), a = was && was.box, b = el.getBoundingClientRect(), slow = { duration: 620, delay: 250, fill: 'backwards', easing: 'cubic-bezier(.3,.7,.2,1)' };
    if (was && was.turned !== turned(el)) el.querySelector('svg').animate([{ transform: `rotate(${was.turned ? 180 : 0}deg)` }, { transform: `rotate(${was.turned ? 360 : 180}deg)` }], slow);
    if (!a || Math.abs(a.left - b.left) + Math.abs(a.top - b.top) < 12) return;
    el.style.zIndex = 3; el.style.position = 'relative';
    el.animate([{ transformOrigin: '0 0', transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width})` }, { transformOrigin: '0 0', transform: 'none' }], slow);
  });
}

/* ---------- sheets ---------- */
let sheet = null; // which one is open
function openSheet(kind, html, actions, low) {
  sheet = kind;
  $('modal').innerHTML = `<div class="overlay ${low ? 'low' : ''}"><div class="sheet ${kind}" role="dialog" aria-modal="true" aria-label="Paw de Deux">${html}</div></div>`;
  for (const [name, fn] of Object.entries(actions)) $('modal').querySelector(`[data-do="${name}"]`)?.addEventListener('click', fn);
  $('modal').querySelector('.btn:last-of-type')?.focus({ preventScroll: true });
}
function closeSheet() { sheet = null; $('modal').innerHTML = ''; if (S && !game()) lobby(); }
addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet && sheet !== 'lobby') closeSheet(); });
const start = () => send({ type: 'start' });
const here = () => `<p class="here ${themHere() ? 'on' : ''}">${themHere() ? `${them()} is here` : `${them()} isn’t here yet`}</p>`;
const lobby = () => openSheet('lobby', `<h2>Paw de Deux</h2><p>A quick dance duel in the Nutcracker’s snowy wood. Catch ${them()}’s lead dancer, or get yours onto ${them()}’s plate.</p>
  <button type="button" class="btn" data-do="start">Start a game with ${them()}</button>${here()}`, { start }, true);
function endSheet() {
  const g = game();
  if (!g || live()) return;
  const won = g.result.winner === g.me, they = them();
  const why = g.result.how === 'catch' ? (won ? `You caught ${they}’s lead.` : `${they} caught your lead.`) : won ? `Your lead made it to ${they}’s plate.` : `${they}’s lead made it to your plate.`;
  openSheet('end', `<h2>${won ? 'You win!' : `${they} wins`}</h2><p>${why}</p>
    <div class="score">${[g.me, 1 - g.me].map((i) => `<span style="--c:${COLOURS[g.players[i].id]}"><b>${g.players[i].wins}</b>${i === g.me ? 'You' : they}</span>`).join('')}</div>
    <div class="btns"><button type="button" class="btn plain" data-do="close">See the blanket</button><button type="button" class="btn" data-do="start">Play again</button></div>`, { start, close: closeSheet }, true);
}
function help() {
  openSheet('help', `<h2>How to play</h2>
    <p><b>The aim.</b> Catch the other lead (the dog in the crown), or step your own lead onto the other player’s blue-rimmed plate.</p>
    <p><b>Your turn.</b> Pick one of your two cards and one of your dancers. The paw on the card is your dancer, and the coloured spots are where it may step. Up the card is away from you. The other player’s cards face them, so read those from their side.</p>
    <p><b>Stepping.</b> Dancers hop over anyone in between. Land on one of theirs to catch it. You can’t land on your own.</p>
    <p><b>Passing cards.</b> The card you used goes to the middle and you pick up the one waiting there. The one you used then goes to the other player after their turn, so mind what you pass on.</p>
    <p><b>Stuck?</b> If neither card gives you a step, pass one on without dancing.</p>
    <div class="btns"><button type="button" class="btn" data-do="close">Got it</button></div>`, { close: closeSheet });
}
const confirmNew = () => openSheet('new', `<h2>Start a new game?</h2><p>This one ends for both of you. Your win counts are kept.</p>
  <div class="btns"><button type="button" class="btn plain" data-do="fresh">New game</button><button type="button" class="btn" data-do="close">Keep playing</button></div>`, { close: closeSheet, fresh: () => { dance = chosen = null; send({ type: 'start', fresh: true }); closeSheet(); } });
$('help').addEventListener('click', () => S && help());
$('new').addEventListener('click', confirmNew);

/* ---------- connection ---------- */
let ws, backoff = 500, toastTimer, endTimer;
const move = (action) => { if (ws.readyState === 1) sent = true; send({ type: 'act', action }); };
const send = (m) => (ws.readyState === 1 ? ws.send(JSON.stringify(m)) : toast('Reconnecting…'));
function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2600); }
function receive(next) {
  const was = game();
  sent = false;
  S = next;
  const g = game(), changed = !was !== !g || (g && (g.seq !== was.seq || g.phase !== was.phase));
  cast();
  if (changed || !troupes.placed) {
    troupes.placed = true;
    dance = chosen = null;
    const fresh = !!(g && was && g.seq === was.seq + 1);
    party = g && !live() ? troupes[g.result.winner] : null;
    note(); seatDogs(fresh); refresh();
    if (fresh) slideCards();
    clearTimeout(endTimer);
    if (g && !live()) endTimer = setTimeout(endSheet, fresh ? 1500 : 0);
    else if (sheet === 'end' || (g && sheet === 'lobby')) closeSheet();
  } else refresh();
  if (!g && (!sheet || sheet === 'lobby')) lobby();
  document.body.dataset.ready = '1';
}
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/paw-de-deux/ws`);
  ws.onopen = () => { backoff = 500; send({ type: 'hello', id: new URLSearchParams(location.search).get('as') }); };
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === 'state') receive(m); else if (m.type === 'restarted') { dance = chosen = null; if (sheet === 'new') closeSheet(); toast(`${them()} started a new game`); } else if (m.type === 'error') { sent = false; toast(m.error); } };
  ws.onclose = () => { sent = false; toast('Reconnecting…'); setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 5000); };
}

/* ---------- camera: fit the blanket inside #frame, and let the snow run on behind everything ---------- */
let fitted = '';
function fit() {
  const f = $('frame').getBoundingClientRect(), key = [innerWidth, innerHeight, f.left, f.top, f.width, f.height].join();
  if (key === fitted || f.width < 1 || f.height < 1) return;
  fitted = key;
  renderer.setSize(innerWidth, innerHeight);
  const aim = new THREE.Vector3(0, .2, 0), dir = new THREE.Vector3(0, 1.75, 1).normalize(), edge = [];
  const side = innerWidth <= 800 ? 2.75 : EDGE; // on a phone the hem may run off the sides, so the squares stay big enough to tap
  for (const x of [-side, side]) edge.push([x, 0, EDGE + .15], [x, .9, -EDGE]);
  camera.clearViewOffset(); camera.aspect = f.width / f.height;
  for (let d = 9; d < 60; d += .25) {
    camera.position.copy(aim).addScaledVector(dir, d); camera.lookAt(aim); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    if (edge.every((p) => { const v = new THREE.Vector3(...p).project(camera); return Math.abs(v.x) < .99 && Math.abs(v.y) < .99; })) break;
  }
  camera.setViewOffset(f.width, f.height, -f.left, -f.top, innerWidth, innerHeight);
  for (const b of $('squares').children) {
    const [c, r] = b.dataset.sq.split(',').map(Number), v = new THREE.Vector3(c - 2, 0, 2 - r).project(camera);
    b.style.left = (v.x + 1) / 2 * innerWidth + 'px'; b.style.top = (1 - v.y) / 2 * innerHeight + 'px';
  }
  draw();
}
fit();
new ResizeObserver(fit).observe($('frame'));
addEventListener('resize', fit);
connect();
