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

# Formants (F1 to F5) of a grown man. Girls and women: everything higher, by `size`.
V = {'u': (340, 1050, 2300, 3400, 4300), 'wa': (520, 950, 2400, 3400, 4300), 'a': (820, 1280, 2650, 3500, 4400), 'o': (500, 860, 2500, 3400, 4300), 'e': (540, 1950, 2600, 3500, 4400), 'i': (310, 2300, 3000, 3600, 4400)}
SAY = {  # what they shout, as a path through the vowels
    'uwaa': [(0, 'u'), (.12, 'wa'), (.24, 'a'), (1, 'a')],
    'waa': [(0, 'wa'), (.1, 'a'), (1, 'a')],
    'oo': [(0, 'o'), (.6, 'o'), (1, 'u')],
    'yeah': [(0, 'i'), (.14, 'e'), (.7, 'a'), (1, 'a')],
    'yei': [(0, 'i'), (.12, 'e'), (.5, 'e'), (.78, 'i'), (1, 'i')],
    'kyaa': [(0, 'i'), (.04, 'i'), (.15, 'a'), (1, 'a')],
    'fuu': [(0, 'u'), (1, 'u')],
    'yoisho': [(0, 'i'), (.09, 'o'), (.2, 'o'), (.31, 'i'), (.43, 'i'), (.55, 'i'), (.63, 'o'), (1, 'o')],
}
SH = (.42, .55) # of 'yoisho': the sh, breath without a voice
GIRLS = .74 # their share of every crowd
HERS = {'waa': (420, 640), 'uwaa': (400, 600), 'yeah': (430, 640), 'yei': (440, 660), 'kyaa': (720, 1120), 'fuu': (620, 930), 'yoisho': (360, 520)} # how high they shout, in Hz
HIS = {'waa': (240, 370), 'uwaa': (220, 340), 'yeah': (240, 360), 'oo': (210, 310), 'fuu': (380, 520), 'yoisho': (170, 270)}
def voice(kind, dur, girl, loud=1.):
    n = int(dur * SR); m = int(dur * 220) + 2
    size = rng.uniform(1.17, 1.33) if girl else rng.uniform(1.0, 1.1)
    base = rng.uniform(*(HERS if girl else HIS)[kind])
    up = rng.uniform(3, 7)
    if kind == 'kyaa': line = [(0, -up), (.09, 0), (rng.uniform(.3, .5), rng.uniform(.8, 2.4)), (.75, rng.uniform(-1, .6)), (1, -rng.uniform(4, 9))]
    elif kind == 'yoisho': q = min(1, .9 / dur); line = [(0, -5), (.12 * q, -2.6), (.3 * q, 0), (.42 * q, 1.2), (.58 * q, rng.uniform(1.8, 2.8)), (.84, rng.uniform(1.2, 2.2)), (1, -rng.uniform(3, 6))]
    else: line = [(0, -up), (rng.uniform(.1, .22), rng.uniform(0, 1.6)), (rng.uniform(.5, .7), rng.uniform(-.6, .8)), (1, -rng.uniform(2, 6))]
    st = lerp(line, m)
    st = st + smooth(m, 6, dur, .28) + .32 * np.sin(2 * np.pi * rng.uniform(5, 7.4 if girl else 6.4) * np.linspace(0, dur, m) + rng.uniform(0, 6)) * lerp([(0, 0), (.3, 1), (1, 1)], m)
    f0 = base * 2 ** (st / 12)
    path = SAY[kind]
    if kind == 'yoisho': # held longer: only the last vowel gets longer
        q = min(1, .9 / dur); path = [(t * q, v) for t, v in path[:-1]] + [(1, 'o')]
    F = [lerp([(t, V[v][i] * size) for t, v in path], m) for i in range(5)] + [np.full(m, 5400. * size), np.full(m, 6500. * size)]
    BW = [110, 130, 190, 260, 340, 420, 500]
    phase = 2 * np.pi * np.cumsum(np.interp(np.linspace(0, 1, n), np.linspace(0, 1, m), f0)) / SR
    phase += np.cumsum(rng.normal(0, .003 if girl else .008, n))  # roughness: hardly any, or it growls
    out = np.zeros(n, np.float32)
    x = np.linspace(0, 1, m); xn = np.linspace(0, 1, n)
    press = rng.uniform(.2, .45) if kind == 'kyaa' else rng.uniform(.5, .85) if girl else rng.uniform(.8, 1.1)  # the louder someone shouts, the brighter
    # A throat and a mouth: every overtone of the voice goes through the same row
    # of resonances, which sets how loud it is and how late it comes.
    for k in range(1, int(9000 / f0.min()) + 1):
        fk = k * f0
        H = np.ones(m, complex)
        for Fi, b in zip(F, BW): H *= Fi * Fi / (Fi * Fi - fk * fk + 1j * fk * b * 1.35)
        amp = np.abs(H) * k ** -press * np.clip((9000 - fk) / 900, 0, 1)
        if amp.max() < 2e-3: continue
        out += (np.interp(xn, x, amp) * np.sin(k * phase + np.interp(xn, x, np.unwrap(np.angle(H))))).astype(np.float32)
    out /= np.sqrt(np.mean(out ** 2)) + 1e-6
    air = sosfilt(butter(2, [1800, 9000] if girl else [900, 5200], 'band', fs=SR, output='sos'), rng.normal(0, 1, n))
    out += (air / air.std() * (rng.uniform(.1, .2) if girl else .1)).astype(np.float32)
    env = np.interp(xn, [0, rng.uniform(.04, .1), rng.uniform(.4, .65), .82, 1], [0, 1, .88, .5, 0]) ** 1.3
    if kind == 'yoisho':
        a, b = SH[0] * q, SH[1] * q; hiss = sosfilt(butter(4, [2300 * size ** .5, 7600], 'band', fs=SR, output='sos'), rng.normal(0, 1, n))
        env = np.interp(xn, [0, .05 * q, .2 * q, .3 * q, a - .02, a + .02, b - .01, b + .03, .7, .86, 1], [0, .9, .85, .8, .7, 0, 0, 1, 1, .72, 0])
        out = out * env + hiss / hiss.std() * np.interp(xn, [a - .02, a + .03, b - .02, b + .03], [0, .5, .55, 0]); env = 1
    out *= env * (1 + np.interp(xn, x, smooth(m, 11, dur, .09)))
    if kind == 'kyaa': # the k: a short breath before it
        q = int(.05 * SR); k = sosfilt(butter(2, [2600, 7500], 'band', fs=SR, output='sos'), rng.normal(0, 1, q)) * np.interp(np.linspace(0, 1, q), [0, .15, 1], [0, 1, 0]); out = np.concatenate([(k / k.std() * .3).astype(np.float32), out])
    return out / (np.sqrt(np.mean(out ** 2)) + 1e-6) * .1 * loud
def someone(dur, loud, kinds=None):
    girl = rng.random() < GIRLS
    if kinds: own = [k for k in kinds if k in (HERS if girl else HIS)]
    else: own = ('waa', 'waa', 'uwaa', 'yeah', 'yei', 'kyaa', 'kyaa', 'fuu') if girl else ('uwaa', 'waa', 'waa', 'yeah', 'oo')
    kind = own[rng.integers(len(own))]
    return voice(kind, dur * (rng.uniform(.55, .8) if kind == 'kyaa' else 1), girl, loud * (.8 if kind == 'kyaa' else 1))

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

def room(st, secs, wet, bright=7500):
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

def finish(b, tail, wet):
    b = room(b, tail, wet)
    b[:, -int(.35 * SR):] *= np.linspace(1, 0, int(.35 * SR))
    return b
def few(list, dur, tail=.5, wet=.24): # one or two, close by: [(what, girl, how long, when)]
    b = np.zeros((2, int((dur + tail) * SR)), np.float32)
    for kind, girl, secs, at in list: put(b, voice(kind, secs, girl), at, rng.uniform(-.5, .5))
    return finish(b, tail, wet)
def chant(kind, n, dur, spread, tail=.9, wet=.32): # many, all at once
    b = np.zeros((2, int((dur * 1.1 + .15 + tail) * SR)), np.float32)
    for _ in range(n):
        near = rng.random() ** 2
        put(b, voice(kind, dur * rng.uniform(.95, 1.05), rng.random() < .62, .35 + near), .05 + np.clip(rng.normal(0, spread), -.05, .1), rng.uniform(-1, 1))
    return finish(b, tail, wet)
def crowd(n, dur, spread, whistles=0, claps=0, tail=1.4, wet=.45):
    b = np.zeros((2, int((dur + tail) * SR)), np.float32)
    for i in range(n):
        near = rng.random() ** 2
        put(b, someone(rng.uniform(.6, 1.) * dur * .95, .35 + near), abs(rng.normal(0, spread)), rng.uniform(-1, 1))
    for _ in range(whistles): put(b, whistle(rng.uniform(.5, 1)), rng.uniform(.25, dur * .8), rng.uniform(-1, 1))
    for _ in range(claps):
        at, gap = rng.uniform(.2, .9), rng.uniform(.13, .24); pan, g = rng.uniform(-1, 1), rng.uniform(.3, 1)
        while at < dur + .3: put(b, clap() * g, at + rng.normal(0, .012), pan); at += gap
    return finish(b, tail, wet)

def roar(dur=8.):
    n = int(dur * SR); b = np.zeros((2, n), np.float32)
    for i in range(210): put(b, someone(rng.uniform(1.2, 2.8), .3 + rng.random() ** 2), rng.uniform(0, dur), rng.uniform(-1, 1), True)
    for _ in range(9): put(b, whistle(rng.uniform(.5, 1)), rng.uniform(0, dur), rng.uniform(-1, 1), True)
    for _ in range(26):
        gap = dur / round(dur / rng.uniform(.14, .24)); pan, g = rng.uniform(-1, 1), rng.uniform(.3, .9); at = rng.uniform(0, gap)
        for k in range(int(round(dur / gap))): put(b, clap() * g, at + k * gap + rng.normal(0, .012), pan, True)
    three = room(np.concatenate([b, b, b], 1), 1.4, .42)
    return three[:, n:2 * n]

# One sound each, so that they can be made side by side. `drive` stays low: two
# voices pushed too hard growl.
SOUNDS = {
    'shout1': lambda: master(few([('waa', True, .6, 0), ('waa', True, .52, .03)], .65), .8, .45),
    'shout2': lambda: master(few([('kyaa', True, .62, 0)], .7), .72, .45),
    'shout3': lambda: master(few([('yei', True, .7, 0), ('yeah', True, .6, .04)], .75), .8, .45),
    'shout4': lambda: master(few([('fuu', True, .62, 0), ('fuu', True, .55, .05)], .7), .8, .45),
    'shout5': lambda: master(few([('kyaa', True, .5, 0), ('kyaa', True, .56, .05), ('waa', True, .5, .02)], .66), .78, .45),
    'shout6': lambda: master(few([('yeah', False, .6, 0), ('waa', True, .55, .04)], .65), .8, .45),
    'shout7': lambda: master(few([('uwaa', False, .62, 0), ('waa', False, .5, .05)], .68), .74, .45),
    'waa1': lambda: master(crowd(18, 1.5, .12, whistles=1, claps=3, tail=.9, wet=.32), .86, .7),
    'waa2': lambda: master(crowd(64, 2.2, .18, whistles=3, claps=9, tail=1.2, wet=.4), .88, .9),
    'waa3': lambda: master(crowd(175, 3.1, .25, whistles=7, claps=22, tail=1.6, wet=.43), .9, 1.1),
    'roar': lambda: master(roar(), .86, 1.05),
    'yoi1': lambda: master(few([('yoisho', True, .92, 0), ('yoisho', True, .88, .02)], 1.), .8, .45),
    'yoi2': lambda: master(few([('yoisho', True, .9, 0), ('yoisho', False, .94, .015)], 1.), .8, .45),
    'yoi3': lambda: master(few([('yoisho', True, .82, 0)], .9), .76, .45),
    'yoisho': lambda: master(chant('yoisho', 46, 1.25, .03), .9, .8),
}
def make(k):
    global rng, CLAP
    import soundfile as sf
    rng = np.random.default_rng(31 + list(SOUNDS).index(k)); CLAP = None
    x = SOUNDS[k]()
    sf.write(f'{WORK}/{k}.wav', x.T, SR, subtype='PCM_16')
    return f"{k} {x.shape[1] / SR:.2f} s, rms {np.sqrt(np.mean(x ** 2)):.3f}"
if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool() as pool:
        for line in pool.imap_unordered(make, sorted(SOUNDS, key=lambda k: k != 'roar' and k != 'waa3'), chunksize=1): print(line)
