(() => {
  'use strict';

  /* ================= utilities ================= */
  const $ = (s, r = document) => r.querySelector(s);
  const app = $('#app');

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      e.append(kid.nodeType ? kid : document.createTextNode(kid));
    }
    return e;
  }

  const store = {
    get(k, d) {
      try {
        const v = localStorage.getItem(k);
        return v == null ? d : JSON.parse(v);
      } catch { return d; }
    },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const session = {
    get(k, d) { try { const v = sessionStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  const ICONS = {
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="m17 9-6 6m0-6 6 6"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    dice: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><g fill="currentColor" stroke="none"><circle cx="8.5" cy="8.5" r="1.6"/><circle cx="15.5" cy="8.5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="8.5" cy="15.5" r="1.6"/><circle cx="15.5" cy="15.5" r="1.6"/></g></svg>',
    eye: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.6 3.6M6.2 6.2C3.6 7.9 2 12 2 12s3.6 7 10 7c1.9 0 3.5-.6 4.9-1.4M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/></svg>',
  };
  const icon = (n) => h('span', { html: ICONS[n], style: 'display:inline-flex' });

  function toast(text) {
    const el = h('div', { class: 'toast' }, text);
    $('#toasts').append(el);
    setTimeout(() => el.remove(), 2100);
  }

  const fmt = (ms) => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  /* ================= local data ================= */
  const K = { name: 'duelle.name', id: 'duelle.id', words: 'duelle.words', history: 'duelle.history', hideMine: 'duelle.hideMine' };

  let myId = store.get(K.id, null);
  if (!myId) {
    myId = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^A-Za-z0-9-]/g, '');
    store.set(K.id, myId);
  }
  // Who you are (Hayden or Rachel) lives in the site cookie; /api/me reads it.
  const PEOPLE = { hayden: 'Hayden', rachel: 'Rachel' };
  let myWho = null;
  let myName = '';
  const otherName = () => (myWho === 'rachel' ? PEOPLE.hayden : myWho === 'hayden' ? PEOPLE.rachel : 'your opponent');
  async function setWho(who) {
    const r = await fetch('/api/me', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ who }) });
    if (!r.ok) throw new Error('could not save');
    myWho = who;
    myName = PEOPLE[who];
    store.set(K.name, myName);
  }
  let myWords = store.get(K.words, []);
  // Every word you lock in for an opponent lands here (most recent first), whether or not it is in your list.
  let myHistory = store.get(K.history, []).filter((x) => x && typeof x.w === 'string');
  function recordHistory(w) {
    const prev = myHistory.find((x) => x.w === w);
    myHistory = [{ w, n: (prev ? prev.n : 0) + 1, t: Date.now() }, ...myHistory.filter((x) => x.w !== w)].slice(0, 100);
    store.set(K.history, myHistory);
  }
  // Word lists for the current word length (the room's 5/6 letter setting). LISTS caches each length.
  let LEN = 5;
  let WORDS = null; // may be guessed
  let TARGETS = null; // may be chosen as a secret word (no plurals)
  let ANSWERS = [];
  const LISTS = {};
  const loading = {};

  function useLength(len) {
    LEN = len;
    ({ words: WORDS, targets: TARGETS, answers: ANSWERS } = LISTS[len]);
  }

  async function loadWords(len = 5) {
    if (!LISTS[len]) await (loading[len] = loading[len] || fetchLists(len).finally(() => delete loading[len]));
    if (!WORDS) useLength(len);
  }

  async function fetchLists(len) {
    const sfx = len === 5 ? '' : String(len);
    for (let i = 0; i < 4; i++) {
      try {
        const [a, b, c] = await Promise.all([fetch(`/words${sfx}.txt`), fetch(`/answers${sfx}.txt`), fetch(`/targets${sfx}.txt`)]);
        if (!a.ok || !b.ok || !c.ok) throw new Error('bad status');
        LISTS[len] = {
          words: new Set((await a.text()).split('\n').filter(Boolean)),
          answers: (await b.text()).split('\n').filter(Boolean),
          targets: new Set((await c.text()).split('\n').filter(Boolean)),
        };
        // the saved list holds words to use as secret words: valid and not plurals
        const clean = myWords.filter((w) => w.length !== len || LISTS[len].targets.has(w));
        if (clean.length !== myWords.length) { myWords = clean; store.set(K.words, myWords); }
        return;
      } catch { await new Promise((r) => setTimeout(r, 800 * (i + 1))); }
    }
    throw new Error('Could not load the word list');
  }

  /* ================= modal ================= */
  let modalOpen = false;
  function openModal(content, { dismissable = true, onClose } = {}) {
    const root = $('#modal');
    const close = () => { root.replaceChildren(); modalOpen = false; onClose && onClose(); };
    const overlay = h('div', { class: 'overlay', onmousedown: (e) => { if (dismissable && e.target === overlay) close(); } }, h('div', { class: 'sheet', role: 'dialog' }, content(close)));
    root.replaceChildren(overlay);
    modalOpen = true;
    return close;
  }

  // Load who you are; if the site could not guess, ask once (Hayden or Rachel).
  async function ensureWho() {
    try {
      const me = await (await fetch('/api/me', { cache: 'no-store' })).json();
      if (me.who) { myWho = me.who; myName = me.name; store.set(K.name, myName); return; }
    } catch {}
    await new Promise((resolve) => {
      openModal((close) => {
        const choose = (who) => async () => { try { await setWho(who); close(); resolve(); } catch { toast('Could not save, try again'); } };
        return [
          h('h2', {}, 'Who’s playing?'),
          h('div', { class: 'row-btns' }, h('button', { class: 'btn primary', onclick: choose('hayden') }, 'Hayden'), h('button', { class: 'btn primary', onclick: choose('rachel') }, 'Rachel')),
        ];
      }, { dismissable: false });
    });
  }

  /* ---------- word list manager (profile) ---------- */
  function openProfile(onChange) {
    openModal((close) => {
      // you are Hayden or Rachel; the switch is for when the location guess got it wrong
      const other = myWho === 'rachel' ? 'hayden' : 'rachel';
      const nameIn = h('div', { class: 'row-btns', style: 'align-items:center;justify-content:space-between' },
        h('b', { style: 'font-size:18px' }, myName),
        h('button', { class: 'btn small', onclick: async () => {
          try { await setWho(other); } catch { return toast('Could not switch, try again'); }
          // games take your name when you join, so start this page again as the other person
          location.reload();
        } }, `I’m ${PEOPLE[other]}`));

      const msg = h('div', { class: 'msg' });
      const addIn = h('input', { class: 'input word-in', maxlength: 6, placeholder: 'crane', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done' });
      const addBtn = h('button', { class: 'btn primary small', style: 'height:46px', disabled: true, onclick: () => add() }, 'Add');
      const listBox = h('div', { class: 'chips' });
      const count = h('span');

      const renderList = () => {
        count.textContent = myWords.length ? `${myWords.length}` : '';
        listBox.replaceChildren(...myWords.map((w) => h('span', { class: 'chip' }, w, h('button', { class: 'x', 'aria-label': 'Remove ' + w, onclick: () => { myWords = myWords.filter((x) => x !== w); store.set(K.words, myWords); renderList(); onChange && onChange('words'); } }, '✕'))));
      };
      // the list holds 5- and 6-letter words; a 5-letter word validates the moment its fifth letter goes in,
      // but "not in word list" waits for a sixth letter since the word may not be finished
      loadWords(6).then(() => check()).catch(() => {});
      const check = () => {
        const w = addIn.value;
        let state = '', text = '';
        const L = LISTS[w.length];
        if ((w.length === 5 || w.length === 6) && L) {
          if (!L.words.has(w)) { if (w.length === 6 || !LISTS[6]) { state = 'bad'; text = 'Not in word list'; } }
          else if (!L.targets.has(w)) { state = 'bad'; text = 'No plurals'; }
          else if (myWords.includes(w)) { state = 'bad'; text = 'Already in your list'; }
          else state = 'good';
        }
        addIn.classList.toggle('bad', state === 'bad');
        addIn.classList.toggle('good', state === 'good');
        msg.className = 'msg' + (state ? ' ' + state : '');
        msg.textContent = text;
        addBtn.disabled = state !== 'good';
        return state === 'good';
      };
      addIn.addEventListener('input', () => {
        const v = addIn.value.toLowerCase().replace(/[^a-z]/g, '').slice(0, 6);
        if (v !== addIn.value) addIn.value = v;
        check();
      });
      const add = () => {
        if (!check()) return;
        myWords.push(addIn.value);
        store.set(K.words, myWords);
        addIn.value = '';
        check();
        renderList();
        renderHist();
        onChange && onChange('words');
        addIn.focus();
      };
      addIn.addEventListener('keydown', (e) => e.key === 'Enter' && add());
      const histBox = h('div', { class: 'chips' });
      const histWrap = h('div');
      const renderHist = () => {
        histWrap.hidden = !myHistory.length;
        histBox.replaceChildren(...myHistory.map((x) => {
          const saved = myWords.includes(x.w);
          return h('span', { class: 'chip' + (saved ? ' on' : '') }, x.w + (x.n > 1 ? ` ×${x.n}` : ''),
            saved ? null : h('button', { class: 'x', 'aria-label': 'Add ' + x.w + ' to my list', onclick: () => { myWords.push(x.w); store.set(K.words, myWords); renderList(); renderHist(); check(); onChange && onChange('words'); } }, '＋'));
        }));
      };
      histWrap.append(
        h('div', { class: 'label-sm' }, 'History',
          h('button', { class: 'linkish', style: 'float:right;font-size:12px;text-transform:none;letter-spacing:0', onclick: () => { myHistory = []; store.set(K.history, myHistory); renderHist(); onChange && onChange('words'); } }, 'Clear')),
        h('div', { style: 'max-height:22dvh;overflow-y:auto' }, histBox));
      renderList();
      renderHist();
      return [
        h('h2', {}, 'You', h('button', { class: 'iconbtn', onclick: close, 'aria-label': 'Close' }, icon('x'))),
        h('div', { class: 'label-sm', style: 'margin-top:0' }, 'Playing as'),
        nameIn,
        h('div', { class: 'label-sm' }, 'My words ', count),
        h('div', { class: 'join', style: 'margin:0' }, addIn, addBtn),
        msg,
        h('div', { style: 'margin-top:10px;max-height:24dvh;overflow-y:auto' }, listBox),
        histWrap,
      ];
    });
  }

  /* ================= confetti ================= */
  const cv = $('#confetti');
  const cx = cv.getContext('2d');
  let parts = [];
  let raf = 0;
  function confetti() {
    cv.width = innerWidth * devicePixelRatio;
    cv.height = innerHeight * devicePixelRatio;
    const colors = ['#8b5cf6', '#ec4899', '#2fbf71', '#f5b82e', '#38bdf8', '#ffffff'];
    for (let i = 0; i < 160; i++) {
      parts.push({
        x: innerWidth / 2 + (Math.random() - 0.5) * 120, y: innerHeight * 0.55,
        vx: (Math.random() - 0.5) * 16, vy: -8 - Math.random() * 12,
        s: 5 + Math.random() * 7, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
        c: colors[(Math.random() * colors.length) | 0], life: 0,
      });
    }
    if (!raf) raf = requestAnimationFrame(tickConfetti);
  }
  function tickConfetti() {
    cx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    cx.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter((p) => p.y < innerHeight + 30 && p.life < 240);
    for (const p of parts) {
      p.life++; p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c;
      cx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6); cx.restore();
    }
    raf = parts.length ? requestAnimationFrame(tickConfetti) : 0;
    if (!parts.length) cx.clearRect(0, 0, innerWidth, innerHeight);
  }

  /* ================= home (every game on the site) ================= */
  // a corner of the board: GO plus the brown and dark-blue sites either side
  const MONO_ART = '<svg viewBox="0 0 70 70" width="70" height="70" aria-hidden="true">' +
    '<rect width="70" height="70" fill="#f6f1e4"/>' +
    '<rect x="0" y="0" width="70" height="70" fill="#e9e1f7"/><rect x="0" y="0" width="70" height="70" fill="none"/>' +
    '<rect x="22" y="0" width="48" height="22" fill="#f6f1e4"/><rect x="0" y="22" width="22" height="48" fill="#f6f1e4"/><rect x="22" y="22" width="48" height="48" fill="#f6f1e4"/>' +
    '<rect x="0" y="0" width="22" height="22" fill="#f6f1e4"/>' +
    '<g stroke="#1d1a33" stroke-opacity=".45" stroke-width="1"><path d="M22 0V70M0 22H70M46 0V22M0 46H22"/></g>' +
    '<rect x="22" y="15" width="24" height="7" fill="#8a5a3c"/><rect x="46" y="15" width="24" height="7" fill="#8a5a3c"/>' +
    '<rect x="15" y="22" width="7" height="24" fill="#1f4fa3"/><rect x="15" y="46" width="7" height="24" fill="#1f4fa3"/>' +
    '<rect x="22" y="22" width="48" height="48" fill="#efe7f9"/>' +
    '<text x="46" y="54" font-family="Arial Black,sans-serif" font-size="20" font-weight="900" fill="#e0322f" text-anchor="middle" transform="rotate(-45 46 46)">GO</text>' +
    '<circle cx="11" cy="11" r="6" fill="#8b5cf6"/><circle cx="11" cy="11" r="2.4" fill="#fff"/></svg>';
  // a dazzle-painted battleship (the same look as public/battleships/art.js)
  const BS_ART = '<svg viewBox="0 0 70 70" width="70" height="70" aria-hidden="true"><rect width="70" height="70" fill="#a9cdc9"/>' +
    '<path d="M40 0H70V30z" fill="#ff5a2b"/><path d="M0 52h70v18H0z" fill="#0d5561"/><path d="M6 64l5-4 5 4M27 64l5-4 5 4M48 64l5-4 5 4" fill="none" stroke="#f6f0df" stroke-opacity=".5" stroke-width="2"/>' +
    '<clipPath id="bs-hull"><path d="M4 36H66L57 55H9zM17 36V19h8v17zM30 36V19h8v17zM43 36V24h3V8h3v16h8v12z"/></clipPath>' +
    '<g clip-path="url(#bs-hull)"><path d="M0 0h70v70H0z" fill="#f6f0df"/><path d="M-4 0h7l10 36-10 34h-7L6 36zM12 0h7l10 36-10 34h-7l10-34zM28 0h7l10 36-10 34h-7l10-34z" fill="#12130f"/><path d="M46 0h30v70H46l10-34z" fill="#ffc91f"/></g>' +
    '<path d="M4 36H66L57 55H9zM17 36V19h8v17M30 36V19h8v17M43 36V24h3V8h3v16h8v12" fill="none" stroke="#12130f" stroke-width="2.5" stroke-linejoin="round"/></svg>';

  // the dancing dog in a sandstone window (the same drawing as public/pink-city/art.js)
  const PINK_ART = '<svg viewBox="0 0 70 70" width="70" height="70" aria-hidden="true"><rect width="70" height="70" fill="#dd6f61"/>' +
    '<g transform="translate(2 1) scale(.66)"><path d="M9 106V48c0-7 3-9 7-10-1-8 3-13 10-14 0-7 5-11 11-10 2-6 8-7 13-12 5 5 11 6 13 12 6-1 11 3 11 10 7 1 11 6 10 14 4 1 7 3 7 10v58z" fill="#6a59c9" stroke="#fff6e3" stroke-width="4"/></g>' +
    '<g transform="translate(9 19) scale(.52)" fill="#fff" stroke="#35102e" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M71 72c8 1 13-2 15-9M35 62c-9-1-15-7-17-15M66 62c9-1 15-7 17-15" fill="none"/><path d="M38 84l-3 10h10l2-8M60 84l3 10H53l-2-8M33 54c-5 12-6 24 1 31 7 6 26 6 33 0 7-7 6-19 1-31z"/>' +
    '<path d="M50 12c-18 0-26 11-26 24s9 22 26 22 26-9 26-22-8-24-26-24z"/><path d="M35 15c-13 1-20 11-20 23 0 7 6 9 10 5 5-6 5-19 10-28zM65 15c13 1 20 11 20 23 0 7-6 9-10 5-5-6-5-19-10-28z" fill="#35102e"/>' +
    '<g fill="#35102e" stroke="none"><circle cx="41" cy="35" r="3.6"/><circle cx="59" cy="35" r="3.6"/><ellipse cx="50" cy="42" rx="4.5" ry="3.4"/></g></g></svg>';

  // a doughnut float in the big pool (the same look as public/doggy-paddle/art.js)
  const PADDLE_ART = '<svg viewBox="0 0 70 70" width="70" height="70" aria-hidden="true"><rect width="70" height="70" fill="#1cb4d3"/>' +
    '<path d="M0 20L14 12L26 0M14 12L20 30L0 46M70 14L54 8L46 0M70 50L58 60L60 70M58 60L38 66L20 58L0 66" fill="none" stroke="#d8f8fb" stroke-width="2"/>' +
    '<g transform="rotate(-8 35 35)"><rect x="11" y="15" width="52" height="52" rx="19" fill="#0b4678" opacity=".3"/><rect x="9" y="9" width="52" height="52" rx="19" fill="#e9a55c"/><rect x="12" y="12" width="46" height="46" rx="16" fill="#ff9cc4"/>' +
    '<g stroke-width="2" stroke-linecap="round"><path d="M17 27l2-3M30 15l3 1M53 42l1 3M36 55l3-1" stroke="#fff"/><path d="M45 16l2 2M15 42l2 3" stroke="#ffd23f"/><path d="M54 27l1 3M24 54l3 1" stroke="#22b8d6"/></g>' +
    '<g stroke="#fff" stroke-width="1.5"><rect x="20" y="20" width="14.500" height="14.500" rx="3" fill="#ffc81f"/><rect x="35.500" y="20" width="14.500" height="14.500" rx="3" fill="#1d3f94"/><rect x="20" y="35.500" width="14.500" height="14.500" rx="3" fill="#12804f"/><rect x="35.500" y="35.500" width="14.500" height="14.500" rx="3" fill="#e8432f"/></g></g></svg>';

  // a crowned dancing dog on a gingham blanket
  const PAW_ART = '<svg viewBox="0 0 70 70" width="70" height="70" aria-hidden="true"><rect width="70" height="70" fill="#fff6e4"/>' +
    '<path d="M0 0h10v70H0zM20 0h10v70H20zM40 0h10v70H40zM60 0h10v70H60z" fill="#d9342b" opacity=".45"/><path d="M0 0h70v10H0zM0 20h70v10H0zM0 40h70v10H0zM0 60h70v10H0z" fill="#d9342b" opacity=".45"/>' +
    '<g transform="translate(8 9) scale(.54)" fill="#fff" stroke="#1b1a20" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M66 66q16-4 20-20M34 66q-16-4-20-20" fill="none"/><path d="M50 84v18M58 84l14 10" fill="none"/><path d="M36 58q-3 20 14 22 17-2 14-22z"/>' +
    '<path d="M50 14c-18 0-26 10-26 23s9 21 26 21 26-8 26-21-8-23-26-23z"/><path d="M34 17c-13 1-20 11-20 22 0 7 6 9 10 5 5-6 5-18 10-27zM66 17c13 1 20 11 20 22 0 7-6 9-10 5-5-6-5-18-10-27z" fill="#1b1a20"/>' +
    '<path d="M37 15L34-4l10 8 6-11 6 11 10-8-3 19z" fill="#f3b93f"/><path d="M34 70q-16 6-18 16 8 5 14 0 7 6 13 1 7 5 14 0 7 5 13-1 6 5 14 0-2-10-18-16-16 7-32 0z" fill="#f0348c"/>' +
    '<g fill="#1b1a20" stroke="none"><circle cx="41" cy="36" r="3.6"/><circle cx="59" cy="36" r="3.6"/><ellipse cx="50" cy="43" rx="4.500" ry="3.400"/></g></g></svg>';

  // a stack of iced biscuits on a yellow gingham cloth
  const CRUMB_ART = '<svg viewBox="0 0 70 70" width="70" height="70" aria-hidden="true"><rect width="70" height="70" fill="#fff6d6"/>' +
    '<path d="M0 0h14v70H0zM28 0h14v70H28zM56 0h14v70H56z" fill="#ffc414" opacity=".6"/><path d="M0 0h70v14H0zM0 28h70v14H0zM0 56h70v14H0z" fill="#ffc414" opacity=".6"/>' +
    '<ellipse cx="38" cy="58" rx="25" ry="7" fill="#a87400" opacity=".3"/>' +
    [[49, '#f0428c'], [35, '#7440c9']].map(([y, c]) => `<rect x="11" y="${y}" width="48" height="6.500" rx="3.200" fill="#c98a45"/><rect x="10" y="${y - 4}" width="50" height="5" rx="2.500" fill="${c}"/><rect x="11" y="${y - 9}" width="48" height="6.500" rx="3.200" fill="#e2a455"/>`).join('') +
    '<ellipse cx="35" cy="26" rx="24" ry="11" fill="#e2a455"/><ellipse cx="35" cy="24.500" rx="19.500" ry="8.500" fill="#7440c9"/>' +
    '<path transform="translate(35 24.500) scale(1 .7)" d="M-6-2.500C-7-9-15-6-12 0c-3 6 5 9 6 2.500H6C7 9 15 6 12 0c3-6-5-9-6-2.500z" fill="#fffaf0"/></svg>';

  // a bubble bath with a duck in it (the same look as public/not-the-bath/art.js)
  const BATH_ART = '<svg viewBox="0 0 100 100" width="70" height="70" aria-hidden="true"><rect width="100" height="100" fill="#ff4f86"/>' +
    '<path d="M84 52V20c0-10-16-11-17-1" fill="none" stroke="#2f55e6" stroke-width="5"/><path d="M57 19h20l4 8H53z" fill="#2f55e6"/><path d="M58 32l-1 8M66 32v8M75 32l1 8" stroke="#fff" stroke-width="2.500"/>' +
    '<path d="M18 88c-7 1-9 8-3 9 6 0 9-5 10-11zM82 88c7 1 9 8 3 9-6 0-9-5-10-11z" fill="#ffe02e"/><path d="M10 54h80c0 23-8 36-22 36H32C18 90 10 77 10 54z" fill="#fff"/><path d="M52 90h16c14 0 22-13 22-36H74c0 18-7 30-22 36z" fill="#bccaff"/>' +
    '<rect x="5" y="49" width="90" height="8" rx="4" fill="#2f55e6"/><g fill="#fff"><circle cx="20" cy="43" r="8"/><circle cx="33" cy="40" r="10"/><circle cx="47" cy="45" r="7"/><circle cx="13" cy="28" r="4"/><circle cx="26" cy="20" r="5"/></g>' +
    '<path d="M62 46c2-6 7-6 8-3 5-1 9 1 8 5-1 4-14 4-16-2z" fill="#ffe02e"/><circle cx="64" cy="40" r="5" fill="#ffe02e"/><path d="M59 40l-6 1 6 2z" fill="#21186f"/></svg>';

  async function home() {
    document.title = 'Dancing Dog';
    await ensureWho();
    const start = async (btn, url, prefix) => {
      btn.disabled = true;
      try {
        const r = await fetch(url, { method: 'POST' });
        const { code } = await r.json();
        if (!code) throw 0;
        location.href = prefix + code;
      } catch { toast('Could not create a game, try again'); btn.disabled = false; }
    };
    // both of you land in the same standing game, so there is nothing to share
    const wStart = h('a', { class: 'btn primary', href: '/wordle' }, 'Play');
    const wBot = h('button', { class: 'btn', onclick: () => start(wBot, '/api/rooms?bot=1', '/r/') }, '🤖 Play the bot');
    const bStart = h('a', { class: 'btn primary', href: '/battleships' }, 'Play');
    const mStart = h('a', { class: 'btn primary', href: '/monopoly' }, 'Play');
    const pStart = h('a', { class: 'btn primary', href: '/pink-city' }, 'Play');
    const dStart = h('a', { class: 'btn primary', href: '/doggy-paddle' }, 'Play');
    const pawStart = h('a', { class: 'btn primary', href: '/paw-de-deux' }, 'Play');
    const cStart = h('a', { class: 'btn primary', href: '/crumb-trail' }, 'Play');
    const bathStart = h('a', { class: 'btn primary', href: '/not-the-bath' }, 'Play');
    const nameLabel = h('span', { class: 'who' }, myName);
    const greet = h('h1', {}, `Hi ${myName}`);
    // a little "Rachel is here" line on each game card
    const here = { wordle: h('div', { class: 'status', style: 'margin:8px 0 0;justify-content:flex-start' }), battleships: h('div', { class: 'status', style: 'margin:8px 0 0;justify-content:flex-start' }), monopoly: h('div', { class: 'status', style: 'margin:8px 0 0;justify-content:flex-start' }), pinkCity: h('div', { class: 'status', style: 'margin:8px 0 0;justify-content:flex-start' }), doggyPaddle: h('div', { class: 'status', style: 'margin:8px 0 0;justify-content:flex-start' }), pawDeDeux: h('div', { class: 'status', style: 'margin:8px 0 0;justify-content:flex-start' }), crumbTrail: h('div', { class: 'status', style: 'margin:8px 0 0;justify-content:flex-start' }), notTheBath: h('div', { class: 'status', style: 'margin:8px 0 0;justify-content:flex-start' }) };
    const pollPresence = async () => {
      if (!document.body.contains(greet)) return;
      try {
        const p = await (await fetch('/api/presence', { cache: 'no-store' })).json();
        for (const g of Object.keys(here)) {
          const on = (p[g] || []).includes(otherName());
          here[g].replaceChildren(h('span', { class: 'dot' + (on ? ' on' : '') }), on ? `${otherName()} is here` : `${otherName()} isn’t here yet`);
        }
      } catch {}
      setTimeout(pollPresence, document.hidden ? 15000 : 4000);
    };
    app.replaceChildren(
      h('div', { class: 'shell wide' },
        h('div', { class: 'top' },
          h('a', { class: 'brand', href: '/', 'aria-label': 'Home' }, h('span', { class: 'mark', html: ICONS.dice }), 'Games'),
          h('div', { class: 'spacer' }),
          h('button', { class: 'iconbtn', 'aria-label': 'Your name and word list', onclick: () => openProfile((what) => { if (what === 'name') { nameLabel.textContent = myName; greet.textContent = `Hi ${myName}`; } }) }, icon('user'), nameLabel)),
        h('div', { class: 'home' },
          h('div', { class: 'hello' }, greet),
          h('section', { class: 'card game' },
            h('div', { class: 'game-head' },
              h('div', { class: 'logo mini', 'aria-hidden': 'true' }, h('div', { class: 'logo-row' }, [...'wordle'].map((l, i) => h('div', { class: 'tile ' + 'cacpac'[i], style: `--i:${i}` }, l)))),
              h('div', {}, h('h2', {}, 'Wordle'), h('p', {}, 'Set a secret word for your friend, then race to crack theirs.'))),
            h('div', { class: 'game-actions' }, wStart, wBot), here.wordle),
          h('section', { class: 'card game' },
            h('div', { class: 'game-head' },
              h('div', { class: 'art', html: BS_ART }),
              h('div', {}, h('h2', {}, 'Battleships'), h('p', {}, 'Hide your fleet, then take turns firing. Sink all five ships to win.'))),
            h('div', { class: 'game-actions' }, bStart), here.battleships),
          h('section', { class: 'card game' },
            h('div', { class: 'game-head' },
              h('div', { class: 'art', html: MONO_ART }),
              h('div', {}, h('h2', {}, 'Monopoly'), h('p', {}, 'The Hayden and Rachel edition. Buy up London, build, and bankrupt each other.'))),
            h('div', { class: 'game-actions' }, mStart), here.monopoly),
          h('section', { class: 'card game' },
            h('div', { class: 'game-head' },
              h('div', { class: 'art', html: PINK_ART }),
              h('div', {}, h('h2', {}, 'Pink City'), h('p', {}, 'A quick card game from the bazaars of Jaipur. Swap, sell, and gather the biggest caravan.'))),
            h('div', { class: 'game-actions' }, pStart), here.pinkCity),
          h('section', { class: 'card game' },
            h('div', { class: 'game-head' },
              h('div', { class: 'art', html: PADDLE_ART }),
              h('div', {}, h('h2', {}, 'Doggy Paddle'), h('p', {}, 'Grab matching tiles off the floats and lay the best pool floor. Mind the puddles.'))),
            h('div', { class: 'game-actions' }, dStart), here.doggyPaddle),
          h('section', { class: 'card game' },
            h('div', { class: 'game-head' },
              h('div', { class: 'art', html: PAW_ART }),
              h('div', {}, h('h2', {}, 'Paw de Deux'), h('p', {}, 'A quick dance duel in a snowy wood. Catch the lead, or take their plate.'))),
            h('div', { class: 'game-actions' }, pawStart), here.pawDeDeux),
          h('section', { class: 'card game' },
            h('div', { class: 'game-head' },
              h('div', { class: 'art', html: CRUMB_ART }),
              h('div', {}, h('h2', {}, 'Crumb Trail'), h('p', {}, 'Top a stack of biscuits, then lay them out one by one. Get four of yours in a row.'))),
            h('div', { class: 'game-actions' }, cStart), here.crumbTrail),
          h('section', { class: 'card game' },
            h('div', { class: 'game-head' },
              h('div', { class: 'art', html: BATH_ART }),
              h('div', {}, h('h2', {}, 'Not the Bath!'), h('p', {}, 'Draw a card and hope it isn’t the Bath. Peek, skip, steal and hide to stay dry.'))),
            h('div', { class: 'game-actions' }, bathStart), here.notTheBath)
        )
      )
    );
    pollPresence();
    loadWords().catch(() => {});
  }

  /* ================= room ================= */
  async function room(code) {
    document.title = 'Wordle';
    await ensureWho();
    try { await loadWords(); } catch { app.replaceChildren(h('div', { class: 'shell' }, h('div', { class: 'stage' }, h('div', { class: 'card' }, h('h2', {}, 'Could not load the word list'), h('p', {}, 'Please check your connection and reload.'))))); return; }

    const MIN_ROWS = 6; // rows shown before the board starts to grow and scroll
    let S = null; // latest server state
    let offset = 0; // serverNow - clientNow
    let ws = null;
    let retry = 0;
    let full = false;
    let lastPhase = null;
    let confettiGame = null;
    const ui = { cur: '', draft: '', pop: -1, reveal: {}, firstState: true, sending: 0, autoSent: 0, tab: null, stick: true, scrollTop: 0 };
    const usedKey = 'duelle.used.' + code;
    const REVEAL_MS = 1700;

    /* ----- shell (persistent bits) ----- */
    const headerEl = h('div', { class: 'top' });
    const stageEl = h('div', { class: 'stage' });
    const kbEl = h('div', { class: 'kb', hidden: true });
    const connEl = h('div', { class: 'conn', hidden: true }, 'Reconnecting…');
    const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
    const keyEls = {};
    const allKeys = {};
    const mkKey = (k, label, cls = '') => {
      const b = h('button', { class: 'key ' + cls, 'data-k': k, 'aria-label': k === 'back' ? 'Delete' : k }, label);
      if (/^[a-z]$/.test(k)) keyEls[k] = b;
      allKeys[k] = b;
      return b;
    };
    // a physical key press darkens its on-screen key, which fades back over 200ms
    const flashKey = (k) => {
      const el = allKeys[k];
      if (el && el.animate) el.animate([{ backgroundColor: '#0c0a1f', offset: 0 }], { duration: 200, easing: 'ease-out' });
    };
    const enterKey = mkKey('enter', 'Enter', 'wide');
    kbEl.append(
      h('div', { class: 'kr' }, [...ROWS[0]].map((c) => mkKey(c, c))),
      h('div', { class: 'kr' }, h('div', { class: 'half' }), [...ROWS[1]].map((c) => mkKey(c, c)), h('div', { class: 'half' })),
      h('div', { class: 'kr' }, enterKey, [...ROWS[2]].map((c) => mkKey(c, c)), mkKey('back', h('span', { html: ICONS.back }), 'wide'))
    );
    kbEl.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      e.preventDefault();
      press(b.dataset.k);
    });
    app.replaceChildren(h('div', { class: 'shell' }, headerEl, stageEl, kbEl), connEl);

    /* ----- sizing ----- */
    function size() {
      const W = Math.min(innerWidth, 620) - 28;
      const H = innerHeight;
      const g = 5;
      const byW = (W - (2 * LEN - 2) * g - 24 - 22) / (LEN * 1.7); // my tiles + their tiles at 0.7
      const byH = (H - 450 - 5 * g) / 6;
      const t = Math.max(24, Math.min(64, Math.floor(Math.min(byW, byH))));
      document.documentElement.style.setProperty('--t', t + 'px');
      document.documentElement.style.setProperty('--t2', Math.max(20, Math.floor(t * 0.7)) + 'px');
    }
    addEventListener('resize', size);
    size();

    /* ----- websocket ----- */
    const send = (o) => ws && ws.readyState === 1 && ws.send(JSON.stringify(o));
    function connect() {
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      ws.onopen = () => {
        retry = 0; connEl.hidden = true;
        send({ type: 'join', room: code, id: myId, name: myName });
      };
      ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.type === 'state') onState(m);
        else if (m.type === 'restarted') { if (closeNew) closeNew(); toast(`${oppName()} started a new game`); }
        else if (m.type === 'full') { full = true; renderFull(); }
        else if (m.type === 'error') {
          ui.sending = 0;
          if (m.code === 'invalid_word' || m.code === 'invalid_guess') { toast('Not in word list'); shake(); }
          else if (m.code === 'invalid_target') { toast('Plurals can’t be secret words'); shake(); }
          else if (m.code === 'repeat_guess') { toast('You already guessed that'); shake(); }
          else if (m.code === 'busy') toast('Server is busy, try again soon');
          else if (m.code === 'other_game' && m.game === 'battleships') { full = true; location.replace('/b/' + code); }
        }
      };
      ws.onclose = () => {
        if (full) return;
        connEl.hidden = false;
        setTimeout(connect, Math.min(4000, 400 * 2 ** retry++));
      };
      ws.onerror = () => ws.close();
    }
    setInterval(() => send({ type: 'ping' }), 20000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && ws && ws.readyState > 1) connect(); });

    function renderFull() {
      app.replaceChildren(h('div', { class: 'shell' }, h('div', { class: 'stage' }, h('div', { class: 'card', style: 'text-align:center' }, h('h2', {}, 'This game is full'), h('p', {}, 'Two players are already in this game.'), h('a', { class: 'btn primary', href: '/', style: 'margin-top:16px;text-decoration:none' }, 'Back to games')))));
    }

    /* ----- state handling ----- */
    function onState(m) {
      const now = Date.now();
      offset = m.serverNow - now;
      const len = (m.settings && m.settings.len) || 5;
      if (!LISTS[len]) {
        // fetch that length's lists first, then handle the newest state
        const first = !ui.waitState;
        ui.waitState = m;
        if (first) loadWords(len).then(() => { const w = ui.waitState; ui.waitState = null; onState(w); }).catch(() => toast('Could not load the word list, please reload'));
        return;
      }
      const prev = S;
      S = m;
      if (len !== LEN) {
        useLength(len);
        ui.draft = ''; ui.cur = '';
        size();
      }
      if (ui.firstState) {
        // rounds that already exist on load are shown flat (no replayed animation)
        m.myGuesses.forEach((g, i) => (ui.reveal['my:' + i] = 0));
        m.oppGuesses.forEach((g, i) => (ui.reveal['opp:' + i] = 0));
        ui.firstState = false;
      }
      if (m.phase !== lastPhase) {
        if (m.phase === 'lobby') { ui.cur = ''; ui.draft = ''; ui.reveal = {}; }
        if (m.phase === 'playing') { ui.cur = ''; ui.stick = true; }
        lastPhase = m.phase;
      }
      if (m.you.locked || (prev && prev.round !== m.round)) { ui.cur = ''; ui.sending = 0; }
      if (m.phase === 'lobby' && !m.you.hasWord && prev && prev.you.hasWord) ui.draft = prev.you.word || '';
      // newly revealed rounds get a timestamp so they flip once
      m.myGuesses.forEach((g, i) => { if (!(('my:' + i) in ui.reveal)) ui.reveal['my:' + i] = now; });
      m.oppGuesses.forEach((g, i) => { if (!(('opp:' + i) in ui.reveal)) ui.reveal['opp:' + i] = now; });
      render();
      const pend = revealPending();
      if (pend > 0) setTimeout(render, pend + 30);
    }

    // time (ms) until the newest revealed row has finished flipping
    function revealPending() {
      const now = Date.now();
      let wait = 0;
      for (const k in ui.reveal) {
        const t = ui.reveal[k];
        if (t && now - t < REVEAL_MS) wait = Math.max(wait, REVEAL_MS - (now - t));
      }
      return wait;
    }

    const serverNow = () => Date.now() + offset;

    /* ----- input ----- */
    function mode() {
      if (!S) return null;
      if (S.phase === 'lobby' && !S.you.hasWord) return 'draft';
      if (S.phase === 'playing' && !S.you.locked && ui.sending !== S.round) return 'guess';
      return null;
    }

    function shake() {
      const el = stageEl.querySelector('.rr.active .cells.my, .draft');
      if (!el) return;
      el.classList.remove('shake');
      void el.offsetWidth;
      el.classList.add('shake');
    }

    function lockGuess(w) {
      send({ type: 'guess', word: w });
      ui.sending = S.round; // blocks typing until the server confirms the lock
    }

    function press(k) {
      const md = mode();
      if (!md) return;
      const f = md === 'draft' ? 'draft' : 'cur';
      if (/^[a-z]$/.test(k)) {
        if (ui[f].length < LEN) { ui[f] += k; ui.pop = ui[f].length - 1; renderStage(); }
      } else if (k === 'back') {
        ui[f] = ui[f].slice(0, -1); ui.pop = -1; renderStage();
      } else if (k === 'enter') {
        const w = ui[f];
        if (w.length < LEN) { toast('Not enough letters'); return shake(); }
        if (!WORDS.has(w)) { toast('Not in word list'); return shake(); }
        if (md === 'draft' && !TARGETS.has(w)) { toast('Plurals can’t be secret words'); return shake(); }
        if (md === 'guess') {
          if (S.myGuesses.some((g) => g.w === w)) { toast('You already guessed that'); return shake(); }
          lockGuess(w);
        } else lockWord(w);
      }
    }

    function lockWord(w) {
      send({ type: 'setWord', word: w });
      recordHistory(w);
      const used = session.get(usedKey, []);
      if (!used.includes(w)) { used.push(w); session.set(usedKey, used); }
    }

    document.addEventListener('keydown', (e) => {
      if (modalOpen || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      let k = null;
      if (/^[a-zA-Z]$/.test(e.key)) k = e.key.toLowerCase();
      else if (e.key === 'Backspace') k = 'back';
      else if (e.key === 'Enter') k = 'enter';
      if (!k || !mode()) return;
      e.preventDefault();
      if (!e.repeat) flashKey(k);
      press(k);
    });

    /* ----- keyboard colouring (from every revealed guess, yours and theirs) ----- */
    function renderKeyboard() {
      const now = Date.now();
      const rank = { a: 1, p: 2, c: 3 };
      const best = {};
      if (S) {
        const eat = (list, kind) =>
          list.forEach((g, i) => {
            if (!g.w) return; // skipped turn
            const t = ui.reveal[kind + ':' + i];
            if (t && now - t < REVEAL_MS) return; // still flipping, don't spoil it
            for (let j = 0; j < g.w.length; j++) {
              const l = g.w[j], m = g.m[j];
              if (!best[l] || rank[m] > rank[best[l]]) best[l] = m;
            }
          });
        eat(S.myGuesses, 'my');
        eat(S.oppGuesses, 'opp');
      }
      for (const l in keyEls) keyEls[l].className = 'key' + (best[l] ? ' ' + best[l] : '');
      const playing = !!S && S.phase === 'playing';
      enterKey.textContent = playing ? 'Lock in' : 'Enter';
      kbEl.hidden = !(mode() || playing);
      kbEl.classList.toggle('dim', playing && !mode());
    }

    /* ----- start again at any point ----- */
    let closeNew = null; // closes the box while it is open
    function askNew() {
      openModal((close) => {
        closeNew = close;
        return [
          h('h2', {}, 'Start a new game?'),
          h('p', { style: 'margin:0 0 16px;color:var(--muted)' }, S.opp && S.opp.name !== 'Bot' ? 'This one ends for both of you, and you pick new words. The score is kept.' : 'This one ends and you pick a new word. The score is kept.'),
          h('div', { class: 'row-btns' },
            h('button', { class: 'btn', onclick: close }, 'Keep playing'),
            h('button', { class: 'btn primary', onclick: () => { send({ type: 'newGame' }); close(); } }, 'New game')),
        ];
      }, { onClose: () => (closeNew = null) });
    }

    /* ----- header ----- */
    function renderHeader() {
      const s = S;
      const bits = [h('a', { class: 'brand', href: '/', 'aria-label': 'Home' }, h('span', { class: 'mark' }, 'W'))];
      bits.push(h('div', { class: 'spacer' }));
      if (s && s.opp) {
        bits.push(h('div', { class: 'score', title: 'Score' },
          h('span', { class: 'nm' }, 'You'), h('span', { class: 'n' }, s.scores.you), h('span', { class: 'sep' }, '–'), h('span', { class: 'n' }, s.scores.opp), h('span', { class: 'nm' }, s.opp.name)));
        bits.push(h('div', { class: 'spacer' }));
      }
      if (s && s.phase !== 'lobby') bits.push(h('button', { class: 'iconbtn', style: 'white-space:nowrap', onclick: askNew }, 'New game'));
      bits.push(h('button', { class: 'iconbtn', 'aria-label': 'Your name, word list and history', onclick: () => openProfile(() => { send({ type: 'setName', name: myName }); render(); }) }, icon('user')));
      headerEl.replaceChildren(...bits);
    }

    /* ----- stage renderers ----- */
    function oppName() { return S && S.opp ? S.opp.name : otherName(); }

    function wordTiles(word, cls = '') {
      return [...word.padEnd(LEN).slice(0, LEN)].map((ch) => h('div', { class: 'tile ' + (ch.trim() ? 'filled ' : '') + cls }, ch.trim()));
    }

    function renderLobby() {
      const s = S;
      const wrap = h('div', { class: 'lobby' });

      if (!s.opp) {
        wrap.append(h('div', { class: 'status', style: 'margin-top:0' }, h('span', { class: 'dot' }), `${otherName()} joins as soon as they open Wordle`));
      }

      const oppOn = s.opp && s.opp.online;
      const used = session.get(usedKey, []);
      const wordCard = h('div', { class: 'card' });
      if (!s.you.hasWord) {
        const inGuessList = ui.draft.length === LEN && WORDS.has(ui.draft);
        const valid = inGuessList && TARGETS.has(ui.draft);
        const bad = ui.draft.length === LEN && !valid;
        const mine = myWords.filter((w) => w.length === LEN);
        const surprise = () => {
          const fresh = ANSWERS.filter((w) => !used.includes(w));
          const src = fresh.length ? fresh : ANSWERS;
          ui.draft = src[Math.floor(Math.random() * src.length)];
          renderStage();
        };
        wordCard.append(
          h('h2', {}, `Choose a word for ${oppName()}`),
          h('div', { class: 'draft' },
            h('button', { class: 'dice', 'aria-label': 'Surprise me', title: 'Surprise me', onclick: surprise }, icon('dice')),
            [...Array(LEN)].map((_, i) => h('div', { class: 'tile ' + (ui.draft[i] ? 'filled ' : '') + (ui.pop === i ? 'pop' : '') }, ui.draft[i] || ''))),
          h('div', { class: 'hint bad' }, bad ? (inGuessList ? 'No plurals' : 'Not in word list') : ''),
          h('button', { class: 'btn primary block', disabled: !valid, onclick: () => lockWord(ui.draft) }, 'Lock it in'),
          ...(mine.length
            ? [h('div', { class: 'chips pick' }, mine.map((w) => h('button', { class: 'chip' + (used.includes(w) ? ' used' : '') + (ui.draft === w ? ' on' : ''), onclick: () => { ui.draft = w; renderStage(); } }, w)))]
            : [])
        );
      } else {
        const inList = myWords.includes(s.you.word);
        wordCard.append(
          h('h2', {}, 'Your word is locked in 🔒'),
          h('div', { class: 'draft' }, wordTiles(s.you.word, 'locked')),
          h('div', { class: 'row-btns' },
            h('button', { class: 'btn small', onclick: () => send({ type: 'clearWord' }) }, 'Change word'),
            h('button', { class: 'btn small', disabled: inList, onclick: () => { myWords.push(s.you.word); store.set(K.words, myWords); toast('Saved to your list'); renderStage(); } }, inList ? '★ In my list' : '☆ Save to my list')
          ),
          h('div', { class: 'status' }, h('div', { class: 'spin' }), !s.opp ? `Waiting for ${otherName()} to open Wordle…` : !oppOn ? `${s.opp.name} stepped away. They’ll be back when they open Wordle.` : s.opp.hasWord ? 'Starting…' : `Waiting for ${s.opp.name} to pick a word…`)
        );
      }
      wrap.append(wordCard);

      if (s.opp && !s.you.hasWord) {
        wrap.append(h('div', { class: 'status', style: 'margin-top:0' }, h('span', { class: 'dot' + (oppOn ? ' on' : '') }), oppOn ? (s.opp.hasWord ? `${s.opp.name} has picked a word for you` : `${s.opp.name} is choosing a word…`) : `${s.opp.name} stepped away`));
      }

      // word length (changing it clears both secret words)
      wrap.append(
        h('div', { class: 'card', style: 'padding:12px 14px' },
          h('div', { class: 'label-sm', style: 'margin:0 0 8px' }, '🔤 Word length'),
          h('div', { class: 'chips', style: 'flex-wrap:nowrap' }, [5, 6].map((n) => h('button', { class: 'chip' + (LEN === n ? ' on' : ''), style: 'text-transform:none;flex:1;padding:6px 0;text-align:center', onclick: () => send({ type: 'setLength', len: n }) }, n + ' letters')))
        )
      );

      // time per round
      const opts = [60, 90, 120, 180, 300, 0];
      wrap.append(
        h('div', { class: 'card', style: 'padding:12px 14px' },
          h('div', { class: 'label-sm', style: 'margin:0 0 8px' }, '⏱ Time per round'),
          h('div', { class: 'chips', style: 'flex-wrap:nowrap' }, opts.map((t) => h('button', { class: 'chip' + (s.settings.timer === t ? ' on' : ''), style: 'text-transform:none;flex:1;padding:6px 0;text-align:center', onclick: () => send({ type: 'setTimer', timer: t }) }, t === 0 ? '∞' : t + 's')))
        )
      );
      return wrap;
    }

    function renderCountdown() {
      return h('div', { class: 'cd' },
        h('div', { class: 'big', id: 'cd' }, Math.max(1, Math.ceil((S.startsAt - serverNow()) / 1000)))
      );
    }

    /* One row = one round: your guess on the left, theirs on the right. */
    function tilesFor(kind, g, r, extra) {
      const now = Date.now();
      const at = ui.reveal[kind + ':' + r];
      const age = at ? now - at : Infinity;
      const animating = age < REVEAL_MS && g.w;
      return [...Array(LEN).keys()].map((c) =>
        g.w
          ? h('div', { class: 'tile ' + g.m[c] + (animating ? ' flip' : ''), style: animating ? `animation-delay:${c * 250 - age}ms` : null }, g.w[c])
          : h('div', { class: 'tile skip' }, c === (LEN >> 1) ? '–' : '')
      );
    }

    function roundRow(r, activeRow) {
      const s = S;
      const mine = s.myGuesses[r], theirs = s.oppGuesses[r];
      const L = h('div', { class: 'cells my' + (mine && mine.solved ? ' solvedrow' : '') });
      const R = h('div', { class: 'cells opp' + (theirs && theirs.solved ? ' solvedrow' : '') });
      if (mine) {
        L.append(...tilesFor('my', mine, r));
        R.append(...tilesFor('opp', theirs, r));
      } else if (activeRow) {
        // my side: typing, or locked and held
        if (s.you.locked) L.append(...[...s.you.pending].map((ch) => h('div', { class: 'tile held' }, ch)));
        else for (let c = 0; c < LEN; c++) { const ch = ui.cur[c]; L.append(h('div', { class: 'tile' + (ch ? ' filled' : '') + (ch && ui.pop === c ? ' pop' : '') }, ch || '')); }
        // their side: never shows letters, only whether they have locked in
        for (let c = 0; c < LEN; c++) R.append(h('div', { class: 'tile ' + (s.opp.locked ? 'held' : 'waiting') }, ''));
      } else {
        for (let c = 0; c < LEN; c++) { L.append(h('div', { class: 'tile' })); R.append(h('div', { class: 'tile' })); }
      }
      return h('div', { class: 'rr' + (activeRow ? ' active' : '') }, L, R);
    }

    function statusLine() {
      const s = S, op = s.opp;
      if (s.phase !== 'playing') return null;
      if (s.you.locked && !op.locked) return h('div', { class: 'status' }, h('div', { class: 'spin' }), op.online ? `Locked in. Waiting for ${op.name}…` : `Locked in. ${op.name} is offline…`);
      if (op.locked && !s.you.locked) return h('div', { class: 'status ok' }, h('span', { class: 'dot on' }), `${op.name} has locked in. Your move!`);
      return h('div', { class: 'status' }, h('span', { class: 'dot' + (op.online ? ' on' : '') }), op.online ? `${op.name} is thinking…` : `${op.name} is offline`);
    }

    function renderPlay() {
      const s = S;
      const frag = [];
      const playing = s.phase === 'playing';
      const op = s.opp;
      if (playing) {
        frag.push(h('div', { class: 'strip' },
          s.endsAt
            ? h('div', { class: 'timer', id: 'timer' }, h('div', { class: 'fill', id: 'tfill', style: `width:${Math.max(0, Math.min(100, (Math.min(s.endsAt - serverNow(), s.settings.timer * 1000) / (s.settings.timer * 1000)) * 100))}%` }), h('span', { id: 'ttext' }, fmt(Math.min(s.endsAt - serverNow(), s.settings.timer * 1000))))
            : h('div', { class: 'timer none' }, 'No time limit')));
        frag.push(statusLine());
      }
      const rows = Math.max(MIN_ROWS, s.myGuesses.length + (playing ? 1 : 0));
      const list = h('div', { class: 'rounds' });
      for (let r = 0; r < rows; r++) list.append(roundRow(r, playing && r === s.myGuesses.length));
      frag.push(
        h('div', { class: 'boards' },
          h('div', { class: 'heads' },
            h('div', { class: 'who my' }, h('span', { class: 'nm' }, 'You')),
            h('div', { class: 'who opp' }, h('span', { class: 'dot' + (op.online ? ' on' : '') }), h('span', { class: 'nm' }, op.name))),
          list,
          myWordRow())
      );
      if (s.phase === 'finished' && revealPending() === 0) frag.push(renderResult());
      return frag;
    }

    // the word I set for my opponent, under their board, with a privacy toggle
    function myWordRow() {
      const hidden = store.get(K.hideMine, false);
      const w = S.you.word || '';
      return h('div', { class: 'heads mine-row' },
        h('div', { class: 'who my' }),
        h('div', { class: 'mine-wrap' },
          h('div', { class: 'mine' + (hidden ? ' hid' : '') }, [...Array(LEN)].map((_, i) => h('div', { class: 'tile' }, hidden ? '' : w[i] || ''))),
          h('button', { class: 'eye', 'aria-label': hidden ? 'Show my word' : 'Hide my word', 'aria-pressed': hidden ? 'true' : 'false',
            onclick: () => { store.set(K.hideMine, !hidden); renderStage(); } }, icon(hidden ? 'eyeOff' : 'eye'))));
    }

    function renderResult() {
      const s = S, r = s.result;
      const won = r.winner === 'you', lost = r.winner === 'opp';
      const title = won ? 'You win!' : lost ? `${s.opp.name} wins!` : 'It’s a draw!';
      const asked = s.rematch.you, theyAsked = s.rematch.opp;
      const btn = h('button', { class: 'btn primary block', disabled: asked, onclick: () => send({ type: 'rematch' }) },
        asked ? `Waiting for ${s.opp.name}…` : theyAsked ? `Accept ${s.opp.name}’s rematch` : '↻ Play again');
      const word = r.yourTarget || '';
      return h('div', { class: 'card result' },
        h('h2', {}, title),
        h('div', { class: 'words' },
          lost
            ? h('div', {}, 'You had to guess', h('div', { class: 'w' }, wordTiles(word, 'a')))
            : h('div', {}, h('div', { class: 'w' }, wordTiles(word, 'c')))),
        btn
      );
    }

    /* ----- main render ----- */
    function renderStage() {
      if (!S) { stageEl.replaceChildren(h('div', { class: 'status' }, h('div', { class: 'spin' }), 'Joining game…')); return; }
      // remember scroll position of the rounds list across rebuilds
      const old = stageEl.querySelector('.rounds');
      if (old) { ui.stick = old.scrollHeight - old.scrollTop - old.clientHeight < 10; ui.scrollTop = old.scrollTop; }
      let content;
      if (S.phase === 'lobby') content = renderLobby();
      else if (S.phase === 'countdown') content = renderCountdown();
      else content = renderPlay();
      stageEl.replaceChildren(...[].concat(content).filter(Boolean));
      const list = stageEl.querySelector('.rounds');
      if (list) list.scrollTop = ui.stick ? list.scrollHeight : ui.scrollTop;
      ui.pop = -1; // pop only animates the render right after typing
      tick();
    }
    function render() {
      renderHeader();
      renderStage();
      renderKeyboard();
      if (S && S.phase === 'finished' && S.result && S.result.winner === 'you' && S.result.reason !== 'idle' && revealPending() === 0 && confettiGame !== S.startsAt) {
        confettiGame = S.startsAt;
        confetti();
      }
      if (S && S.phase === 'playing') size();
    }

    /* ----- ticking (timer / countdown / auto-lock) ----- */
    function tick() {
      if (!S) return;
      if (S.phase === 'countdown') {
        const el = $('#cd');
        if (el) {
          const n = Math.max(1, Math.ceil((S.startsAt - serverNow()) / 1000));
          if (el.textContent !== String(n)) {
            el.textContent = n;
            el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
          }
        }
      } else if (S.phase === 'playing' && S.endsAt) {
        const total = S.settings.timer * 1000;
        const left = Math.min(S.endsAt - serverNow(), total); // the clock waits out the reveal animation
        const t = $('#ttext');
        if (t) {
          t.textContent = fmt(left);
          $('#tfill').style.width = Math.max(0, Math.min(100, (left / total) * 100)) + '%';
          $('#timer').classList.toggle('low', left <= 10000 && left > 0);
        }
        // at the buzzer, lock in whatever valid word is on the board
        if (left <= 350 && mode() === 'guess' && ui.autoSent !== S.round && ui.cur.length === LEN && WORDS.has(ui.cur) && !S.myGuesses.some((g) => g.w === ui.cur)) {
          ui.autoSent = S.round;
          lockGuess(ui.cur);
        }
      }
    }
    setInterval(tick, 200);
    // after a reveal finishes, colour the keyboard
    setInterval(() => { if (S && S.phase !== 'lobby') renderKeyboard(); }, 400);

    renderHeader();
    renderStage();
    connect();
  }

  /* ================= boot ================= */
  const m = location.pathname.match(/^\/r\/([A-Za-z0-9]{4,8})\/?$/);
  if (/^\/wordle\/?$/.test(location.pathname)) room('WORDLE');
  else if (m) room(m[1].toUpperCase());
  else home();
})();
