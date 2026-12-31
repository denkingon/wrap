// Japan as dots, for a card of type "map": tap where you are and it lights up
// in your building's colour. An answer is the number of a dot, about 36 km from
// the next, and never anything finer. The card's own places (the dorm) count from
// PLACE; one with "at" is a pin in that dot, not a button, and one with "world"
// turns the map into the world, whose dots count from WORLD. Shared by the page
// and the server.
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
  // The world, for those who are abroad: about 750 km from dot to dot.
  const GLOBE = [
    [0,0],[17,0],[18,0],[19,0],[20,0],[40,0],[45,0],[49,0],[50,0],[51,0],[52,0],[53,0],[0.5,0.87],[14.5,0.87],[15.5,0.87],[16.5,0.87],[17.5,0.87],[18.5,0.87],
    [19.5,0.87],[20.5,0.87],[21.5,0.87],[22.5,0.87],[24.5,0.87],[25.5,0.87],[33.5,0.87],[34.5,0.87],[35.5,0.87],[38.5,0.87],[39.5,0.87],[40.5,0.87],[41.5,0.87],[42.5,0.87],[43.5,0.87],[44.5,0.87],[45.5,0.87],[46.5,0.87],
    [47.5,0.87],[49.5,0.87],[50.5,0.87],[51.5,0.87],[52.5,0.87],[53.5,0.87],[0,1.73],[1,1.73],[5,1.73],[6,1.73],[8,1.73],[9,1.73],[10,1.73],[11,1.73],[12,1.73],[13,1.73],[14,1.73],[15,1.73],
    [16,1.73],[17,1.73],[18,1.73],[19,1.73],[20,1.73],[21,1.73],[22,1.73],[23,1.73],[24,1.73],[25,1.73],[26,1.73],[27,1.73],[28,1.73],[29,1.73],[33,1.73],[34,1.73],[35,1.73],[36,1.73],
    [37,1.73],[38,1.73],[39,1.73],[40,1.73],[41,1.73],[42,1.73],[43,1.73],[44,1.73],[45,1.73],[46,1.73],[47,1.73],[48,1.73],[50,1.73],[51,1.73],[4.5,2.6],[5.5,2.6],[7.5,2.6],[8.5,2.6],
    [9.5,2.6],[10.5,2.6],[11.5,2.6],[12.5,2.6],[13.5,2.6],[14.5,2.6],[15.5,2.6],[16.5,2.6],[17.5,2.6],[18.5,2.6],[19.5,2.6],[20.5,2.6],[21.5,2.6],[22.5,2.6],[23.5,2.6],[24.5,2.6],[25.5,2.6],[26.5,2.6],
    [33.5,2.6],[34.5,2.6],[36.5,2.6],[37.5,2.6],[38.5,2.6],[39.5,2.6],[40.5,2.6],[41.5,2.6],[42.5,2.6],[46.5,2.6],[47.5,2.6],[2,3.46],[3,3.46],[5,3.46],[6,3.46],[7,3.46],[8,3.46],[9,3.46],
    [10,3.46],[11,3.46],[12,3.46],[13,3.46],[14,3.46],[15,3.46],[16,3.46],[17,3.46],[18,3.46],[19,3.46],[20,3.46],[21,3.46],[22,3.46],[23,3.46],[24,3.46],[27,3.46],[38,3.46],[39,3.46],
    [40,3.46],[41,3.46],[42,3.46],[43,3.46],[44,3.46],[46,3.46],[47,3.46],[48,3.46],[3.5,4.33],[4.5,4.33],[5.5,4.33],[6.5,4.33],[7.5,4.33],[8.5,4.33],[9.5,4.33],[10.5,4.33],[11.5,4.33],[12.5,4.33],
    [13.5,4.33],[14.5,4.33],[15.5,4.33],[16.5,4.33],[17.5,4.33],[18.5,4.33],[19.5,4.33],[20.5,4.33],[21.5,4.33],[22.5,4.33],[23.5,4.33],[24.5,4.33],[39.5,4.33],[40.5,4.33],[41.5,4.33],[42.5,4.33],[43.5,4.33],[44.5,4.33],
    [45.5,4.33],[46.5,4.33],[47.5,4.33],[3,5.2],[4,5.2],[5,5.2],[6,5.2],[7,5.2],[10,5.2],[12,5.2],[13,5.2],[14,5.2],[15,5.2],[16,5.2],[17,5.2],[18,5.2],[19,5.2],[20,5.2],
    [21,5.2],[22,5.2],[23,5.2],[25,5.2],[39,5.2],[40,5.2],[41,5.2],[42,5.2],[43,5.2],[44,5.2],[45,5.2],[46,5.2],[47,5.2],[2.5,6.06],[7.5,6.06],[8.5,6.06],[9.5,6.06],[10.5,6.06],
    [12.5,6.06],[13.5,6.06],[14.5,6.06],[15.5,6.06],[16.5,6.06],[17.5,6.06],[18.5,6.06],[19.5,6.06],[20.5,6.06],[21.5,6.06],[22.5,6.06],[39.5,6.06],[40.5,6.06],[41.5,6.06],[42.5,6.06],[43.5,6.06],[44.5,6.06],[45.5,6.06],
    [3,6.93],[4,6.93],[5,6.93],[9,6.93],[10,6.93],[11,6.93],[12,6.93],[13,6.93],[14,6.93],[15,6.93],[16,6.93],[17,6.93],[18,6.93],[19,6.93],[20,6.93],[21,6.93],[23,6.93],[24,6.93],
    [40,6.93],[41,6.93],[42,6.93],[43,6.93],[44,6.93],[45,6.93],[2.5,7.79],[3.5,7.79],[4.5,7.79],[5.5,7.79],[6.5,7.79],[7.5,7.79],[8.5,7.79],[9.5,7.79],[10.5,7.79],[11.5,7.79],[12.5,7.79],[13.5,7.79],
    [14.5,7.79],[15.5,7.79],[16.5,7.79],[17.5,7.79],[18.5,7.79],[19.5,7.79],[20.5,7.79],[21.5,7.79],[41.5,7.79],[42.5,7.79],[2,8.66],[3,8.66],[4,8.66],[5,8.66],[6,8.66],[7,8.66],[8,8.66],[9,8.66],
    [10,8.66],[11,8.66],[12,8.66],[14,8.66],[15,8.66],[16,8.66],[17,8.66],[18,8.66],[19,8.66],[20,8.66],[21,8.66],[22,8.66],[34,8.66],[42,8.66],[46,8.66],[1.5,9.53],[2.5,9.53],[3.5,9.53],
    [4.5,9.53],[5.5,9.53],[6.5,9.53],[7.5,9.53],[8.5,9.53],[9.5,9.53],[10.5,9.53],[11.5,9.53],[14.5,9.53],[15.5,9.53],[18.5,9.53],[19.5,9.53],[21.5,9.53],[42.5,9.53],[43.5,9.53],[1,10.39],[2,10.39],[3,10.39],
    [4,10.39],[5,10.39],[6,10.39],[7,10.39],[8,10.39],[9,10.39],[10,10.39],[15,10.39],[19,10.39],[22,10.39],[25,10.39],[2.5,11.26],[3.5,11.26],[4.5,11.26],[5.5,11.26],[6.5,11.26],[7.5,11.26],[8.5,11.26],
    [9.5,11.26],[10.5,11.26],[15.5,11.26],[46.5,11.26],[47.5,11.26],[48.5,11.26],[5,12.12],[6,12.12],[7,12.12],[8,12.12],[9,12.12],[10,12.12],[19,12.12],[21,12.12],[46,12.12],[47,12.12],[48,12.12],[49,12.12],
    [5.5,12.99],[6.5,12.99],[7.5,12.99],[8.5,12.99],[9.5,12.99],[20.5,12.99],[24.5,12.99],[45.5,12.99],[46.5,12.99],[47.5,12.99],[48.5,12.99],[49.5,12.99],[50.5,12.99],[6,13.86],[7,13.86],[8,13.86],[9,13.86],[21,13.86],
    [25,13.86],[46,13.86],[47,13.86],[48,13.86],[49,13.86],[50,13.86],[51,13.86],[52,13.86],[5.5,14.72],[6.5,14.72],[7.5,14.72],[8.5,14.72],[9.5,14.72],[23.5,14.72],[46.5,14.72],[47.5,14.72],[48.5,14.72],[49.5,14.72],
    [50.5,14.72],[51.5,14.72],[6,15.59],[7,15.59],[8,15.59],[9,15.59],[22,15.59],[23,15.59],[24,15.59],[25,15.59],[30,15.59],[47,15.59],[48,15.59],[49,15.59],[50,15.59],[51,15.59],[6.5,16.45],[7.5,16.45],
    [8.5,16.45],[10.5,16.45],[21.5,16.45],[22.5,16.45],[23.5,16.45],[24.5,16.45],[25.5,16.45],[47.5,16.45],[48.5,16.45],[49.5,16.45],[50.5,16.45],[6,17.32],[7,17.32],[8,17.32],[21,17.32],[22,17.32],[23,17.32],[24,17.32],
    [25,17.32],[26,17.32],[47,17.32],[48,17.32],[49,17.32],[50,17.32],[6.5,18.19],[7.5,18.19],[21.5,18.19],[24.5,18.19],[25.5,18.19],[47.5,18.19],[48.5,18.19],[49.5,18.19],[25,19.05],[30,19.05],[47,19.05],[48,19.05],
    [46.5,19.92],[47.5,19.92],[47,20.78],
  ];
  const JAPAN = 251; // the dot of the world that is Japan
  const FRAME = [28.1, 36.98, 13.8, 10.19]; // around Okinawa, which sits at the lower right
  const PLACE = 500, WORLD = 1000; // from WORLD on: the dots of the world
  const SEA = [31.6, 34.4]; // a pin's name and its people stand here, clear of the dots around Tokyo
  const W = 41.5, H = 46.8;
  const GREY = '#626262';
  const STAY = 4000; // ms: at the end first Japan, then the world
  // The world lies in the same picture, as wide as Japan was.
  const Z = (W + 0.4) / 53.5, EARTH = GLOBE.map(([x, y]) => [x * Z - 0.2, 15 + y * Z * 1.12]);
  const spot = (at) => (at >= WORLD ? EARTH[at - WORLD] : CELLS[at]);
  // Where a dot is on the globe, [latitude, longitude], fitted to the land the dots
  // were made from (within about 40 km in Japan, 400 km in the world). The dots in
  // the frame were moved, so theirs are written out: Amami, Okinawa, Yaeyama.
  const SOUTH = [[28.4, 129.4], [28.4, 129.7], [28.1, 129.3], [27.8, 128.9], [26.7, 128.0], [26.8, 128.3], [26.4, 127.8], [26.1, 127.7], [24.4, 123.8], [24.5, 124.2], [24.3, 123.7]];
  const on = (at) => {
    if (at >= WORLD) { const [x, y] = GLOBE[at - WORLD]; return [81 - 6.654 * y, 6.6946 * x - 24.1]; }
    const [x, y] = CELLS[at], i = at - (CELLS.length - SOUTH.length);
    return i >= 0 ? SOUTH[i] : [45.45 - 0.32374 * y, 128.65 + 0.39898 * x];
  };
  function km(a, b) {
    const [[p, l], [q, m]] = [on(a), on(b)].map((x) => x.map((d) => (d * Math.PI) / 180));
    return 12742 * Math.asin(Math.sqrt(Math.min(1, Math.sin((q - p) / 2) ** 2 + Math.cos(p) * Math.cos(q) * Math.sin((m - l) / 2) ** 2)));
  }
  // To the nearest 10 km, for long ways the nearest 100: a dot is no finer than that.
  const round = (d) => (d < 3000 ? Math.round(d / 10) * 10 : Math.round(d / 100) * 100);
  // The two dots of a list that are farthest apart: { a, b, d }.
  function farthest(ats) {
    let best = null;
    ats.forEach((a, i) => { for (const b of ats.slice(i + 1)) { const d = km(a, b); if (!best || d > best.d) best = { a, b, d }; } });
    return best;
  }
  // Is this an answer? places: the card's own.
  const okay = (v, places) => Number.isInteger(v) && v >= 0 && (v < CELLS.length || (v >= WORLD ? v < WORLD + GLOBE.length : !!places[v - PLACE] && !places[v - PLACE].world));

  // One dot per person, as close to their place as there is room for.
  function spread(people, wide) {
    const gap = wide ? 0.9 : Math.min(1.15, Math.max(0.72, Math.sqrt(110 / Math.max(1, people.length))));
    const ds = people.map((p, k) => { const [cx, cy] = spot(p.at); return { ...p, cx, cy, x: cx + 0.3 * Math.cos(k * 2.4), y: cy + 0.3 * Math.sin(k * 2.4) }; });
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
    const world = make('g', {}, ...EARTH.map(([cx, cy]) => make('circle', { cx, cy, r: 0.29, fill: GREY, class: 'land' })));
    const frame = make('rect', { x: FRAME[0], y: FRAME[1], width: FRAME[2], height: FRAME[3], rx: 1, class: 'frame' });
    world.style.display = 'none';
    const pins = make('g', {}), who = make('g', {}), ties = make('g', { class: 'ties' });
    const svg = make('svg', { viewBox: `-0.8 -0.8 ${W + 1.6} ${H + 2.4}`, role: 'img' },
      land, world, frame, ties, who, pins);
    const spots = el('div', { class: 'map-places' });
    const home = el('button', { type: 'button', class: 'map-home', hidden: true, onclick: () => turn(false) });
    const far = el('div', { class: 'far', hidden: true });
    const box = el('div', { class: 'map' }, svg, spots, home, far);
    let s = { places: [], colors: [] };
    let abroad = false; // the world is showing
    let shown = null, later = null; // since when everyone is on the map
    let nodes = new Map(); // one per person: key -> element
    let tied = new Map(); // the same for the lines between people
    let said = ''; // the distance on show

    const pop = (n, delay) => { if (!still.matches) n.animate([{ opacity: 0, transform: 'scale(0)' }, { opacity: 1, transform: 'scale(1.5)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { duration: 500, delay, easing: 'ease-out', fill: 'backwards' }); };
    // The tap runs across the map in your colour.
    function ripple(x, y) {
      if (still.matches) return;
      const c = s.colors[s.b];
      const ring = make('circle', { cx: x, cy: y, r: 9, fill: 'none', stroke: c, 'stroke-width': 0.5, class: 'land' });
      svg.append(ring);
      ring.animate([{ transform: 'scale(.1)', opacity: 1 }, { transform: 'none', opacity: 0 }], { duration: 900, easing: 'ease-out' }).onfinish = () => ring.remove();
      const cells = abroad ? EARTH : CELLS;
      [...(abroad ? world : land).children].forEach((n, i) => {
        const far = Math.hypot(cells[i][0] - x, cells[i][1] - y);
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
      const cells = abroad ? EARTH : CELLS;
      cells.forEach(([x, y], i) => { const d = Math.hypot(x - p.x, y - p.y); if (d < near) { near = d; best = i; } });
      if (near < 5) pick(best + (abroad ? WORLD : 0), ...cells[best]);
    });

    // Japan's dots fly out to become the world, and back.
    function turn(to) {
      if (abroad === to) return;
      abroad = to;
      const [from, into, a, z] = to ? [land, world, CELLS, EARTH] : [world, land, EARTH, CELLS];
      from.style.display = 'none';
      into.style.display = '';
      frame.style.display = to ? 'none' : '';
      nodes = new Map(); // everyone lights up anew
      tied = new Map();
      said = '';
      draw();
      document.dispatchEvent(new CustomEvent('wrap:world', { detail: { to, all: !s.open } }));
      if (still.matches) return;
      [...into.children].forEach((n, i) => {
        const [x, y] = a[Math.floor((i * a.length) / z.length)];
        n.animate([{ transform: `translate(${x - z[i][0]}px, ${y - z[i][1]}px)` }, { transform: 'none' }], { duration: 750, delay: (i % 40) * 5, easing: 'cubic-bezier(.6, 0, .2, 1)', fill: 'backwards' });
      });
    }

    // Once the time is up a line runs from everyone home to the dorm, and it says
    // how far away the farthest one is. On the world: the two farthest apart.
    const bend = ([x, y], [u, v], k = 0.18) => { const dx = u - x, dy = v - y, up = dx > 0 ? 1 : -1; return `M${x} ${y}Q${(x + u) / 2 + dy * k * up} ${(y + v) / 2 - dx * k * up} ${u} ${v}`; };
    function tie(seen, people) {
      const dorm = s.places.find((p) => p.at !== undefined)?.at;
      const at = (v) => (v >= PLACE && v < WORLD ? s.places[v - PLACE]?.at : v); // a pin is where its dot is
      const lines = [];
      let top = null; // { a, b, d }
      if (!s.open && s.by) {
        const ats = [...new Set(people.map((p) => at(p.at)).filter((v) => v !== undefined))];
        if (abroad) {
          top = farthest(ats);
          for (const d of seen) lines.push({ key: d.key, from: [d.x, d.y], to: EARTH[JAPAN], b: d.b });
          const ends = top && [top.a, top.b].map((v) => EARTH[v >= WORLD ? v - WORLD : JAPAN]);
          if (ends && ends[0] !== ends[1]) lines.push({ key: 'top', from: ends[0], to: ends[1] });
        } else if (dorm !== undefined) {
          for (const v of ats) if (v < WORLD && v !== dorm) { const d = km(dorm, v); if (!top || d > top.d) top = { a: dorm, b: v, d }; }
          for (const d of seen) if (d.at < CELLS.length && d.at !== dorm) lines.push({ key: d.key, from: [d.x, d.y], to: CELLS[dorm], b: d.b });
          if (top) lines.push({ key: 'top', from: CELLS[top.b], to: CELLS[dorm] });
        }
      }
      const old = tied, wait = old.size ? 0 : abroad ? 1100 : 900;
      tied = new Map();
      ties.replaceChildren(...lines.map(({ key, from, to, b }) => {
        const fresh = !old.has(key), n = fresh ? make('path', { pathLength: 1 }) : old.get(key);
        n.setAttribute('d', bend(from, to));
        n.setAttribute('class', key);
        n.setAttribute('stroke', key === 'top' ? '#ffe100' : s.colors[b]);
        tied.set(key, n);
        if (fresh && !still.matches) n.animate([{ strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, opacity: 1 }], { duration: 700, delay: wait + (key === 'top' ? 550 : Math.random() * 400), easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'backwards' });
        return n;
      }));
      const d = top && round(top.d), mine = s.mine === undefined || dorm === undefined ? undefined : at(s.mine);
      far.hidden = !(d >= 10) || !s.far;
      if (far.hidden) { said = ''; return; }
      far.style.top = abroad || !spots.offsetHeight ? '' : spots.offsetHeight + 10 + 'px'; // under the button for abroad
      const own = mine === undefined || mine === dorm || (mine >= WORLD) !== abroad ? null : { d: round(km(dorm, mine)), top: mine === top.a || mine === top.b };
      const words = s.far({ world: abroad, d, own }), text = JSON.stringify(words);
      if (text === said) return;
      const first = !said;
      said = text;
      far.className = 'far' + (abroad ? ' wide' : '');
      far.replaceChildren(...[words.what && el('span', null, words.what), el('b', null, words.d), words.own && el('small', null, words.own)].filter(Boolean));
      if (first && !still.matches) far.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.08)', offset: 0.7 }, { opacity: 1, transform: 'none' }], { duration: 420, delay: wait + 750, easing: 'ease-out', fill: 'backwards' });
    }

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
      pins.replaceChildren(...s.places.map((p, i) => !abroad && p.at !== undefined && pin(p, i)).filter(Boolean));
      const seen = abroad ? spread(people.filter((x) => x.at >= WORLD), true) : [...spread(people.filter((x) => x.at < CELLS.length)), ...pinned.flatMap(stand)];
      who.replaceChildren(...seen.map((d) => {
        const size = d.key === 'me' ? Math.max(d.r, 0.62) : d.r, fill = s.colors[d.b];
        const n = old.get(d.key)?.ownerSVGElement ? old.get(d.key) : make('g', { class: d.key === 'me' ? 'dot me' : 'dot' }, make('circle', { class: 'halo' }), make('circle', {}));
        [...n.children].forEach((c, i) => { for (const [k, v] of Object.entries({ cx: d.x, cy: d.y, r: i ? size : size * 2.1, fill })) c.setAttribute(k, v); });
        return keep(d, n);
      }));
      if (abroad && s.by) {
        // Everyone in Japan is one light here, or they would cover the neighbours.
        const [x, y] = EARTH[JAPAN], n = people.filter((p) => p.at < WORLD).length;
        const text = make('text', { x: x + 2.2, y: y + 5.6, class: 'japan' }, s.japan(n)); // in the Pacific
        const g = make('g', { class: 'dot' }, make('circle', { cx: x, cy: y, r: 2.1, fill: '#fff', class: 'halo' }), make('circle', { cx: x, cy: y, r: 0.85, fill: '#fff' }));
        who.append(make('path', { d: `M${x + 1} ${y + 1.2}L${x + 2.8} ${y + 3.3}`, class: 'needle' }), g, text);
      }
      home.hidden = !abroad || !!s.locked;
      home.textContent = s.home;
      spots.hidden = abroad;
      spots.replaceChildren(...s.places.map(({ name, at: dot, world: far }, i) => {
        if (dot !== undefined) return null;
        const at = PLACE + i, on = far ? s.mine >= WORLD : s.mine === at;
        const here = people.filter((x) => (far ? x.at >= WORLD : x.at === at));
        return el('button', { type: 'button', disabled: far ? !!s.locked : !s.open, 'aria-pressed': String(on), onclick: () => (far ? turn(true) : pick(at, 7 + i * 12, 8)) }, name,
          el('span', { class: here.length > 15 ? 'many' : null }, here.map((x) => {
            const n = old.get(x.key)?.tagName === 'I' ? old.get(x.key) : el('i', { class: x.key === 'me' ? 'me' : null });
            n.style.background = s.colors[x.b];
            return keep(x, n);
          })));
      }).filter(Boolean));
      tie(seen, people);
    }
    // state: { open, mine, b: own building, by: { value: [people per building] }, places: [{ name, at, world }],
    //   colors, label, home: the words on the way back to Japan, japan(n): "n in Japan",
    //   far({ world, d, own: { d, top } }): { what, d, own }, the words for the distance,
    //   since: ms since everyone is shown, locked: the page turns the map by itself }
    return { box, set(state) {
      s = { ...s, ...state };
      svg.setAttribute('aria-label', s.label);
      if (s.open) { shown = null; clearTimeout(later); }
      if (s.open || shown !== null) return draw();
      shown = performance.now() - (s.since || 0);
      if (abroad) turn(false); else draw();
      clearTimeout(later);
      later = setTimeout(() => { if (box.isConnected) turn(true); }, Math.max(0, STAY - (s.since || 0)));
    } };
  }

  return { CELLS, GLOBE, PLACE, WORLD, okay, map, km, farthest, round };
});
