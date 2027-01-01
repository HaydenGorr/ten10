'use strict';
// Mockup: one sample position, no rules yet. ?screen=bath shows the moment you take a Bath,
// ?screen=cards shows the whole deck.
const app = document.getElementById('app');
const screen = new URLSearchParams(location.search).get('screen') || 'play';
const line = [
  { paw: 'rachel' },
  {},
  { face: 'bath', open: true },
  {},
  { face: 'bath', paw: 'hayden' },
];
const hand = ['biscuit', 'sock', 'eyes', 'zoomies', 'bed', 'biscuit'];
let picked = 2;
const PAW = { hayden: '#2f55e6', rachel: '#ff4f86' };

const face = (id, cls = '') => `<div class="card ${cls}"><div class="art">${ART.card(id)}</div><div class="words"><h3>${CARDS[id].name}</h3><p>${CARDS[id].text}</p></div></div>`;
const back = (cls = '') => `<div class="card back ${cls}">${ART.back}</div>`;
const score = (n) => `<span class="score" aria-label="${n} of 10 biscuits banked">${ART.bone('#21186f')}<b>${n}</b><small>of 10</small></span>`;

const pegged = (c, i) => `<div class="peg p${i}">
  <i class="clip l"></i><i class="clip r"></i>
  ${c.face ? face(c.face) : back()}
  ${c.paw ? `<span class="paw">${ART.paw(PAW[c.paw])}</span>` : ''}
  ${c.face && !c.open ? '<em class="tag">Only you know</em>' : ''}
  ${i === 0 || i === 4 ? '<button class="take">Take</button>' : ''}</div>`;

function play() {
  const c = CARDS[hand[picked]];
  app.innerHTML = `${ART.DEFS}<main class="table">
    <div class="sky">${ART.sun()}</div>
    <header><a class="home" href="/">Games</a><h1>Not the Bath!</h1><a class="plain" href="?screen=cards">Cards</a></header>
    <section class="them"><span class="who">Rachel</span>${score(6)}<div class="backs">${Array.from({ length: 5 }, () => back()).join('')}</div></section>
    <section class="line"><svg class="rope" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 10Q500 96 1000 10" fill="none" stroke="#21186f" stroke-width="4" vector-effect="non-scaling-stroke"/></svg>${line.map(pegged).join('')}</section>
    <section class="basket"><b>19</b> in the basket<span>4 Baths out there. You know where 2 are.</span></section>
    <section class="lawn">
      <div class="me"><span class="who">Hayden</span>${score(4)}</div>
      <div class="say"><p>Your turn. Play any cards you like, then take one from either end.</p>
      <div class="picked"><strong>${c.name}</strong><span>${c.text}</span></div><button class="go">Play ${c.name}</button></div>
      <div class="hand">${hand.map((id, i) => `<button class="held${i === picked ? ' on' : ''}" data-i="${i}" style="--k:${i - (hand.length - 1) / 2}" aria-label="${CARDS[id].name}">${face(id)}</button>`).join('')}</div>
    </section></main>`;
  app.querySelectorAll('.held').forEach((b) => b.addEventListener('click', () => { picked = Number(b.dataset.i); play(); }));
}
const bath = () => {
  app.innerHTML = `${ART.DEFS}<main class="caught"><div class="tub">${ART.washed}</div>
    <div class="copy"><h1>It’s the Bath!</h1><p>You took it off the line. Hide, or get washed and lose the round and the biscuits in your hand.</p>
    <button class="go">Hide Under the Bed</button><button class="plain">Get washed</button></div></main>`;
};
const cards = () => {
  app.innerHTML = `${ART.DEFS}<main class="deck"><h1>Not the Bath!</h1><div class="grid">${Object.keys(CARDS).map((id) => `<div>${face(id)}<span>${CARDS[id].count} in the deck</span></div>`).join('')}</div></main>`;
};
({ play, bath, cards }[screen] || play)();
