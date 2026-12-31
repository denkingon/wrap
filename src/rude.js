'use strict';
// Keeps obscene words off the stamps, nicknames and answers people write. This repository is public, so
// the words are kept as hashes (src/rude.json, made by scripts/rude-words.js from
// a list outside the repository) and only what must stay allowed is readable.
//
// A text is read in several ways, so that kana, width, spaces, stretched sounds,
// look-alike letters and a blanked-out letter don't hide a word.
const LIST = require('./rude.json');
const LONGEST = 12; // letters in a listed word

function hash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i', а: 'a', е: 'e', о: 'o', с: 'c', р: 'p', х: 'x', і: 'i', ѕ: 's', υ: 'u', ο: 'o', α: 'a' };
const BIG = { ゃ: 'や', ゅ: 'ゆ', ょ: 'よ', ゎ: 'わ' };
const hira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const wide = (s) => s.normalize('NFKC').toLowerCase().replace(/[\p{M}\p{Cf}]/gu, '');
const bare = (s) => s.replace(/[^\p{L}\p{N}ー*]/gu, '').replace(/っ{2,}/g, 'っ').replace(/ー{2,}/g, 'ー');
const short = (s) => bare(s).replace(/[ーっぁぃぅぇぉ*]/g, '').replace(/[ゃゅょゎ]/g, (c) => BIG[c]).replace(/(.)\1{2,}/gu, '$1');
const latin = (s) => Array.from(s, (c) => LEET[c] || c).join('').replace(/[^a-z]/g, '').replace(/(.)\1{2,}/g, '$1');

// "s e x" is one word, "yes exam" is two.
function letters(s) {
  if (!/\p{Script=Latin}|\p{Script=Cyrillic}|\p{Script=Greek}/u.test(s)) return '';
  const words = s.trim().split(/\s+/);
  const one = (w) => !!w && Array.from(w).length === 1;
  if (s.length <= 16 && words.some(one)) return latin(s);
  return words.map((w, i) => (i && !(one(w) && one(words[i - 1])) ? '|' : '') + latin(w)).join('');
}

// The ways to read a text. Each has its own set of hashes in the list.
function ways(text) {
  const s = hira(wide(text));
  const blank = s.replace(/[〇○◯●◎×✕✖]/gu, '*').replace(/[\s!?.,、。/:()「」-]/g, '').replace(/[^\p{L}\p{N}ー*]/gu, '*');
  const cut = (x) => LIST.fine.reduce((y, w) => y.split(w).join('|'), x);
  const parts = (x, f) => x.split('|').map(f);
  return {
    plain: parts(cut(s.replace(/[^\p{L}\p{N}ー]/gu, '')), bare),
    short: parts(cut(s.replace(/[^\p{L}\p{N}ー]/gu, '')), short),
    blank: parts(cut(blank), (x) => x),
    latin: parts(cut(letters(s)), (x) => x),
    // Some words are only meant that way in katakana.
    kata: parts(cut(wide(text).replace(/[\s\p{P}]/gu, '')), (x) => x),
    whole: [/\p{L}/u.test(s) ? bare(s.replace(/\*/g, '')) : s.trim(), // 07/21 is a date
      blank.includes('*') ? blank : '', /[a-z]/.test(s) ? latin(s) : ''],
  };
}

const sets = Object.fromEntries(Object.entries(LIST.words).map(([k, v]) => [k, new Set(v)]));
function rude(text) {
  for (const [way, texts] of Object.entries(ways(text))) {
    const set = sets[way];
    for (const t of texts) {
      if (way === 'whole') { if (t && set.has(hash(t))) return true; continue; }
      const cs = Array.from(t);
      for (let i = 0; i < cs.length; i++) for (let j = i + 1; j <= Math.min(cs.length, i + LONGEST); j++) if (set.has(hash(cs.slice(i, j).join('')))) return true;
    }
  }
  return false;
}

module.exports = { rude, hash, hira, wide, bare, short, latin };
