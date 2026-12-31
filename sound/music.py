# The music: five loops of 8 bars, 120 a minute, on the same clock, so the page can
# change from one to another on any bar. Festival drums and kane, big synths, a
# flute. Everything is made here from nothing.
import numpy as np, soundfile as sf, os, sys, json
from scipy.signal import butter, sosfilt, fftconvolve
WORK = os.environ.get('WRAP_SOUND_WORK', '/tmp/wrap-sound') # run cheer.py first
SR = 44100; BEAT = .5; BARS = 8; LOOP = BARS * 4 * BEAT; N = int(LOOP * SR)
rng = np.random.default_rng(26)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def filt(x, lo=None, hi=None, order=2):
    if lo and hi: s = butter(order, [lo, hi], 'band', fs=SR, output='sos')
    elif lo: s = butter(order, lo, 'high', fs=SR, output='sos')
    else: s = butter(order, hi, 'low', fs=SR, output='sos')
    return sosfilt(s, x, axis=-1)
T = lambda d: np.arange(int(d * SR)) / SR
noise = lambda d: rng.normal(0, 1, int(d * SR))
TAB = {}
def table(kind, f):
    k = min(int(15000 / f), 160); key = (kind, k)
    if key not in TAB:
        p = np.arange(4096) / 4096; n = np.arange(1, k + 1)[:, None]
        a = {'saw': 1 / n, 'sq': (n % 2) / n, 'soft': 1 / n ** 2.2}[kind] * np.cos(np.pi * n / (2 * k + 2)) ** 2 ** .5
        TAB[key] = (a * np.sin(2 * np.pi * n * p)).sum(0)
    return TAB[key]
def osc(kind, f, d, det=0.0, ph=None):
    t = T(d); return table(kind, f)[(((rng.random() if ph is None else ph) + f * 2 ** (det / 1200) * t) % 1 * 4096).astype(int)]
def adsr(n, a=.004, d=.1, s=.7, r=.06, hold=None):
    hold = hold or n / SR - r; t = np.arange(n) / SR
    e = np.minimum(1, t / a) * (s + (1 - s) * np.exp(-np.maximum(0, t - a) / d)); return e * np.where(t > hold, np.exp(-(t - hold) / (r / 3)), 1)
class Track:
    def __init__(s): s.x = np.zeros((2, N * 2 + SR * 6))
    def put(s, beat, y, g=1., pan=0.):
        if y.ndim == 1: y = np.stack([y * np.cos((pan + 1) * np.pi / 4), y * np.sin((pan + 1) * np.pi / 4)]) * 1.2
        for k in (0, 1):
            i = int(round((beat * BEAT + k * LOOP) * SR)); s.x[:, i:i + y.shape[1]] += y[:, :max(0, s.x.shape[1] - i)] * g
    def out(s): return s.x[:, N:2 * N] + 0
def loopwise(f):  # run an effect on two rounds and keep the second, so the seam is clean
    return lambda x, *a, **k: f(np.concatenate([x, x], 1), *a, **k)[:, N:2 * N]
@loopwise
def lp(x, hi, order=2): return filt(x, None, hi, order)
@loopwise
def hp(x, lo, order=2): return filt(x, lo, None, order)
@loopwise
def reverb(x, secs=1.6, wet=.3, bright=6500, pre=.015):
    n = int(secs * SR); t = np.arange(n) / SR; out = []
    for c in range(2):
        ir = filt(rng.normal(0, 1, n), 250, bright, 1) * np.exp(-t * 6.9 / secs); ir = np.concatenate([np.zeros(int(pre * SR)), ir]) / np.sqrt((ir ** 2).sum())
        out.append(x[c] + wet * fftconvolve(x.mean(0) * .6 + x[c] * .4, ir)[:x.shape[1]])
    return np.stack(out)
@loopwise
def echo(x, beats=.75, fb=.42, wet=.35):
    d = int(beats * BEAT * SR); y = x.copy(); g = wet
    for k in range(1, 6): z = np.zeros_like(x); z[:, d * k:] = x[::(-1 if k % 2 else 1), :-d * k]; y += z * g; g *= fb
    return y
def pump(x, depth=.8, rel=.17, every=1.):
    t = (np.arange(N) / SR) % (BEAT * every); return x * (1 - depth * np.exp(-t / rel * 1.2) * (1 - np.exp(-t / .002) * 0))

# ---------- drums ----------
def kick(d=.34, hard=1.): t = T(d); f = 48 + 190 * np.exp(-t * 38) + 90 * np.exp(-t * 9) * .4; return np.tanh((np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5) + filt(noise(d), 1500, 7000) * np.exp(-t * 260) * .5 * hard) * (1.6 + hard)) * np.minimum(1, (d - t) / .03)
def clap(d=.28): t = T(d); e = sum(np.exp(-np.maximum(0, t - k) * 180) * (t >= k) for k in (0, .011, .023)) + 1.1 * np.exp(-np.maximum(0, t - .03) * 17) * (t >= .03); return filt(noise(d), 900, 6500) * e * .62
def snare(d=.2, f=210): t = T(d); return np.sin(2 * np.pi * f * t) * np.exp(-t * 34) * .5 + filt(noise(d), 1300, 9000) * np.exp(-t * 24) * .55
def hat(d=.05, k=75): t = T(d); return filt(noise(d), 7000, 15000) * np.exp(-t * k) * .5
def taiko(f=84, d=.7, g=1.): t = T(d); w = f * (1 + 1.3 * np.exp(-t * 30)); return np.tanh((np.sin(2 * np.pi * np.cumsum(w) / SR) * np.exp(-t * 6) + .5 * np.sin(2 * np.pi * np.cumsum(w * 1.6) / SR) * np.exp(-t * 11) + filt(noise(d), 250, 2400) * np.exp(-t * 48) * .6) * 2) * np.minimum(1, (d - t) / .05) * g
def shime(d=.13): t = T(d); return (np.sin(2 * np.pi * (520 + 160 * np.exp(-t * 60)) * t) * np.exp(-t * 40) + filt(noise(d), 1500, 6000) * np.exp(-t * 80) * .5) * .7
def kane(mute=False, f=2380): d = .09 if mute else .5; t = T(d); return sum(a * np.sin(2 * np.pi * f * r * t + r) * np.exp(-t * (70 if mute else 9) * (1 + i * .5)) for i, (r, a) in enumerate(((1, 1), (1.52, .7), (2.31, .5), (3.44, .3), (4.6, .16)))) * .38 * np.minimum(1, (d - t) / .01)
def wood(f=900, d=.07): t = T(d); return (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.6 * t)) * np.exp(-t * 75) * .7
def cym(d=2.4): t = T(d); return filt(noise(d), 3500, 14000) * np.exp(-t * 2.3) * .5
# ---------- notes ----------
def chord(ms, d, n=7, w=16, kind='saw', a=.004, dec=.25, s=.65, r=.08):
    L = int(d * SR); out = np.zeros((2, L))
    for m in ms:
        for i in range(n):
            q = (i / (n - 1) * 2 - 1) if n > 1 else 0; y = osc(kind, hz(m), d, q * w + rng.uniform(-2, 2))[:L]
            out[0] += y * (1 - max(0, q) * .75); out[1] += y * (1 + min(0, q) * .75)
    return out / (n ** .5 * len(ms) ** .6) * adsr(L, a, dec, s, r) * .5
def bass(m, d, dec=.16): t = T(d); return np.tanh((osc('saw', hz(m), d, 0, 0) * .8 + osc('sq', hz(m), d, 6, 0) * .5 + np.sin(2 * np.pi * hz(m) * t) * 1.2 + osc('saw', hz(m + 12), d, -5, 0) * .45) * 1.1) * adsr(len(t), .003, dec, .55, .03) * .62
def pluck(m, d=.4, bright=1.): t = T(d); return sum(np.sin(2 * np.pi * hz(m) * k * t) * np.exp(-t * (7 + 5 * k)) / k ** (1.25 / bright) for k in range(1, 9)) * .5 * np.minimum(1, (d - t) / .02)
def marimba(m, d=.45): t = T(d); return (np.sin(2 * np.pi * hz(m) * t) * np.exp(-t * 9) + .35 * np.sin(2 * np.pi * hz(m) * 3.93 * t) * np.exp(-t * 26) + .12 * np.sin(2 * np.pi * hz(m) * 9.2 * t) * np.exp(-t * 60)) * .8 * np.minimum(1, (d - t) / .02)
def ep(m, d=2.6): t = T(d); return (np.sin(2 * np.pi * hz(m) * t + 1.1 * np.exp(-t * 4) * np.sin(2 * np.pi * hz(m) * t)) + .22 * np.sin(2 * np.pi * hz(m) * 4 * t) * np.exp(-t * 9)) * np.exp(-t * 1.5) * .6 * np.minimum(1, (d - t) / .08) * np.minimum(1, t / .004)
def glock(m, d=1.4): t = T(d); return sum(a * np.sin(2 * np.pi * hz(m) * r * t) * np.exp(-t * q) for r, a, q in ((1, 1, 3), (2.76, .45, 7), (5.4, .2, 12))) * .5 * np.minimum(1, (d - t) / .05)
def fue(m, d, prev=None):  # a bamboo flute: starts a little low, breath, then vibrato
    t = T(d); bend = -1.1 * np.exp(-t * 45) + ((prev - m) * np.exp(-t * 70) if prev else 0); vib = .16 * np.sin(2 * np.pi * 5.8 * t) * np.clip((t - .16) / .25, 0, 1)
    ph = 2 * np.pi * np.cumsum(hz(m) * 2 ** ((bend + vib) / 12)) / SR; e = adsr(len(t), .022, .12, .85, .05)
    air = filt(noise(d), hz(m) * .8, min(12000, hz(m) * 2.6), 1) * (.07 + .3 * np.exp(-t * 38))
    return (np.sin(ph) + .34 * np.sin(2 * ph + .4) + .13 * np.sin(3 * ph) + .05 * np.sin(4 * ph) + air) * e * .55
def pad(ms, d): x = chord(ms, d, 5, 11, 'soft', .35, 1, .9, .5); return x * 1.7

HOOK = [(0, 1.5, 81), (1.5, .5, 79), (2, 1, 76), (3, 1, 79), (4, 1.5, 81), (5.5, .5, 79), (6, .5, 76), (6.5, .5, 74), (7, 1, 72), (8, 1.5, 76), (9.5, .5, 74), (10, 1, 76), (11, 1, 79), (12, 2.5, 74), (14.5, .5, 72), (15, .5, 74), (15.5, .5, 76),
        (16, 1.5, 81), (17.5, .5, 79), (18, 1, 76), (19, 1, 79), (20, 1, 81), (21, 1, 84), (22, .5, 81), (22.5, .5, 79), (23, 1, 76), (24, 1.5, 79), (25.5, .5, 76), (26, .5, 74), (26.5, .5, 76), (27, 1, 79), (28, .5, 81), (28.5, .5, 79), (29, .5, 76), (29.5, .5, 74), (30, 2, 76)]
SAD = [(45, (57, 64, 69, 72, 76)), (41, (57, 60, 65, 69, 77)), (48, (55, 60, 64, 72, 76)), (43, (55, 59, 62, 71, 74))] * 2
JOY = [(41, (57, 60, 65, 69, 77)), (43, (55, 62, 67, 71, 79)), (48, (55, 64, 67, 72, 79)), (45, (57, 64, 69, 72, 76)), (41, (57, 60, 65, 69, 77)), (43, (55, 62, 67, 71, 79)), (48, (55, 64, 67, 72, 79)), (48, (60, 64, 67, 72, 76))]
hey = [sf.read(f'{WORK}/shout{i}.wav')[0].T for i in (1, 2, 3)]
def lead(tr, notes, octave=0, g=1., cut=.92):
    for b, d, m in notes: tr.put(b, chord((m + octave, m + octave - 12), d * BEAT * cut + .05, 5, 13, 'saw', .004, .3, .75, .05), g)
def flute(tr, notes, octave=12, g=1.):
    p = None
    for b, d, m in notes: tr.put(b, fue(m + octave, d * BEAT * .96 + .04, p), g, .15); p = m + octave

def groove(chords, big):  # the main tune, and the one for the end
    dr, ta, ba, ch, le, fl, hi, bl = (Track() for _ in range(8))
    for b in range(32):
        dr.put(b, kick(), 1.)
        if b % 2: dr.put(b, clap(), .8); dr.put(b, snare(), .35)
        hi.put(b + .5, hat(.16, 22), .75, .2)
        for q in range(4): hi.put(b + q / 4, hat(), (.35, .16, .28, .2)[q] * 1.1, -.25)
    for bar in range(8):
        B = bar * 4
        for s, f, g in ((0, 78, 1.), (1.5, 96, .55), (2.5, 96, .6), (3, 78, .5)) + (((3.5, 110, .6), (3.75, 120, .7)) if bar % 2 else ()): ta.put(B + s, taiko(f), g * .7, -.1)
        for s in (0, .75, 1, 1.5, 1.75, 2, 2.75, 3, 3.5, 3.75): ta.put(B + s, shime(), .2 if s % 1 else .3, .35)
        for s, mu in ((0, 0), (.5, 1), (.75, 1), (1, 0), (1.5, 1), (1.75, 1), (2, 0), (2.5, 1), (2.75, 1), (3, 0), (3.5, 1), (3.75, 1)): bl.put(B + s, kane(bool(mu)), .3 if mu else .42, .45)
        root, ms = chords[bar]
        for q in range(8): ba.put(B + q / 2 + .25 * 0, bass(root if q % 2 == 0 else root + (12 if q in (3, 7) else 0), .22), .95 if q % 2 else .75)
        for s, d in ((0, .7), (.75, .7), (1.5, .45), (2, .7), (2.75, .7), (3.5, .45)): ch.put(B + s, chord(ms, d * BEAT + .06, 7, 17, 'saw', .003, .2, .7, .05), 1. if s in (0, 2) else .85)
        if bar % 2: hi.put(B + 3, hey[bar % 3] * 1.0, .5, -.3); hi.put(B + 3, hey[(bar + 1) % 3] * 1., .45, .3)
        if big:
            hi.put(B + 1, hey[(bar + 2) % 3], .4, .5)
            for q, m in enumerate((ms[2] + 24, ms[3] + 12, ms[1] + 24, ms[4] + 12, ms[2] + 24, ms[3] + 12, ms[4] + 12, ms[1] + 24)): bl.put(B + q / 2, glock(m), .3, (-.6, .6)[q % 2])
    hi.put(0, cym(), .7); hi.put(16, cym(), .5)
    for q in range(8): dr.put(30 + q / 4, snare(), .2 + q * .07)
    lead(le, HOOK, 0, 1.); flute(fl, HOOK, 12 if not big else 12, .8)
    if big: lead(le, HOOK, 12, .45)
    d = dr.out() * .92 + ta.out() * .55
    m = pump(ba.out() * .72, .75, .1) + pump(hp(reverb(ch.out(), 1.2, .25), 180) * (.95 if big else .85), .7, .16) + pump(echo(reverb(le.out(), 1.4, .25), .75, .35, .22), .35, .12) * (.9 if big else .85) + echo(reverb(fl.out(), 1.6, .35), .75, .35, .25) * (.34 if big else .3)
    return d + m + hi.out() * .55 + reverb(bl.out(), 1.2, .3) * .42

def waiting():
    dr, ar, pa, ba, fl = (Track() for _ in range(5))
    for bar in range(8):
        B = bar * 4; root, ms = SAD[bar]
        for s, g in ((0, .8), (1.75, .3), (2, .65), (3.5, .3)): dr.put(B + s, taiko(88, .5), g * .5)
        for s, g in ((1, .5), (3, .5), (3.75, .25)): dr.put(B + s, wood(1150), g, .3)
        for q in range(8): dr.put(B + q / 2, hat(.04, 90), .22 if q % 2 else .12, -.3)
        for s, mu in ((0, 0), (.5, 1), (.75, 1), (1, 0), (1.5, 1), (2, 0), (2.5, 1), (2.75, 1), (3, 0), (3.5, 1)): dr.put(B + s, kane(bool(mu)), .1 if mu else .15, .4)
        seq = [ms[1], ms[3], ms[4], ms[3], ms[2], ms[4], ms[3], ms[4]]
        for q in range(16): ar.put(B + q / 4, marimba(seq[(q * 3 + bar) % 8] + (12 if q % 5 == 0 else 0)), (.62 if q % 4 == 0 else .4 if q % 2 == 0 else .27), np.sin(q * 1.9) * .5)
        pa.put(B, pad(ms[:4], 4 * BEAT + .45), 1.)
        for s, d in ((0, .8), (1.5, .4), (2.5, .8)): ba.put(B + s, bass(root, d * BEAT, .25), .8)
    flute(fl, [(b, d, m) for b, d, m in HOOK if 8 <= b < 16 or b >= 28], 12, .8)
    return dr.out() * .8 + reverb(ar.out(), 1.2, .3) * .62 + lp(reverb(pa.out(), 2, .4), 2600) * .5 + lp(ba.out(), 900) * .5 + echo(reverb(fl.out(), 2, .5), .75, .4, .35) * .3

def thinking():
    dr, os_, st, ba = (Track() for _ in range(4))
    CH = [(45, (57, 60, 64)), (45, (57, 60, 65)), (44, (56, 59, 64)), (45, (57, 60, 64)), (45, (57, 60, 64)), (41, (57, 60, 65)), (43, (55, 59, 65)), (44, (56, 59, 64))]
    for bar in range(8):
        B = bar * 4; root, ms = CH[bar]
        for b in range(4): dr.put(B + b, wood(1500 if b % 2 == 0 else 1120), .75, .25 if b % 2 else -.25); dr.put(B + b + .5, wood(2300, .04), .22)
        for s, g in ((0, .9), (.5, .35), (2, .8), (2.5, .35)): dr.put(B + s, taiko(70, .45), g * .55)
        for q in range(8): dr.put(B + q / 2, hat(.03, 120), .16 if q % 2 else .08)
        for q in range(8): ba.put(B + q / 2, bass(root, .17, .09), .8 if q % 4 == 0 else .55)
        for q in range(16): m = (ms[0], ms[2], ms[1], ms[2])[q % 4] + 12 + (12 if (q + bar) % 7 == 3 else 0); os_.put(B + q / 4, pluck(m, .25, 1.1), .55 if q % 4 == 0 else .34, np.sin(q * 2.4) * .55)
        for q in range(16): st.put(B + q / 4, chord([x - 0 for x in ms], .13, 5, 12, 'saw', .01, .1, .8, .03), .3 + .22 * (q % 4 == 0) + bar * .012)
        if bar % 2: 
            for k, m in enumerate((76, 77, 76, 74)): os_.put(B + 2 + k / 2, glock(m + 12, .7), .3, .3)
    return dr.out() * .85 + echo(reverb(os_.out(), 1., .25), .75, .35, .3) * .7 + lp(pump(st.out(), .3, .1), 1500) * .55 + ba.out() * .6

def calm():
    ar, pa, me, lo = (Track() for _ in range(4))
    CH = [(45, (57, 64, 67, 72, 76)), (41, (57, 60, 65, 69, 76)), (48, (55, 60, 64, 67, 74)), (43, (55, 59, 62, 67, 74))] * 2
    for bar in range(8):
        B = bar * 4; root, ms = CH[bar]
        for q, i in enumerate((0, 1, 2, 3, 4, 3, 2, 1)): ar.put(B + q / 2 + rng.uniform(0, .012), ep(ms[i] + (12 if q in (4,) and bar % 2 else 0), 2.4), (.62, .36, .4, .42, .56, .36, .38, .34)[q], (q / 7 - .5) * .7)
        lo.put(B, ep(root, 3.2), .8); lo.put(B, ep(root - 12, 3.2), .35); pa.put(B, pad(ms[:4], 4 * BEAT + .6), 1.)
    for b, d, m in ((3, 1, 79), (4, 3, 81), (7, 1, 76), (8, 2, 79), (10, 2, 76), (12, 4, 74), (19, 1, 79), (20, 2, 84), (22, 2, 81), (24, 3, 79), (27, 1, 76), (28, 4, 74)): me.put(b, glock(m, 2.2), .5, .2)
    return reverb(ar.out(), 2.6, .45) * .85 + lp(reverb(pa.out(), 3, .5), 2200) * .85 + lo.out() * .8 + echo(reverb(me.out(), 3, .6), 1.5, .45, .4) * .55

def master(x, rms, drive=1.4):
    x = hp(x, 32); x = x / np.sqrt((x ** 2).mean()) * rms
    for _ in range(3): x = np.tanh(x * drive) / drive if drive else x; x = x / np.sqrt((x ** 2).mean()) * rms; x = np.clip(x, -.985, .985)
    return x
MADE = {'wait': (waiting, .105, .9), 'main': (lambda: groove(SAD, False), .22, 1.35), 'think': (thinking, .14, 1.), 'calm': (calm, .12, .8), 'final': (lambda: groove(JOY, True), .23, 1.4)}
if __name__ == '__main__':
    for k in sys.argv[1:] or MADE:
        f, r, d = MADE[k]; x = master(f(), r, d); sf.write(f'{WORK}/loop_{k}.wav', x.T, SR, subtype='PCM_16'); print(k, x.shape, 'rms %.3f peak %.3f' % (np.sqrt((x ** 2).mean()), np.abs(x).max()), 'seam %.4f' % np.abs(x[:, 0] - x[:, -1]).max(), flush=True)
