# Sound effects. Made for phone speakers: every low hit also has something in the middle.
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100
rng = np.random.default_rng(7)
T = lambda d: np.arange(int(d * SR)) / SR
def band(x, lo=None, hi=None, order=2):
    if lo and hi: s = butter(order, [lo, hi], 'band', fs=SR, output='sos')
    elif lo: s = butter(order, lo, 'high', fs=SR, output='sos')
    else: s = butter(order, hi, 'low', fs=SR, output='sos')
    return sosfilt(s, x)
noise = lambda d: rng.normal(0, 1, int(d * SR))
def norm(x, p=.9): return x / (np.abs(x).max() + 1e-9) * p
def sweep(d, f0, f1, k): t = T(d); f = f1 + (f0 - f1) * np.exp(-t * k); return np.sin(2 * np.pi * np.cumsum(f) / SR)
def pad(*xs):
    n = max(len(x) for x in xs); return sum(np.pad(x, (0, n - len(x))) for x in xs)
def at(x, s): return np.concatenate([np.zeros(int(s * SR)), x])
def verb(x, secs=1.0, wet=.3, bright=6000, extra=None):
    n = int(secs * SR); t = np.arange(n) / SR; x = np.pad(x, (0, int((extra or secs) * SR)))
    out = []
    for _ in range(2):
        ir = band(rng.normal(0, 1, n), 200, bright, 1) * np.exp(-t * 6.9 / secs); ir /= np.sqrt((ir ** 2).sum())
        out.append(x * (1 - wet * .5) + fftconvolve(x, ir)[:len(x)] * wet)
    return np.stack(out)
def st(x): return np.stack([x, x]) if x.ndim == 1 else x
def bell(f, d, parts=((1, 1), (2.76, .5), (5.4, .25), (8.9, .12)), dec=4):
    t = T(d); return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * dec * (1 + .35 * i)) for i, (r, a) in enumerate(parts))
def saw(f, d, det=0.0):
    t = T(d); out = np.zeros(len(t))
    for k in range(1, int(9000 / f) + 1): out += np.sin(2 * np.pi * f * (1 + det) * k * t + k * 1.3) / k
    return out
def supersaw(f, d, n=5, w=.008): return sum(saw(f, d, rng.uniform(-w, w)) for _ in range(n)) / n
def env(x, a=.004, r=.05):
    n = len(x); e = np.ones(n); na, nr = int(a * SR), int(r * SR); e[:na] = np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr); return x * e

def taiko(f=95, d=.55, hard=1.):
    t = T(d)
    body = sweep(d, f * 2.1, f, 30) * np.exp(-t * 7) + .5 * sweep(d, f * 3.6, f * 1.6, 24) * np.exp(-t * 12)
    slap = band(noise(d), 300, 2600) * np.exp(-t * 55) * .55 * hard
    return np.tanh((body + slap) * 1.9)
def boom(d=1.6, f=62):
    t = T(d)
    x = sweep(d, 190, f, 14) * np.exp(-t * 2.8) + .55 * sweep(d, 420, f * 2.3, 20) * np.exp(-t * 6)
    x += band(noise(d), 120, 1500) * np.exp(-t * 5.5) * .55 + band(noise(d), 1500, 9000) * np.exp(-t * 16) * .35
    return np.tanh(x * 1.9)
def crash(d=2.2):
    t = T(d); return band(noise(d), 3200, 14000) * np.exp(-t * 2.4) * .4 + sum(np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) for f in rng.uniform(3000, 9000, 14)) * np.exp(-t * 3.5) * .02
N = lambda m: 440 * 2 ** ((m - 69) / 12)

def make():
    o = {}
    # touches
    t = T(.11); o['pop'] = st(norm(sweep(.11, 520, 1250, -14) * np.exp(-t * 34) if False else np.sin(2 * np.pi * np.cumsum(480 + 1500 * t / .11) / SR) * np.exp(-t * 38), .75))
    t = T(.16); o['stamp'] = st(norm(np.sin(2 * np.pi * np.cumsum(260 + 1300 * (t / .16) ** .7) / SR) * np.exp(-t * 26) + band(noise(.16), 1500, 7000) * np.exp(-t * 90) * .3, .8))
    t = T(.2); o['ball'] = st(norm(sweep(.2, 700, 330, 40) * np.exp(-t * 24), .7))
    o['lock'] = norm(verb(pad(taiko(140, .3) * .8, at(bell(1320, .7, dec=7), .045) * .55, at(bell(1980, .7, dec=8), .11) * .5), .6, .22))
    o['join'] = norm(verb(pad(bell(1175, .5, dec=8), at(bell(1568, .7, dec=6), .08)), .5, .25), .6)
    # shutter
    c = band(noise(.05), 1400, 8000) * np.exp(-T(.05) * 90); o['shutter'] = st(norm(pad(c, at(c * .5, .03), at(c * .9, .085), at(band(noise(.12), 700, 3000) * np.exp(-T(.12) * 50) * .5, .09))))
    # moving air
    d = .55; t = T(d); w = noise(d); f = np.zeros(len(t)); prev = 0
    x = np.zeros(len(t)); lo = hi = 0.
    cut = 500 + 5200 * np.sin(np.pi * (t / d) ** .7) ** 2
    y = 0.; z = 0.
    a = 1 - np.exp(-2 * np.pi * cut / SR)
    for i in range(len(t)):
        y += a[i] * (w[i] - y); z += a[i] * .35 * (y - z); x[i] = y - z
    o['whoosh'] = st(norm(x * np.sin(np.pi * (t / d) ** .8), .8))
    # drums and explosions
    o['taiko'] = norm(verb(taiko(92, .6), .7, .25))
    o['hit'] = norm(verb(pad(boom(1.5), crash(1.8) * .55, taiko(110, .5) * .6), 1.2, .3))
    b = boom(2.0, 50); t = T(2.0); cr = np.zeros(len(t))
    for _ in range(170): i = int(abs(rng.normal(0, .5)) * SR); s = band(noise(.006), 1500, 9000) * np.linspace(1, 0, int(.006 * SR)); i = min(i, len(cr) - len(s)); cr[i:i + len(s)] += s * rng.uniform(.1, .7)
    o['blast'] = norm(verb(np.tanh(pad(b * 1.3, cr * .8, band(noise(2.0), 200, 3800) * np.exp(-t * 4) * .8)), 1.2, .3))
    big = pad(boom(2.4, 48) * 1.2, crash(2.6) * .7, taiko(80, .7), at(taiko(100, .6) * .7, .0))
    st4 = sum(supersaw(N(m), 1.6, 5) for m in (45, 57, 60, 64, 69, 76)) * np.exp(-T(1.6) * 2.2) * .22
    o['drop'] = norm(verb(np.tanh(pad(big, st4) * 1.1), 1.6, .32))
    # one of the ten: drum, stab, air
    for name, ch in (('count', (45, 57, 64, 69)),):
        s = sum(supersaw(N(m), .8, 5) for m in ch) * np.exp(-T(.8) * 5) * .3
        o[name] = norm(verb(np.tanh(pad(boom(1.0, 60), taiko(105, .5) * .8, s, crash(.9) * .35) * 1.1), .9, .28))
    # heart and clock
    h = pad(sweep(.22, 130, 58, 30) * np.exp(-T(.22) * 16), band(noise(.22), 200, 900) * np.exp(-T(.22) * 60) * .5); h = np.tanh(h * 2.2)
    tk = bell(2350, .09, ((1, 1), (1.5, .6), (2.7, .4)), 60)
    o['heart'] = st(norm(pad(h, at(h * .75, .19), tk * .55)))
    # slot machine
    c = np.tanh(pad(bell(900, .12, ((1, 1), (2.4, .7), (4.1, .5)), 36), band(noise(.05), 900, 6000) * np.exp(-T(.05) * 80)) * 1.5)
    o['clack'] = st(norm(pad(c, taiko(130, .3) * .7), .9))
    s = band(noise(.018), 1200, 7000) * np.exp(-T(.018) * 220); o['reel'] = st(norm(s, .6))
    # roll and riser
    d = 1.0; x = np.zeros(int((d + .3) * SR)); tt = 0.; k = 0
    while tt < d: s = taiko(150 + 10 * (k % 2), .16, 1.4)[:int(.16 * SR)] * (.25 + .75 * tt / d); i = int(tt * SR); x[i:i + len(s)] += s; tt += .0417; k += 1
    o['roll'] = norm(verb(x, .4, .18), .8)
    d = 4.0; t = T(d); x = sum(np.sin(2 * np.pi * np.cumsum(f * 2 ** (t / d * 1.0)) / SR * k) / k for f in (220, 220.9, 329.6) for k in range(1, 9)) * .12
    x = x * (t / d) ** 1.6; n = noise(d); nh = band(n, 2500, 9000) * (t / d) ** 2.6 * .6; trem = .55 + .45 * np.sign(np.sin(2 * np.pi * np.cumsum(4 + 12 * (t / d) ** 2) / SR)); trem = band(trem, None, 60, 1)
    o['rise'] = st(norm(env(x * trem + nh, .05, .02), .7))
    # right: fanfare, wrong: down the stairs
    x = np.zeros(int(2.6 * SR))
    for i, m in enumerate((67, 72, 76, 79)): s = (supersaw(N(m), .16, 4) + supersaw(N(m + 12), .16, 3) * .5) * np.exp(-T(.16) * 7); j = int(i * .083 * SR); x[j:j + len(s)] += s * .5
    s = sum(supersaw(N(m), 1.5, 5) for m in (48, 60, 64, 67, 72, 76, 84)) * np.exp(-T(1.5) * 2.2) * .28; j = int(.333 * SR); x[j:j + len(s)] += s
    for i in range(16): s = bell(N(84 + (0, 4, 7, 12, 16, 19)[i % 6]), .5, dec=9) * .22; j = int((.36 + i * .055) * SR); x[j:j + len(s)] += s
    o['win'] = norm(verb(np.tanh(pad(x, at(crash(1.8) * .5, .333), at(boom(.9) * .7, .333))), 1.2, .3))
    x = np.zeros(int(2.4 * SR))
    for i, (m, d) in enumerate(((58, .26), (57, .26), (56, .26), (55, 1.1))):
        t = T(d); vib = 1 + (.012 * np.sin(2 * np.pi * 5.6 * t) * (t / d) if i == 3 else 0); f = N(m) * vib * (2 ** (-t / d * (1.5 if i == 3 else .1) / 12)); ph = 2 * np.pi * np.cumsum(f) / SR
        s = sum(np.sin(ph * k) / k * np.exp(-((k * N(m) - 900) / 900) ** 2 * .5) for k in range(1, 22)); s = env(s * np.exp(-t * (1.2 if i == 3 else 2)), .015, .06); j = int(i * .29 * SR); x[j:j + len(s)] += s
    ga = sum(np.sin(2 * np.pi * f * T(1.3)) * np.exp(-T(1.3) * 3) for f in (98, 104, 147, 156, 208, 311)) * .25
    o['lose'] = norm(verb(pad(np.tanh(x * 1.2), ga, taiko(70, .7) * .8), .9, .25), .85)
    # a chord for each building, and coming in
    for i, ch in enumerate(((57, 64, 69, 73), (55, 62, 67, 71), (53, 60, 65, 69), (60, 67, 72, 76), (50, 57, 62, 66))):
        s = sum(supersaw(N(m), .9, 4) for m in ch) * np.exp(-T(.9) * 4.2) * .3
        o[f'choose{i}'] = norm(verb(np.tanh(pad(s, taiko(100 + i * 9, .5), bell(N(ch[-1] + 12), .8, dec=6) * .4)), .8, .28), .85)
    o['enter'] = norm(verb(np.tanh(pad(boom(1.1), crash(1.4) * .5, *[at(supersaw(N(m), .5, 4) * np.exp(-T(.5) * 5) * .4, i * .07) for i, m in enumerate((57, 64, 69, 76, 81))])), 1.1, .3))
    # night
    d = 6.5; t = T(d); base = 118
    kane = sum(a * np.sin(2 * np.pi * base * r * t * (1 + .0004 * np.sin(2 * np.pi * .7 * t)) + p) * np.exp(-t * q) for r, a, q, p in ((1, .9, .42, 0), (1.005, .5, .4, 1), (2.02, .8, .6, .4), (2.72, .7, .8, .7), (3.93, .5, 1.2, 0), (5.1, .4, 1.8, .3), (6.6, .3, 2.6, .9), (8.4, .2, 4, 0)))
    kane += band(noise(d), 200, 1600) * np.exp(-t * 40) * .8
    o['bell'] = norm(verb(np.tanh(kane * .8), 2.0, .3, 3000, 1.0))
    d = 1.5; t = T(d); x = boom(d, 46) * .9; cr = np.zeros(len(t))
    for _ in range(120): i = int((.12 + rng.random() * 1.1) * SR); s = band(noise(.007), 2500, 11000) * np.linspace(1, 0, int(.007 * SR)); i = min(i, len(cr) - len(s)); cr[i:i + len(s)] += s * rng.uniform(.1, .5)
    o['firework'] = norm(verb(np.tanh(pad(x, cr)), 1.4, .4))
    o['calm'] = norm(verb(sum(at(bell(N(m), 2.2, ((1, 1), (2, .3), (3.01, .12)), 2.4), i * .2) for i, m in enumerate((69, 76, 81)) for _ in [0]) if False else pad(*[at(bell(N(m), 2.2, ((1, 1), (2, .3), (3.01, .12)), 2.4), i * .2) for i, m in enumerate((69, 76, 81))]), 1.8, .4), .55)
    return o
