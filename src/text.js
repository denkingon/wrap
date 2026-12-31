'use strict';
// What people type, before it is shown on other phones.

// One line, no invisible or direction-changing characters. Null if unusable.
function clean(text, max) {
  if (typeof text !== 'string' || text.length > max * 12) return null;
  const s = text.normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ').replace(/[\p{Cf}\p{Co}\p{Cn}\p{Cs}]/gu, (c) => (c === '\u200d' ? c : ''))
    .replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim();
  return s && Array.from(s).length <= max && /[^\s\u200d]/u.test(s) ? s : null;
}

// Two spellings of the same thing: width, case, kana and punctuation don't matter.
function keyOf(text) {
  const s = text.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  return s.replace(/[\s\p{P}\p{S}]/gu, '') || s.replace(/\s/g, '');
}

module.exports = { clean, keyOf };
