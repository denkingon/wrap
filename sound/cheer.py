# A crowd out of nothing: hundreds of sung vowels, whistles and claps in a room.
import os
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100
WORK = os.environ.get('WRAP_SOUND_WORK', '/tmp/wrap-sound'); os.makedirs(WORK, exist_ok=True) # unpacked sounds, not kept
rng = np.random.default_rng(31)

def lerp(points, n):  # [(time 0..1, value)] -> curve
    t = np.linspace(0, 1, n); xs, ys = zip(*points)
    return np.interp(t, xs, ys)
def smooth(n, hz, dur, depth):  # slow random wobble
    k = max(2, int(dur * hz)); return np.interp(np.linspace(0, k - 1, n), np.arange(k), rng.normal(0, depth, k))

# Formants: (F1, F2, F3) for a grown man; women and children are scaled up.
V = {'u': (340, 900, 2300), 'wa': (520, 950, 2400), 'a': (820, 1250, 2650), 'o': (500, 860, 2500), 'e': (560, 1850, 2550), 'i': (310, 2250, 3000)}
SAY = {  # what they shout, as a path through the vowels
    'uwaa': [(0, 'u'), (.12, 'wa'), (.24, 'a'), (1, 'a')],
    'waa': [(0, 'wa'), (.1, 'a'), (1, 'a')],
    'oo': [(0, 'o'), (.6, 'o'), (1, 'u')],
    'yeah': [(0, 'i'), (.14, 'e'), (.7, 'a'), (1, 'a')],
    'fuu': [(0, 'u'), (1, 'u')],
}
def voice(kind, dur, high=False, loud=1.):
    n = int(dur * SR); m = int(dur * 220) + 2
    f = 0.5 * (rng.random() < .5)  # 0: lower voice, .5: higher voice
    scale = (1.0 + (.17 if f else 0)) * rng.uniform(.94, 1.08)
    base = (rng.uniform(330, 520) if f else rng.uniform(190, 330)) * (1.55 if high or kind == 'fuu' else 1)
    up = rng.uniform(3, 8)
    st = lerp([(0, -up), (rng.uniform(.1, .22), rng.uniform(0, 1.6)), (rng.uniform(.5, .7), rng.uniform(-.6, .8)), (1, -rng.uniform(2, 6))], m)
    st = st + smooth(m, 6, dur, .28) + .32 * np.sin(2 * np.pi * rng.uniform(4.6, 6.6) * np.linspace(0, dur, m) + rng.uniform(0, 6)) * lerp([(0, 0), (.3, 1), (1, 1)], m)
    f0 = base * 2 ** (st / 12)
    path = SAY[kind]
    F = [lerp([(t, V[v][i] * scale) for t, v in path], m) for i in range(3)]
    BW = [95, 120, 190]; G = [1., .75, .42]
    phase = 2 * np.pi * np.cumsum(np.interp(np.linspace(0, 1, n), np.linspace(0, 1, m), f0)) / SR
    phase += np.cumsum(rng.normal(0, .012, n))  # roughness
    out = np.zeros(n, np.float32)
    x = np.linspace(0, 1, m); xn = np.linspace(0, 1, n)
    press = rng.uniform(.75, 1.15)  # shouting: flat spectrum
    for k in range(1, int(7500 / f0.min()) + 1):
        fk = k * f0
        amp = np.zeros(m)
        for Fi, b, g in zip(F, BW, G): b = b * 1.4; amp += g * b * b / ((fk - Fi) ** 2 + b * b)
        amp = (amp + .012) * k ** -press * (fk < 7500)
        if amp.max() < 3e-4: continue
        out += (np.interp(xn, x, amp) * np.sin(k * phase + rng.uniform(0, 6.28))).astype(np.float32)
    breath = rng.normal(0, 1, n).astype(np.float32) * .05
    out += sosfilt(butter(2, [900, 5200], 'band', fs=SR, output='sos'), breath)
    env = np.interp(xn, [0, rng.uniform(.05, .14), rng.uniform(.35, .6), .8, 1], [0, 1, .85, .5, 0]) ** 1.3
    out *= env
    return out / (np.sqrt(np.mean(out ** 2)) + 1e-6) * .1 * loud

def whistle(dur=.7):
    n = int(dur * SR); a = rng.uniform(1700, 2500)
    f = lerp([(0, a), (.25, a * rng.uniform(1.2, 1.6)), (.55, a * rng.uniform(.9, 1.1)), (1, a * rng.uniform(1.3, 1.8))], n)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR + .25 * np.cumsum(rng.normal(0, .06, n)))
    return (s * np.interp(np.linspace(0, 1, n), [0, .06, .8, 1], [0, 1, .8, 0]) * .035).astype(np.float32)
CLAP = None
def clap():
    global CLAP
    if CLAP is None:
        CLAP = []
        for _ in range(14):
            n = int(.045 * SR); c = rng.uniform(900, 1900)
            s = sosfilt(butter(2, [c * .6, c * 1.9], 'band', fs=SR, output='sos'), rng.normal(0, 1, n)) * np.exp(-np.arange(n) / SR * rng.uniform(90, 160))
            CLAP.append((s / np.abs(s).max() * .11).astype(np.float32))
    return CLAP[rng.integers(len(CLAP))]

def room(st, secs, wet, bright=5200):
    n = int(secs * SR); t = np.arange(n) / SR
    ir = np.stack([sosfilt(butter(1, [180, bright], 'band', fs=SR, output='sos'), rng.normal(0, 1, n)) * np.exp(-t * 6.9 / secs) for _ in range(2)])
    ir[:, :int(.012 * SR)] *= np.linspace(0, 1, int(.012 * SR))
    ir /= np.sqrt((ir ** 2).sum(1, keepdims=True))
    w = np.stack([fftconvolve(st[i], ir[i])[:st.shape[1]] for i in range(2)])
    return st * (1 - wet) + w * wet * 1.35

def put(buf, s, at, pan, loop=False):
    i = int(at * SR); l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    n = buf.shape[1]
    if loop:
        idx = (i + np.arange(len(s))) % n; np.add.at(buf[0], idx, s * l); np.add.at(buf[1], idx, s * r); return
    e = min(n, i + len(s))
    if e > i >= 0: buf[0, i:e] += s[:e - i] * l; buf[1, i:e] += s[:e - i] * r

def master(x, peak=.89, drive=1.):
    x = np.tanh(x / (np.percentile(np.abs(x), 99.7) + 1e-9) * drive)
    return x / np.abs(x).max() * peak

def crowd(n, dur, spread, whistles=0, claps=0, tail=1.4, wet=.45, kinds=('uwaa', 'waa', 'uwaa', 'yeah', 'oo', 'fuu')):
    b = np.zeros((2, int((dur + tail) * SR)), np.float32)
    for i in range(n):
        near = rng.random() ** 2
        put(b, voice(kinds[rng.integers(len(kinds))], rng.uniform(.6, 1.) * dur * .95, loud=.35 + near), abs(rng.normal(0, spread)), rng.uniform(-1, 1))
    for _ in range(whistles): put(b, whistle(rng.uniform(.5, 1)), rng.uniform(.25, dur * .8), rng.uniform(-1, 1))
    for _ in range(claps):
        at, gap = rng.uniform(.2, .9), rng.uniform(.13, .24); pan, g = rng.uniform(-1, 1), rng.uniform(.3, 1)
        while at < dur + .3: put(b, clap() * g, at + rng.normal(0, .012), pan); at += gap
    b = room(b, tail, wet)
    b[:, -int(.35 * SR):] *= np.linspace(1, 0, int(.35 * SR))
    return b

def roar(dur=8.):
    n = int(dur * SR); b = np.zeros((2, n), np.float32)
    for i in range(210):
        put(b, voice(('waa', 'uwaa', 'yeah', 'oo', 'fuu', 'waa')[rng.integers(6)], rng.uniform(1.2, 2.8), loud=.3 + rng.random() ** 2), rng.uniform(0, dur), rng.uniform(-1, 1), True)
    for _ in range(9): put(b, whistle(rng.uniform(.5, 1)), rng.uniform(0, dur), rng.uniform(-1, 1), True)
    for _ in range(26):
        gap = dur / round(dur / rng.uniform(.14, .24)); pan, g = rng.uniform(-1, 1), rng.uniform(.3, .9); at = rng.uniform(0, gap)
        for k in range(int(round(dur / gap))): put(b, clap() * g, at + k * gap + rng.normal(0, .012), pan, True)
    three = room(np.concatenate([b, b, b], 1), 1.4, .42)
    return three[:, n:2 * n]

if __name__ == '__main__':
    import sys, time, soundfile as sf
    t = time.time()
    out = {
        'shout1': master(crowd(2, .55, .02, tail=.5, wet=.25, kinds=('waa', 'yeah')), .8),
        'shout2': master(crowd(3, .7, .05, tail=.6, wet=.28, kinds=('fuu', 'yeah', 'uwaa')), .8),
        'shout3': master(crowd(3, .6, .04, tail=.6, wet=.28, kinds=('oo', 'waa')), .8),
        'waa1': master(crowd(16, 1.5, .12, whistles=1, claps=3, tail=.9, wet=.35), .86, 1.1),
        'waa2': master(crowd(60, 2.2, .18, whistles=3, claps=9, tail=1.2, wet=.42), .88, 1.25),
        'waa3': master(crowd(170, 3.1, .25, whistles=7, claps=22, tail=1.6, wet=.45), .9, 1.5),
        'roar': master(roar(), .86, 1.4),
    }
    for k, x in out.items(): sf.write(f'{WORK}/{k}.wav', x.T, SR, subtype='PCM_16'); print(k, round(x.shape[1] / SR, 2), 's', 'rms', round(float(np.sqrt(np.mean(x ** 2))), 3))
    print(round(time.time() - t, 1), 's')
