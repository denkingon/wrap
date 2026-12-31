#!/usr/bin/env node
'use strict';
// Turns a list of words into src/rude.json. Keep the list out of this public repository.
// Usage: node scripts/rude-words.js path/to/list.txt
// Lines:  word    not allowed anywhere in a text      =word   only when it is the whole text
//         ^word   only when written like this (katakana)   +word   fine although it contains one
const fs = require('fs');
const path = require('path');
const { hash, hira, wide, bare, short, latin } = require('../src/rude');

const fine = [], words = { plain: new Set(), short: new Set(), blank: new Set(), latin: new Set(), kata: new Set(), whole: new Set() };
for (const raw of fs.readFileSync(process.argv[2], 'utf8').split('\n')) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  const w = hira(wide(line.replace(/^[=^+]/, '')));
  if (line[0] === '+') { fine.push(...new Set([w, wide(line.slice(1))])); continue; }
  if (line[0] === '^') { words.kata.add(hash(wide(line.slice(1)))); continue; }
  if (line[0] === '=') { words.whole.add(hash(w)); continue; }
  if (w.includes('*')) { words.blank.add(hash(w)); continue; }
  if (/^[a-z]+$/.test(w)) words.latin.add(hash(latin(w)));
  else {
    words.plain.add(hash(bare(w)));
    if (short(w).length >= (w.includes('ー') ? 4 : 3)) words.short.add(hash(short(w)));
  }
  // One letter in the middle blanked out.
  const cs = Array.from(w);
  for (let i = 1; i < cs.length - 1; i++) words.blank.add(hash([...cs.slice(0, i), '*', ...cs.slice(i + 1)].join('')));
}
fine.sort((a, b) => b.length - a.length);
const out = { fine, words: Object.fromEntries(Object.entries(words).map(([k, v]) => [k, [...v].sort()])) };
fs.writeFileSync(path.join(__dirname, '../src/rude.json'), JSON.stringify(out) + '\n');
console.log(Object.entries(out.words).map(([k, v]) => `${k} ${v.length}`).join(', '));
