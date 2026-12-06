"""The colour queue of the angled empty-booth boats: 12 designs x 10 colours (klein repaints of each design's one
GPT-2.5 picture; the outline is kept by laying the design's own alpha over every colour — see colours.py)."""
import json

src = json.load(open('design/merc-gpt-art-queue.json'))
phr = {}
for it in src['items']:
    if it['id'].startswith('bm-01-'):
        phr[it['id'][6:]] = it['prompt'].split('coloured trims to ')[1].split(';')[0]
phr.setdefault('red', 'glowing ruby red')
rig = json.load(open('design/cast/merc-layer/rig.json'))
COLS = ['black', 'blue', 'green', 'orange', 'pink', 'purple', 'red', 'sky', 'white', 'yellow']
items = []
for d, r in rig.items():
    base = r['img'].split('/')[-1][:-4]
    bc = base.split('-')[2]
    for c in COLS:
        if c == bc:
            continue
        items.append({
            'id': f'lay-{d}-{c}', 'model': 'runware:400@4',
            'prompt': ('Repaint THIS picture exactly: the same composition, camera, shapes, design and every object in the same '
                       'place and the same size, the same polished anime illustration style and detail. Change ONLY the colour '
                       'of the glowing lights, lanterns, light lines, glow and coloured trims (and the main coloured paint of the '
                       f'hull) to {phr[c]}; keep the gold, the outline, every shape and everything else exactly as it is. Nobody '
                       'on the boat. Plain flat light-grey background (#C8C8C8).'),
            'w': 1024, 'h': 1024, 'size': [1024, 1024], 'refs': [f'design/cast/merc-layer/{base}.jpg'], 'always': False, 'cut': False,
        })
q = {'note': '依頼主 2026-12-06：重ねる案をアプリへ。ななめ向き・ブース空っぽの船12デザイン×10色（klein で色ちがい、形はそのまま）。',
     'dir': '../../../design/cast/merc-layer', 'png': False, 'always': '', 'redo': [], 'ledger': 'design/cast/merc-layer/costs.md',
     'items': items}
json.dump(q, open('design/merc-layer-colours-art-queue.json', 'w'), ensure_ascii=False, indent=1)
print(len(items), phr)
