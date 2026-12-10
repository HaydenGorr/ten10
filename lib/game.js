'use strict';
const fs = require('fs');
const path = require('path');

const LENGTHS = [5, 6]; // the word-length setting

function loadList(file, len) {
  const re = new RegExp(`^[a-z]{${len}}$`);
  return fs
    .readFileSync(path.join(__dirname, '..', 'public', file), 'utf8')
    .split('\n')
    .map((w) => w.trim().toLowerCase())
    .filter((w) => re.test(w));
}

// One set of lists per word length. 5 letters uses the original files; 6 uses the *6.txt files
// built by scripts/build-six.js.
const LISTS = {};
for (const len of LENGTHS) {
  const sfx = len === 5 ? '' : String(len);
  LISTS[len] = {
    words: new Set(loadList(`words${sfx}.txt`, len)), // may be GUESSED
    answers: loadList(`answers${sfx}.txt`, len), // everyday words for "Surprise me" and the bot
    targets: new Set(loadList(`targets${sfx}.txt`, len)), // may be chosen as a SECRET word (no plurals)
  };
}
const { words: WORDS, answers: ANSWERS, targets: TARGETS } = LISTS[5];

const listFor = (w) => (typeof w === 'string' ? LISTS[w.length] : null);
const isValidWord = (w, len) => !!listFor(w) && (!len || w.length === len) && listFor(w).words.has(w.toLowerCase());
const isValidTarget = (w, len) => !!listFor(w) && (!len || w.length === len) && listFor(w).targets.has(w.toLowerCase());

/**
 * Standard Wordle scoring (handles duplicate letters correctly).
 * Returns a string as long as the guess: c = correct (green), p = present (yellow), a = absent.
 */
function evaluate(guess, target) {
  const n = guess.length;
  const res = Array(n).fill('a');
  const left = {};
  for (let i = 0; i < n; i++) {
    if (guess[i] === target[i]) res[i] = 'c';
    else left[target[i]] = (left[target[i]] || 0) + 1;
  }
  for (let i = 0; i < n; i++) {
    if (res[i] === 'c') continue;
    if (left[guess[i]] > 0) {
      res[i] = 'p';
      left[guess[i]]--;
    }
  }
  return res.join('');
}

module.exports = { LENGTHS, LISTS, WORDS, ANSWERS, TARGETS, isValidWord, isValidTarget, evaluate };
