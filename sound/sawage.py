# The crowd of the last card: three loops that lie on top of each other, from a few
# people to a full stadium, and the one big shout at the end. Same voices as cheer.py.
import json, os, subprocess
import numpy as np, soundfile as sf
import cheer as c
SR = c.SR
OUT = os.environ.get('WRAP_SOUND_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'wrap'))

def loop(seed, people, secs, whistles, clappers, near, kinds=None, tail=1.4, wet=.42):
    c.rng = np.random.default_rng(seed); c.CLAP = None; r = c.rng
    n = int(secs * SR); b = np.zeros((2, n), np.float32)
    for i in range(people): c.put(b, c.someone(r.uniform(1.1, 2.4), near + r.random() ** 2, kinds), (i + r.random()) * secs / people, r.uniform(-1, 1), True)
    for _ in range(whistles): c.put(b, c.whistle(r.uniform(.5, 1)), r.uniform(0, secs), r.uniform(-1, 1), True)
    for _ in range(clappers):
        gap = secs / round(secs / r.uniform(.14, .24)); pan, g, at = r.uniform(-1, 1), r.uniform(.3, .9), r.uniform(0, gap)
        for k in range(round(secs / gap)): c.put(b, c.clap() * g, at + k * gap + r.normal(0, .012), pan, True)
    return c.room(np.concatenate([b, b, b], 1), tail, wet)[:, n:2 * n]
def peak():
    c.rng = np.random.default_rng(77); c.CLAP = None
    x = c.crowd(260, 4.2, .16, whistles=12, claps=30, tail=2.2, wet=.45)
    return c.master(x, .93, 1.2)
PARTS = {
    'few': lambda: c.master(loop(71, 34, 6, 1, 5, .5, wet=.3), .7, .7),
    'many': lambda: c.master(loop(72, 120, 6, 5, 16, .35), .8, .95),
    'full': lambda: c.master(loop(73, 330, 8, 16, 34, .3, tail=2., wet=.5), .88, 1.15),
    'peak': peak,
}
def make(k): return k, PARTS[k]()
if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool(4) as p: made = dict(p.map(make, PARTS, chunksize=1))
    parts, table, pos = [], {}, 0
    def add(x):
        global pos
        parts.append(x); pos += x.shape[1]
    sil = lambda s: np.zeros((2, int(s * SR)))
    add(sil(.1)); add(np.full((2, int(.004 * SR)), .95)); add(sil(.35)) # the click, as in fx.mp3
    e = int(.2 * SR)
    for k, x in made.items():
        if k != 'peak': add(x[:, -e:]) # a loop goes on a little at both ends
        table[k] = [round(pos / SR, 4), round(x.shape[1] / SR, 4)]; add(x)
        if k != 'peak': add(x[:, :e])
        add(sil(.09))
        print(k, 'rms %.3f' % np.sqrt(np.mean(x ** 2)))
    x = np.concatenate(parts, 1)
    sf.write('/tmp/cheer.wav', x.T, SR, subtype='PCM_16')
    mp3 = os.path.join(OUT, 'cheer.mp3')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/tmp/cheer.wav', '-c:a', 'libmp3lame', '-b:a', '96k', '-joint_stereo', '1', mp3], check=True)
    print(os.path.getsize(mp3) // 1024, 'KB', json.dumps(table))
