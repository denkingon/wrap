// Japan as dots, for a card of type "map": tap where you are and it lights up
// in your building's colour. An answer is the number of a dot, about 36 km from
// the next, and never anything finer. The card's own places (the dorm, or
// somewhere else) count from PLACE; one with "at" is a pin in that dot, not a
// button. Shared by the page and the server.
// Land from Natural Earth (public domain).
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.WRAP_MAP = make();
})(typeof self === 'undefined' ? this : self, function () {
  'use strict';
  const CELLS = [
    [33.0,0.0],[32.5,0.87],[33.5,0.87],[33.0,1.73],[34.0,1.73],[35.0,1.73],[33.5,2.6],[34.5,2.6],[35.5,2.6],[33.0,3.46],[34.0,3.46],[35.0,3.46],[36.0,3.46],[37.0,3.46],
    [32.5,4.33],[33.5,4.33],[34.5,4.33],[35.5,4.33],[36.5,4.33],[37.5,4.33],[38.5,4.33],[41.5,4.33],[32.0,5.2],[33.0,5.2],[34.0,5.2],[35.0,5.2],[36.0,5.2],[37.0,5.2],
    [38.0,5.2],[39.0,5.2],[40.0,5.2],[41.0,5.2],[32.5,6.06],[33.5,6.06],[34.5,6.06],[35.5,6.06],[36.5,6.06],[37.5,6.06],[38.5,6.06],[39.5,6.06],[40.5,6.06],[41.5,6.06],
    [30.0,6.93],[32.0,6.93],[33.0,6.93],[34.0,6.93],[35.0,6.93],[36.0,6.93],[37.0,6.93],[38.0,6.93],[39.0,6.93],[40.0,6.93],[41.0,6.93],[29.5,7.79],[30.5,7.79],[31.5,7.79],
    [32.5,7.79],[33.5,7.79],[34.5,7.79],[35.5,7.79],[36.5,7.79],[37.5,7.79],[38.5,7.79],[39.5,7.79],[40.5,7.79],[29.0,8.66],[30.0,8.66],[31.0,8.66],[32.0,8.66],[33.0,8.66],
    [34.0,8.66],[35.0,8.66],[36.0,8.66],[37.0,8.66],[28.5,9.53],[34.5,9.53],[35.5,9.53],[36.5,9.53],[29.0,10.39],[30.0,10.39],[36.0,10.39],[29.5,11.26],[30.5,11.26],[29.0,12.12],
    [30.5,12.99],[31.5,12.99],[30.0,13.86],[32.0,13.86],[28.5,14.72],[29.5,14.72],[30.5,14.72],[31.5,14.72],[29.0,15.59],[30.0,15.59],[31.0,15.59],[32.0,15.59],[28.5,16.45],[29.5,16.45],
    [30.5,16.45],[31.5,16.45],[32.5,16.45],[29.0,17.32],[30.0,17.32],[31.0,17.32],[32.0,17.32],[33.0,17.32],[28.5,18.19],[29.5,18.19],[30.5,18.19],[31.5,18.19],[32.5,18.19],[33.5,18.19],
    [29.0,19.05],[30.0,19.05],[31.0,19.05],[32.0,19.05],[33.0,19.05],[28.5,19.92],[29.5,19.92],[30.5,19.92],[31.5,19.92],[32.5,19.92],[28.0,20.78],[29.0,20.78],[30.0,20.78],[31.0,20.78],
    [32.0,20.78],[27.5,21.65],[28.5,21.65],[29.5,21.65],[30.5,21.65],[31.5,21.65],[27.0,22.52],[28.0,22.52],[29.0,22.52],[30.0,22.52],[31.0,22.52],[24.5,23.38],[26.5,23.38],[27.5,23.38],
    [28.5,23.38],[29.5,23.38],[30.5,23.38],[26.0,24.25],[27.0,24.25],[28.0,24.25],[29.0,24.25],[30.0,24.25],[31.0,24.25],[20.5,25.11],[21.5,25.11],[25.5,25.11],[26.5,25.11],[27.5,25.11],
    [28.5,25.11],[29.5,25.11],[30.5,25.11],[21.0,25.98],[23.0,25.98],[24.0,25.98],[25.0,25.98],[26.0,25.98],[27.0,25.98],[28.0,25.98],[29.0,25.98],[30.0,25.98],[20.5,26.85],[21.5,26.85],
    [22.5,26.85],[23.5,26.85],[24.5,26.85],[25.5,26.85],[26.5,26.85],[27.5,26.85],[28.5,26.85],[29.5,26.85],[20.0,27.71],[21.0,27.71],[22.0,27.71],[23.0,27.71],[24.0,27.71],[25.0,27.71],
    [26.0,27.71],[27.0,27.71],[28.0,27.71],[29.0,27.71],[30.0,27.71],[19.5,28.58],[20.5,28.58],[21.5,28.58],[22.5,28.58],[23.5,28.58],[24.5,28.58],[25.5,28.58],[26.5,28.58],[27.5,28.58],
    [28.5,28.58],[29.5,28.58],[19.0,29.44],[20.0,29.44],[21.0,29.44],[22.0,29.44],[23.0,29.44],[24.0,29.44],[25.0,29.44],[26.0,29.44],[27.0,29.44],[28.0,29.44],[29.0,29.44],[30.0,29.44],
    [15.5,30.31],[16.5,30.31],[18.5,30.31],[19.5,30.31],[20.5,30.31],[21.5,30.31],[22.5,30.31],[23.5,30.31],[24.5,30.31],[25.5,30.31],[26.5,30.31],[27.5,30.31],[28.5,30.31],[29.5,30.31],
    [11.0,31.18],[12.0,31.18],[13.0,31.18],[14.0,31.18],[15.0,31.18],[16.0,31.18],[17.0,31.18],[18.0,31.18],[19.0,31.18],[20.0,31.18],[21.0,31.18],[22.0,31.18],[23.0,31.18],[24.0,31.18],
    [25.0,31.18],[26.0,31.18],[27.0,31.18],[28.0,31.18],[29.0,31.18],[9.5,32.04],[10.5,32.04],[11.5,32.04],[12.5,32.04],[13.5,32.04],[14.5,32.04],[15.5,32.04],[16.5,32.04],[17.5,32.04],
    [18.5,32.04],[19.5,32.04],[20.5,32.04],[21.5,32.04],[22.5,32.04],[23.5,32.04],[24.5,32.04],[25.5,32.04],[28.5,32.04],[9.0,32.91],[10.0,32.91],[11.0,32.91],[12.0,32.91],[13.0,32.91],
    [14.0,32.91],[15.0,32.91],[16.0,32.91],[17.0,32.91],[18.0,32.91],[19.0,32.91],[20.0,32.91],[21.0,32.91],[22.0,32.91],[23.0,32.91],[24.0,32.91],[26.0,32.91],[1.5,33.78],[2.5,33.78],
    [7.5,33.78],[8.5,33.78],[9.5,33.78],[10.5,33.78],[11.5,33.78],[12.5,33.78],[13.5,33.78],[17.5,33.78],[18.5,33.78],[19.5,33.78],[2.0,34.64],[6.0,34.64],[7.0,34.64],[8.0,34.64],
    [9.0,34.64],[10.0,34.64],[11.0,34.64],[13.0,34.64],[14.0,34.64],[17.0,34.64],[18.0,34.64],[19.0,34.64],[20.0,34.64],[5.5,35.51],[6.5,35.51],[8.5,35.51],[10.5,35.51],[11.5,35.51],
    [12.5,35.51],[13.5,35.51],[14.5,35.51],[16.5,35.51],[17.5,35.51],[18.5,35.51],[3.0,36.37],[5.0,36.37],[6.0,36.37],[10.0,36.37],[11.0,36.37],[12.0,36.37],[13.0,36.37],[14.0,36.37],
    [17.0,36.37],[18.0,36.37],[2.5,37.24],[3.5,37.24],[4.5,37.24],[5.5,37.24],[6.5,37.24],[7.5,37.24],[9.5,37.24],[10.5,37.24],[11.5,37.24],[13.5,37.24],[1.0,38.1],[2.0,38.1],
    [3.0,38.1],[4.0,38.1],[5.0,38.1],[6.0,38.1],[7.0,38.1],[8.0,38.1],[10.0,38.1],[11.0,38.1],[0.5,38.97],[1.5,38.97],[2.5,38.97],[3.5,38.97],[4.5,38.97],[5.5,38.97],
    [6.5,38.97],[7.5,38.97],[8.5,38.97],[10.5,38.97],[0.0,39.84],[3.0,39.84],[4.0,39.84],[5.0,39.84],[6.0,39.84],[7.0,39.84],[8.0,39.84],[4.5,40.7],[5.5,40.7],[6.5,40.7],
    [7.5,40.7],[5.0,41.57],[6.0,41.57],[7.0,41.57],[4.5,42.44],[5.5,42.44],[6.5,42.44],[5.0,43.3],[6.0,43.3],[5.5,44.17],[6.5,45.9],[5.0,46.77],[6.0,46.77],[39.3,38.18],
    [40.3,38.18],[39.8,39.05],[38.3,39.91],[36.3,41.78],[37.3,41.78],[35.8,42.64],[35.3,43.51],[29.8,45.3],[30.8,45.3],[29.3,46.17],
  ];
  const FRAME = [28.1, 36.98, 13.8, 10.19]; // around Okinawa, which sits at the lower right
  const PLACE = 500;
  const SEA = [31.6, 34.4]; // a pin's name and its people stand here, clear of the dots around Tokyo
  const W = 41.5, H = 46.8;
  const GREY = '#626262';

  // One dot per person, as close to their place as there is room for.
  function spread(people) {
    const gap = Math.min(1.15, Math.max(0.72, Math.sqrt(110 / Math.max(1, people.length))));
    const ds = people.map((p, k) => { const [cx, cy] = CELLS[p.at]; return { ...p, cx, cy, x: cx + 0.3 * Math.cos(k * 2.4), y: cy + 0.3 * Math.sin(k * 2.4) }; });
    for (let round = 0; round < 80; round++) {
      if (round < 60) for (const d of ds) { d.x += (d.cx - d.x) * 0.06; d.y += (d.cy - d.y) * 0.06; }
      for (let i = 0; i < ds.length; i++) for (let j = i + 1; j < ds.length; j++) {
        const p = ds[i], q = ds[j], dx = q.x - p.x, dy = q.y - p.y;
        if (dx > gap || dx < -gap || dy > gap || dy < -gap) continue;
        const far = Math.hypot(dx, dy) || 0.01;
        if (far >= gap) continue;
        const k = (gap - far) / far / 2;
        p.x -= dx * k; q.x += dx * k; p.y -= dy * k; q.y += dy * k;
      }
    }
    return ds.map((d) => ({ ...d, r: gap * 0.46 }));
  }

  // The people at a pin stand on its name, in rows.
  function stand(people) {
    const cols = Math.max(8, Math.ceil(Math.sqrt(people.length * 4))), gap = 9 / cols;
    return people.map((p, k) => ({ ...p, r: gap * 0.42, x: SEA[0] + 1.8 + (k % cols) * gap, y: SEA[1] - 1.9 - gap * (0.5 + Math.floor(k / cols)) }));
  }

  // The map on the page. One element is reused across redraws, so that dots
  // light up once and stay. onPick(value, node) is called for every tap.
  function map(onPick) {
    const { el } = window.HV;
    const make = (tag, at, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) n.setAttribute(k, at[k]); n.append(...kids); return n; };
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const land = make('g', {}, ...CELLS.map(([cx, cy]) => make('circle', { cx, cy, r: 0.36, fill: GREY, class: 'land' })));
    const pins = make('g', {}), who = make('g', {});
    const svg = make('svg', { viewBox: `-0.8 -0.8 ${W + 1.6} ${H + 2.4}`, role: 'img' },
      land, make('rect', { x: FRAME[0], y: FRAME[1], width: FRAME[2], height: FRAME[3], rx: 1, class: 'frame' }), who, pins);
    const spots = el('div', { class: 'map-places' });
    const box = el('div', { class: 'map' }, svg, spots);
    let s = { places: [], colors: [] };
    let nodes = new Map(); // one per person: key -> element

    const pop = (n, delay) => { if (!still.matches) n.animate([{ opacity: 0, transform: 'scale(0)' }, { opacity: 1, transform: 'scale(1.5)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: 500, delay, easing: 'ease-out', fill: 'backwards' }); };
    // The tap runs across the map in your colour.
    function ripple(x, y) {
      if (still.matches) return;
      const c = s.colors[s.b];
      const ring = make('circle', { cx: x, cy: y, r: 9, fill: 'none', stroke: c, 'stroke-width': 0.5, class: 'land' });
      svg.append(ring);
      ring.animate([{ transform: 'scale(.1)', opacity: 1 }, { transform: 'none', opacity: 0 }], { duration: 900, easing: 'ease-out' }).onfinish = () => ring.remove();
      [...land.children].forEach((n, i) => {
        const far = Math.hypot(CELLS[i][0] - x, CELLS[i][1] - y);
        n.animate([{ fill: GREY, transform: 'none' }, { fill: c, transform: 'scale(1.7)', offset: 0.3 }, { fill: GREY, transform: 'none' }], { duration: 520, delay: far * 22, easing: 'ease-out' });
      });
    }
    function pick(at, x, y) {
      if (!s.open) return;
      s.mine = at;
      draw();
      ripple(x, y);
      onPick(at, nodes.get('me'));
    }
    // A pin: its point in the dot, its name out at sea where a finger has room.
    function pin({ name, at }, i) {
      const [x, y] = CELLS[at], [sx, sy] = SEA, on = s.mine === PLACE + i, go = () => pick(PLACE + i, x, y);
      const w = 2.6 + [...name].reduce((a, c) => a + (c > '\u2e80' ? 2.2 : 1.24), 0);
      const g = make('g', { class: 'pin', role: 'button', tabindex: s.open ? 0 : -1, 'aria-pressed': on, 'aria-disabled': !s.open, 'aria-label': name },
        make('path', { d: `M${x} ${y}L${sx + 1} ${sy}`, class: 'needle' }), make('circle', { cx: x, cy: y, r: 0.6, class: 'point' }),
        make('rect', { x: sx, y: sy - 1.8, width: w, height: 3.6, rx: 1.8, class: 'name', stroke: on ? s.colors[s.b] : 'none' }),
        make('text', { x: sx + w / 2, y: sy + 0.8, 'text-anchor': 'middle' }, name),
        make('rect', { x: sx - 1, y: sy - 2.9, width: w + 2, height: 5.8, fill: 'transparent' }));
      g.addEventListener('click', (ev) => { ev.stopPropagation(); go(); });
      g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } });
      return g;
    }
    svg.addEventListener('click', (ev) => {
      const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
      let best = 0, near = Infinity;
      CELLS.forEach(([x, y], i) => { const d = Math.hypot(x - p.x, y - p.y); if (d < near) { near = d; best = i; } });
      if (near < 5) pick(best, ...CELLS[best]);
    });

    function draw() {
      const people = [];
      for (const [at, by] of Object.entries(s.by || {})) by.forEach((n, b) => { for (let k = 0; k < n; k++) people.push({ at: Number(at), b, key: `${at}.${b}.${k}` }); });
      if (s.mine !== undefined) {
        const i = people.findIndex((x) => x.at === s.mine && x.b === s.b);
        if (i >= 0) people.splice(i, 1);
        people.push({ at: s.mine, b: s.b, key: 'me' });
      }
      const old = nodes;
      nodes = new Map();
      const first = people.length > 3 && old.size < 2; // everyone at once, one after another
      const keep = (x, n) => { nodes.set(x.key, n); if (!old.has(x.key)) pop(n, first ? 100 + Math.random() * 1500 : 0); return n; };
      const pinned = s.places.map((p, i) => (p.at === undefined ? [] : people.filter((x) => x.at === PLACE + i)));
      pins.replaceChildren(...s.places.map((p, i) => p.at !== undefined && pin(p, i)).filter(Boolean));
      who.replaceChildren(...[...spread(people.filter((x) => x.at < CELLS.length)), ...pinned.flatMap(stand)].map((d) => {
        const size = d.key === 'me' ? Math.max(d.r, 0.62) : d.r, fill = s.colors[d.b];
        const n = old.get(d.key)?.ownerSVGElement ? old.get(d.key) : make('g', { class: d.key === 'me' ? 'dot me' : 'dot' }, make('circle', { class: 'halo' }), make('circle', {}));
        [...n.children].forEach((c, i) => { for (const [k, v] of Object.entries({ cx: d.x, cy: d.y, r: i ? size : size * 2.1, fill })) c.setAttribute(k, v); });
        return keep(d, n);
      }));
      spots.replaceChildren(...s.places.map(({ name, at: dot }, i) => {
        if (dot !== undefined) return null;
        const at = PLACE + i;
        const here = people.filter((x) => x.at === at);
        return el('button', { type: 'button', disabled: !s.open, 'aria-pressed': String(s.mine === at), onclick: () => pick(at, 7 + i * 12, 8) }, name,
          el('span', { class: here.length > 15 ? 'many' : null }, here.map((x) => {
            const n = old.get(x.key)?.tagName === 'I' ? old.get(x.key) : el('i', { class: x.key === 'me' ? 'me' : null });
            n.style.background = s.colors[x.b];
            return keep(x, n);
          })));
      }).filter(Boolean));
    }
    // state: { open, mine, b: own building, by: { value: [people per building] }, places: [{ name, at }], colors, label }
    return { box, set(state) { s = { ...s, ...state }; svg.setAttribute('aria-label', s.label); draw(); } };
  }

  return { CELLS, PLACE, map };
});
