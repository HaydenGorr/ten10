'use strict';
// Shared by build-targets.js (5 letters) and build-six.js (6 letters).
// A word is a plural when it ends in a single "s" and the shorter word left after
// taking off "s", "es" or "ies"->"y" is itself a word: "plants" -> "plant",
// "boxes" -> "box", "cities" -> "city". Singulars such as "rictus", "lotus" and
// "canvas" stay, because "rictu", "lotu" and "canva" are not words.
//
// The shorter words come from two sources that do not live in this repo:
//   ENABLE: https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt (public domain)
//   SCOWL:  https://downloads.sourceforge.net/wordlist/scowl-2020.12.07.tar.gz (use its final/ folder)
const fs = require('fs');
const path = require('path');

// Singular words whose shorter form happens to be an obscure word ("kudo", "genu", "chao", "alway").
const SINGULAR = new Set(['kudos', 'genus', 'chaos', 'always']);

const lines = (f) => fs.readFileSync(f, 'latin1').split(/\r?\n/).map((w) => w.trim()).filter(Boolean);

function loadSources(enablePath, scowlDir) {
  if (!enablePath || !scowlDir) {
    console.error(`usage: node ${path.relative(process.cwd(), process.argv[1])} <enable1.txt> <scowl final dir>`);
    process.exit(1);
  }
  const enable = lines(enablePath).map((w) => w.toLowerCase());
  const scowlLevel = (max) => {
    const words = new Set();
    for (const f of fs.readdirSync(scowlDir)) {
      const m = f.match(/^(english|american|british)-words\.(\d+)$/);
      if (m && Number(m[2]) <= max) for (const w of lines(path.join(scowlDir, f))) words.add(w);
    }
    return words;
  };
  const scowl70 = scowlLevel(70);
  const enableSet = new Set(enable);
  const known = (w) => enableSet.has(w) || scowl70.has(w);
  const isPlural = (w) => {
    if (!w.endsWith('s') || w.endsWith('ss') || SINGULAR.has(w)) return false;
    // a word neither source knows (many 5-letter guesses come from a bigger Scrabble list) has no
    // shorter word to check against, so it keeps the old rule: a single "s" ending means plural
    if (!known(w)) return true;
    return known(w.slice(0, -1)) || (w.endsWith('es') && known(w.slice(0, -2))) || (w.endsWith('ies') && known(w.slice(0, -3) + 'y'));
  };
  return { enable, enableSet, scowl70, scowlLevel, known, isPlural };
}

module.exports = { loadSources };
