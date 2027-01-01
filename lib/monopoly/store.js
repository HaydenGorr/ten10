'use strict';
// Keeps the one Monopoly game saved so it survives restarts, redeploys and both
// players dropping off. A game lasts until someone starts a new one; a finished game
// (phase 'over') stays saved so both players can still see who won.
//
// On Railway the game lives in Postgres (DATABASE_URL, set by referencing the Postgres
// service's variable). Without DATABASE_URL, e.g. running locally, it falls back to a
// JSON file in DATA_DIR or ./data.
//
//   const game = await store.open();
//   game.current()                   -> saved engine state, or null
//   await game.start(players, opts)  -> new game (replaces any old one)
//   await game.act(playerId, action) -> engine.act result, saved when ok
//   await game.clear()
//
// Other one-table games can reuse it: open({ rules, name }) saves a second game under its own
// name, for any rules with the same createGame / act and a state of { version: 1, players }.
//
// Writes are queued one at a time, and a change only becomes current once it is saved.

const fs = require('fs');
const path = require('path');
const engine = require('./engine');

const FILE = 'monopoly-game.json';
const TABLE = 'monopoly_game';

const looksLikeGame = (s) => !!s && s.version === 1 && Array.isArray(s.players);

function fileBackend(dir, name) {
  const file = path.join(dir, `${name}-game.json`);
  return {
    where: file,
    async load() {
      try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch (e) {
        if (e.code !== 'ENOENT') console.error(name + ': could not read saved game', e.message);
        return null;
      }
    },
    async save(state) {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = file + '.' + process.pid + '.tmp'; // temp + rename: never half a game
      fs.writeFileSync(tmp, JSON.stringify(state));
      fs.renameSync(tmp, file);
    },
    async clear() {
      fs.rmSync(file, { force: true });
    },
    async close() {},
  };
}

async function pgBackend(connectionString, name) {
  const TABLE = `${name}_game`;
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString, max: 2 });
  pool.on('error', (e) => console.error(name + ': postgres error', e.message));
  // one row, id 1: there is only ever one game
  await pool.query(`CREATE TABLE IF NOT EXISTS ${TABLE} (
    id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    state jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`);
  return {
    where: 'postgres',
    async load() {
      const r = await pool.query(`SELECT state FROM ${TABLE} WHERE id = 1`);
      return r.rows.length ? r.rows[0].state : null;
    },
    async save(state) {
      await pool.query(
        `INSERT INTO ${TABLE} (id, state, updated_at) VALUES (1, $1, now())
         ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
        [JSON.stringify(state)]
      );
    },
    async clear() {
      await pool.query(`DELETE FROM ${TABLE} WHERE id = 1`);
    },
    close: () => pool.end(),
  };
}

async function open({
  databaseUrl = process.env.DATABASE_URL,
  dir = process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data'),
  rules = engine,
  name = 'monopoly',
} = {}) {
  const backend = databaseUrl ? await pgBackend(databaseUrl, name) : fileBackend(dir, name);
  let state = await backend.load();
  if (state && !looksLikeGame(state)) {
    console.warn(name + ': ignoring saved game with unknown format');
    state = null;
  }

  let queue = Promise.resolve();
  const serial = (fn) => {
    const run = queue.then(fn);
    queue = run.catch(() => {});
    return run;
  };

  return {
    where: backend.where,
    current: () => state,
    start: (players, opts = {}) =>
      serial(async () => {
        const next = rules.createGame({ ...opts, players });
        await backend.save(next);
        return (state = next);
      }),
    act: (playerId, action) =>
      serial(async () => {
        if (!state) return { ok: false, error: 'no game in progress', state: null, events: [] };
        const r = rules.act(state, playerId, action);
        if (r.ok) {
          await backend.save(r.state);
          state = r.state;
        }
        return r;
      }),
    clear: () =>
      serial(async () => {
        await backend.clear();
        state = null;
      }),
    close: () => serial(() => backend.close()),
  };
}

module.exports = { open, FILE, TABLE };
