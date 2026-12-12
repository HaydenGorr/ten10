'use strict';
// The site is locked to two people: a question gate, a signed cookie, and an identity
// (Hayden or Rachel) that the server, not the page, decides.
process.env.DUELLE_TEST = '1';
delete process.env.DUELLE_GATE;
const assert = require('assert');
const WebSocket = require('ws');
const gate = require('../lib/gate');
const { server } = require('../server');

// ---- the answer ----
assert.ok(gate.isAnswer('onions') && gate.isAnswer('ONIONS') && gate.isAnswer('  Onions '));
assert.ok(gate.isAnswer('onion') && gate.isAnswer('Onion'));
assert.ok(!gate.isAnswer('onionss') && !gate.isAnswer('chilli') && !gate.isAnswer('') && !gate.isAnswer(null));
console.log('ok  gate: "onions" or "onion" in any case, nothing else');

// ---- location guess ----
const c = (geo) => gate.classify(geo).who;
assert.strictEqual(c({ city: 'London', zip: 'W5', lat: 51.51, lon: -0.3 }), 'hayden');
assert.strictEqual(c({ city: 'London', zip: 'W13 9', lat: 51.5085, lon: -0.1257 }), 'hayden', 'postcode beats the city-centre point');
assert.strictEqual(c({ city: 'Romford', zip: '', lat: 51.58, lon: 0.18 }), 'rachel');
assert.strictEqual(c({ city: 'London', zip: 'RM1', lat: 51.5085, lon: -0.1257 }), 'rachel');
assert.strictEqual(c({ city: 'Hornchurch' }), 'rachel');
assert.strictEqual(c({ city: 'London', district: 'Ealing' }), 'hayden');
assert.strictEqual(c({ city: 'London', zip: 'EC1A', lat: 51.5085, lon: -0.1257 }), null, 'central London is too close to call');
assert.strictEqual(c({ city: 'London', lat: 51.51, lon: -0.33 }), 'hayden');
assert.strictEqual(c({ city: 'London', lat: 51.57, lon: 0.15 }), 'rachel');
assert.strictEqual(c({ city: 'Manchester', lat: 53.48, lon: -2.24 }), null);
assert.strictEqual(c(null), null);
console.log('ok  gate: location guess (postcode, town, then west/east of centre)');

// ---- cookie signing ----
assert.deepStrictEqual(gate.decode(gate.encode('rachel')), { who: 'rachel' });
assert.deepStrictEqual(gate.decode(gate.encode(null)), { who: null });
const [body] = gate.encode('hayden').split('.');
const forged = Buffer.from(JSON.stringify({ v: 1, who: 'rachel' })).toString('base64url') + '.' + gate.encode('hayden').split('.')[1];
assert.strictEqual(gate.decode(forged), null, 'a body swapped under another signature is refused');
assert.strictEqual(gate.decode(body + '.nope'), null);
console.log('ok  gate: cookie is signed');

function wsClient(port, path, cookie, join) {
  const ws = new WebSocket(`ws://localhost:${port}${path}`, { headers: cookie ? { Cookie: cookie } : {} });
  const cl = { ws, state: null, waiters: [] };
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    if (m.type !== 'state') return;
    cl.state = m;
    cl.waiters = cl.waiters.filter((w) => !w.fn(m) || (w.res(m), false));
  });
  cl.opened = new Promise((res, rej) => {
    ws.on('open', () => { ws.send(JSON.stringify(join)); res(true); });
    ws.on('unexpected-response', (_req, r) => res(r.statusCode));
    ws.on('error', rej);
  });
  cl.until = (fn) => new Promise((res, rej) => {
    if (cl.state && fn(cl.state)) return res(cl.state);
    const t = setTimeout(() => rej(new Error('timed out; state=' + JSON.stringify(cl.state))), 4000);
    cl.waiters.push({ fn, res: (m) => { clearTimeout(t); res(m); } });
  });
  return cl;
}

server.listen(0, async () => {
  const { port } = server.address();
  const base = `http://localhost:${port}`;
  const cookieOf = (r) => (r.headers.get('set-cookie') || '').split(';')[0];
  try {
    // locked without the cookie
    const page = await fetch(base + '/');
    assert.strictEqual(page.status, 401);
    assert.match(await page.text(), /Name the hottest spice/);
    assert.strictEqual((await fetch(base + '/wordle')).status, 401);
    assert.strictEqual((await fetch(base + '/app.js')).status, 401);
    assert.strictEqual((await fetch(base + '/words.txt')).status, 401);
    assert.strictEqual((await fetch(base + '/api/presence')).status, 401);
    assert.strictEqual((await fetch(base + '/api/rooms', { method: 'POST' })).status, 401);
    assert.strictEqual((await fetch(base + '/healthz')).status, 200, 'Railway health check stays open');
    assert.strictEqual(await wsClient(port, '/ws', null, {}).opened, 401, 'websockets need the cookie too');
    assert.strictEqual(await wsClient(port, '/ws', 'dd=' + forged, {}).opened, 401);
    console.log('ok  gate: pages, scripts, word lists, api and websockets are locked');

    // the answer
    const post = (answer) => fetch(base + '/api/gate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answer }) });
    const wrong = await post('paprika');
    assert.strictEqual(wrong.status, 401);
    assert.ok(!wrong.headers.get('set-cookie'));
    const right = await post('OnIoNs');
    assert.strictEqual(right.status, 200);
    const r = await right.json();
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.who, null, 'a local address cannot be located, so nobody is guessed');
    const sc = right.headers.get('set-cookie');
    assert.match(sc, /HttpOnly/);
    assert.match(sc, /Max-Age=34560000/);
    const anon = cookieOf(right);
    assert.strictEqual((await fetch(base + '/', { headers: { Cookie: anon } })).status, 200);
    assert.deepStrictEqual((await (await fetch(base + '/api/me', { headers: { Cookie: anon } })).json()).who, null);
    assert.strictEqual(await wsClient(port, '/ws', anon, {}).opened, 401, 'pick who you are before joining a game');
    console.log('ok  gate: right answer (any case) sets a 400-day cookie; wrong answers do not');

    // pick who you are
    const pick = async (who, cookie) => {
      const res = await fetch(base + '/api/me', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ who }) });
      assert.strictEqual(res.status, 200);
      return cookieOf(res);
    };
    assert.strictEqual((await fetch(base + '/api/me', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: anon }, body: JSON.stringify({ who: 'mallory' }) })).status, 400);
    const hayden = await pick('hayden', anon);
    const rachel = await pick('rachel', anon);
    assert.deepStrictEqual(await (await fetch(base + '/api/me', { headers: { Cookie: rachel } })).json(), { who: 'rachel', name: 'Rachel', people: gate.PEOPLE });
    // a right answer later keeps who you already are
    const again = await fetch(base + '/api/gate', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: rachel }, body: JSON.stringify({ answer: 'onions' }) });
    assert.strictEqual((await again.json()).who, 'rachel');
    console.log('ok  gate: choose Hayden or Rachel, and it sticks');

    // Wordle: both land in the same standing room, named by the cookie whatever the page sends
    const h = wsClient(port, '/ws', hayden, { type: 'join', room: 'WORDLE', id: 'spoofed-id-1', name: 'Evil' });
    const s1 = await h.until((m) => m.room === 'WORDLE');
    assert.strictEqual(s1.you.name, 'Hayden');
    assert.strictEqual(s1.you.id, 'player-hayden');
    assert.strictEqual(s1.opp, null);
    const rc = wsClient(port, '/ws', rachel, { type: 'join', room: 'WORDLE', id: 'another-id-2', name: 'Hayden' });
    const s2 = await rc.until((m) => m.opp);
    assert.strictEqual(s2.you.name, 'Rachel');
    assert.strictEqual(s2.opp.name, 'Hayden');
    await h.until((m) => m.opp && m.opp.name === 'Rachel' && m.opp.online);
    rc.ws.send(JSON.stringify({ type: 'setName', name: 'Someone' }));
    // a second Hayden tab takes over Hayden's seat rather than becoming a third player
    const h2 = wsClient(port, '/ws', hayden, { type: 'join', room: 'WORDLE', id: 'yet-another-3', name: 'x' });
    const s3 = await h2.until((m) => m.opp);
    assert.strictEqual(s3.you.id, 'player-hayden');
    assert.strictEqual(s3.opp.name, 'Rachel', 'names cannot be changed once the cookie names you');
    console.log('ok  wordle: Hayden and Rachel are put in the same game automatically');

    // Battleships too
    const bh = wsClient(port, '/bs/ws', hayden, { type: 'join', room: 'BATTLE', id: 'whatever-1', name: 'x' });
    const br = wsClient(port, '/bs/ws', rachel, { type: 'join', room: 'BATTLE', id: 'whatever-2', name: 'y' });
    const b = await bh.until((m) => m.names && m.names[1]);
    assert.deepStrictEqual(b.names, ['Hayden', 'Rachel']);
    assert.strictEqual(b.phase, 'placing');
    await br.until((m) => m.phase === 'placing');
    const presence = await (await fetch(base + '/api/presence', { headers: { Cookie: hayden } })).json();
    assert.deepStrictEqual(presence.wordle.sort(), ['Hayden', 'Rachel']);
    assert.deepStrictEqual(presence.battleships.sort(), ['Hayden', 'Rachel']);
    assert.strictEqual((await fetch(base + '/battleships', { headers: { Cookie: hayden } })).status, 200);
    console.log('ok  battleships: same, and the home page can see who is in which game');

    for (const x of [h, h2, rc, bh, br]) x.ws.close();
    console.log('\nall gate tests passed');
    process.exit(0);
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
});
