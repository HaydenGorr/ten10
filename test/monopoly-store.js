'use strict';
// The saved Monopoly game survives a "restart" (re-opening the store) until a new game or clear.
// Runs against the JSON-file fallback always, and against Postgres too when
// MONOPOLY_TEST_DATABASE_URL points at a throwaway database.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const store = require('../lib/monopoly/store');
const engine = require('../lib/monopoly/engine');

const players = [{ id: 'player-hayden', name: 'Hayden' }, { id: 'player-rachel', name: 'Rachel' }];

async function suite(label, opts, corrupt) {
  let g = await store.open(opts);
  await g.clear();
  assert.strictEqual(g.current(), null);
  assert.strictEqual((await g.act('player-hayden', { type: 'roll' })).ok, false);

  const s = await g.start(players, { seed: 7, shuffleOrder: false });
  const first = s.players[s.current].id;
  assert.ok((await g.act(first, { type: 'roll' })).ok);
  const afterRoll = g.current();
  assert.strictEqual((await g.act('nobody', { type: 'roll' })).ok, false);

  // moves sent at the same moment are applied one after another, never lost
  const [a1] = engine.legalActions(afterRoll, first);
  const mid = engine.act(afterRoll, first, a1).state;
  const [a2] = engine.legalActions(mid, mid.players[mid.current].id);
  const results = await Promise.all([g.act(first, a1), g.act(mid.players[mid.current].id, a2)]);
  assert.ok(results.every((r) => r.ok), 'both queued moves apply in order');
  const afterBurst = g.current();
  assert.strictEqual(afterBurst.phase, engine.act(mid, mid.players[mid.current].id, a2).state.phase);
  await g.close();

  // restart: a fresh store reads back the same game
  g = await store.open(opts);
  assert.deepStrictEqual(g.current(), afterBurst);
  assert.notDeepStrictEqual(afterBurst, afterRoll);

  // a finished game stays saved so both can see the result, and takes no more moves
  await g.close();
  await corrupt.write({ ...afterBurst, phase: 'over' });
  g = await store.open(opts);
  assert.strictEqual(g.current().phase, 'over');
  assert.strictEqual((await g.act(first, { type: 'roll' })).ok, false);

  // starting a new game replaces it
  const fresh = await g.start(players, { seed: 9 });
  await g.close();
  g = await store.open(opts);
  assert.strictEqual(g.current().rng, fresh.rng);
  assert.strictEqual(g.current().phase, 'preRoll');

  // an unreadable save is ignored, not fatal
  await g.close();
  await corrupt.write(corrupt.junk);
  g = await store.open(opts);
  assert.strictEqual(g.current(), null);

  await g.clear();
  await g.close();
  g = await store.open(opts);
  assert.strictEqual(g.current(), null);
  await g.close();
  console.log(`monopoly store tests passed (${label})`);
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mono-'));
  const file = path.join(dir, store.FILE);
  try {
    await suite('file', { databaseUrl: '', dir }, {
      write: async (v) => fs.writeFileSync(file, typeof v === 'string' ? v : JSON.stringify(v)),
      junk: '{not json',
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  const url = process.env.MONOPOLY_TEST_DATABASE_URL;
  if (!url) return console.log('monopoly store: Postgres not tested (set MONOPOLY_TEST_DATABASE_URL)');
  const { Client } = require('pg');
  const raw = async (v) => {
    const c = new Client({ connectionString: url });
    await c.connect();
    await c.query(`UPDATE ${store.TABLE} SET state = $1 WHERE id = 1`, [JSON.stringify(v)]);
    await c.end();
  };
  await suite('postgres', { databaseUrl: url }, { write: raw, junk: { hello: 'not a game' } });
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
