// Finger drawings as text: a list of strokes, each a string with two characters
// per point on a 93 x 93 grid. Shared by the pad, the fence, /admin and the server.
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.WRAP_STROKES = make();
})(typeof self === 'undefined' ? this : self, function () {
  'use strict';
  // Printable ASCII without the two characters that JSON has to escape.
  const ALPHA = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).filter((c) => c !== '"' && c !== '\\').join('');
  const SIZE = ALPHA.length;
  const MAX_STROKES = 80;
  const MAX_CHARS = 2000; // in one drawing; a message holds 4096

  function valid(strokes) {
    return Array.isArray(strokes) && strokes.length > 0 && strokes.length <= MAX_STROKES
      && strokes.every((s) => typeof s === 'string' && s.length >= 2 && s.length % 2 === 0 && /^[ !#-\[\]-~]+$/.test(s))
      && strokes.reduce((n, s) => n + s.length, 0) <= MAX_CHARS;
  }
  const decode = (s) => Array.from({ length: s.length / 2 }, (_, i) => [ALPHA.indexOf(s[2 * i]), ALPHA.indexOf(s[2 * i + 1])]);

  // Drops points that lie on a nearly straight line (Ramer-Douglas-Peucker).
  function thin(pts, eps) {
    if (pts.length < 3) return pts;
    const [a, b] = [pts[0], pts[pts.length - 1]];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    let far = 0, at = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const [x, y] = [pts[i][0] - a[0], pts[i][1] - a[1]];
      const d = len ? Math.abs(x * dy - y * dx) / len : Math.hypot(x, y);
      if (d > far) { far = d; at = i; }
    }
    if (far <= eps) return [a, b];
    return [...thin(pts.slice(0, at + 1), eps).slice(0, -1), ...thin(pts.slice(at), eps)];
  }
  // lines: lists of [x, y] in 0..1. Long drawings lose detail until they fit.
  function encode(lines) {
    const at = (v) => ALPHA[Math.max(0, Math.min(SIZE - 1, Math.round(v * (SIZE - 1))))];
    const some = lines.filter((l) => l.length).slice(0, MAX_STROKES);
    let out = [];
    for (let eps = 0.006; eps < 1; eps *= 1.5) {
      out = some.map((l) => thin(l, eps).map(([x, y]) => at(x) + at(y)).filter((c, i, all) => c !== all[i - 1]).join(''));
      if (out.reduce((n, s) => n + s.length, 0) <= MAX_CHARS) break;
    }
    return out;
  }

  // A stroke as an SVG path, rounded between the points.
  function path(pts) {
    const [a] = pts;
    let d = `M${a[0]} ${a[1]}`;
    if (pts.length === 1) return d + 'h.01';
    for (let i = 1; i < pts.length - 1; i++) d += `Q${pts[i][0]} ${pts[i][1]} ${(pts[i][0] + pts[i + 1][0]) / 2} ${(pts[i][1] + pts[i + 1][1]) / 2}`;
    const z = pts[pts.length - 1];
    return d + `L${z[0]} ${z[1]}`;
  }
  // The drawing as an <svg>, cropped to what was drawn. With "cut" it stands on
  // its own like a sticker: white inside and around the lines.
  function svg(strokes, cut) {
    const NS = 'http://www.w3.org/2000/svg';
    const n = document.createElementNS(NS, 'svg');
    const all = strokes.map(decode), flat = all.flat();
    const d = all.map(path).join('');
    let box = [-3, -3, SIZE + 5, SIZE + 5];
    if (cut) {
      const xs = flat.map((p) => p[0]), ys = flat.map((p) => p[1]);
      const [x, y, r, b] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      const side = Math.max(r - x, b - y, 24) + 12;
      box = [(x + r - side) / 2, b + 6 - side, side, side]; // feet on the ground
    }
    n.setAttribute('viewBox', box.join(' '));
    n.setAttribute('aria-hidden', 'true');
    const line = (attrs) => {
      const p = document.createElementNS(NS, 'path');
      for (const [k, v] of Object.entries({ d, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none', ...attrs })) p.setAttribute(k, v);
      n.append(p);
    };
    if (cut) line({ fill: '#fff', stroke: '#fff', 'stroke-width': 10 });
    line({ stroke: '#111', 'stroke-width': cut ? 3.4 : 2.8 });
    return n;
  }

  return { valid, encode, decode, path, svg, SIZE, MAX_CHARS, MAX_STROKES };
});
