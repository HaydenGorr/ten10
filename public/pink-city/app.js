'use strict';
// Pink City's page. The server holds the game; this draws what it sends and builds one
// move at a time out of the cards you tap.
(() => {
  const R = window.PinkCityRules;
  const { svg } = window.PinkCityArt;
  const $ = (s) => document.querySelector(s);
  const app = $('#app');
  const COLOURS = { 'player-hayden': '#8b5cf6', 'player-rachel': '#ec4899' };
  const LABEL = { ruby: 'Ruby', gold: 'Gold', silver: 'Silver', silk: 'Silk', spice: 'Spice', leather: 'Leather', camel: 'Camel' };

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
  const pick = { market: new Set(), hand: new Set(), camels: 0 };
  const clearPick = () => { pick.market.clear(); pick.hand.clear(); pick.camels = 0; };

  /* ---------- connection ---------- */
  let ws;
  let backoff = 500;
  function connect() {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/pink-city/ws`);
    ws.onopen = () => { backoff = 500; send({ type: 'hello', id: new URLSearchParams(location.search).get('as') }); };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.type === 'state') receive(m);
      else if (m.type === 'restarted') { clearPick(); if (sheetKind === 'new') closeSheet(); toast(`${themName()} started a new game`); }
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
    if (g && sheetKind === 'prices') priceSheet(); // keep it up to date while it's open
  }

  /* ---------- pieces ---------- */
  function card(kind, props = {}) {
    const { on, onclick, label } = props;
    return h(onclick ? 'button' : 'div', { class: 'card' + (on ? ' on' : ''), style: `--k:var(--${kind})`, type: onclick ? 'button' : null, onclick, 'aria-label': label, 'aria-pressed': onclick ? String(!!on) : null },
      h('div', { class: 'face' }, art('window', 'window'), art(kind, kind === R.CAMEL ? 'dance' : ''), h('div', { class: 'label' }, LABEL[kind])));
  }
  const chip = (kind, text, i = 0) => h('span', { class: 'chip', style: `--k:var(--${kind});--i:${i}` }, String(text));
  const bonusChip = (size) => h('span', { class: 'chip bonus' }, '×' + size);
  const garlands = (n) => h('div', { class: 'ros', 'aria-label': `${n} of ${R.GARLANDS} garlands` }, [...Array(R.GARLANDS)].map((_, i) => art('garland', i < n ? '' : 'off')));

  function seat(i) {
    const g = S.game;
    const p = g.players[i];
    const mine = i === g.me;
    const goods = sum(p.tokens.map((t) => t.value));
    const known = p.bonus.every((b) => b.value); // theirs stay hidden until the round is scored
    const bonus = known ? sum(p.bonus.map((b) => b.value)) : 0;
    return h('section', { class: 'seat' + (g.phase === 'play' && g.turn === i ? ' turn' : ''), id: mine ? 'me' : 'them', style: `--p:${COLOURS[p.id]}` },
      h('div', { class: 'face-dot' }, p.name[0], !mine && h('span', { class: 'dot' + (themHere() ? ' on' : ''), title: themHere() ? 'Here now' : 'Not here' })),
      h('div', {}, h('div', { class: 'who' }, mine ? 'You' : p.name), garlands(p.garlands)),
      h('div', { class: 'facts' },
        !mine && h('span', {}, h('b', {}, String(p.cards)), p.cards === 1 ? 'card' : 'cards'),
        h('span', {}, h('b', {}, String(p.camels)), p.camels === 1 ? 'camel' : 'camels'),
        h('span', {}, h('b', {}, `${goods + bonus}${known ? '' : ' + ?'}`), known ? 'rupees' : `${p.bonus.length} bonus`)));
  }

  function piles() {
    const g = S.game;
    return h('section', { class: 'piles', 'aria-label': 'Rupees left to win' },
      R.KINDS.map((k) => h('div', { class: 'pile', title: `${LABEL[k]}: ${g.piles[k].join(', ') || 'sold out'}` },
        h('div', { class: 'icon' }, art(k)),
        h('div', { class: 'row' }, g.piles[k].length ? g.piles[k].map((v, i) => chip(k, v, i)) : h('span', { class: 'none' }, 'Sold out')))),
      h('div', { class: 'bonuses' }, 'Bonus left', [3, 4, 5].map((n) => h('span', { class: g.bonus[n] ? '' : 'gone', title: `Sell ${n}${n === 5 ? ' or more' : ''} at once for a hidden bonus` }, bonusChip(n), String(g.bonus[n])))));
  }

  /* ---------- building a move ---------- */
  const some = (kind, n) => `${n} ${R.name(kind, n)}`;
  function listOf(kinds, camels = 0) {
    const parts = R.KINDS.filter((k) => kinds.includes(k)).map((k) => some(k, R.count(kinds, k)));
    if (camels) parts.push(some(R.CAMEL, camels));
    return parts.length < 2 ? parts.join('') : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
  }

  // what the tapped cards add up to: { action, label } or a { hint }
  function plan() {
    const g = S.game;
    const me = g.players[g.me];
    const take = [...pick.market].map((i) => g.market[i]);
    const give = [...pick.hand].map((i) => me.hand[i]);
    if (!take.length && !give.length) return { hint: 'Tap cards in the bazaar to take or swap, or in your hand to sell.' };
    if (take.includes(R.CAMEL)) return { action: { type: 'camels' }, label: take.length === 1 ? 'Take the camel' : take.length === 2 ? 'Take both camels' : `Take all ${take.length} camels` };
    if (!take.length) {
      if (new Set(give).size > 1) return { hint: 'Sell one kind at a time, or pick bazaar cards to swap these for.' };
      const action = { type: 'sell', good: give[0], count: give.length };
      const wins = sum(g.piles[give[0]].slice(0, give.length));
      const bonus = give.length >= 3 && g.bonus[Math.min(give.length, 5)] ? ' + bonus' : '';
      return { action, label: `Sell ${give.length === 1 ? 'it' : give.length} for ${wins}${bonus}`, hint: R.problem(me, g.market, action) };
    }
    if (take.length === 1 && !give.length && !pick.camels) {
      const action = { type: 'take', good: take[0] };
      return { action, label: `Take the ${R.name(take[0], 1)}`, hint: R.problem(me, g.market, action) };
    }
    const action = { type: 'swap', take, give, camels: pick.camels };
    return { action, label: `Swap ${take.length} for ${take.length}`, hint: R.problem(me, g.market, action) };
  }

  function tapMarket(i) {
    const { market } = S.game;
    if (market[i] === R.CAMEL) {
      // camels only ever leave all together, and never with goods
      const on = pick.market.has(i);
      clearPick();
      if (!on) market.forEach((c, j) => c === R.CAMEL && pick.market.add(j));
    } else {
      for (const j of pick.market) if (market[j] === R.CAMEL) pick.market.delete(j);
      pick.market.has(i) ? pick.market.delete(i) : pick.market.add(i);
      if (!pick.market.size) pick.camels = 0;
    }
    render();
  }
  function tapHand(i) {
    for (const j of pick.market) if (S.game.market[j] === R.CAMEL) pick.market.delete(j);
    pick.hand.has(i) ? pick.hand.delete(i) : pick.hand.add(i);
    render();
  }

  function actionBar() {
    const g = S.game;
    const me = g.players[g.me];
    if (g.phase !== 'play') return h('div', { class: 'act' }, h('p', { class: 'now' }, 'Round over.'), h('button', { class: 'btn', type: 'button', onclick: endSheet }, 'See the scores'));
    const mine = g.turn === g.me;
    const p = plan();
    const swapping = [...pick.market].some((i) => g.market[i] !== R.CAMEL);
    const stepper = swapping && me.camels > 0 && h('div', { class: 'pack' + (pick.camels ? ' out' : ''), role: 'group', 'aria-label': 'Camels to give back' },
      h('button', { class: 'step', type: 'button', 'aria-label': 'One camel fewer', disabled: !pick.camels, onclick: () => { pick.camels--; render(); } }, '−'),
      art('camel'), h('b', {}, String(pick.camels)),
      h('button', { class: 'step', type: 'button', 'aria-label': 'One camel more', disabled: pick.camels >= me.camels, onclick: () => { pick.camels++; render(); } }, '+'));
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
    if (l.type === 'take') return `${who} took ${some(l.good, 1)}.`;
    if (l.type === 'camels') return `${who} took ${some(R.CAMEL, l.count)}.`;
    if (l.type === 'swap') return `${who} swapped ${listOf(l.give, l.camels)} for ${listOf(l.take)}.`;
    const bonus = l.bonus ? (l.bonus.value ? ` plus a bonus of ${l.bonus.value}` : ' plus a bonus') : '';
    return `${who} sold ${some(l.good, l.count)} for ${sum(l.values)}${bonus}.`;
  }

  /* ---------- drawing ---------- */
  function render() {
    $('#new').hidden = !S.game;
    const focus = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.f;
    if (!S.game) app.replaceChildren(lobby());
    else {
      const g = S.game;
      const me = g.players[g.me];
      const live = g.phase === 'play';
      app.replaceChildren(h('div', { class: 'table' },
        seat(1 - g.me),
        h('section', { class: 'stall', 'aria-label': 'The bazaar' },
          h('div', { class: 'roof', 'aria-hidden': 'true' }, [...Array(5)].map(() => art('bay'))),
          h('div', { class: 'counter' },
            h('div', { class: 'market' }, g.market.map((k, i) => card(k, { on: pick.market.has(i), onclick: live ? () => tapMarket(i) : null, label: R.name(k, 1) }))),
            h('div', { class: 'deckline' }, h('span', { 'aria-live': 'polite' }, lastMove()), h('span', { class: 'count' }, `${g.deck} in the deck`),
              h('button', { class: 'prices', type: 'button', onclick: priceSheet }, 'Prices')))),
        h('div', { class: 'mine' }, seat(g.me), actionBar()),
        h('section', { class: 'hand' + (me.hand.length > 5 ? ' tight' : ''), 'aria-label': 'Your hand', style: `--n:${Math.max(me.hand.length, 2)}` },
          me.hand.length ? me.hand.map((k, i) => card(k, { on: pick.hand.has(i), onclick: live ? () => tapHand(i) : null, label: R.name(k, 1) })) : h('span', { class: 'empty' }, 'Your hand is empty.'))));
    }
    // redrawing replaces the buttons, so put keyboard focus back where it was
    document.querySelectorAll('#app button').forEach((b, i) => (b.dataset.f = 'b' + i));
    if (focus) { const el = document.querySelector(`[data-f="${focus}"]`); if (el) el.focus({ preventScroll: true }); }
  }

  function lobby() {
    const fan = ['silk', 'gold', 'camel', 'ruby', 'silver'];
    return h('div', { class: 'lobby' },
      h('div', { class: 'fan', 'aria-hidden': 'true' }, fan.map((k, i) => { const c = card(k); c.style.setProperty('--i', i - 2); return c; })),
      h('h1', {}, 'Pink City'),
      h('p', {}, 'Trade jewels, silk and spice at the bazaar, sell them for rupees, and gather the biggest caravan. First to two garlands wins.'),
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
      const from = $('.market').getBoundingClientRect();
      const to = $(mine ? '#me .facts' : '#them .facts').getBoundingClientRect();
      l.values.forEach((v, i) => fly(chip(l.good, v), { left: from.left + from.width / 2 - 16, top: from.top + from.height / 2 - 16, width: 32, height: 32 }, to, 1, i * 90));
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
    const why = reason === 'piles' ? 'Three kinds of goods sold out.' : 'The deck ran out.';
    const tie = winner === null ? ' Level on everything, so nobody gets a garland.' : decidedBy === 'bonusTokens' ? ' Level on rupees, so the most bonuses wins.' : decidedBy === 'goodsTokens' ? ' Level on rupees and bonuses, so the most goods sold wins.' : '';
    const row = (name, cell, cls) => h('tr', { class: cls }, h('th', { scope: 'row' }, name), order.map((i) => h('td', {}, cell(scores[i], g.players[i]))));
    const waiting = g.ready.includes(g.me);
    openSheet('end',
      h('div', { class: 'party' }, (over ? ['dog', 'camel', 'dog'] : ['camel']).map((x) => art(x, 'dance'))),
      h('h2', {}, title),
      h('p', {}, why + tie),
      h('table', { class: 'scores' },
        h('thead', {}, h('tr', {}, h('th'), order.map((i) => h('th', { scope: 'col' }, i === g.me ? 'You' : themName())))),
        h('tbody', {},
          row('Goods', (s) => String(s.goods)),
          row('Bonuses', (s, p) => h('span', {}, String(s.bonus), p.bonus.length ? h('small', {}, ` (${p.bonus.map((b) => b.value).join(' + ')})`) : '')),
          row('Caravan', (s) => h('span', {}, String(s.caravan), h('small', {}, ` (${s.camels} ${s.camels === 1 ? 'camel' : 'camels'})`))),
          row('Rupees', (s) => String(s.total), 'sum'),
          row('Garlands', (s, p) => garlands(p.garlands)))),
      h('div', { class: 'btns' },
        h('button', { class: 'btn plain', type: 'button', onclick: closeSheet }, 'See the table'),
        over ? h('button', { class: 'btn', type: 'button', onclick: () => send({ type: 'start' }) }, 'New match')
          : h('button', { class: 'btn', type: 'button', disabled: waiting, onclick: () => send({ type: 'act', action: { type: 'next' } }) }, waiting ? `Waiting for ${themName()}` : 'Next round')));
  }

  function priceSheet() {
    openSheet('prices', h('h2', {}, 'Prices'), h('p', {}, `Rupees left for each good. The next sale takes from the left.${S.game.randomPrices ? ' Prices change every round.' : ''}`), piles(),
      h('div', { class: 'btns' }, h('button', { class: 'btn', type: 'button', onclick: closeSheet }, 'Close')));
  }

  function helpSheet() {
    const para = (lead, text) => h('p', {}, h('b', {}, lead + ' '), text);
    openSheet('help',
      h('h2', {}, 'How to play'),
      para('The aim.', 'Finish the round with more rupees than the other player to earn a garland. Two garlands win the match.'),
      para('Your turn.', 'Do one thing: take from the bazaar, or sell from your hand.'),
      para('Taking.', 'Take one good, or swap two or more goods for the same number of your own cards and camels, or take every camel there. You can’t take and give back the same kind in one swap. Seven cards is the most you can hold; camels don’t count.'),
      para('Selling.', 'Sell any number of one kind and collect its rupees, biggest first. Rubies, gold and silver sell in twos or more. Prices are rolled afresh each round, so check them before you sell. Selling three, four, or five and up also earns a hidden bonus of 1 to 3, 4 to 6, or 8 to 10.'),
      para('The end.', 'A round stops when three kinds of goods have no rupees left, or the deck can’t refill the bazaar. The biggest caravan of camels earns 5 more. If it’s level, most bonuses wins, then most rupee tokens. Whoever lost starts the next round.'),
      h('div', { class: 'btns' },
        h('button', { class: 'btn', type: 'button', onclick: closeSheet }, 'Got it')));
  }
  function newSheet() {
    openSheet('new',
      h('h2', {}, 'Start a new game?'),
      h('p', {}, 'This one ends for both of you, and the garlands so far are lost.'),
      h('div', { class: 'btns' },
        h('button', { class: 'btn plain', type: 'button', onclick: closeSheet }, 'Keep playing'),
        h('button', { class: 'btn', type: 'button', onclick: () => { clearPick(); send({ type: 'start', fresh: true }); closeSheet(); } }, 'New game')));
  }
  $('#help').addEventListener('click', helpSheet);
  $('#new').addEventListener('click', newSheet);

  connect();
})();
