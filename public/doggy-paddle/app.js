// Doggy Paddle's page. The server holds the game; this draws what it sends, and sends one move:
// tap matching tiles in the big pool, then a step (or the puddles) to put them on.
import { tile, float, FLOATS, DUCK, DOG } from './art.js';
import { startWater } from './water.js';

const R = window.DoggyPaddleRules;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const water = (scale) => `<canvas class="water" data-scale="${scale}"></canvas>`;
const range = (n) => [...Array(n).keys()];

let S = null; // last state from the server
let pick = null; // { from: float index or 'loose', kind }
let busy = false; // moves are being shown; the newest state is drawn when they finish

/* ---------- connection ---------- */
let ws;
let backoff = 500;
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/doggy-paddle/ws`);
  ws.onopen = () => { backoff = 500; send({ type: 'hello', id: new URLSearchParams(location.search).get('as') }); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'state') receive(m);
    else if (m.type === 'restarted') { if ($('#sheet').dataset.kind === 'new') $('#sheet').close(); toast(`${themName()} started a new game`); }
    else if (m.type === 'error') toast(m.error);
  };
  ws.onclose = () => { toast('Reconnecting…'); setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 5000); };
}
const send = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2600);
}

const themId = () => Object.keys(S.people).find((id) => id !== S.me);
const themName = () => S.people[themId()];
const themHere = () => S.online.includes(themId());
const nameOf = (g, i) => (i === g.me ? 'You' : g.players[i].name);

// each round's scoring is shown once per browser, even if you were away when it happened
const SEEN = 'doggy-paddle.seen';
const tallyKey = (g) => `${g.id}.${g.tally.round}`;
let seen = null;
try { seen = localStorage.getItem(SEEN); } catch {}
const unseen = (g) => !!g.tally && seen !== tallyKey(g);
const markSeen = (g) => { seen = tallyKey(g); try { localStorage.setItem(SEEN, seen); } catch {} };

async function receive(next) {
  const was = S && S.game;
  S = next;
  const g = S.game;
  if (!g || !was || g.seq !== was.seq || g.id !== was.id) pick = null;
  if (busy) return;
  const scored = g && unseen(g);
  // a move from the new round is not shown on top of the old round's scoring
  const moved = g && was && g.id === was.id && g.seq === was.seq + 1 && (!scored || g.last.round === g.tally.round);
  if (!moved && !scored) return render();
  busy = true;
  try {
    // when a round has just been scored, the table is first shown as it stood before scoring
    const shown = scored ? { ...g, floats: g.floats.map(() => []), loose: [], duck: false, players: g.players.map((p, i) => ({ ...p, ...g.tally.seats[i].before })) } : g;
    const from = moved ? sources(g.last) : null;
    draw(shown);
    if (moved) await showMove(g.last, from);
    if (scored) {
      markSeen(g);
      await showTally(g);
    }
  } finally {
    busy = false;
  }
  if (S.game && unseen(S.game)) return receive(S); // another round was scored meanwhile
  render();
  if (scored && S.game && S.game.phase === 'play') dealIn();
}

/* ---------- the table ---------- */
function build() {
  app.className = 'table';
  const seat = (id, scale) => `<section id="${id}" class="player ${id}">
    <div class="plate"><span class="badge"></span><h2></h2><strong><span class="score"></span><small> points</small></strong></div>
    <div class="board"><div class="pool">${water(scale)}<div class="cells"></div></div><div class="steps"></div></div>
    <div class="spill"></div></section>`;
  app.innerHTML = `<section class="lido" aria-label="The big pool">${water(1)}
      ${FLOATS.map((k, i) => `<div class="float f${i}">${float(k)}<div class="four"></div></div>`).join('')}
      <div class="swimmer">${DOG}</div><div class="loose"></div></section>
    <p class="status" aria-live="polite"></p>${seat('me', 0.6)}${seat('foe', 0.6)}`;
}
const put = (el, html) => { if (el.was !== html) { el.innerHTML = html; el.was = html; } };

function tileButton(from, kind, live) {
  const on = pick && pick.from === from && pick.kind === kind;
  return `<button class="pick${on ? ' on' : ''}" data-from="${from}" data-kind="${kind}" aria-label="${kind}, ${from === R.LOOSE ? 'open water' : `float ${from + 1}`}" aria-pressed="${!!on}"${live ? '' : ' disabled'}>${tile(kind)}</button>`;
}

function drawLido(g, live) {
  g.floats.forEach((tiles, i) => put($(`.f${i} .four`), tiles.map((k) => tileButton(i, k, live)).join('')));
  const groups = R.KINDS.map((k) => [k, R.count(g, R.LOOSE, k)]).filter(([, n]) => n);
  put($('.loose'), groups.map(([k, n]) => `<div class="raft" data-raft="${k}">${tileButton(R.LOOSE, k, live).repeat(n)}</div>`).join('') + (g.duck ? `<div class="raft waiting">${DUCK}</div>` : ''));
  $('.lido').classList.toggle('crowded', groups.length > 3 || g.loose.length > 6);
  $('.lido').classList.toggle('packed', g.loose.length > 9);
}

function drawSeat(g, i, live) {
  const p = g.players[i];
  const mine = i === g.me;
  const el = $(mine ? '#me' : '#foe');
  const taking = mine && live && pick ? R.count(g, pick.from, pick.kind) : 0;
  el.classList.toggle('turn', g.phase === 'play' && g.turn === i && !busy);
  put($('.badge', el), `${p.name[0]}${mine ? '' : `<i class="dot${themHere() ? ' on' : ''}" title="${themHere() ? 'Here now' : 'Not here'}"></i>`}`);
  $('.badge', el).dataset.who = p.id;
  put($('h2', el), mine ? 'You' : p.name);
  put($('.score', el), String(p.score));
  put($('.cells', el), range(R.SIZE).map((r) => range(R.SIZE).map((c) => `<span class="cell${p.pool[r][c] ? ' laid' : ''}" data-cell="${r}${c}">${tile(R.kindAt(r, c))}</span>`).join('')).join(''));
  put($('.steps', el), p.steps.map((s, r) => {
    const have = s ? s.count : 0;
    const lit = taking && !R.stepProblem(p, r, pick.kind);
    const slots = range(r + 1).map((n) => `<span class="slot">${n < have ? tile(s.kind) : lit && n < have + taking ? `<i class="ghost">${tile(pick.kind)}</i>` : ''}</span>`).join('');
    const label = `Step ${r + 1}: ${s ? `${have} of ${r + 1}, ${s.kind}` : 'empty'}`;
    return mine ? `<button class="step${lit ? ' lit' : ''}" data-to="${r}" aria-label="${label}">${slots}</button>` : `<div class="step" role="img" aria-label="${label}">${slots}</div>`;
  }).join(''));
  const tag = mine ? 'button' : 'div';
  put($('.spill', el), `<${tag} class="puddles${taking ? ' lit' : ''}" ${mine ? `data-to="${R.PUDDLES}"` : 'role="img"'} aria-label="Puddles: ${p.puddles.length} of ${R.PENALTY.length} filled">${R.PENALTY.map((v, n) => `<span class="puddle p${n % 3}">${p.puddles[n] === R.DUCK ? DUCK : p.puddles[n] ? tile(p.puddles[n]) : ''}<b>−${v}</b></span>`).join('')}</${tag}>`);
}

function lastMove(g) {
  const l = g.last;
  if (!l || l.by === g.me) return '';
  if (l.round !== g.round) return '';
  return `${g.players[l.by].name} took ${R.name(l.kind, l.count)}${l.duck ? ' and the duck' : ''}. `;
}
function statusText(g) {
  if (g.phase === 'over') return 'Game over.';
  if (busy) return '';
  if (g.turn !== g.me) return `${themName()}’s turn.${themHere() ? '' : ` ${themName()} isn’t here right now, but the game will keep.`}`;
  if (!pick) return `${lastMove(g) || (g.seq && g.last.round !== g.round ? `Round ${g.round}. ` : '')}Your turn, tap some matching tiles.`;
  const open = range(R.SIZE).some((r) => !R.stepProblem(g.players[g.me], r, pick.kind));
  return `${R.name(pick.kind, R.count(g, pick.from, pick.kind))}. ${open ? 'Now tap a lit-up step.' : 'No step can take them, so tap the puddles.'}`;
}

function draw(g) {
  if (!$('#me')) build();
  const live = !busy && g.phase === 'play' && g.turn === g.me;
  // redrawing replaces the buttons, so put keyboard focus back where it was
  const a = document.activeElement;
  const back = a && a.dataset && (a.dataset.from ? `[data-from="${a.dataset.from}"][data-kind="${a.dataset.kind}"]` : a.dataset.to ? `[data-to="${a.dataset.to}"]` : '');
  drawLido(g, live);
  drawSeat(g, g.me, live);
  drawSeat(g, 1 - g.me, live);
  $('.status').innerHTML = '';
  $('.status').append(statusText(g));
  if (g.phase === 'over' && !busy) $('.status').insertAdjacentHTML('beforeend', ' <button class="link" data-do="scores">See the scores</button>');
  if (back && $(back)) $(back).focus({ preventScroll: true });
}

function render() {
  const sheet = $('#sheet');
  $('#new').hidden = !S.game;
  if (!S.game) {
    if (sheet.open) sheet.close();
    return lobby();
  }
  draw(S.game);
  if (S.game.phase === 'over') { if (sheet.dataset.shown !== S.game.id) endSheet(); }
  else if (sheet.open && sheet.dataset.kind === 'end') sheet.close();
}

function lobby() {
  app.className = 'lobby';
  const shown = ['lemon', 'parasol', 'fish', 'shell', 'palm'];
  app.innerHTML = `<section class="lido big" aria-hidden="true">${water(1)}${FLOATS.map((k, i) => `<div class="float f${i}">${float(k)}<div class="four">${range(4).map((n) => tile(shown[(i + n * 2) % 5])).join('')}</div></div>`).join('')}<div class="swimmer">${DOG}</div></section>
    <p>Grab matching tiles off the floats, line them up on your steps, and lay the best pool floor. Whatever you can’t use ends up in the puddles.</p>
    <button class="btn" data-do="start">Start a game with ${themName()}</button>
    <p class="here"><i class="dot${themHere() ? ' on' : ''}"></i>${themName()} ${themHere() ? 'is here' : 'isn’t here yet'}</p>`;
}

/* ---------- showing what happened ---------- */
// one tile glides from a place on the page to an element, which stays hidden until it lands
function glide(html, from, to, { delay = 0, ms = 460 } = {}) {
  if (!to || !from || calm.matches) return Promise.resolve();
  const b = to.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'flying';
  el.innerHTML = html;
  Object.assign(el.style, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px' });
  document.body.append(el);
  to.style.visibility = 'hidden';
  const start = `translate(${from.left + from.width / 2 - b.left - b.width / 2}px, ${from.top + from.height / 2 - b.top - b.height / 2}px) scale(${from.width / b.width})`;
  const run = el.animate([{ transform: start }, { transform: 'none' }], { duration: ms, delay, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'both' });
  return run.finished.catch(() => {}).then(() => { el.remove(); to.style.visibility = ''; });
}

// where the tiles of a move are now, before the table is redrawn
function sources(l) {
  const at = (sel) => $$(sel).map((el) => ({ kind: el.dataset.kind, box: el.getBoundingClientRect() }));
  const duck = $('.waiting svg');
  return { tiles: at(l.from === R.LOOSE ? `.loose [data-kind="${l.kind}"]` : `.f${l.from} .pick`), duck: duck && duck.getBoundingClientRect() };
}

async function showMove(l, from) {
  const seat = $(l.by === S.game.me ? '#me' : '#foe');
  const taken = from.tiles.filter((t) => t.kind === l.kind);
  const rest = from.tiles.filter((t) => t.kind !== l.kind);
  const jobs = [];
  const puddles = $$('.puddle > svg', seat);
  const spare = Math.min(l.count - l.placed, puddles.length);
  const landed = l.to === R.PUDDLES ? [] : $$('.slot > svg', $$('.step', seat)[l.to]).slice(-l.placed);
  const wet = spare ? puddles.slice(-spare) : [];
  [...landed, ...wet].forEach((to, i) => taken[i] && jobs.push(glide(tile(l.kind), taken[i].box, to, { delay: i * 60 })));
  if (l.duck && from.duck) jobs.push(glide(DUCK, from.duck, $('.puddle .duck', seat), { delay: 120 }));
  // whatever was left on the float tips into the open water
  const used = {};
  for (const t of rest) {
    used[t.kind] = (used[t.kind] || 0) + 1;
    const raft = $$(`[data-raft="${t.kind}"] .pick`);
    jobs.push(glide(tile(t.kind), t.box, raft[raft.length - used[t.kind]], { delay: 160 }));
  }
  await Promise.all(jobs);
}

function pop(el, text, cls = '') {
  const b = el.getBoundingClientRect();
  const n = document.createElement('div');
  n.className = `pop ${cls}`;
  n.textContent = text;
  Object.assign(n.style, { left: b.left + b.width / 2 + 'px', top: b.top + b.height / 2 + 'px' });
  document.body.append(n);
  setTimeout(() => n.remove(), 1100);
}

// the end of a round: full steps slide a tile into the pool, top to bottom, then the puddles count
async function showTally(g) {
  const { tally } = g;
  const seats = tally.seats.map((t, i) => ({ ...t, now: t.before.score, el: $(i === g.me ? '#me' : '#foe') }));
  const count = (s, by) => { s.now += by; put($('.score', s.el), String(s.now)); };
  $('.status').textContent = `Round ${tally.round} is over. Time to fill the pools.`;
  await wait(700);
  for (const row of range(R.SIZE)) {
    const moves = seats.map((s) => [s, s.laid.find((l) => l.row === row)]).filter(([, l]) => l);
    if (!moves.length) continue;
    await Promise.all(moves.map(async ([s, l]) => {
      const slots = $$('.slot', $$('.step', s.el)[row]);
      const from = slots[0].getBoundingClientRect();
      slots.forEach((slot) => (slot.innerHTML = ''));
      $$('.steps, .cells', s.el).forEach((el) => (el.was = null));
      const cell = $(`[data-cell="${l.row}${l.col}"]`, s.el);
      cell.classList.add('laid');
      await glide(tile(l.kind), from, cell.firstChild, { ms: 420 });
      pop(cell, `+${l.points}`);
      count(s, l.points);
    }));
    await wait(430);
  }
  const wet = seats.filter((s) => s.before.puddles.length);
  for (const s of wet) {
    pop($('.puddles', s.el), `−${s.lost}`, 'bad');
    count(s, -s.lost);
    $$('.puddle > svg', s.el).forEach((t) => t.remove());
    $('.spill', s.el).was = null;
  }
  await wait(wet.length ? 1000 : 400);
}

function dealIn() {
  if (calm.matches) return;
  $$('.float .pick').forEach((el, i) => el.animate([{ transform: 'translateY(-60px) scale(1.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: i * 35, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'backwards' }));
}

/* ---------- sheets ---------- */
function openSheet(kind, html) {
  const d = $('#sheet');
  d.dataset.kind = kind;
  d.innerHTML = html;
  if (!d.open) d.showModal();
}

function endSheet() {
  const g = S.game;
  const { scores, winner, decidedBy } = g.result;
  const order = [g.me, 1 - g.me];
  const row = (label, cell, cls = '') => `<tr class="${cls}"><th scope="row">${label}</th>${order.map((i) => `<td>${cell(scores[i])}</td>`).join('')}</tr>`;
  const bonus = (n, each) => `${n * each}${n ? `<small> (${n} × ${each})</small>` : ''}`;
  $('#sheet').dataset.shown = g.id;
  openSheet('end', `<div class="party">${DOG}</div>
    <h2>${winner === null ? 'You share the win!' : winner === g.me ? 'You win!' : `${nameOf(g, winner)} wins`}</h2>
    ${decidedBy === 'rows' ? '<p>Level on points, so the most full rows wins.</p>' : ''}
    <table><thead><tr><td></td>${order.map((i) => `<th scope="col">${nameOf(g, i)}</th>`).join('')}</tr></thead><tbody>
      ${row('During the game', (s) => s.points)}
      ${row('Full rows', (s) => bonus(s.rows, R.BONUS.row))}
      ${row('Full columns', (s) => bonus(s.columns, R.BONUS.column))}
      ${row('All five of a kind', (s) => bonus(s.kinds, R.BONUS.kind))}
      ${row('Total', (s) => s.total, 'sum')}</tbody></table>
    <div class="btns"><button class="btn plain" data-do="close">See the pools</button><button class="btn" data-do="start">Play again</button></div>`);
}

function helpSheet() {
  openSheet('help', `<h2>How to play</h2>
    <p><b>Your turn.</b> Take every matching tile from one float, and the rest of that float tips into the open water. Or take every matching tile from the open water. The first to do that each round also gets the rubber duck, which takes up a puddle but lets them start the next round.</p>
    <p><b>Your steps.</b> Put the tiles on one of your five steps. A step holds one kind, and never a kind that row of your pool already has. Spares land in the puddles, and you can put a whole take there if you like.</p>
    <p><b>Scoring.</b> When all the tiles are gone, each full step slides one tile into your pool. It scores the length of the line it joins across, plus the line it joins down, or 1 if it touches nothing. Then each filled puddle loses the points shown on it, though you never go below zero. Unfinished steps wait for the next round.</p>
    <p><b>The end.</b> The game stops after the round when someone finishes a row across. Each full row earns ${R.BONUS.row} more, each full column ${R.BONUS.column}, and all five of one kind ${R.BONUS.kind}. If it’s level, most full rows wins.</p>
    <div class="btns"><button class="btn" data-do="close">Got it</button></div>`);
}
const newSheet = () => openSheet('new', `<h2>Start a new game?</h2><p>This one ends for both of you, and the points so far are lost.</p>
  <div class="btns"><button class="btn plain" data-do="close">Keep playing</button><button class="btn" data-do="fresh">New game</button></div>`);

/* ---------- taps ---------- */
function choose(from, kind) {
  pick = pick && pick.from === from && pick.kind === kind ? null : { from, kind };
  render();
}
function place(to) {
  const g = S.game;
  if (busy || !g || g.phase !== 'play') return;
  if (g.turn !== g.me) return toast(`It’s ${themName()}’s turn.`);
  if (!pick) return toast('Tap some tiles in the big pool first.');
  const action = { type: 'take', ...pick, to };
  const wrong = R.problem(g, g.players[g.me], action);
  if (wrong) return toast(wrong);
  send({ type: 'act', action });
}
const DO = {
  start: () => { $('#sheet').close(); send({ type: 'start' }); },
  fresh: () => { $('#sheet').close(); send({ type: 'start', fresh: true }); },
  close: () => $('#sheet').close(),
  scores: endSheet,
  'ask-new': newSheet,
};
document.addEventListener('click', (e) => {
  if (e.target === $('#sheet')) return $('#sheet').close(); // the backdrop
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.do) DO[b.dataset.do]();
  else if (b.dataset.from) choose(b.dataset.from === R.LOOSE ? R.LOOSE : Number(b.dataset.from), b.dataset.kind);
  else if (b.dataset.to) place(b.dataset.to === R.PUDDLES ? R.PUDDLES : Number(b.dataset.to));
});
$('#help').addEventListener('click', helpSheet);

startWater();
connect();
