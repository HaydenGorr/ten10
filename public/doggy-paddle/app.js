// Mockup: one sample moment in round 3. Tapping tiles lights up the legal steps; nothing is played yet.
import { COLOURS, PLURAL, tile, float, DUCK, DOG } from './art.js';
import { startWater } from './water.js';

const PENALTY = [1, 1, 2, 2, 2, 3, 3];
// each row holds all five tiles once, and so does each column
const colourAt = (r, c) => COLOURS[(((c - 2 * r) % 5) + 5) % 5];
const P = 'parasol', L = 'lemon', F = 'fish', M = 'palm', S = 'shell';
const state = {
  floats: [
    { kind: 'doughnut', tiles: [P, P, L, M] },
    { kind: 'candy', tiles: [F, S, S, L] },
    { kind: 'buoy', tiles: [M, M, M, P] },
    { kind: 'melon', tiles: [] },
    { kind: 'sunny', tiles: [] },
  ],
  loose: [L, F, L],
  me: { name: 'You', score: 12, floor: [[0, 1], [0, 2], [1, 0], [1, 1], [2, 1], [3, 1]], steps: [null, [P, 1], [L, 2], [M, 1], null], puddles: [] },
  foe: { name: 'Rachel', score: 6, floor: [[0, 4], [0, 3], [1, 3], [2, 3], [3, 3]], steps: [null, [F, 2], [M, 2], [L, 3], [S, 5]], puddles: ['duck'] },
};
let pick = null; // { from: float index or 'loose', colour }
const q = new URLSearchParams(location.search).get('pick');
if (q) { const [from, colour] = q.split('.'); pick = { from: from === 'loose' ? from : Number(from), colour }; }

const $ = (id) => document.getElementById(id);
const same = (from, colour) => pick && pick.from === from && pick.colour === colour;
const count = () => (pick.from === 'loose' ? state.loose : state.floats[pick.from].tiles).filter((t) => t === pick.colour).length;
const room = (p, r) => { // free spaces this step has for the picked colour
  if (!pick) return 0;
  const s = p.steps[r];
  if (s ? s[0] !== pick.colour : p.floor.some(([a, c]) => a === r && colourAt(a, c) === pick.colour)) return 0;
  return r + 1 - (s ? s[1] : 0);
};
const button = (from, t) => `<button class="pick ${same(from, t) ? 'on' : ''}" data-from="${from}" data-colour="${t}" aria-label="${t}">${tile(t)}</button>`;

function lido() {
  $('lido').innerHTML = `<canvas class="water"></canvas>
    ${state.floats.map((f, i) => `<div class="float f${i} ${f.tiles.length ? '' : 'empty'}">${float(f.kind)}<div class="four">${f.tiles.map((t) => button(i, t)).join('')}</div></div>`).join('')}
    <div class="loose">${state.loose.map((t) => button('loose', t)).join('')}</div>
    <div class="swimmer">${DOG}</div>`;
}
function player(id) {
  const p = state[id], mine = id === 'me', n = pick ? count() : 0;
  const cells = [0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4].map((c) => `<span class="cell ${p.floor.some(([a, b]) => a === r && b === c) ? 'laid' : ''}">${tile(colourAt(r, c))}</span>`).join('')).join('');
  const steps = p.steps.map((s, r) => {
    const free = mine ? room(p, r) : 0, have = s ? s[1] : 0;
    const slots = Array.from({ length: r + 1 }, (_, i) => `<span class="slot">${i < have ? tile(s[0]) : free && i < have + n ? `<i class="ghost">${tile(pick.colour)}</i>` : ''}</span>`).join('');
    return `<${mine ? 'button' : 'div'} class="step ${free ? 'lit' : ''} ${have === r + 1 ? 'full' : ''}" ${mine ? `aria-label="Step ${r + 1}, ${have} of ${r + 1} filled"` : ''}>${slots}</${mine ? 'button' : 'div'}>`;
  }).join('');
  const puddles = PENALTY.map((v, i) => `<span class="puddle p${i % 3}">${p.puddles[i] === 'duck' ? DUCK : p.puddles[i] ? tile(p.puddles[i]) : ''}<b>−${v}</b></span>`).join('');
  $(id).innerHTML = `<div class="plate"><span class="badge">${mine ? 'H' : 'R'}</span><h2>${p.name}</h2><strong>${p.score}<small> points</small></strong></div>
    <div class="board"><div class="pool"><canvas class="water" data-scale=".6"></canvas><div class="cells">${cells}</div></div><div class="steps">${steps}</div></div>
    <div class="puddles" aria-label="Puddles">${puddles}</div>`;
}
function draw() {
  player('me'); player('foe'); lido();
  const n = pick && count();
  $('status').textContent = pick ? `${n} ${n > 1 ? PLURAL[pick.colour] : pick.colour}. Now pick a lit-up step.` : 'Your turn. Tap some matching tiles in the pool.';
}
$('lido').addEventListener('click', (e) => {
  const b = e.target.closest('.pick');
  const next = b && { from: b.dataset.from === 'loose' ? 'loose' : Number(b.dataset.from), colour: b.dataset.colour };
  pick = next && !same(next.from, next.colour) ? next : null;
  draw();
});
$('rules').innerHTML = `<form method="dialog"><h2>How to play</h2>
  <p>On your turn, take every matching tile from one float. Whatever is left behind tips into the open water. Or take every matching tile from the open water instead. The first to do that each round gets the rubber duck, which costs a point but lets them start the next round.</p>
  <p>Put your tiles on one of your five steps. A step holds one kind of tile, and never a kind that row of your pool already has. Any that don't fit land in the puddles and lose you points.</p>
  <p>When all the tiles are gone, each full step slides one tile into your pool and empties. It scores the length of the line it joins across, plus the line it joins down, or 1 if it touches nothing. Unfinished steps wait for the next round.</p>
  <p>The round someone finishes a row across is the last. Then each full row earns 2, each full column 7, and all five of one kind 10.</p>
  <button>Got it</button></form>`;
$('help').addEventListener('click', () => $('rules').showModal());
draw();
startWater();
