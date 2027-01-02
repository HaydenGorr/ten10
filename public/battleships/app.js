'use strict';
(() => {
  const SIZE = 10;
  const FLEET = [
    { name: 'Carrier', len: 5 },
    { name: 'Battleship', len: 4 },
    { name: 'Cruiser', len: 3 },
    { name: 'Submarine', len: 3 },
    { name: 'Destroyer', len: 2 },
  ];
  const LETTERS = 'ABCDEFGHIJ';

  const Art = window.BattleArt;
  document.getElementById('backdrop').innerHTML = Art.backdrop();

  const app = document.getElementById('app');
  const connEl = document.getElementById('conn');
  const toastEl = document.getElementById('toast');

  // ---------- helpers ----------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else if (v !== false && v != null) el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) el.append(kid instanceof Node ? kid : document.createTextNode(kid));
    return el;
  }
  let toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.hidden = true), 2600);
  }
  const key = (x, y) => y * SIZE + x;
  const cellsOf = (s) => Array.from({ length: s.len }, (_, i) => [s.x + (s.h ? i : 0), s.y + (s.h ? 0 : i)]);
  const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };

  // ---------- identity (shared with every game on the site) ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  let myId = store.get('duelle.id', null);
  if (!myId) {
    myId = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^A-Za-z0-9-]/g, '');
    store.set('duelle.id', myId);
  }
  // Who you are (Hayden or Rachel) lives in the site cookie; /api/me reads it.
  const PEOPLE = { hayden: 'Hayden', rachel: 'Rachel' };
  let myWho = null;
  let myName = '';
  const nameEl = document.getElementById('myname');
  const showName = () => (nameEl.textContent = myName);
  const otherName = () => (myWho === 'rachel' ? PEOPLE.hayden : myWho === 'hayden' ? PEOPLE.rachel : 'your opponent');
  const oppName = () => (S && S.names && S.names[1]) || otherName();

  const modal = document.getElementById('modal');
  async function setWho(who) {
    const r = await fetch('/api/me', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ who }) });
    if (!r.ok) throw new Error('could not save');
    myWho = who;
    myName = PEOPLE[who];
    store.set('duelle.name', myName);
    showName();
  }
  // Load who you are; if the site could not guess, ask once.
  async function ensureWho() {
    try {
      const me = await (await fetch('/api/me', { cache: 'no-store' })).json();
      if (me.who) { myWho = me.who; myName = me.name; showName(); return; }
    } catch {}
    await new Promise((resolve) => {
      const choose = (who) => async () => { try { await setWho(who); modal.replaceChildren(); resolve(); } catch { toast('Could not save, try again'); } };
      modal.replaceChildren(h('div', { class: 'overlay' },
        h('div', { class: 'sheet', role: 'dialog' },
          h('h2', {}, 'Who’s playing?'),
          h('div', { class: 'linkrow' }, h('button', { onclick: choose('hayden') }, 'Hayden'), h('button', { onclick: choose('rachel') }, 'Rachel')))));
    });
  }
  // the name button: switch person if the location guess got it wrong
  document.getElementById('me').addEventListener('click', () => {
    const other = myWho === 'rachel' ? 'hayden' : 'rachel';
    const close = () => modal.replaceChildren();
    const overlay = h('div', { class: 'overlay', onmousedown: (e) => { if (e.target === overlay) close(); } },
      h('div', { class: 'sheet', role: 'dialog' },
        h('h2', {}, `You’re playing as ${myName}`),
        h('div', { class: 'linkrow' },
          h('button', { class: 'ghost', onclick: close }, 'Keep'),
          h('button', { onclick: async () => { try { await setWho(other); location.reload(); } catch { toast('Could not switch, try again'); } } }, `I’m ${PEOPLE[other]}`))));
    modal.replaceChildren(overlay);
  });

  // start again at any point, once you have said you mean it
  const newBtn = document.getElementById('new');
  newBtn.addEventListener('click', () => {
    const close = () => modal.replaceChildren();
    const overlay = h('div', { class: 'overlay newgame', onmousedown: (e) => { if (e.target === overlay) close(); } },
      h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' },
        h('h2', {}, 'Start a new game?'),
        h('p', {}, 'This one ends for both of you, and you place new fleets. Your win counts are kept.'),
        h('div', { class: 'linkrow' },
          h('button', { class: 'ghost', onclick: close }, 'Keep playing'),
          h('button', { onclick: () => { send({ type: 'newGame' }); close(); } }, 'New game'))));
    modal.replaceChildren(overlay);
  });

  function makeBoard(onClick, onHover) {
    const cells = [];
    const grid = h('div', { class: 'grid' });
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const c = h('button', { class: 'cell', type: 'button', 'aria-label': LETTERS[x] + (y + 1) });
        if (onClick) c.addEventListener('click', () => onClick(x, y));
        if (onHover) {
          c.addEventListener('mouseenter', () => onHover(x, y));
          c.addEventListener('mouseleave', () => onHover(-1, -1));
        }
        if (!onClick) { c.tabIndex = -1; c.classList.add('static'); }
        cells.push(c);
        grid.append(c);
      }
    }
    const cols = h('div', { class: 'cols' }, [...LETTERS].map((l) => h('span', {}, l)));
    const rows = h('div', { class: 'rows' }, Array.from({ length: SIZE }, (_, i) => h('span', {}, String(i + 1))));
    const svg = (cls) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      el.setAttribute('viewBox', '0 0 1000 1000');
      el.setAttribute('class', cls);
      return el;
    };
    const sea = svg('sea'), ships = svg('ships');
    sea.innerHTML = Art.sea();
    grid.prepend(sea, ships);
    let drawn = '';
    // list: [{x, y, len, h, sunk}]; redraws only when something changed
    function setShips(list) {
      const k = JSON.stringify(list);
      if (k === drawn) return;
      drawn = k;
      ships.innerHTML = Art.fleet(withKinds(list));
    }
    return { el: h('div', { class: 'board-wrap' }, cols, rows, grid), grid, cells, setShips };
  }

  // the server only knows lengths, so the first three-long ship is the cruiser and the next the submarine
  function withKinds(list) {
    const free = FLEET.map((f) => ({ ...f }));
    return list.map((s) => {
      const i = free.findIndex((f) => f.len === s.len);
      return { ...s, kind: free.splice(i, 1)[0].name.toLowerCase() };
    });
  }

  // side-on pictures of a whole fleet, with the sunk ones going under
  function fleetRow(sunkLens) {
    const gone = [...sunkLens];
    return FLEET.map((f) => {
      const j = gone.indexOf(f.len);
      if (j !== -1) gone.splice(j, 1);
      return profile(f, j !== -1);
    });
  }
  function profile(f, sunk) {
    const t = document.createElement('template');
    t.innerHTML = Art.profile(f.name.toLowerCase(), sunk);
    return t.content.firstChild;
  }

  // ---------- connection ----------
  // /battleships is the standing game for the two of you; old /b/CODE links still work
  const path = location.pathname.match(/^\/b\/([A-Za-z0-9]{4,8})\/?$/);
  const roomId = /^\/battleships\/?$/.test(location.pathname) ? 'BATTLE' : path ? path[1].toUpperCase() : null;
  let ws = null;
  let S = null; // latest server state
  let retry = 0;
  let fatal = false;

  function connect() {
    if (fatal || (ws && ws.readyState <= 1)) return;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}/bs/ws`);
    ws.onopen = () => {
      retry = 0;
      connEl.hidden = true;
      ws.send(JSON.stringify({ type: 'join', room: roomId, id: myId, name: myName }));
    };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.type === 'state') onState(m);
      else if (m.type === 'restarted') { if (modal.querySelector('.newgame')) modal.replaceChildren(); toast(`${oppName()} started a new game`); }
      else if (m.type === 'error') {
        if (m.fatal) { fatal = true; showMessage('Can’t join this game', m.msg); }
        else toast(m.msg);
      }
    };
    ws.onclose = (e) => {
      if (fatal || e.code === 4000) {
        if (e.code === 4000) { fatal = true; showMessage('Opened in another tab', 'This game is now active in another tab or window.'); }
        return;
      }
      connEl.hidden = false;
      setTimeout(connect, Math.min(1000 * 2 ** retry++, 5000));
    };
  }
  const send = (o) => ws && ws.readyState === 1 && ws.send(JSON.stringify(o));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) connect(); });
  window.addEventListener('online', connect);

  // ---------- views ----------
  let view = ''; // which view is currently built
  let ui = null; // handle to update the current view in place

  function mount(name, node, handle) {
    view = name;
    ui = handle || null;
    app.replaceChildren(node);
  }

  function showMessage(title, text) {
    mount('msg', h('div', { class: 'card center' }, h('h2', {}, title), h('p', {}, text), h('a', { class: 'btn', href: '/' }, 'Back to all games')));
  }

  function waitingView() {
    mount('waiting', h('div', { class: 'card' },
      h('h2', {}, `Waiting for ${otherName()}`),
      h('p', {}, `The game starts as soon as ${otherName()} opens Battleships. Keep this tab open, or come back later.`),
      h('p', { class: 'note', style: 'margin-top:14px' }, h('span', { class: 'pulse' }), 'Waiting for opponent…'),
    ));
  }

  // ----- placement -----
  function placingView() {
    let placed = []; // {x,y,len,h}
    let selected = 0; // index into FLEET
    let horiz = true;
    let hover = null;
    const slotUsed = []; // which FLEET slot each placed ship used

    const board = makeBoard((x, y) => onCell(x, y), (x, y) => { hover = x < 0 ? null : { x, y }; paint(); });
    const tray = h('div', { class: 'tray' });
    const status = h('p', { class: 'note' });
    const rotateBtn = h('button', { class: 'ghost', onclick: () => { horiz = !horiz; paint(); } }, '');
    const randomBtn = h('button', { class: 'ghost', onclick: randomize }, 'Randomise');
    const clearBtn = h('button', { class: 'ghost', onclick: () => { placed = []; slotUsed.length = 0; selected = 0; paint(); } }, 'Clear');
    const readyBtn = h('button', { onclick: ready }, 'Ready');

    function fit(x, y, len, hz) {
      // shift the ship back inside the grid so a tap near the edge still works
      if (hz) x = Math.min(x, SIZE - len); else y = Math.min(y, SIZE - len);
      return { x: Math.max(0, x), y: Math.max(0, y), len, h: hz };
    }
    function collides(ship, ignore) {
      const taken = new Set(placed.filter((p) => p !== ignore).flatMap((p) => cellsOf(p).map(([cx, cy]) => key(cx, cy))));
      return cellsOf(ship).some(([cx, cy]) => taken.has(key(cx, cy)));
    }
    function nextFree() {
      for (let i = 0; i < FLEET.length; i++) if (!slotUsed.includes(i)) return i;
      return -1;
    }
    function onCell(x, y) {
      const hit = placed.findIndex((p) => cellsOf(p).some(([cx, cy]) => cx === x && cy === y));
      if (hit !== -1) { // tapping a placed ship picks it up again
        const [s] = placed.splice(hit, 1);
        const slot = slotUsed.splice(hit, 1)[0];
        selected = slot;
        horiz = s.h;
        return paint();
      }
      if (selected < 0) return;
      const ship = fit(x, y, FLEET[selected].len, horiz);
      if (collides(ship)) return toast('Ships can’t overlap');
      placed.push(ship);
      slotUsed.push(selected);
      selected = nextFree();
      paint();
    }
    function randomize() {
      for (let attempt = 0; attempt < 200; attempt++) {
        const out = [];
        const taken = new Set();
        let ok = true;
        for (const f of FLEET) {
          let done = false;
          for (let t = 0; t < 100 && !done; t++) {
            const hz = Math.random() < 0.5;
            const s = { x: Math.floor(Math.random() * (hz ? SIZE - f.len + 1 : SIZE)), y: Math.floor(Math.random() * (hz ? SIZE : SIZE - f.len + 1)), len: f.len, h: hz };
            const cs = cellsOf(s).map(([cx, cy]) => key(cx, cy));
            if (cs.some((c) => taken.has(c))) continue;
            cs.forEach((c) => taken.add(c));
            out.push(s);
            done = true;
          }
          if (!done) { ok = false; break; }
        }
        if (ok) {
          placed = out;
          slotUsed.length = 0;
          FLEET.forEach((_, i) => slotUsed.push(i));
          selected = -1;
          return paint();
        }
      }
    }
    function ready() {
      if (placed.length !== FLEET.length) return;
      send({ type: 'place', ships: placed });
    }

    function paint() {
      const occ = new Map();
      placed.forEach((p) => cellsOf(p).forEach(([cx, cy]) => occ.set(key(cx, cy), true)));
      let prev = new Set();
      let bad = false;
      if (hover && selected >= 0 && !occ.has(key(hover.x, hover.y))) {
        const ship = fit(hover.x, hover.y, FLEET[selected].len, horiz);
        prev = new Set(cellsOf(ship).map(([cx, cy]) => key(cx, cy)));
        bad = collides(ship);
      }
      board.setShips(placed);
      board.cells.forEach((c, i) => {
        c.className = 'cell' + (occ.has(i) ? ' ship' : '') + (prev.has(i) ? (bad ? ' prev-bad' : ' prev') : '');
      });
      tray.replaceChildren(...FLEET.map((f, i) => h('button', {
        class: 'ship-btn' + (selected === i ? ' active' : '') + (slotUsed.includes(i) ? ' done' : ''),
        disabled: slotUsed.includes(i),
        onclick: () => { selected = i; paint(); },
      }, profile(f, false), f.name)));
      rotateBtn.textContent = horiz ? 'Direction: across' : 'Direction: down';
      rotateBtn.disabled = selected < 0;
      const left = FLEET.length - placed.length;
      readyBtn.disabled = left > 0;
      status.textContent = left > 0
        ? `Pick a ship, then tap the grid to place it (${left} left). Tap a placed ship to pick it back up.`
        : 'Fleet in position. Tap Ready when you’re happy with it.';
      oppLine();
    }

    const oppNote = h('p', { class: 'note' });
    function oppLine() {
      if (!S) return;
      oppNote.textContent = !S.oppConnected ? `${oppName()} is offline right now.` : S.ready[1] ? `${oppName()} is ready and waiting for you.` : `${oppName()} is placing their fleet…`;
    }

    mount('placing', h('div', { class: 'place' },
      h('div', { class: 'boardcol' }, board.el),
      h('div', { class: 'sheetlike' },
        h('h2', {}, 'Place your fleet'),
        status, tray,
        h('div', { class: 'actions', style: 'margin:14px 0' }, rotateBtn, randomBtn, clearBtn),
        readyBtn, oppNote,
      ),
    ), { refresh: oppLine });
    paint();
  }

  function placedWaitingView() {
    const own = makeBoard(null);
    own.setShips(S.myShips);
    const dog = Art.dog();
    dog.signal('dance');
    own.grid.parentElement.classList.add('locked');
    const note = h('p', {});
    function paint() {
      const occ = new Set(S.myShips.flatMap((s) => cellsOf(s).map(([x, y]) => key(x, y))));
      own.cells.forEach((c, i) => (c.className = 'cell static' + (occ.has(i) ? ' ship' : '')));
      note.textContent = S.oppConnected ? `Waiting for ${oppName()} to finish placing their fleet…` : `${oppName()} is offline. The game continues when they come back.`;
    }
    mount('placed', h('div', { class: 'place' },
      h('div', { class: 'boardcol locked' }, own.el),
      h('div', { class: 'sheetlike' }, dog.el, h('h2', {}, 'Fleet locked in'), note, h('p', { class: 'note' }, h('span', { class: 'pulse' }), 'Waiting…')),
    ), { refresh: paint });
    paint();
  }

  // ----- battle -----
  function battleView() {
    let sel = null;
    const target = makeBoard((x, y) => onTarget(x, y));
    target.el.classList.add('target');
    const own = makeBoard(null);
    own.el.classList.add('locked');
    const statusMsg = h('div', { class: 'msg' });
    const statusSub = h('div', { class: 'sub' });
    const score = h('div', { class: 'score' });
    const dog = Art.dog();
    const aim = h('div', { class: 'aim', 'aria-hidden': 'true' });
    const status = h('div', { class: 'status' }, h('div', { class: 'lookout' }, dog.el, aim), h('div', { class: 'words', 'aria-live': 'polite' }, statusMsg, statusSub));
    const overBox = h('div', { hidden: true });
    const fireBtn = h('button', { onclick: fire }, 'Fire');
    const fireBar = h('div', { class: 'fire-bar' }, fireBtn);
    const enemyFleet = h('span', { class: 'fleetrow' });
    const myFleet = h('span', { class: 'fleetrow' });

    function onTarget(x, y) {
      if (S.phase !== 'playing' || S.turn !== S.you) return toast(S.phase === 'over' ? 'The game is over' : 'Wait for your turn');
      if (S.myShots.some((s) => s.x === x && s.y === y)) return;
      if (sel && sel.x === x && sel.y === y) return fire(); // second tap confirms
      sel = { x, y };
      paint();
    }
    function fire() {
      if (!sel || S.phase !== 'playing' || S.turn !== S.you) return;
      send({ type: 'fire', x: sel.x, y: sel.y });
      sel = null;
      fireBtn.disabled = true;
    }

    const report = (s, who) => (s ? `${who} ${s.hit ? 'hit' : 'missed'} at ${LETTERS[s.x]}${s.y + 1}.` : '');

    function paint(prevS) {
      const mine = S.phase === 'playing' && S.turn === S.you;
      const over = S.phase === 'over';
      // target board
      const shots = new Map(S.myShots.map((s) => [key(s.x, s.y), s]));
      const sunk = new Set(S.oppSunk.flatMap((s) => cellsOf(s).map(([x, y]) => key(x, y))));
      const reveal = new Set((S.oppShips || []).flatMap((s) => cellsOf(s).map(([x, y]) => key(x, y))));
      target.setShips([...S.oppSunk.map((s) => ({ ...s, sunk: true })), ...(S.oppShips || []).filter((s) => !S.oppSunk.some((d) => d.x === s.x && d.y === s.y))]);
      const lastMine = S.myShots[S.myShots.length - 1];
      target.cells.forEach((c, i) => {
        const s = shots.get(i);
        let cls = 'cell';
        if (s) cls += s.hit ? (sunk.has(i) ? ' hit sunk' : ' hit') : ' miss';
        else if (reveal.has(i)) cls += ' reveal';
        if (sel && key(sel.x, sel.y) === i) cls += ' sel';
        else if (sel && (sel.x === i % SIZE || sel.y === Math.floor(i / SIZE))) cls += ' bearing';
        if (lastMine && key(lastMine.x, lastMine.y) === i && (!prevS || prevS.myShots.length !== S.myShots.length)) cls += ' last';
        c.className = cls;
      });
      // own board
      const occ = new Set(S.myShips.flatMap((s) => cellsOf(s).map(([x, y]) => key(x, y))));
      const inc = new Map(S.oppShots.map((s) => [key(s.x, s.y), s]));
      const isDown = (s) => cellsOf(s).every(([x, y]) => inc.get(key(x, y))?.hit);
      const mySunk = new Set(S.myShips.filter(isDown).flatMap((s) => cellsOf(s).map(([x, y]) => key(x, y))));
      own.setShips(S.myShips.map((s) => ({ ...s, sunk: isDown(s) })));
      const lastOpp = S.oppShots[S.oppShots.length - 1];
      own.cells.forEach((c, i) => {
        const s = inc.get(i);
        let cls = 'cell static';
        if (occ.has(i)) cls += ' ship';
        if (s) cls += s.hit ? (mySunk.has(i) ? ' hit sunk' : ' hit') : ' miss';
        if (lastOpp && key(lastOpp.x, lastOpp.y) === i && (!prevS || prevS.oppShots.length !== S.oppShots.length)) cls += ' last';
        c.className = cls;
      });
      // fleets remaining
      enemyFleet.replaceChildren(...fleetRow(S.oppSunk.map((s) => s.len)));
      myFleet.replaceChildren(...fleetRow(S.myShips.filter(isDown).map((s) => s.len)));

      // status
      status.classList.toggle('mine', mine);
      score.textContent = `You ${S.wins[0]} – ${S.wins[1]} ${oppName()}`;
      if (over) {
        statusMsg.textContent = S.winner === S.you ? 'You sank their fleet!' : 'Your fleet was sunk';
        statusSub.textContent = '';
      } else if (mine) {
        statusMsg.textContent = 'Your turn';
        statusSub.textContent = sel ? 'Tap the target again or press Fire' : (report(lastOpp, oppName()) + ' Tap a square to aim.').trim();
      } else {
        statusMsg.textContent = S.oppConnected ? `${oppName()} is aiming…` : `${oppName()} is offline`;
        statusSub.textContent = S.oppConnected ? report(lastMine, 'You') : 'The game continues when they come back';
      }
      aim.textContent = mine && sel ? LETTERS[sel.x] + (sel.y + 1) : '';
      dog.signal(over ? (S.winner === S.you ? 'cheer' : 'rest') : !mine ? 'dance' : sel ? LETTERS[sel.x] + (sel.y + 1) : 'rest');
      // haptics on state changes
      if (prevS && S.oppShots.length > prevS.oppShots.length) buzz(S.oppShots[S.oppShots.length - 1].hit ? [60, 40, 60] : 20);
      if (prevS && S.myShots.length > prevS.myShots.length && S.myShots[S.myShots.length - 1].hit) buzz(40);

      fireBar.hidden = over;
      fireBtn.disabled = !(mine && sel);
      fireBtn.textContent = sel ? `Fire at ${LETTERS[sel.x]}${sel.y + 1}` : 'Fire';

      // game over
      overBox.hidden = !over;
      if (over && prevS && prevS.phase !== 'over') scrollTo({ top: 0, behavior: 'smooth' }); // phones may be down at the boards
      if (over) {
        const won = S.winner === S.you;
        const rb = h('button', { onclick: () => send({ type: 'rematch' }), disabled: S.rematch[0] }, S.rematch[0] ? `Waiting for ${oppName()}…` : 'Rematch');
        overBox.replaceChildren(h('div', { class: 'over ' + (won ? 'win' : 'lose') },
          h('h2', {}, won ? 'Victory' : 'Defeat'),
          h('p', {}, S.rematch[1] && !S.rematch[0] ? `${oppName()} wants a rematch.` : S.rematch[0] ? 'Rematch requested.' : 'Fresh fleets. The other player starts first.'),
          h('div', { class: 'actions' }, rb),
        ));
      }
    }

    mount('battle', h('div', { class: 'battle' },
      h('div', { class: 'bridge' }, status, overBox, fireBar),
      h('section', { class: 'panel enemy' }, h('h3', {}, `${oppName()}’s waters`), target.el, enemyFleet),
      h('section', { class: 'panel own' }, h('h3', {}, 'Your fleet'), own.el, myFleet, score),
    ), { refresh: paint });
    paint(null);
  }

  // ---------- state routing ----------
  function onState(next) {
    const prev = S;
    S = next;
    newBtn.hidden = S.phase === 'waiting' || (S.phase === 'placing' && !S.ready[0] && !S.ready[1]); // nothing to start over yet
    let want;
    if (S.phase === 'waiting') want = 'waiting';
    else if (S.phase === 'placing') want = S.ready[0] ? 'placed' : 'placing';
    else want = 'battle';
    if (want !== view) {
      if (want === 'waiting') waitingView();
      else if (want === 'placing') placingView();
      else if (want === 'placed') placedWaitingView();
      else battleView();
    } else if (ui && ui.refresh) ui.refresh(prev);
    // keep the page title informative when the tab is in the background
    document.title = S.phase === 'playing' && S.turn === S.you ? 'Your turn · Battleships' : 'Battleships';
  }

  if (!roomId) location.replace('/');
  else {
    document.title = 'Battleships';
    app.replaceChildren(h('p', { class: 'center note' }, 'Joining…'));
    ensureWho().then(connect);
  }
})();
