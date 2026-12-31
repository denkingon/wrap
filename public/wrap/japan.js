// The prefectures, in the usual order, and where each sits on a simple map made
// of squares: column, row, and for a few also width and height. An answer to a
// "map" card is the index here; the card's own extra places come after them.
// Shared by the page and the server.
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.WRAP_JAPAN = make();
})(typeof self === 'undefined' ? this : self, function () {
  'use strict';
  const COLS = 13, ROWS = 12;
  const PREFS = [
    ['北海道', 'Hokkaido', 11, 0, 2, 2], ['青森', 'Aomori', 11, 2, 2, 1], ['岩手', 'Iwate', 12, 3], ['宮城', 'Miyagi', 12, 4], ['秋田', 'Akita', 11, 3], ['山形', 'Yamagata', 11, 4], ['福島', 'Fukushima', 12, 5],
    ['茨城', 'Ibaraki', 12, 7], ['栃木', 'Tochigi', 12, 6], ['群馬', 'Gunma', 11, 6], ['埼玉', 'Saitama', 11, 7], ['千葉', 'Chiba', 12, 8], ['東京', 'Tokyo', 11, 8], ['神奈川', 'Kanagawa', 11, 9],
    ['新潟', 'Niigata', 10, 5, 2, 1], ['富山', 'Toyama', 9, 5], ['石川', 'Ishikawa', 8, 5], ['福井', 'Fukui', 8, 6], ['山梨', 'Yamanashi', 10, 7], ['長野', 'Nagano', 10, 6], ['岐阜', 'Gifu', 9, 6], ['静岡', 'Shizuoka', 10, 8], ['愛知', 'Aichi', 9, 7],
    ['三重', 'Mie', 9, 8], ['滋賀', 'Shiga', 8, 7], ['京都', 'Kyoto', 7, 6], ['大阪', 'Osaka', 7, 7], ['兵庫', 'Hyogo', 6, 6, 1, 2], ['奈良', 'Nara', 8, 8], ['和歌山', 'Wakayama', 7, 8],
    ['鳥取', 'Tottori', 5, 6], ['島根', 'Shimane', 4, 6], ['岡山', 'Okayama', 5, 7], ['広島', 'Hiroshima', 4, 7], ['山口', 'Yamaguchi', 3, 7],
    ['徳島', 'Tokushima', 5, 10], ['香川', 'Kagawa', 5, 9], ['愛媛', 'Ehime', 4, 9], ['高知', 'Kochi', 4, 10],
    ['福岡', 'Fukuoka', 2, 8], ['佐賀', 'Saga', 1, 8], ['長崎', 'Nagasaki', 0, 8], ['熊本', 'Kumamoto', 1, 9], ['大分', 'Oita', 2, 9], ['宮崎', 'Miyazaki', 2, 10], ['鹿児島', 'Kagoshima', 1, 10], ['沖縄', 'Okinawa', 0, 11],
  ].map(([ja, en, x, y, w = 1, h = 1]) => ({ ja, en, x, y, w, h }));
  // First prefecture of each region, for a little colour in the list.
  const REGIONS = [0, 7, 14, 23, 30, 39];

  // One dot per person, as close to their prefecture as there is room for.
  // counts: people per prefecture. Returns [{ x, y, p }] in squares, and the size.
  function dots(counts) {
    const n = counts.reduce((a, b) => a + b, 0);
    const size = Math.min(0.46, Math.max(0.22, Math.sqrt(26 / Math.max(1, n))));
    const gap = size * 1.12;
    const all = counts.flatMap((m, p) => {
      const c = PREFS[p], cx = c.x + c.w / 2, cy = c.y + c.h / 2;
      return Array.from({ length: m }, (_, k) => { const r = gap * 0.55 * Math.sqrt(k), a = k * 2.399963; return { p, cx, cy, x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }; });
    });
    for (let round = 0; round < 70; round++) {
      const pull = round < 50 ? 0.05 : 0;
      for (const d of all) { d.x += (d.cx - d.x) * pull; d.y += (d.cy - d.y) * pull; }
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        if (dx > gap || dx < -gap || dy > gap || dy < -gap) continue;
        const far = Math.hypot(dx, dy);
        if (far >= gap) continue;
        const k = far ? (gap - far) / far / 2 : 0;
        const mx = far ? dx * k : gap / 2;
        a.x -= mx; b.x += mx; a.y -= dy * k; b.y += dy * k;
      }
      for (const d of all) { d.x = Math.min(COLS - size / 2, Math.max(size / 2, d.x)); d.y = Math.min(ROWS - size / 2, Math.max(size / 2, d.y)); }
    }
    return { size, all };
  }

  return { COLS, ROWS, PREFS, REGIONS, dots, choices: (card) => [...PREFS, ...(card.places || [])] };
});
