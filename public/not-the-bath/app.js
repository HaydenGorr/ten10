'use strict';
// The server holds the game and only ever sends what you may see. This draws it and sends moves.
const $ = (id) => document.getElementById(id);
const ORDER = Object.keys(CARDS);
const ALONE = ['tug', 'stay', 'eyes', 'zoomies', 'sniff']; // the same list as the engine: cards that act by themselves

let S = null;          // the last thing the server sent
let picked = null;     // the kind of card you have raised in your hand
let sheet = null;      // which sheet is open
let deadline = 0;      // when the current Leave It! window closes, by this device's clock
let hideAt = null;     // where the Bath is going, while you choose
let sure = false;      // "Get washed" asks twice

const game = () => (S && S.game) || null;
const live = () => !!game() && game().phase === 'play';
const themId = () => Object.keys(S.people).find((id) => id !== S.me);
const them = () => S.people[themId()];
const themHere = () => S.online.includes(themId());
const mine = (i) => i === game().me;
const have = (id) => game().hand.filter((c) => c === id).length;
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const myMove = () => live() && !game().pending && mine(game().turn);
const giving = () => live() && game().pending?.kind === 'give' && mine(game().pending.by);

const face = (id) => `<div class="card"><div class="art">${ART.card(id)}</div><div class="words"><h3>${CARDS[id].name}</h3><p>${CARDS[id].text}</p></div></div>`;
const back = () => `<div class="card back">${ART.back}</div>`;
// only touch what changed, so the washing keeps swinging
const shown = {};
const put = (id, html) => { if (shown[id] !== html) { shown[id] = html; $(id).innerHTML = html; } };

/* ---------- the story so far ---------- */
function tell(e) {
  const you = mine(e.by), who = you ? 'You' : them(), other = you ? them() : 'you', c = e.card && CARDS[e.card].name;
  switch (e.what) {
    case 'played': return e.size === 1 ? `${who} played ${c}.` : e.size === 2 ? `${who} played a ${c} pair to steal a card.` : `${who} played three of a kind, ${c}, to ask for ${CARDS[e.want].name}.`;
    case 'leave': return `${who} said Leave It!`;
    case 'stopped': return `${you ? 'Your' : `${them()}’s`} ${c} was stopped.`;
    case 'nothing': return 'There were no cards left to take.';
    case 'stole': return `${who} stole ${c} from ${other}.`;
    case 'asked': return `${who} took ${c} from ${other}.`;
    case 'missed': return you ? `${them()} doesn’t have ${c}.` : `You don’t have ${c}, so ${them()} gets nothing.`;
    case 'gave': return `${who} gave ${other} ${c}.`;
    case 'shuffled': return 'The deck was shuffled.';
    case 'sniffed': return you ? 'Only you can see the next three.' : `${them()} has seen the next three cards.`;
    case 'stayed': return `${who} skipped a draw.`;
    case 'tugged': return `${you ? `${them()} has` : 'You have'} ${e.turns} turns to take.`;
    case 'drew': return you ? `You drew ${c}.` : `${them()} drew a card.`;
    case 'bath': return `${who} drew the Bath!`;
    case 'hid': return you ? 'You hid Under the Bed and put the Bath back.' : `${them()} hid Under the Bed and put the Bath back somewhere.`;
    case 'washed': return `${who} got washed.`;
    default: return '';
  }
}
function status() {
  const g = game(), p = g.pending, away = themHere() ? '' : ` ${them()} isn’t here, but the game will keep.`;
  if (!live()) return mine(g.result.winner) ? 'You stayed dry. You win!' : `You got washed. ${them()} wins.`;
  if (p?.kind === 'play') return mine(p.asks) ? 'Will you let that happen?' : `Seeing if ${them()} says Leave It!`;
  if (p?.kind === 'give') return mine(p.by) ? `${them()} made Puppy Eyes at you. Pick a card to give.` : `${them()} is picking a card to give you.${away}`;
  if (p?.kind === 'bath') return mine(p.by) ? 'Hide the Bath!' : `${them()} drew the Bath and is hiding it again.${away}`;
  if (!mine(g.turn)) return `${them()}’s turn${g.turns > 1 ? `, with ${g.turns} to take` : ''}.${away}`;
  return g.turns > 1 ? `You have ${g.turns} turns to take. Play cards if you like, then draw.` : 'Your turn. Play any cards you like, then draw.';
}

/* ---------- the table ---------- */
function actions() {
  const c = CARDS[picked], n = have(picked);
  if (giving()) return `<button class="go" type="button" data-do="give">Give ${c.name}</button>`;
  if (!myMove()) return '';
  return (ALONE.includes(picked) ? `<button class="go" type="button" data-do="play">Play ${c.name}</button>` : '')
    + (n > 1 ? '<button class="go" type="button" data-do="pair">Steal with a pair</button>' : '')
    + (n > 2 ? '<button class="go" type="button" data-do="three">Ask with three</button>' : '');
}
function draw() {
  const g = game();
  $('new').hidden = !g;
  document.body.classList.toggle('empty', !g);
  if (!g) return;
  const they = g.players[1 - g.me], you = g.players[g.me];
  const hand = [...g.hand].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  if (!hand.includes(picked)) picked = null;
  put('them', `<span class="who">${they.name}<i class="${themHere() ? 'in' : ''}" title="${themHere() ? 'Here now' : 'Not here'}"></i></span><span>${many(they.cards, 'card')}, ${many(they.wins, 'win')}</span>
    <div class="backs" style="--gaps:${Math.max(1, they.cards - 1)}" aria-hidden="true">${back().repeat(they.cards)}</div>`);
  put('me', `<span class="who">${you.name}</span><span>${many(you.cards, 'card')}, ${many(you.wins, 'win')}</span>`);
  const next = Array.from({ length: Math.min(5, g.left) }, (_, i) => (g.peek && g.peek[i]) || null);
  put('line', `<svg class="rope" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="M0 10Q500 96 1000 10" fill="none" stroke="#21186f" stroke-width="4" vector-effect="non-scaling-stroke"/></svg>`
    + next.map((id, i) => `<div class="peg p${i}"><i class="clip l"></i><i class="clip r"></i>${id ? face(id) : back()}${i === 0 && myMove() ? '<button class="take" type="button" data-do="draw">Draw</button>' : ''}</div>`).join(''));
  const top = g.discard[g.discard.length - 1];
  put('basket', `<button class="note" type="button" data-do="story"><span><b>${g.left}</b> ${g.left === 1 ? 'card' : 'cards'} left${g.pending?.kind === 'bath' || !live() ? '' : ', one is the Bath'}</span><span>${g.log.slice(-2).map(tell).join(' ') || 'Everyone is dry so far.'}</span></button>
    ${top ? `<div class="discard">${face(top)}<span>Discards</span></div>` : ''}`);
  $('status').textContent !== status() && ($('status').textContent = status());
  put('picked', picked ? `<div class="about"><strong>${CARDS[picked].name}</strong><span>${CARDS[picked].text}</span></div><div class="btns">${actions()}</div>` : '');
  const last = g.log[g.log.length - 1], fresh = last && last.card && ((last.what === 'drew' && mine(last.by)) || (['stole', 'asked'].includes(last.what) && mine(last.by)) || (last.what === 'gave' && !mine(last.by))) ? last.card : null;
  let raised = false;
  $('hand').style.setProperty('--gaps', Math.max(1, hand.length - 1));
  $('hand').classList.toggle('up', !!picked);
  put('hand', hand.map((id, i) => {
    const on = id === picked && !raised; if (on) raised = true;
    return `<button class="held${on ? ' on' : ''}${id === fresh && hand.indexOf(id) === i ? ' fresh' : ''}" type="button" data-do="pick" data-card="${id}" aria-pressed="${id === picked}" style="--k:${((i - (hand.length - 1) / 2) * Math.min(1, 7 / hand.length)).toFixed(2)}" aria-label="${CARDS[id].name}">${face(id)}</button>`;
  }).join(''));
}

/* ---------- sheets ---------- */
function open(kind, html, full) {
  const key = kind + html;
  if (shown.modal === key) return;
  const same = sheet === kind;
  sheet = kind; shown.modal = key;
  $('modal').innerHTML = full ? html : `<div class="overlay ${kind}"><div class="sheet" tabindex="-1" role="dialog" aria-modal="true" aria-label="Not the Bath!">${html}</div></div>`;
  // an answer isn't focused, so a stray Enter can't spend a Leave It!
  if (!same) $('modal').querySelector(kind === 'answer' ? '.sheet' : '.go, .sheet button')?.focus({ preventScroll: true });
}
function close() { sheet = null; shown.modal = ''; $('modal').innerHTML = ''; }
const FORCED = ['lobby', 'answer', 'bath', 'hide', 'end'];
const where = (at, left) => (at === 0 ? 'Right on top. It’s the next card.' : at === left ? 'Right at the bottom.' : `${many(at, 'card')} down.`);

// The sheets the game itself calls for. Anything you opened yourself closes when one turns up.
function callFor() {
  const g = game(), p = g && g.pending;
  if (!g) {
    return open('lobby', `<h2>Not the Bath!</h2><p>Somewhere in the deck is a Bath. Take turns to draw, and don’t be the dog who finds it with nowhere to hide.</p>
      <button class="go" type="button" data-do="start">Start a game with ${them()}</button><p class="small">${themHere() ? `${them()} is here` : `${them()} isn’t here yet`}</p>`);
  }
  if (!live()) {
    if (sheet === 'seen' || shown.seen === g.id) return undefined;
    const won = mine(g.result.winner);
    return open('end', `<div class="caught ${won ? 'won' : ''}"><div class="tub">${won ? ART.dancer : ART.washed}</div><div class="copy"><h2>${won ? 'You stayed dry!' : 'You got washed!'}</h2>
      <p>${won ? `${them()} drew the Bath with nowhere to hide. You win.` : `You drew the Bath with nowhere to hide. ${them()} wins.`}</p>
      <p class="tally"><b>${g.players[g.me].wins}</b> You <b>${g.players[1 - g.me].wins}</b> ${them()}</p>
      <div class="btns"><button class="go" type="button" data-do="start">Play again</button><button class="plain" type="button" data-do="seen">See the table</button></div></div></div>`, true);
  }
  if (p?.kind === 'bath' && mine(p.by)) {
    if (hideAt === null) {
      return open('bath', `<div class="caught"><div class="tub">${ART.washed}</div><div class="copy"><h2>It’s the Bath!</h2><p>Hide, then secretly put it back anywhere in the deck. Or get washed and lose the game.</p>
        <div class="btns"><button class="go" type="button" data-do="hide">Hide Under the Bed</button><button class="plain" type="button" data-do="washed">${sure ? 'Really lose the game?' : 'Get washed'}</button></div></div></div>`, true);
    }
    return open('hide', `<h2>Where does the Bath go?</h2><p>${them()} won’t see. There are ${many(g.left, 'card')} in the deck.</p>
      <output id="spot">${where(hideAt, g.left)}</output><input id="at" type="range" min="0" max="${g.left}" value="${hideAt}" aria-label="Cards on top of the Bath" />
      <div class="ends"><span>Top</span><span>Bottom</span></div>
      <div class="btns"><button class="go" type="button" data-do="tuck">Put it there</button><button class="plain" type="button" data-do="anywhere">Surprise me</button></div>`);
  }
  hideAt = null; sure = false;
  if (p?.kind === 'play' && mine(p.asks)) {
    const nope = p.leaves > 0, stop = p.leaves % 2 === 0;
    const line = nope ? `${them()} said Leave It! Your ${CARDS[p.card].name} ${stop ? 'goes ahead' : 'is stopped'}.`.replace('Your', mine(p.by) ? 'Your' : 'Their') : tell({ what: 'played', by: p.by, card: p.card, size: p.size, want: p.want });
    return open('answer', `<div class="row">${face(nope ? 'leave' : p.card)}<div><h2>${line}</h2><p>${!nope && p.size === 1 ? CARDS[p.card].text : have('leave') ? 'You can say Leave It! to that.' : 'You have no Leave It! to play.'}</p>
      <div class="btns">${have('leave') ? '<button class="stop" type="button" data-do="leave">Leave It!</button>' : ''}<button class="go" type="button" data-do="allow">${nope ? 'OK' : 'Let it happen'}</button></div><div class="fuse"><i style="animation-duration:${p.of}ms;animation-delay:${p.ms - p.of}ms"></i></div></div></div>`);
  }
  if (p?.kind === 'play' && !themHere() && Date.now() > deadline) {
    return open('answer', `<h2>${them()} isn’t here to answer</h2><p>They might have a Leave It! You can wait for them, or carry on.</p><div class="btns"><button class="go" type="button" data-do="carry">Carry on</button><a class="plain" href="/">Come back later</a></div>`);
  }
  if (FORCED.includes(sheet)) close();
  return undefined;
}

const mySheets = {
  new: () => open('new', `<h2>Start a new game?</h2><p>This one ends for both of you. Your win counts are kept.</p><div class="btns"><button class="go" type="button" data-do="close">Keep playing</button><button class="plain" type="button" data-do="fresh">New game</button></div>`),
  story: () => open('story', `<h2>What happened</h2><ol>${[...game().log].reverse().map((e) => `<li>${tell(e)}</li>`).join('') || '<li>Nothing yet.</li>'}</ol><div class="btns"><button class="go" type="button" data-do="close">Back to the game</button></div>`),
  three: () => open('three', `<h2>Which card do you want?</h2><p>If ${them()} has it, it’s yours.</p><div class="ask">${ORDER.filter((id) => id !== 'bath').map((id) => `<button type="button" data-do="want" data-card="${id}">${ART.card(id)}<span>${CARDS[id].name}</span></button>`).join('')}</div><div class="btns"><button class="plain" type="button" data-do="close">Never mind</button></div>`),
  help: () => open('help', `<h2>How to play</h2>
    <p><b>Your turn.</b> Play as many cards as you like, or none, then draw the next card off the line. Drawing ends your turn.</p>
    <p><b>The Bath.</b> There’s one in the deck. Draw it without an Under the Bed and you lose. With one, you hide and secretly put the Bath back wherever you like.</p>
    <p><b>Pairs and threes.</b> Any two cards with the same name steal a random card. Any three let you ask for a card by name. The cards’ own effects don’t count when you do this.</p>
    <p><b>Tug of War.</b> The other dog takes two turns. Answer with your own and the turns you still owe go back, plus two.</p>
    <p><b>Leave It!</b> After a card is played, the other dog has a few seconds to stop it. A Leave It! can be stopped by another Leave It! Stopped cards are lost.</p>
    <p><b>The deck.</b> You each start with one Under the Bed and seven other cards. With two players, one Bath and four of the Under the Beds are used.</p>
    <div class="grid">${ORDER.map((id) => `<div>${face(id)}<span>${CARDS[id].count} cards</span></div>`).join('')}</div>
    <div class="btns"><button class="go" type="button" data-do="close">Got it</button></div>`),
};

/* ---------- moves ---------- */
const act = (action) => send({ type: 'act', action });
const answer = (type) => act({ type, n: game().pending.n });
const moves = {
  draw: () => act({ type: 'draw' }),
  play: () => act({ type: 'play', card: picked }),
  pair: () => act({ type: 'play', card: picked, size: 2 }),
  three: () => mySheets.three(),
  want: (el) => { act({ type: 'play', card: picked, size: 3, want: el.dataset.card }); close(); },
  give: () => act({ type: 'give', card: picked }),
  pick: (el) => { picked = picked === el.dataset.card ? null : el.dataset.card; draw(); },
  leave: () => answer('leave'), allow: () => answer('allow'), carry: () => answer('carry'),
  hide: () => { hideAt = 0; callFor(); },
  anywhere: () => { const at = Math.floor(Math.random() * (game().left + 1)); act({ type: 'hide', at }); },
  tuck: () => act({ type: 'hide', at: Number($('at').value) }),
  washed: () => { if (sure) return act({ type: 'washed' }); sure = true; return callFor(); },
  start: () => send({ type: 'start' }),
  fresh: () => { send({ type: 'start', fresh: true }); close(); },
  seen: () => { shown.seen = game().id; close(); },
  new: () => mySheets.new(), story: () => mySheets.story(), help: () => S && mySheets.help(),
  close: () => { close(); callFor(); },
};
document.addEventListener('click', (e) => { const el = e.target.closest('[data-do]'); if (el && S) moves[el.dataset.do](el); });
document.addEventListener('input', (e) => { if (e.target.id === 'at') { hideAt = Number(e.target.value); $('spot').textContent = where(hideAt, game().left); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet && !FORCED.includes(sheet)) moves.close(); });

// When time runs out the answer is "let it happen". If the other player's page has gone quiet, ours says it.
setInterval(() => {
  const p = live() && game().pending;
  if (!p || p.kind !== 'play' || ws.readyState !== 1) return;
  const late = Date.now() - deadline;
  if (mine(p.asks)) { if (late > 0) { deadline = Infinity; answer('allow'); } } else if (themHere()) { if (late > 1500) { deadline = Infinity; answer('carry'); } } else if (late > 0) callFor();
}, 250);

/* ---------- connection ---------- */
let ws, backoff = 500, toastTimer;
const send = (m) => (ws.readyState === 1 ? ws.send(JSON.stringify(m)) : toast('Reconnecting…'));
function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2600); }
function receive(next) {
  const was = game();
  S = next;
  const g = game();
  if (g && g.pending && g.pending.kind === 'play') deadline = Date.now() + g.pending.ms;
  if (g && (!was || was.id !== g.id)) { picked = null; hideAt = null; sure = false; }
  const fresh = g && g.log[g.log.length - 1];
  if (fresh && was && was.seq !== g.seq && ['drew', 'stole', 'asked'].includes(fresh.what) && mine(fresh.by)) picked = fresh.card; // hold up what you just got
  if (sheet === 'three' && !myMove()) close();
  draw();
  callFor();
  document.body.dataset.ready = '1';
}
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/not-the-bath/ws`);
  ws.onopen = () => { backoff = 500; send({ type: 'hello', id: new URLSearchParams(location.search).get('as') }); };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === 'state') receive(m);
    else if (m.type === 'restarted') toast(`${them()} started a new game`);
    else if (m.type === 'error') toast(m.error);
  };
  ws.onclose = () => { toast('Reconnecting…'); setTimeout(connect, backoff); backoff = Math.min(backoff * 2, 5000); };
}
document.body.insertAdjacentHTML('afterbegin', ART.DEFS);
$('sky').innerHTML = ART.sun();
connect();
