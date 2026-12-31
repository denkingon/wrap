#!/usr/bin/env python3
# The big heading letters (public/wrap/dela.woff2): Dela Gothic One, cut down to the
# characters the Wrap uses. Run it after changing any words.
#   npm pack @fontsource/dela-gothic-one && tar xzf fontsource-dela-gothic-one-*.tgz
#   python3 scripts/look-font.py package/files        (needs: pip install fonttools brotli)
# Dela Gothic One: Copyright the Dela Gothic Project Authors, SIL Open Font License 1.1.
import glob, os, sys, tempfile
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.merge import Merger
SRC = sys.argv[1] + '/*.woff2'
repo = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'wrap', '')
tmp = tempfile.mkdtemp()
text = open(repo + 'content.json', encoding='utf-8').read()
for f in sorted(glob.glob(repo + '*.js')):
    if not f.endswith('phrase.js'): text += open(f, encoding='utf-8').read() # that one is full of letters nobody sees
kana = ''.join(chr(c) for c in list(range(0x3041, 0x3097)) + list(range(0x30A1, 0x30FB)) + [0x30FC, 0x301C, 0xFF5E, 0x3001, 0x3002, 0x300C, 0x300D, 0x30FB, 0xFF01, 0xFF1F, 0x2026, 0x2019, 0x201C, 0x201D, 0x00B7, 0xFF08, 0xFF09])
extra = '年月日時分秒人回枚本件一二三四五六七八九十百千万今来去私僕君皆寮棟友春夏秋冬夜朝昼祝新初夢年越'
want = {ord(c) for c in text + kana + extra if ord(c) >= 0x20} | set(range(0x20, 0x7F))
parts, got = [], set()
for f in sorted(glob.glob(SRC)):
    font = TTFont(f)
    cm = set(font.getBestCmap())
    take = (cm & want) - got
    if not take: continue
    o = subset.Options(); o.layout_features = []; o.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'vhea', 'vmtx', 'VORG', 'BASE']; o.hinting = False; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(unicodes=take); s.subset(font)
    p = f'{tmp}/part{len(parts)}.ttf'; font.flavor = None; font.save(p); parts.append(p); got |= take
m = Merger().merge(parts)
m.flavor = 'woff2'
out = repo + 'dela.woff2'
m.save(out)
print(len(got), 'characters', os.path.getsize(out), 'bytes; missing:', ''.join(sorted(chr(c) for c in want - got if c > 0x2000))[:200])
