'use strict';
// Mockup: one sample position, no rules yet. ?screen=bath shows the moment you take a Bath,
// ?screen=cards shows the whole deck.
const app = document.getElementById('app');
const screen = new URLSearchParams(location.search).get('screen') || 'play';
const line = ['bath', 'duck', 'sniff', null, null]; // the top of the deck, next card first
const hand = ['ball', 'ball', 'eyes', 'zoomies', 'bed', 'leave', 'biscuit'];
let picked = 3;

const face = (id, cls = '') => `<div class="card ${cls}"><div class="art">${ART.card(id)}</div><div class="words"><h3>${CARDS[id].name}</h3><p>${CARDS[id].text}</p></div></div>`;
const back = (cls = '') => `<div class="card back ${cls}">${ART.back}</div>`;
const pegged = (id, i) => `<div class="peg p${i}"><i class="clip l"></i><i class="clip r"></i>${id ? face(id) : back()}${i === 0 ? '<button class="take">Draw</button>' : ''}</div>`;

function play() {
  const c = CARDS[hand[picked]];
  app.innerHTML = `${ART.DEFS}<main class="table">
    <div class="sky">${ART.sun()}</div>
    <header><a class="home" href="/">Games</a><h1>Not the Bath!</h1><a class="plain" href="?screen=cards">Cards</a></header>
    <section class="them"><span class="who">Rachel</span><span>5 cards</span><div class="backs">${Array.from({ length: 5 }, () => back()).join('')}</div></section>
    <section class="line"><svg class="rope" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 10Q500 96 1000 10" fill="none" stroke="#21186f" stroke-width="4" vector-effect="non-scaling-stroke"/></svg>${line.map(pegged).join('')}</section>
    <section class="basket"><div class="note"><b>24</b> cards left, one is the Bath<span>You played Big Sniff. Only you can see the next three.</span></div><div class="discard">${face('sniff')}<span>Discards</span></div></section>
    <section class="lawn">
      <div class="me"><span class="who">Hayden</span><span>7 cards</span></div>
      <div class="say"><p>Your turn. Play any cards you like, then draw to end your turn.</p>
      <div class="picked"><strong>${c.name}</strong><span>${c.text}</span></div><button class="go">Play ${c.name}</button></div>
      <div class="hand">${hand.map((id, i) => `<button class="held${i === picked ? ' on' : ''}" data-i="${i}" style="--k:${i - (hand.length - 1) / 2}" aria-label="${CARDS[id].name}">${face(id)}</button>`).join('')}</div>
    </section></main>`;
  app.querySelectorAll('.held').forEach((b) => b.addEventListener('click', () => { picked = Number(b.dataset.i); play(); }));
}
const bath = () => {
  app.innerHTML = `${ART.DEFS}<main class="caught"><div class="tub">${ART.washed}</div>
    <div class="copy"><h1>It’s the Bath!</h1><p>Hide, then secretly put it back anywhere in the deck. Or get washed and lose the game.</p>
    <button class="go">Hide Under the Bed</button><button class="plain">Get washed</button></div></main>`;
};
const cards = () => {
  app.innerHTML = `${ART.DEFS}<main class="deck"><h1>Not the Bath!</h1><div class="grid">${Object.keys(CARDS).map((id) => `<div>${face(id)}<span>${CARDS[id].count} cards</span></div>`).join('')}</div><p class="combo">Any two cards with the same name steal a random card. Any three with the same name let you ask for a card by name. Answer a Tug of War with your own, and the turns you still owe pass back, plus two.</p></main>`;
};
({ play, bath, cards }[screen] || play)();
