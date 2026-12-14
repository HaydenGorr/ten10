'use strict';
// Keeps the one Monopoly game on disk so it survives restarts, redeploys and both
// players dropping off. A game lasts until someone starts a new one; a finished game
// (phase 'over') stays saved so both players can still see who won.
//
// On Railway, mount a volume and the file lands there (RAILWAY_VOLUME_MOUNT_PATH is set
// automatically). DATA_DIR overrides it; locally it falls back to ./data.

const fs = require('fs');
const path = require('path');
const engine = require('./engine');

const FILE = 'monopoly-game.json';

function defaultDir() {
  return process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, '..', '..', 'data');
}

function open({ dir = defaultDir() } = {}) {
  const file = path.join(dir, FILE);
  let state = null;

  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (saved && saved.version === 1 && Array.isArray(saved.players)) state = saved;
    else console.warn('monopoly: ignoring saved game with unknown format');
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('monopoly: could not read saved game', e.message);
  }

  // write to a temp file then rename, so a crash mid-write never leaves half a game
  // (saved before it becomes current, so memory never runs ahead of the disk)
  function save(next) {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = file + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(next));
    fs.renameSync(tmp, file);
    state = next;
  }

  return {
    file,
    current: () => state,
    start(players, opts = {}) {
      save(engine.createGame({ ...opts, players }));
      return state;
    },
    act(playerId, action) {
      if (!state) return { ok: false, error: 'no game in progress', state: null, events: [] };
      const r = engine.act(state, playerId, action);
      if (r.ok) save(r.state);
      return r;
    },
    clear() {
      state = null;
      fs.rmSync(file, { force: true });
    },
  };
}

module.exports = { open, FILE };
