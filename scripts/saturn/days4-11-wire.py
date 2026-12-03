#!/usr/bin/env python3
"""Client 2026-12-03: copy the painted pictures of days 4–11 (design/cast/days4-11) into the app at 720×1280 and point the
scripts at them (image references only). Idempotent: an edit already made is skipped.

Usage: python3 scripts/saturn/days4-11-wire.py
"""
import os

from PIL import Image

SRC = 'design/cast/days4-11'
OUT = 'apps/web/public/onboarding/s'
L = 'apps/web/lib/onboarding/'
ids = [f[:-4] for f in sorted(os.listdir(SRC)) if f.endswith('.jpg')]
for i in ids:
    Image.open(f'{SRC}/{i}.jpg').convert('RGB').resize((720, 1280), Image.LANCZOS).save(f'{OUT}/{i}.jpg', quality=88, optimize=True, progressive=True)
have = set(ids)


def edit(path, old, new, need):
    if need not in have:
        return
    t = open(path).read()
    if new in t:
        return
    assert t.count(old) == 1, (path, t.count(old), old[:60])
    open(path, 'w').write(t.replace(old, new))


FLY = {
    '木星': 'fly-butterfly', '水星': 'fly-ship', '火星': 'fly-ufo', '金星': 'fly-radio',
    '冥王星': 'fly-owl', '海王星': 'fly-sub', '天王星': 'fly-balloon',
}
for planet, img in FLY.items():
    f = L + ('days456.ts' if planet in ('木星', '水星', '火星') else 'days7to10.ts')
    line = f"  say('OBOLON', '、、、無事に、{planet}へ、飛んだな。'),"
    edit(f, line, f"  {{ t: 'spark', image: 's/{img}' }}, // the first work flying off to {planet} (client 2026-12-03)\n" + line, img)

edit(L + 'days456.ts', "  { t: 'se', sound: 'gem-hum' },", "  { t: 'spark', image: 's/bati-compass', sound: 'gem-hum' }, // 金の羅針盤が、光の柱から降りてくる", 'bati-compass')
edit(L + 'days456.ts', "  { t: 'se', sound: 'glint' },\n  { t: 'sprite', image: ['mikie', 'kimorin-sun'] },",
     "  { t: 'se', sound: 'glint' },\n  { t: 'still', image: 's/mars-sand', fade: 0.4 }, // 赤い砂の上（client 2026-12-03）\n  { t: 'sprite', image: ['mikie', 'kimorin-sun'] },", 'mars-sand')
edit(L + 'day11.ts', "  { t: 'still', image: 's/sun-inside' }, // OBOLONの黒い球が、遠くの光の玉に重なる",
     "  { t: 'still', image: 's/eclipse-ring' }, // OBOLONの黒い球が、遠くの光の玉に重なる", 'eclipse-ring')
edit(L + 'outer.ts', "  { t: 'se', sound: 'rocket' },\n  { t: 'still', image: 's/rocket-space' },\n  { t: 'sprite', image: 'kimorin-sun' },\n  { t: 'say', who: 'KIMORIN', text: '……さて。次は、どの星から、行きましょうか。' },",
     "  { t: 'se', sound: 'rocket' },\n  { t: 'still', image: 's/mend-rocket-planets' }, // 窓の外に、八つの星（client 2026-12-03）\n  { t: 'sprite', image: 'kimorin-sun' },\n  { t: 'say', who: 'KIMORIN', text: '……さて。次は、どの星から、行きましょうか。' },", 'mend-rocket-planets')
edit(L + 'outer.ts', "  { t: 'se', sound: 'gong' },\n  { t: 'wait', s: 1.2 },",
     "  { t: 'spark', image: 's/mend-bluena-obolon', sound: 'gong' }, // スクリーンの黒い球と、金の光の輪（client 2026-12-03）\n  { t: 'wait', s: 1.2 },", 'mend-bluena-obolon')
edit(L + 'outer.ts', "  { t: 'motes', count: 60 },\n  // 〔テロップ：最初の旅、おわり〕",
     "  { t: 'still', image: 's/mend-window-works', fade: 1.2 }, // 窓の外の、星ごとの作品の灯り（client 2026-12-03）\n  { t: 'motes', count: 60 },\n  // 〔テロップ：最初の旅、おわり〕", 'mend-window-works')

amb = 'apps/web/lib/story/ambient.ts'
places = {'mend-rocket-planets': 'space', 'mend-window-works': 'space', 'eclipse-ring': 'sun', 'mars-sand': 'mars'}
t = open(amb).read()
add = ''.join(f"  '{k}': {{ planet: '{v}' }},\n" for k, v in places.items() if k in have and f"'{k}':" not in t)
if add:
    anchor = "  'arr-uranus': { planet: 'uranus' },\n"
    assert anchor in t
    t = t.replace(anchor, anchor + "  // client 2026-12-03: the pictures painted for days 6 and 11 (design/days4-11-art-queue.json)\n" + add)
    open(amb, 'w').write(t)
print('wired', sorted(have))
