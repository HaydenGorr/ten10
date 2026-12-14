'use strict';
// The saved Monopoly game survives a "restart" (re-opening the store) until a new game or clear.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const store = require('../lib/monopoly/store');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mono-'));
const players = [{ id: 'player-hayden', name: 'Hayden' }, { id: 'player-rachel', name: 'Rachel' }];
try {
  let g = store.open({ dir });
  assert.strictEqual(g.current(), null);
  assert.strictEqual(g.act('player-hayden', { type: 'roll' }).ok, false);

  const s = g.start(players, { seed: 7, shuffleOrder: false });
  const first = s.players[s.current].id;
  assert.ok(g.act(first, { type: 'roll' }).ok);
  const afterRoll = g.current();
  assert.strictEqual(g.act('nobody', { type: 'roll' }).ok, false); // refused moves don't change the save

  // restart: a fresh store reads back the same game
  g = store.open({ dir });
  assert.deepStrictEqual(g.current(), afterRoll);
  assert.ok(!fs.readdirSync(dir).some((f) => f.endsWith('.tmp')));

  // a finished game stays saved so both can see the result
  const over = { ...g.current(), phase: 'over' };
  fs.writeFileSync(g.file, JSON.stringify(over));
  g = store.open({ dir });
  assert.strictEqual(g.current().phase, 'over');
  assert.strictEqual(g.act(first, { type: 'roll' }).ok, false);

  // starting a new game replaces it
  const fresh = g.start(players, { seed: 9 });
  assert.strictEqual(store.open({ dir }).current().rng, fresh.rng);
  assert.strictEqual(store.open({ dir }).current().phase, 'preRoll');

  // a corrupt file is ignored, not fatal
  fs.writeFileSync(g.file, '{not json');
  assert.strictEqual(store.open({ dir }).current(), null);

  g.clear();
  assert.strictEqual(store.open({ dir }).current(), null);
  console.log('monopoly store tests passed');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
