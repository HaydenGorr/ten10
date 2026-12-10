'use strict';
// Builds the 6-letter word lists for the "6 letters" game setting:
//   public/words6.txt   words that may be GUESSED: ENABLE (public domain) plus SCOWL up to size 70
//   public/targets6.txt words that may be SET as a secret word: the guess list minus plurals
//   public/answers6.txt everyday words for "Surprise me" and the bot: SCOWL's common sizes (<= 35)
//
// Plurals are found by scripts/plurals.js. Pass the same two sources as build-targets.js:
//   node scripts/build-six.js path/to/enable1.txt path/to/scowl-2020.12.07/final
const fs = require('fs');
const path = require('path');
const { loadSources } = require('./plurals');

const { enable: enableAll, enableSet: enable, scowl70, scowlLevel, known, isPlural } = loadSources(...process.argv.slice(2));
const out = path.join(__dirname, '..', 'public');
const six = (w) => /^[a-z]{6}$/.test(w);

// Slurs are kept out of every list (they could be set as a word or shown as a guess).
// Crude words stay guessable but never come up as an everyday ("Surprise me" / bot) word.
const BLOCK = new Set(['niggaz', 'chinky', 'krauts', 'dagoes', 'sambos', 'lezzes', 'lezzie', 'gypper']);
const NOT_EVERYDAY = new Set(['bugger', 'pissed', 'pisser', 'pisses', 'wanked', 'dicked', 'tosser', 'gayest']);

const scowl35 = scowlLevel(35);

// Everyday words skip verb forms and superlatives ("bashed", "aiming", "bluest") so surprises
// are base words, like the original answer list. Those words can still be set by hand.
const isInflected = (w) =>
  (w.endsWith('ed') && (known(w.slice(0, -2)) || known(w.slice(0, -1)) || (w[3] === w[2] && known(w.slice(0, 3))) || (w.endsWith('ied') && known(w.slice(0, -3) + 'y')))) ||
  (w.endsWith('ing') && (known(w.slice(0, -3)) || known(w.slice(0, -3) + 'e'))) ||
  (w.endsWith('est') && (known(w.slice(0, -3)) || known(w.slice(0, -2))));

const sorted = (set) => [...set].sort();
const words = sorted(new Set([...enableAll.filter(six), ...[...scowl70].filter(six)].filter((w) => !BLOCK.has(w))));
const targets = words.filter((w) => !isPlural(w));
const targetSet = new Set(targets);
// everyday words must also be in ENABLE, so a word only SCOWL knows never comes up as a surprise
const answers = sorted([...scowl35].filter((w) => six(w) && enable.has(w) && targetSet.has(w) && !NOT_EVERYDAY.has(w) && !isInflected(w)));

const write = (f, list) => fs.writeFileSync(path.join(out, f), list.join('\n') + '\n');
write('words6.txt', words);
write('targets6.txt', targets);
write('answers6.txt', answers);
console.log(`words6: ${words.length}, targets6: ${targets.length}, answers6: ${answers.length}`);
