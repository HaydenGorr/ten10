'use strict';
// Builds public/targets.txt: the words that may be chosen as a SECRET word.
// public/words.txt stays the (much larger) list of words that may be GUESSED,
// like the real game's allowed-guesses vs answers split.
//
// Rule: every original answer is a target; any other word is a target unless it is a
// plural, which scripts/plurals.js decides by checking whether the shorter word exists
// ("roots" -> "root" is a plural, "lotus" -> "lotu" is not).
//   node scripts/build-targets.js path/to/enable1.txt path/to/scowl-2020.12.07/final
const fs = require('fs');
const path = require('path');
const { loadSources } = require('./plurals');

const { isPlural } = loadSources(...process.argv.slice(2));
const dir = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean);

const valid = read('words.txt');
const answers = new Set(read('answers.txt'));
const targets = valid.filter((w) => answers.has(w) || !isPlural(w));
fs.writeFileSync(path.join(dir, 'targets.txt'), targets.join('\n') + '\n');
console.log(`targets: ${targets.length} of ${valid.length} valid words (${valid.length - targets.length} excluded as plurals)`);
