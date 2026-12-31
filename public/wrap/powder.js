// Spice powder: a small fluid simulation behind the cards (WebGL2). Everything
// that happens throws some of it. Knows nothing about the Wrap; fx.js decides
// what is thrown and when. Returns null where the phone cannot run it.
window.WRAP_POWDER = function (canvas) {
  'use strict';
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;

  const HEAD = '#version 300 es\nprecision highp float; precision highp sampler2D;\n';
  const NOISE = `
    float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }`;
  const FULL = HEAD + 'in vec2 a; out vec2 v; void main(){ v = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }';
  const IN = HEAD + 'in vec2 v; out vec4 o; uniform vec2 px;\n';
  const FOUR = (s, k) => `float L = texture(${s}, v - vec2(px.x, 0.)).${k}, R = texture(${s}, v + vec2(px.x, 0.)).${k}, T = texture(${s}, v + vec2(0., px.y)).${k}, B = texture(${s}, v - vec2(0., px.y)).${k};`;
  // Pressure is zero outside, so a blast can push powder off the screen.
  const OPEN = `uniform sampler2D P; float at(vec2 u){ return u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1. ? 0. : texture(P, u).x; }
    #define SIDES float L = at(v - vec2(px.x, 0.)), R = at(v + vec2(px.x, 0.)), T = at(v + vec2(0., px.y)), B = at(v - vec2(0., px.y));\n`;

  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  let P;
  try {
    P = {
      advect: program(FULL, IN + 'uniform sampler2D V, S; uniform float dt, keep; void main(){ o = texture(S, v - dt * texture(V, v).xy * px) * keep; }'),
      curl: program(FULL, IN + `uniform sampler2D V; void main(){
        float L = texture(V, v - vec2(px.x, 0.)).y, R = texture(V, v + vec2(px.x, 0.)).y, T = texture(V, v + vec2(0., px.y)).x, B = texture(V, v - vec2(0., px.y)).x;
        o = vec4(.5 * (R - L - T + B), 0., 0., 1.); }`),
      swirl: program(FULL, IN + `uniform sampler2D V, C; uniform float dt, curl; uniform vec2 wind; void main(){ ${FOUR('C', 'x')}
        float c = texture(C, v).x; vec2 f = .5 * vec2(abs(T) - abs(B), abs(R) - abs(L)); f = f / (length(f) + 1e-4) * curl * c; f.y = -f.y;
        o = vec4(clamp(texture(V, v).xy + (f + wind) * dt, -1600., 1600.), 0., 1.); }`),
      spread: program(FULL, IN + `uniform sampler2D V; uniform vec4 bang[4]; uniform float asp; void main(){
        float L = texture(V, v - vec2(px.x, 0.)).x, R = texture(V, v + vec2(px.x, 0.)).x, T = texture(V, v + vec2(0., px.y)).y, B = texture(V, v - vec2(0., px.y)).y;
        float d = .5 * (R - L + T - B);
        for (int i = 0; i < 4; i++) { vec2 q = (v - bang[i].xy) * vec2(asp, 1.); d -= bang[i].w * exp(-dot(q, q) / (bang[i].z * bang[i].z)); }
        o = vec4(d, 0., 0., 1.); }`),
      press: program(FULL, IN + OPEN + 'uniform sampler2D D; void main(){ SIDES o = vec4((L + R + T + B - texture(D, v).x) * .25, 0., 0., 1.); }'),
      push: program(FULL, IN + OPEN + 'uniform sampler2D V; void main(){ SIDES o = vec4(texture(V, v).xy - vec2(R - L, T - B), 0., 1.); }'),
      dim: program(FULL, IN + 'uniform sampler2D S; uniform float keep; void main(){ o = texture(S, v) * keep; }'),
      // Handfuls: small squares, stretched along the way they fly, so that many at once stay cheap.
      hand: program(HEAD + `in vec2 a; layout(location=1) in vec4 c; layout(location=2) in vec4 k; layout(location=3) in float w; uniform float asp; out vec2 q; flat out vec4 m; flat out float s;
        void main(){ q = a; m = k; s = fract(c.x * 91.7 + c.y * 37.1 + c.w) * 50.; vec2 b = a * vec2(w, 1. / sqrt(w)) * c.z; float x = cos(c.w), y = sin(c.w);
          gl_Position = vec4((c.xy + vec2(b.x * x - b.y * y, b.x * y + b.y * x) / vec2(asp, 1.)) * 2. - 1., 0., 1.); }`,
      HEAD + NOISE + `in vec2 q; flat in vec4 m; flat in float s; out vec4 o; uniform float rough;
        void main(){ float d = dot(q, q); if (d > 1.) discard; float g = exp(-d * 4.) - .0183;
          o = m * g * mix(1., .05 + 2.4 * n(q * 4. + s) * n(q * 11. - s) + .5 * n(q * 26. + s), rough); }`),
      // The four channels are four powders. Each grain keeps its own colour, so they never turn to mud.
      show: program(FULL, HEAD + NOISE + `in vec2 v; out vec4 o; uniform sampler2D D; uniform vec2 px; uniform vec3 was, bg, wipe, dust[4]; uniform vec4 calm; uniform float asp, hush, kick, depth;
        float much(vec2 u){ return 1. - exp(-1.1 * dot(texture(D, u), vec4(1.))); }
        void main(){
          vec2 u = (v - .5) * (1. - .014 * kick) + .5;
          vec4 d = max(texture(D, u), 0.);
          float l = much(u - vec2(px.x, 0.)), r = much(u + vec2(px.x, 0.)), b = much(u - vec2(0., px.y)), t = much(u + vec2(0., px.y));
          float g = h(floor(gl_FragCoord.xy)), g2 = h(floor(gl_FragCoord.xy * .6) + 17.);
          vec2 q = (v - wipe.xy) * vec2(asp, 1.);
          float dist = length(q), lump = n(normalize(q + 1e-4) * 3.2 + wipe.xy * 9.) * .5 + n(q * 9.) * .3;
          vec3 base = mix(was, bg, smoothstep(-.012, .012, wipe.z * (.75 + lump * .55) - dist + (g - .5) * .16 * min(1., dist * 3.)));
          base *= 1. + depth * (.12 - .42 * smoothstep(.1, 1.05, distance(v, vec2(.5, .6)) * 1.1)) + (g2 - .5) * .03 + .05 * kick;
          float a = 1. - exp(-dot(d, vec4(1.)) * 2.);
          vec4 w = d / max(max(d.x, d.y), max(max(d.z, d.w), 1e-4)); w *= w; w *= w; w *= w; w /= max(dot(w, vec4(1.)), 1e-4);
          vec3 c = mat4x3(dust[0], dust[1], dust[2], dust[3]) * w;
          vec3 one = g2 < w.x ? dust[0] : g2 < w.x + w.y ? dust[1] : g2 < w.x + w.y + w.z ? dust[2] : dust[3];
          c = mix(c, one, .3);
          vec3 N = normalize(vec3(l - r, b - t, .42));
          float li = dot(N, vec3(-.42, .7, .57));
          c *= .78 + .42 * li + (g - .5) * .16;
          vec2 e = abs(v - calm.xy) - calm.zw;
          a *= 1. - hush * (1. - smoothstep(-.05, .07, max(e.x, e.y)));
          float k = smoothstep(g * .84 - .02, g * .84 + .16, a) * smoothstep(0., .03, a);
          o = vec4(mix(base, c, k), 1.); }`),
    };
  } catch (e) { console.error(e); return null; }

  // ---------- buffers ----------
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const plain = gl.createVertexArray();
  gl.bindVertexArray(plain);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const heap = gl.createVertexArray(), heapData = gl.createBuffer();
  gl.bindVertexArray(heap);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, heapData);
  for (const [i, n, at] of [[1, 4, 0], [2, 4, 16], [3, 1, 32]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 36, at); gl.vertexAttribDivisor(i, 1); }

  function target(w, h, inner, format) {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, format, gl.HALF_FLOAT, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('no half float');
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo, w, h };
  }
  const pairOf = (...a) => { const x = [target(...a), target(...a)]; return { get now() { return x[0]; }, get next() { return x[1]; }, swap() { x.reverse(); }, all: x }; };
  const drop = (t) => { for (const x of t.all || [t]) { gl.deleteTexture(x.tex); gl.deleteFramebuffer(x.fbo); } };

  const LEVELS = [ // simulation height, powder height, screen pixels per CSS pixel, pressure rounds
    { sim: 168, dye: 760, dpr: 1.5, rounds: 18 },
    { sim: 128, dye: 520, dpr: 1.1, rounds: 14 },
    { sim: 96, dye: 340, dpr: .8, rounds: 10 },
  ];
  let level = 0, W = 0, H = 0, asp = 1, vel, dye, prs, div, crl;
  function size() {
    const box = canvas.getBoundingClientRect(), l = LEVELS[level];
    if (!box.width || !box.height) return;
    const w = Math.round(box.width * l.dpr), hh = Math.round(box.height * l.dpr);
    if (w === W && hh === H && vel) return;
    W = canvas.width = w; H = canvas.height = hh;
    asp = w / hh;
    for (const t of [vel, dye, prs, div, crl]) if (t) drop(t);
    const s = [Math.round(l.sim * asp), l.sim], d = [Math.round(l.dye * asp), l.dye];
    vel = pairOf(...s, gl.RG16F, gl.RG);
    prs = pairOf(...s, gl.R16F, gl.RED);
    div = target(...s, gl.R16F, gl.RED);
    crl = target(...s, gl.R16F, gl.RED);
    dye = pairOf(...d, gl.RGBA16F, gl.RGBA);
  }
  try { size(); } catch (e) { return null; }

  let on;
  function use(prog, to, set, textures) {
    if (on !== prog) { gl.useProgram(prog.p); on = prog; }
    let i = 0;
    for (const [k, t] of Object.entries(textures || {})) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.uniform1i(prog.u[k], i++);
    }
    for (const [k, x] of Object.entries(set || {})) {
      const u = prog.u[k];
      if (u == null) continue;
      if (typeof x === 'number') gl.uniform1f(u, x);
      else if (x.length === 2) gl.uniform2fv(u, x); else if (x.length === 4) gl.uniform4fv(u, x); else gl.uniform3fv(u, x);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fbo : null);
    gl.viewport(0, 0, to ? to.w : W, to ? to.h : H);
  }
  const fill = () => { gl.bindVertexArray(plain); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  function pour(list, to, rough) {
    if (!list.length) return;
    use(P.hand, to, { asp, rough });
    gl.bindVertexArray(heap);
    gl.bindBuffer(gl.ARRAY_BUFFER, heapData);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list.flat()), gl.STREAM_DRAW);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, list.length);
    gl.disable(gl.BLEND);
    list.length = 0;
  }

  // ---------- what fx.js uses ----------
  const pushes = [], piles = [], bangs = [];
  const look = { was: [0, 0, 0], bg: [0, 0, 0], dust: new Array(12).fill(1), wipe: [.5, .5, 9], calm: [.5, .5, 0, 0], hush: 0, kick: 0, depth: 1, fade: 1, drag: .5, curl: 22, wind: [0, 0] };
  let wiping = null, lost = false, awake = 0, hush = -1, drawn = 0;
  canvas.addEventListener('webglcontextlost', () => { lost = true; });

  return {
    look,
    get lost() { return lost; },
    get level() { return level; },
    worse() { if (level >= LEVELS.length - 1) return false; level++; W = 0; try { size(); } catch { return false; } awake = 0; hush = -1; return true; },
    resize() { try { size(); } catch { lost = true; } hush = -1; },
    // x, y: 0 to 1 from the top left. r: share of the height. kind: which powder,
    // 0 to 3. vx, vy: heights per second. long: how stretched it is.
    throw(x, y, r, kind, amount, vx = 0, vy = 0, long = 1) {
      if (piles.length > 160) return;
      const way = vx || vy ? Math.atan2(-vy, vx) : Math.random() * 6.3;
      if (amount) piles.push([x, 1 - y, r, way, ...[0, 1, 2, 3].map((i) => (i === kind ? amount : 0)), long]);
      if (vx || vy) pushes.push([x, 1 - y, r * 1.25, way, vx * LEVELS[level].sim, -vy * LEVELS[level].sim, 0, 0, long]);
    },
    // Everything is pushed away from here for a moment.
    bang(x, y, r, power, ms = 160) { bangs.push({ x, y: 1 - y, r, power: power * LEVELS[level].sim, until: performance.now() + ms, ms }); if (bangs.length > 4) bangs.shift(); },
    // A new background, spreading from where the bang was.
    base(color, x = .5, y = .5, ms = 420) {
      if (wiping) look.was = wiping.k > .5 ? look.bg : look.was; else look.was = look.bg;
      look.bg = color;
      look.wipe = [x, 1 - y, ms ? 0 : 9];
      wiping = ms ? { from: performance.now(), ms, k: 0 } : null;
      if (!ms) look.was = color;
      hush = -1;
    },
    frame(dt) {
      if (lost || !W) return;
      const l = LEVELS[level], sp = [1 / vel.now.w, 1 / vel.now.h], now = performance.now();
      // Once all the powder is gone the picture stands still: let the phone rest.
      if (pushes.length || piles.length || bangs.length || wiping) awake = Math.max(awake, now + 7000 / Math.max(.4, look.fade));
      if (now > awake && Math.abs(hush - look.hush) < .01 && now - drawn < 1500) return;
      hush = look.hush;
      drawn = now;
      if (wiping) {
        wiping.k = Math.min(1, (now - wiping.from) / wiping.ms);
        look.wipe[2] = (1 - Math.pow(1 - wiping.k, 2.2)) * 2.6;
        if (wiping.k >= 1) { wiping = null; look.was = look.bg; look.wipe[2] = 9; }
      }
      gl.disable(gl.BLEND);
      pour(pushes, vel.now, 0);
      pour(piles, dye.now, 1);
      use(P.curl, crl, { px: sp }, { V: vel.now }); fill();
      use(P.swirl, vel.next, { px: sp, dt, curl: look.curl, wind: look.wind }, { V: vel.now, C: crl }); fill(); vel.swap();
      const four = new Float32Array(16);
      while (bangs.length && bangs[0].until < now) bangs.shift();
      bangs.forEach((b, i) => four.set([b.x, b.y, b.r, b.power * Math.max(0, (b.until - now) / b.ms)], i * 4));
      for (let i = bangs.length; i < 4; i++) four[i * 4 + 2] = 1;
      use(P.spread, div, { px: sp, asp }, { V: vel.now });
      gl.uniform4fv(P.spread.u.bang, four); fill();
      use(P.dim, prs.next, { keep: .8 }, { S: prs.now }); fill(); prs.swap();
      for (let i = 0; i < l.rounds; i++) { use(P.press, prs.next, i ? null : { px: sp }, { P: prs.now, D: div }); fill(); prs.swap(); }
      use(P.push, vel.next, { px: sp }, { P: prs.now, V: vel.now }); fill(); vel.swap();
      use(P.advect, vel.next, { px: sp, dt, keep: Math.exp(-dt * look.drag) }, { V: vel.now, S: vel.now }); fill(); vel.swap();
      use(P.advect, dye.next, { px: sp, dt, keep: Math.exp(-dt * look.fade) }, { V: vel.now, S: dye.now }); fill(); dye.swap();
      use(P.show, null, { px: [1.6 / dye.now.w, 1.6 / dye.now.h], asp, was: look.was, bg: look.bg, dust: look.dust, wipe: look.wipe, calm: look.calm, hush: look.hush, kick: look.kick, depth: look.depth }, { D: dye.now }); fill();
    },
  };
};
