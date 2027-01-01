'use strict';
// Treat Street's page. The server holds the game; this draws what it sends and builds one
// move at a time out of the cards you tap.
(() => {
  const R = window.TreatRules;
  const { svg } = window.TreatArt;
  const $ = (s) => document.querySelector(s);
  const app = $('#app');
  const COLOURS = { 'player-hayden': '#8b5cf6', 'player-rachel': '#ec4899' };
  const LABEL = { collar: 'Collar', steak: 'Steak', duck: 'Duck', ball: 'Ball', slipper: 'Slipper', stick: 'Stick', dog: 'Dancer' };

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'html') el.innerHTML = v; // only ever our own drawings
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else if (v !== false && v != null) el.setAttribute(k, v);
    }
    el.append(...kids.flat().filter((x) => x != null && x !== false));
    return el;
  }
  const art = (name, cls) => h('span', { html: svg(name, cls), style: 'display:contents' });
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);

  let S = null; // last state from the server
  const pick = { market: new Set(), hand: new Set(), dogs: 0 };
  const clearPick = () => { pick.market.clear(); pick.hand.clear(); pick.dogs = 0; };

  /* ---------- connection ---------- */
  let ws;
  let backoff = 500;
  function connect() {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/treats/ws`);
    ws.onopen = () => { backoff = 500; send({ type: 'hello', id: new URLSearchParams(location.search).get('as') }); };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.type === 'state') receive(m);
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

  let endTimer;
  function receive(next) {
    const prev = S;
    S = next;
    const g = S.game;
    const was = prev && prev.game;
    if (!g || !was || g.seq !== was.seq) clearPick();
    const moved = g && was && g.seq === was.seq + 1 && g.round === was.round && was.phase === 'play' && g.last;
    const before = moved ? [...document.querySelectorAll('.market .card')].map((el) => ({ el, box: el.getBoundingClientRect() })) : [];
    render();
    if (moved) animate(g.last, before);

    // the score sheet waits for the last move to land
    clearTimeout(endTimer);
    if (g && g.phase !== 'play') endTimer = setTimeout(endSheet, moved ? 1100 : 0);
    else if (sheetKind === 'end') closeSheet();
  }

  /* ---------- pieces ---------- */
  function card(kind, props = {}) {
    const { on, onclick, label } = props;
    return h(onclick ? 'button' : 'div', { class: 'card' + (on ? ' on' : ''), style: `--k:var(--${kind})`, type: onclick ? 'button' : null, onclick, 'aria-label': label, 'aria-pressed': onclick ? String(!!on) : null },
      h('div', { class: 'face' }, art(kind, kind === R.DOG ? 'dance' : ''), h('div', { class: 'label' }, LABEL[kind])));
  }
  const chip = (kind, text, i = 0) => h('span', { class: 'chip', style: `--k:var(--${kind});--i:${i}` }, String(text));
  const bonusChip = (size) => h('span', { class: 'chip bonus' }, '×' + size);
  const rosettes = (n) => h('div', { class: 'ros', 'aria-label': `${n} of ${R.ROSETTES} rosettes` }, [...Array(R.ROSETTES)].map((_, i) => art('rosette', i < n ? '' : 'off')));

  function seat(i) {
    const g = S.game;
    const p = g.players[i];
    const mine = i === g.me;
    const goods = sum(p.tokens.map((t) => t.value));
    const known = p.bonus.every((b) => b.value); // theirs stay hidden until the round is scored
    const bonus = known ? sum(p.bonus.map((b) => b.value)) : 0;
    return h('section', { class: 'seat' + (g.phase === 'play' && g.turn === i ? ' turn' : ''), id: mine ? 'me' : 'them', style: `--p:${COLOURS[p.id]}` },
      h('div', { class: 'face-dot' }, p.name[0], !mine && h('span', { class: 'dot' + (themHere() ? ' on' : ''), title: themHere() ? 'Here now' : 'Not here' })),
      h('div', {}, h('div', { class: 'who' }, mine ? 'You' : p.name), rosettes(p.rosettes)),
      h('div', { class: 'facts' },
        !mine && h('span', {}, h('b', {}, String(p.cards)), p.cards === 1 ? 'card' : 'cards'),
        h('span', {}, h('b', {}, mine ? String(p.dogs) : p.hasDogs ? 'Some' : 'None'), 'dancers'),
        h('span', {}, h('b', {}, `${goods + bonus}${known ? '' : ' + ?'}`), known ? 'biscuits' : `${p.bonus.length} bonus`)));
  }

  function piles() {
    const g = S.game;
    return h('section', { class: 'piles', 'aria-label': 'Biscuits left to win' },
      R.KINDS.map((k) => h('div', { class: 'pile', 'data-pile': k, title: `${LABEL[k]}: ${g.piles[k].join(', ') || 'sold out'}` },
        h('div', { class: 'icon' }, art(k)),
        h('div', { class: 'row' }, g.piles[k].length ? g.piles[k].map((v, i) => chip(k, v, i)) : h('span', { class: 'none' }, 'Sold out')))),
      h('div', { class: 'bonuses' }, 'Bonus left', [3, 4, 5].map((n) => h('span', { class: g.bonus[n] ? '' : 'gone', title: `Sell ${n}${n === 5 ? ' or more' : ''} at once for a hidden bonus` }, bonusChip(n), String(g.bonus[n])))));
  }

  /* ---------- building a move ---------- */
  const a = (kind) => 'a ' + R.name(kind, 1);
  const some = (kind, n) => (n === 1 ? a(kind) : `${n} ${R.name(kind, n)}`);
  function listOf(kinds, dogs = 0) {
    const parts = R.KINDS.filter((k) => kinds.includes(k)).map((k) => some(k, R.count(kinds, k)));
    if (dogs) parts.push(some(R.DOG, dogs));
    return parts.length < 2 ? parts.join('') : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
  }

  // what the tapped cards add up to: { action, label } or a { hint }
  function plan() {
    const g = S.game;
    const me = g.players[g.me];
    const take = [...pick.market].map((i) => g.market[i]);
    const give = [...pick.hand].map((i) => me.hand[i]);
    if (!take.length && !give.length) return { hint: 'Tap cards in the market to take or swap, or in your hand to sell.' };
    if (take.includes(R.DOG)) return { action: { type: 'dogs' }, label: take.length === 1 ? 'Take the dancing dog' : take.length === 2 ? 'Take both dancing dogs' : `Take all ${take.length} dancing dogs` };
    if (!take.length) {
      if (new Set(give).size > 1) return { hint: 'Sell one kind at a time, or pick market cards to swap these for.' };
      const action = { type: 'sell', good: give[0], count: give.length };
      const wins = sum(g.piles[give[0]].slice(0, give.length));
      const bonus = give.length >= 3 && g.bonus[Math.min(give.length, 5)] ? ' + bonus' : '';
      return { action, label: `Sell ${give.length === 1 ? 'it' : give.length} for ${wins}${bonus}`, hint: R.problem(me, g.market, action) };
    }
    if (take.length === 1 && !give.length && !pick.dogs) {
      const action = { type: 'take', good: take[0] };
      return { action, label: `Take the ${R.name(take[0], 1)}`, hint: R.problem(me, g.market, action) };
    }
    const action = { type: 'swap', take, give, dogs: pick.dogs };
    return { action, label: `Swap ${take.length} for ${take.length}`, hint: R.problem(me, g.market, action) };
  }

  function tapMarket(i) {
    const { market } = S.game;
    if (market[i] === R.DOG) {
      // dogs only ever leave all together, and never with goods
      const on = pick.market.has(i);
      clearPick();
      if (!on) market.forEach((c, j) => c === R.DOG && pick.market.add(j));
    } else {
      for (const j of pick.market) if (market[j] === R.DOG) pick.market.delete(j);
      pick.market.has(i) ? pick.market.delete(i) : pick.market.add(i);
      if (!pick.market.size) pick.dogs = 0;
    }
    render();
  }
  function tapHand(i) {
    for (const j of pick.market) if (S.game.market[j] === R.DOG) pick.market.delete(j);
    pick.hand.has(i) ? pick.hand.delete(i) : pick.hand.add(i);
    render();
  }

  function actionBar() {
    const g = S.game;
    const me = g.players[g.me];
    if (g.phase !== 'play') return h('div', { class: 'act' }, h('p', { class: 'now' }, 'Round over.'), h('button', { class: 'btn', type: 'button', onclick: endSheet }, 'See the scores'));
    const mine = g.turn === g.me;
    const p = plan();
    const swapping = [...pick.market].some((i) => g.market[i] !== R.DOG);
    const stepper = swapping && me.dogs > 0 && h('div', { class: 'pack' + (pick.dogs ? ' out' : ''), role: 'group', 'aria-label': 'Dancing dogs to give back' },
      h('button', { class: 'step', type: 'button', 'aria-label': 'One dog fewer', disabled: !pick.dogs, onclick: () => { pick.dogs--; render(); } }, '−'),
      art('dog'), h('b', {}, String(pick.dogs)),
      h('button', { class: 'step', type: 'button', 'aria-label': 'One dog more', disabled: pick.dogs >= me.dogs, onclick: () => { pick.dogs++; render(); } }, '+'));
    const ready = mine && p.action && !p.hint;
    const idle = !pick.market.size && !pick.hand.size;
    const text = !mine ? `${themName()}’s turn.${themHere() ? '' : ` ${themName()} isn’t here right now, but the game will keep.`}` : idle ? `Your turn. ${p.hint}` : p.hint;
    return h('div', { class: 'act' },
      stepper,
      text && h('p', { class: mine && idle ? 'now' : '' }, text),
      ready && h('button', { class: 'btn', type: 'button', style: text ? null : 'flex:1;max-width:none', onclick: () => send({ type: 'act', action: p.action }) }, p.label));
  }

  function lastMove() {
    const g = S.game;
    const l = g.last;
    if (!l) return `Round ${g.round}. ${g.starter === g.me ? 'You start' : `${themName()} starts`}.`;
    const who = l.by === g.me ? 'You' : g.players[l.by].name;
    if (l.type === 'take') return `${who} took ${a(l.good)}.`;
    if (l.type === 'dogs') return `${who} took ${some(R.DOG, l.count)}.`;
    if (l.type === 'swap') return `${who} swapped ${listOf(l.give, l.dogs)} for ${listOf(l.take)}.`;
    const bonus = l.bonus ? (l.bonus.value ? ` plus a bonus of ${l.bonus.value}` : ' plus a bonus') : '';
    return `${who} sold ${some(l.good, l.count)} for ${sum(l.values)}${bonus}.`;
  }

  /* ---------- drawing ---------- */
  function render() {
    const focus = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.f;
    if (!S.game) app.replaceChildren(lobby());
    else {
      const g = S.game;
      const me = g.players[g.me];
      const live = g.phase === 'play';
      app.replaceChildren(h('div', { class: 'table' },
        seat(1 - g.me),
        piles(),
        h('section', { class: 'stall', 'aria-label': 'The market' },
          h('div', { class: 'awning', 'aria-hidden': 'true' }, [...Array(11)].map(() => h('i'))),
          h('div', { class: 'counter' },
            h('div', { class: 'market' }, g.market.map((k, i) => card(k, { on: pick.market.has(i), onclick: live ? () => tapMarket(i) : null, label: R.name(k, 1) }))),
            h('div', { class: 'deckline' }, h('span', { 'aria-live': 'polite' }, lastMove()), h('span', { class: 'count' }, `${g.deck} in the deck`)))),
        h('div', { class: 'mine' }, seat(g.me), actionBar()),
        h('section', { class: 'hand' + (me.hand.length > 5 ? ' tight' : ''), 'aria-label': 'Your hand', style: `--n:${Math.max(me.hand.length, 2)}` },
          me.hand.length ? me.hand.map((k, i) => card(k, { on: pick.hand.has(i), onclick: live ? () => tapHand(i) : null, label: R.name(k, 1) })) : h('span', { class: 'empty' }, 'Your hand is empty.'))));
    }
    // redrawing replaces the buttons, so put keyboard focus back where it was
    document.querySelectorAll('#app button').forEach((b, i) => (b.dataset.f = 'b' + i));
    if (focus) { const el = document.querySelector(`[data-f="${focus}"]`); if (el) el.focus({ preventScroll: true }); }
  }

  function lobby() {
    const fan = ['ball', 'steak', 'dog', 'collar', 'duck'];
    return h('div', { class: 'lobby' },
      h('div', { class: 'fan', 'aria-hidden': 'true' }, fan.map((k, i) => { const c = card(k); c.style.setProperty('--i', i - 2); return c; })),
      h('h1', {}, 'Treat Street'),
      h('p', {}, 'Trade treats at the market, sell them for biscuits, and keep the dancing dogs on your side. First to two rosettes wins.'),
      h('button', { class: 'btn', type: 'button', onclick: () => send({ type: 'start' }) }, `Start a game with ${themName()}`),
      h('div', { class: 'status' }, h('span', { class: 'dot' + (themHere() ? ' on' : '') }), themHere() ? `${themName()} is here` : `${themName()} isn’t here yet`));
  }

  /* ---------- movement ---------- */
  function animate(l, before) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const mine = l.by === S.game.me;
    const home = $(mine ? '.hand' : '#them').getBoundingClientRect();
    const ease = { duration: 480, easing: 'cubic-bezier(.3,.7,.2,1)' };
    const fly = (el, from, to, scale, delay = 0) => {
      el.classList.add('ghost');
      el.classList.remove('on');
      Object.assign(el.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px' });
      document.body.append(el);
      const dx = to.left + to.width / 2 - from.left - from.width / 2;
      const dy = to.top + to.height / 2 - from.top - from.height / 2;
      el.animate([{ transform: 'none' }, { transform: `translate(${dx}px,${dy}px) scale(${scale})`, opacity: 0.2 }], { ...ease, delay, fill: 'both' }).onfinish = () => el.remove();
    };
    if (l.type === 'sell') {
      const from = $(`[data-pile="${l.good}"] .row`).getBoundingClientRect();
      const to = $(mine ? '#me .facts' : '#them .facts').getBoundingClientRect();
      l.values.forEach((v, i) => fly(chip(l.good, v), { left: from.left, top: from.top, width: 32, height: 32 }, to, 1, i * 90));
      return;
    }
    const now = document.querySelectorAll('.market .card');
    l.slots.forEach((slot, i) => {
      if (before[slot]) fly(before[slot].el.cloneNode(true), before[slot].box, home, mine ? 1 : 0.4, i * 50);
      if (!now[slot]) return;
      const from = l.type === 'swap' ? (mine ? 'translateY(120px)' : 'translateY(-120px)') : 'translateX(60px) rotate(8deg)';
      now[slot].animate([{ transform: from, opacity: 0 }, { transform: 'none', opacity: 1 }], { ...ease, delay: 160 + i * 70, fill: 'backwards' });
    });
  }

  /* ---------- sheets ---------- */
  let sheetKind = null;
  function openSheet(kind, ...kids) {
    sheetKind = kind;
    const overlay = h('div', { class: 'overlay', onclick: (e) => { if (e.target === overlay) closeSheet(); } }, h('div', { class: 'sheet ' + kind, role: 'dialog', 'aria-modal': 'true' }, kids));
    $('#modal').replaceChildren(overlay);
  }
  function closeSheet() { sheetKind = null; $('#modal').replaceChildren(); }
  document.addEventListener('keydown', (e) => e.key === 'Escape' && closeSheet());

  function endSheet() {
    const g = S.game;
    if (!g || g.phase === 'play') return;
    const { scores, winner, reason, decidedBy } = g.result;
    const order = [g.me, 1 - g.me];
    const over = g.phase === 'over';
    const won = winner === g.me;
    const title = winner === null ? 'A dead heat' : over ? (won ? 'You win the match!' : `${themName()} wins the match`) : won ? `You win round ${g.round}` : `${themName()} wins round ${g.round}`;
    const why = reason === 'piles' ? 'Three kinds of treat sold out.' : 'The deck ran out.';
    const tie = winner === null ? ' Level on everything, so nobody gets a rosette.' : decidedBy === 'bonusTokens' ? ' Level on biscuits, so the most bonuses wins.' : decidedBy === 'goodsTokens' ? ' Level on biscuits and bonuses, so the most treats sold wins.' : '';
    const row = (name, cell, cls) => h('tr', { class: cls }, h('th', { scope: 'row' }, name), order.map((i) => h('td', {}, cell(scores[i], g.players[i]))));
    const waiting = g.ready.includes(g.me);
    openSheet('end',
      h('div', { class: 'party' }, [...Array(over ? 3 : 1)].map(() => art('dog', 'dance'))),
      h('h2', {}, title),
      h('p', {}, why + tie),
      h('table', { class: 'scores' },
        h('thead', {}, h('tr', {}, h('th'), order.map((i) => h('th', { scope: 'col' }, i === g.me ? 'You' : themName())))),
        h('tbody', {},
          row('Treats', (s) => String(s.goods)),
          row('Bonuses', (s, p) => h('span', {}, String(s.bonus), p.bonus.length ? h('small', {}, ` (${p.bonus.map((b) => b.value).join(' + ')})`) : '')),
          row('Top dog', (s) => h('span', {}, String(s.topDog), h('small', {}, ` (${s.dogs} ${s.dogs === 1 ? 'dancer' : 'dancers'})`))),
          row('Biscuits', (s) => String(s.total), 'sum'),
          row('Rosettes', (s, p) => rosettes(p.rosettes)))),
      h('div', { class: 'btns' },
        h('button', { class: 'btn plain', type: 'button', onclick: closeSheet }, 'See the table'),
        over ? h('button', { class: 'btn', type: 'button', onclick: () => send({ type: 'start' }) }, 'New match')
          : h('button', { class: 'btn', type: 'button', disabled: waiting, onclick: () => send({ type: 'act', action: { type: 'next' } }) }, waiting ? `Waiting for ${themName()}` : 'Next round')));
  }

  function helpSheet() {
    const para = (lead, text) => h('p', {}, h('b', {}, lead + ' '), text);
    openSheet('help',
      h('h2', {}, 'How to play'),
      para('The aim.', 'Finish the round with more biscuits than the other player to earn a rosette. Two rosettes win the match.'),
      para('Your turn.', 'Do one thing: take from the market, or sell from your hand.'),
      para('Taking.', 'Take one treat, or swap two or more treats for the same number of your own cards and dancing dogs, or take every dancing dog there. You can’t take and give back the same kind in one swap. Seven treats is the most you can hold; dogs don’t count.'),
      para('Selling.', 'Sell any number of one kind and collect its biscuits, biggest first. Collars, steaks and ducks sell in twos or more. Selling three, four, or five and up also earns a hidden bonus of 1 to 3, 4 to 6, or 8 to 10.'),
      para('The end.', 'A round stops when three kinds of treat have no biscuits left, or the deck can’t refill the market. The biggest pack of dancing dogs earns 5 more. If it’s level, most bonuses wins, then most biscuit tokens. Whoever lost starts the next round.'),
      h('div', { class: 'btns' },
        S && S.game && S.game.phase !== 'over' && h('button', { class: 'btn plain', type: 'button', onclick: quitSheet }, 'End this game'),
        h('button', { class: 'btn', type: 'button', onclick: closeSheet }, 'Got it')));
  }
  function quitSheet() {
    openSheet('quit',
      h('h2', {}, 'End this game?'),
      h('p', {}, 'It ends for both of you, and the rosettes so far are lost.'),
      h('div', { class: 'btns' },
        h('button', { class: 'btn plain', type: 'button', onclick: closeSheet }, 'Keep playing'),
        h('button', { class: 'btn', type: 'button', onclick: () => { send({ type: 'quit' }); closeSheet(); } }, 'End game')));
  }
  $('#help').addEventListener('click', helpSheet);

  connect();
})();
