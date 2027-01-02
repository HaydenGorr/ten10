'use strict';
const http = require('http');
const path = require('path');
const express = require('express');
const compression = require('compression');
const { WebSocketServer } = require('ws');
const { LENGTHS, LISTS, isValidWord, isValidTarget, evaluate } = require('./lib/game');
const battleships = require('./lib/battleships');
const gate = require('./lib/gate');
const monopoly = require('./lib/monopoly/room').createTable();
const pinkCity = require('./lib/pink-city/room').createTable();
const doggyPaddle = require('./lib/doggy-paddle/room').createTable();
const pawDeDeux = require('./lib/table').createTable({ rules: require('./lib/paw-de-deux/engine'), name: 'paw_de_deux' });
const crumbTrail = require('./lib/table').createTable({ rules: require('./lib/crumb-trail/engine'), name: 'crumb_trail' });
const notTheBath = require('./lib/table').createTable({ rules: require('./lib/not-the-bath/engine'), name: 'not_the_bath' });

const PORT = process.env.PORT || 3000;
const TEST = process.env.DUELLE_TEST === '1';
const COUNTDOWN_MS = TEST ? 300 : 3000;
const REVEAL_PAUSE_MS = TEST ? 100 : 2000; // lets the flip animation play before the next round's clock starts
const GRACE_MS = 500; // a guess sent right at the buzzer still counts
const TIMER_CHOICES = TEST ? [0, 1, 60, 90, 120, 180, 300] : [0, 60, 90, 120, 180, 300]; // seconds PER ROUND, 0 = no limit
const DEFAULT_TIMER = 120;
const ROOM_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_ROOMS = 5000;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
// The site is for two people, so each game has one standing room they both land in.
// (Random 4-letter codes are still used for bot games.)
const WORDLE_ROOM = 'WORDLE';
const BATTLE_ROOM = 'BATTLE';

const rooms = new Map();

/* ---------- helpers ---------- */

const cleanName = (n) =>
  String(n || '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .trim()
    .slice(0, 16) || 'Player';

const validCode = (c) => typeof c === 'string' && /^[A-Z0-9]{4,8}$/.test(c);
const validId = (id) => typeof id === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(id);

function newCode() {
  for (let tries = 0; tries < 50; tries++) {
    let c = '';
    for (let i = 0; i < 4; i++) c += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    if (!rooms.has(c) && !battleships.rooms.has(c)) return c; // codes are shared across every game
  }
  return null;
}

function makeRoom(code) {
  return {
    code,
    players: [],
    settings: { timer: DEFAULT_TIMER, len: 5 }, // len = letters per word (5 or 6)
    draws: 0,
    phase: 'lobby', // lobby | countdown | playing | finished
    startsAt: null, // countdown end
    roundStartsAt: null, // when the current round's clock starts
    endsAt: null, // when the current round's clock ends
    result: null,
    rematch: new Set(),
    timeouts: { start: null, end: null },
    touched: Date.now(),
  };
}

const other = (room, p) => room.players.find((x) => x !== p) || null;

/* ---------- state sent to each player ---------- */

function viewFor(room, p) {
  const o = other(room, p);
  const target = o && o.word; // the word p is trying to guess
  // Every revealed guess (mine and theirs) is coloured against p's own target,
  // so each reveal tells p something useful.
  const colour = (w) => (target && w ? evaluate(w, target) : 'a'.repeat(room.settings.len));
  const finished = room.phase === 'finished';
  const view = {
    type: 'state',
    room: room.code,
    phase: room.phase,
    settings: room.settings,
    serverNow: Date.now(),
    startsAt: room.startsAt,
    roundStartsAt: room.roundStartsAt,
    endsAt: room.endsAt,
    round: p.guesses.length + 1,
    you: {
      id: p.id,
      name: p.name,
      word: p.word, // you know the word you set for your opponent
      hasWord: !!p.word,
      locked: !!p.pending, // guess locked in this round, held until both have locked
      pending: p.pending,
      solved: p.solved,
    },
    opp: o && {
      name: o.name,
      online: !!o.ws || !!o.bot,
      hasWord: !!o.word,
      locked: !!o.pending, // only that they locked in, never what
      solved: o.solved,
    },
    scores: { you: p.wins, opp: o ? o.wins : 0, draws: room.draws },
    myGuesses: p.guesses.map((w) => ({ w, m: colour(w), solved: !!w && w === target })),
    oppGuesses: o ? o.guesses.map((w) => ({ w, m: colour(w), solved: !!w && w === p.word })) : [],
    rematch: { you: room.rematch.has(p.id), opp: o ? room.rematch.has(o.id) : false },
    result: null,
  };
  if (finished && room.result) {
    view.result = {
      winner: room.result.winnerId === null ? 'draw' : room.result.winnerId === p.id ? 'you' : 'opp',
      reason: room.result.reason, // solved | both
      rounds: p.guesses.length,
      yourTarget: target, // word you were guessing
      theirTarget: p.word, // word they were guessing
    };
  }
  return view;
}

function send(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function broadcast(room) {
  room.touched = Date.now();
  for (const p of room.players) if (p.ws) send(p.ws, viewFor(room, p));
  if (room.players.some((p) => p.bot)) setImmediate(() => botAct(room));
}

/* ---------- game flow ---------- */

function clearTimers(room) {
  clearTimeout(room.timeouts.start);
  clearTimeout(room.timeouts.end);
  room.timeouts.start = room.timeouts.end = null;
}

function maybeStart(room) {
  if (room.phase !== 'lobby' || room.players.length < 2) return;
  if (!room.players.every((p) => p.word)) return;
  room.phase = 'countdown';
  room.startsAt = Date.now() + COUNTDOWN_MS;
  room.timeouts.start = setTimeout(() => beginRound(room), COUNTDOWN_MS);
  broadcast(room);
}

function beginRound(room) {
  if (room.phase !== 'countdown') return;
  room.phase = 'playing';
  startRoundClock(room, 0);
  broadcast(room);
}

// (Re)start the per-round clock. `delay` gives the reveal animation time to play.
function startRoundClock(room, delay) {
  clearTimeout(room.timeouts.end);
  room.timeouts.end = null;
  room.roundStartsAt = Date.now() + delay;
  const t = room.settings.timer;
  room.endsAt = t ? room.roundStartsAt + t * 1000 : null;
  if (room.endsAt) {
    room.timeouts.end = setTimeout(() => resolveRound(room, true), room.endsAt - Date.now() + GRACE_MS);
  }
}

// Reveal the round: both locked in, or the clock ran out.
function resolveRound(room, byTime) {
  if (room.phase !== 'playing') return;
  const [a, b] = room.players;
  if (!a || !b) return;
  if (byTime && !a.pending && !b.pending) {
    // nobody locked in: nothing to reveal, the clock just starts again
    startRoundClock(room, 0);
    return broadcast(room);
  }
  const aHit = !!a.pending && a.pending === b.word;
  const bHit = !!b.pending && b.pending === a.word;
  // a missed turn is recorded as null (shown as a skipped row)
  a.guesses.push(a.pending);
  b.guesses.push(b.pending);
  a.pending = b.pending = null;
  a.solved = aHit;
  b.solved = bHit;
  if (aHit && bHit) return finish(room, null, 'both');
  if (aHit) return finish(room, a, 'solved');
  if (bHit) return finish(room, b, 'solved');
  startRoundClock(room, REVEAL_PAUSE_MS);
  broadcast(room);
}

function finish(room, winner, reason) {
  if (room.phase !== 'playing') return;
  clearTimers(room);
  room.phase = 'finished';
  room.result = { winnerId: winner ? winner.id : null, reason };
  if (winner) winner.wins++;
  else room.draws++;
  room.rematch = new Set();
  broadcast(room);
}

function resetToLobby(room) {
  clearTimers(room);
  room.phase = 'lobby';
  room.startsAt = room.endsAt = room.roundStartsAt = null;
  room.result = null;
  room.rematch = new Set();
  for (const p of room.players) {
    p.word = null;
    p.guesses = [];
    p.pending = null;
    p.solved = false;
  }
  room.roundStartsAt = null;
  room.botKey = null;
  broadcast(room);
}

/* ---------- built-in bot opponent ---------- */
// The bot plays from its seat only: it sees the same colours a human would
// (every revealed guess, coloured against the word it is trying to guess).

const BOT_NAME = 'Bot';
const rand = (a) => a[Math.floor(Math.random() * a.length)];

function addBot(room) {
  room.players.push({ id: 'bot-' + room.code, name: BOT_NAME, ws: null, bot: true, word: null, guesses: [], pending: null, solved: false, wins: 0 });
  room.botKey = null;
}

const BOT_OPENER = { 5: 'slate', 6: 'arisen' };

function botPick(b, human, len) {
  const { answers, targets } = LISTS[len];
  const target = human.word;
  const seen = [...b.guesses, ...human.guesses].filter(Boolean).map((g) => [g, evaluate(g, target)]);
  const mine = new Set(b.guesses);
  const ok = (c) => !mine.has(c) && seen.every(([g, m]) => evaluate(g, c) === m);
  let pool = answers.filter(ok);
  if (!pool.length) pool = [...targets].filter(ok);
  return b.guesses.length === 0 ? BOT_OPENER[len] : rand(pool);
}

function botAct(room) {
  const b = room.players.find((p) => p.bot);
  const human = b && other(room, b);
  if (!b || !human) return;
  const wait = (ms) => (TEST ? 30 : ms);

  if (room.phase === 'lobby' && !b.word && room.botKey !== 'word') {
    room.botKey = 'word';
    setTimeout(() => {
      room.botKey = null;
      if (room.phase !== 'lobby' || b.word) return;
      b.word = rand(LISTS[room.settings.len].answers);
      broadcast(room);
      maybeStart(room);
    }, wait(1500 + Math.random() * 2000));
  } else if (room.phase === 'playing' && !b.pending) {
    const key = 'g' + b.guesses.length;
    if (room.botKey === key) return;
    room.botKey = key;
    const t = room.settings.timer ? room.settings.timer * 600 : Infinity;
    const delay = Math.min(wait((b.guesses.length ? 4000 : 6000) + Math.random() * 9000), t);
    setTimeout(() => {
      if (room.phase !== 'playing' || b.pending || b.guesses.length !== Number(key.slice(1))) return;
      b.pending = botPick(b, human, room.settings.len);
      if (human.pending) resolveRound(room, false);
      else broadcast(room);
    }, delay);
  } else if (room.phase === 'finished' && room.botKey !== 'rematch') {
    room.botKey = 'rematch';
    setTimeout(() => {
      if (room.phase !== 'finished') return;
      room.rematch.add(b.id);
      if (room.players.every((x) => room.rematch.has(x.id))) resetToLobby(room);
      else broadcast(room);
    }, wait(7000));
  }
}

/* ---------- message handling ---------- */

function handle(ws, ctx, msg) {
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'ping') return send(ws, { type: 'pong' });

  if (msg.type === 'join') {
    if (ctx.room) return;
    if (ctx.identity) msg = { ...msg, ...ctx.identity }; // the cookie says who you are, not the page
    const code = String(msg.room || '').toUpperCase();
    if (!validCode(code) || !validId(msg.id)) return send(ws, { type: 'error', code: 'bad_join' });
    let room = rooms.get(code);
    if (!room && battleships.rooms.has(code)) return send(ws, { type: 'error', code: 'other_game', game: 'battleships' });
    if (!room) {
      if (rooms.size >= MAX_ROOMS) return send(ws, { type: 'error', code: 'busy' });
      room = makeRoom(code);
      rooms.set(code, room);
    }
    let p = room.players.find((x) => x.id === msg.id);
    if (!p) {
      if (room.players.length >= 2) return send(ws, { type: 'full' });
      p = { id: msg.id, name: cleanName(msg.name), ws: null, word: null, guesses: [], pending: null, solved: false, wins: 0 };
      room.players.push(p);
    } else if (msg.name) {
      p.name = cleanName(msg.name);
    }
    if (p.ws && p.ws !== ws) {
      p.ws.ctx = null;
      p.ws.close(4000, 'replaced');
    }
    p.ws = ws;
    ctx.room = room;
    ctx.player = p;
    broadcast(room);
    return;
  }

  const { room, player: p } = ctx;
  if (!room || !p) return;
  room.touched = Date.now();

  switch (msg.type) {
    case 'setName':
      if (ctx.identity) return;
      p.name = cleanName(msg.name);
      return broadcast(room);

    case 'setTimer': {
      const t = Number(msg.timer);
      if (room.phase !== 'lobby' || !TIMER_CHOICES.includes(t)) return;
      room.settings.timer = t;
      return broadcast(room);
    }

    case 'setLength': {
      // switching word length clears both secret words: they no longer fit
      const len = Number(msg.len);
      if (room.phase !== 'lobby' || !LENGTHS.includes(len) || room.settings.len === len) return;
      room.settings.len = len;
      for (const x of room.players) x.word = null;
      room.botKey = null;
      return broadcast(room);
    }

    case 'setWord': {
      if (room.phase !== 'lobby') return;
      const w = String(msg.word || '').toLowerCase();
      if (!isValidWord(w, room.settings.len)) return send(ws, { type: 'error', code: 'invalid_word' });
      if (!isValidTarget(w, room.settings.len)) return send(ws, { type: 'error', code: 'invalid_target' }); // plurals can be guessed but never set
      p.word = w;
      broadcast(room);
      return maybeStart(room);
    }

    case 'clearWord':
      if (room.phase !== 'lobby') return;
      p.word = null;
      return broadcast(room);

    case 'guess': {
      // Locks in this round's guess. It stays hidden until both players have locked in.
      if (room.phase !== 'playing' || p.pending) return;
      const o = other(room, p);
      if (!o || !o.word) return;
      const w = String(msg.word || '').toLowerCase();
      if (!isValidWord(w, room.settings.len)) return send(ws, { type: 'error', code: 'invalid_guess' });
      if (p.guesses.includes(w)) return send(ws, { type: 'error', code: 'repeat_guess' });
      if (room.endsAt && Date.now() > room.endsAt + GRACE_MS) return; // the clock is authoritative
      p.pending = w;
      if (o.pending) return resolveRound(room, false);
      return broadcast(room);
    }

    case 'rematch':
      if (room.phase !== 'finished') return;
      room.rematch.add(p.id);
      if (room.players.length === 2 && room.players.every((x) => room.rematch.has(x.id))) {
        return resetToLobby(room);
      }
      return broadcast(room);

    case 'newGame': { // drop this game and pick new words (the page asks first)
      if (room.phase === 'lobby') return;
      const o = other(room, p);
      if (o) send(o.ws, { type: 'restarted' });
      return resetToLobby(room);
    }
  }
}

/* ---------- http + ws ---------- */

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true); // Railway's proxy sets X-Forwarded-For / -Proto
app.use(compression());
app.get('/healthz', (_req, res) => res.type('text').send('ok'));
gate.install(app); // everything below needs the cookie
// who is in each game right now, for the home page
app.get('/api/presence', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  const online = (room) => (room ? room.players.filter((p) => p.ws && !p.bot).map((p) => p.name) : []);
  res.json({ wordle: online(rooms.get(WORDLE_ROOM)), battleships: online(battleships.rooms.get(BATTLE_ROOM)), monopoly: monopoly.online(), pinkCity: pinkCity.online(), doggyPaddle: doggyPaddle.online(), pawDeDeux: pawDeDeux.online(), crumbTrail: crumbTrail.online(), notTheBath: notTheBath.online() });
});
app.post('/api/rooms', (_req, res) => {
  if (rooms.size >= MAX_ROOMS) return res.status(503).json({ error: 'busy' });
  const code = newCode();
  if (!code) return res.status(503).json({ error: 'busy' });
  const room = makeRoom(code);
  if (_req.query.bot === '1') addBot(room);
  rooms.set(code, room);
  res.json({ code });
});
app.post('/api/battleships', (_req, res) => {
  if (battleships.rooms.size >= MAX_ROOMS) return res.status(503).json({ error: 'busy' });
  const code = newCode();
  if (!code) return res.status(503).json({ error: 'busy' });
  battleships.createRoom(code);
  res.json({ code });
});
// which game a typed code belongs to, so one "join a friend" box works for every game
app.get('/api/lookup/:code', (req, res) => {
  const code = String(req.params.code).toUpperCase();
  res.set('Cache-Control', 'no-store');
  if (rooms.has(code)) return res.json({ game: 'wordle', path: '/r/' + code });
  if (battleships.rooms.has(code)) return res.json({ game: 'battleships', path: '/b/' + code });
  res.status(404).json({ error: 'not_found' });
});
app.use(
  express.static(path.join(__dirname, 'public'), {
    setHeaders: (res, file) => {
      // pages and code revalidate on every load so a deploy shows up straight away; word lists cache for a day
      if (/\.txt$/.test(file)) res.setHeader('Cache-Control', 'public, max-age=86400');
      else res.setHeader('Cache-Control', 'no-cache');
    },
  })
);
// three.js for the Monopoly board, straight from node_modules (no bundler)
const threeDir = path.join(__dirname, 'node_modules', 'three');
const cacheDay = { setHeaders: (res) => res.setHeader('Cache-Control', 'public, max-age=86400') };
app.use('/vendor/three/build', express.static(path.join(threeDir, 'build'), cacheDay));
app.use('/vendor/three/jsm', express.static(path.join(threeDir, 'examples', 'jsm'), cacheDay));
const sendPage = (file) => (_req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'public', file));
};
app.get(/^\/(wordle\/?$|r\/[A-Za-z0-9]{4,8}\/?$)/, sendPage('index.html'));
app.get(/^\/battleships\/?$/, sendPage('battleships/index.html'));
app.get(/^\/monopoly\/?$/, sendPage('monopoly/index.html'));
app.get(/^\/pink-city\/?$/, sendPage('pink-city/index.html'));
app.get(/^\/doggy-paddle\/?$/, sendPage('doggy-paddle/index.html'));
app.get(/^\/paw-de-deux\/?$/, sendPage('paw-de-deux/index.html'));
app.get(/^\/crumb-trail\/?$/, sendPage('crumb-trail/index.html'));
app.get(/^\/not-the-bath\/?$/, sendPage('not-the-bath/index.html'));
app.get(/^\/b\/[A-Za-z0-9]{4,8}\/?$/, sendPage('battleships/index.html'));
app.use((_req, res) => res.redirect('/'));

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
const bsWss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
const monoWss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
monopoly.attach(monoWss);
const pinkCityWss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
pinkCity.attach(pinkCityWss);
const doggyPaddleWss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
doggyPaddle.attach(doggyPaddleWss);
const pawDeDeuxWss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
pawDeDeux.attach(pawDeDeuxWss);
const crumbTrailWss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
crumbTrail.attach(crumbTrailWss);
const notTheBathWss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
notTheBath.attach(notTheBathWss);
battleships.attach(bsWss, (code) => !rooms.has(code));
server.on('upgrade', (req, socket, head) => {
  const { pathname } = new URL(req.url, 'http://x');
  const target = pathname === '/ws' ? wss : pathname === '/bs/ws' ? bsWss : pathname === '/mono/ws' ? monoWss : pathname === '/pink-city/ws' ? pinkCityWss : pathname === '/doggy-paddle/ws' ? doggyPaddleWss : pathname === '/paw-de-deux/ws' ? pawDeDeuxWss : pathname === '/crumb-trail/ws' ? crumbTrailWss : pathname === '/not-the-bath/ws' ? notTheBathWss : null;
  if (!target) return socket.destroy();
  const identity = gate.identify(req);
  if (identity === false) {
    socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    return;
  }
  target.handleUpgrade(req, socket, head, (ws) => {
    ws.identity = identity;
    target.emit('connection', ws, req);
  });
});

wss.on('connection', (ws) => {
  const ctx = { room: null, player: null, identity: ws.identity };
  ws.ctx = ctx;
  ws.isAlive = true;
  ws.on('pong', () => (ws.isAlive = true));
  ws.on('message', (data) => {
    let msg;
    try {
      msg = JSON.parse(data.toString());
    } catch {
      return;
    }
    try {
      handle(ws, ctx, msg);
    } catch (e) {
      console.error('handler error', e);
    }
  });
  ws.on('close', () => {
    const { room, player } = ctx;
    if (room && player && player.ws === ws) {
      player.ws = null;
      broadcast(room);
    }
  });
  ws.on('error', () => {});
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 25000).unref();

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const online = room.players.some((p) => p.ws);
    if (!online && now - room.touched > ROOM_TTL_MS) {
      clearTimers(room);
      rooms.delete(code);
    }
  }
}, 10 * 60 * 1000).unref();

if (require.main === module) {
  server.listen(PORT, () => console.log(`Games listening on :${PORT}`));
}

module.exports = { server, rooms, battleships };
