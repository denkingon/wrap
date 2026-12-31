# Everything short in one file: a click to measure the decoder's delay, then the sounds.
import numpy as np, soundfile as sf, json, subprocess, os
import fx
SR = 44100
OUT = os.environ.get('WRAP_SOUND_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'wrap')) + '/'
WORK = os.environ.get('WRAP_SOUND_WORK', '/tmp/wrap-sound') # run cheer.py first
parts, table, pos = [], {}, 0
def add(x):
    global pos
    parts.append(x); pos += x.shape[1]
sil = lambda s: np.zeros((2, int(s * SR)))
add(sil(.1)); c = np.zeros((2, int(.004 * SR))); c[:] = .95; add(c); add(sil(.35))
sounds = fx.make()
for k in [f'shout{i}' for i in range(1, 8)] + ['waa1', 'waa2', 'waa3', 'yoi1', 'yoi2', 'yoi3', 'yoisho']: sounds[k] = sf.read(f'{WORK}/{k}.wav')[0].T
for k, x in sounds.items():
    # nothing audible left at the end: cut it
    loud = np.where(np.abs(x).max(0) > .004)[0]; x = x[:, :loud[-1] + 1].copy(); n = min(int(.02 * SR), x.shape[1] // 4); x[:, -n:] *= np.linspace(1, 0, n)
    table[k] = [round(pos / SR, 4), round(x.shape[1] / SR, 4)]; add(x); add(sil(.09))
roar = sf.read(WORK + '/roar.wav')[0].T; e = int(.2 * SR)
add(roar[:, -e:]); table['roar'] = [round(pos / SR, 4), round(roar.shape[1] / SR, 4)]; add(roar); add(roar[:, :e])
x = np.concatenate(parts, 1)
sf.write(WORK + '/fx.wav', x.T, SR, subtype='PCM_16')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', WORK + '/fx.wav', '-c:a', 'libmp3lame', '-b:a', '96k', '-joint_stereo', '1', OUT + 'fx.mp3'], check=True)
json.dump(table, open(WORK + '/table.json', 'w'))
print(round(x.shape[1] / SR, 1), 's', os.path.getsize(OUT + 'fx.mp3') // 1024, 'KB'); print(json.dumps(table))
