# The five loops of music.py in one file, and where everything is into sound.js. Run it last.
import numpy as np, soundfile as sf, json, subprocess, os, re
SR = 44100
OUT = os.environ.get('WRAP_SOUND_OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'wrap')) + '/'
WORK = os.environ.get('WRAP_SOUND_WORK', '/tmp/wrap-sound')
sil = lambda s: np.zeros((2, int(s * SR))); parts, table, pos = [], {}, 0
def add(x):
    global pos; parts.append(x); pos += x.shape[1]
add(sil(.1)); add(np.full((2, int(.004 * SR)), .95)); add(sil(.35)); p = int(.25 * SR)
for k in ('wait', 'main', 'think', 'calm', 'final'):
    x = sf.read(f'{WORK}/loop_{k}.wav')[0].T; add(x[:, -p:]); table[k] = [round(pos / SR, 5), round(x.shape[1] / SR, 5)]; add(x); add(x[:, :p]); add(sil(.1))
x = np.concatenate(parts, 1); sf.write(WORK + '/music.wav', x.T, SR, subtype='PCM_16')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', WORK + '/music.wav', '-c:a', 'libmp3lame', '-b:a', '96k', '-joint_stereo', '1', OUT + 'music.mp3'], check=True)
t = json.load(open(WORK + '/table.json')); f = OUT + 'sound.js'; s = open(f).read()
js = lambda t: '{ ' + ', '.join(f"{k}: [{v[0]:g}, {v[1]:g}]" for k, v in t.items()) + ' }'
s = re.sub(r'/\*fx\*/.*?/\*fx\*/', lambda m: '/*fx*/' + js(t) + '/*fx*/', s, count=1, flags=re.S); s = re.sub(r'/\*loops\*/.*?/\*loops\*/', lambda m: '/*loops*/' + js(table) + '/*loops*/', s, count=1, flags=re.S)
open(f, 'w').write(s); print(round(x.shape[1] / SR, 1), 's', os.path.getsize(OUT + 'music.mp3') // 1024, 'KB', table)
