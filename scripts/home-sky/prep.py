"""
Client 2026-12-13 (空の雲が本当に流れるように): the GPT mask edits that paint each planet's sky without its clouds (the clean
sky plate the cut-out clouds drift over). Writes design/style-ac/skyplate/src/<planet>.jpg (the still at 1024×1536) and
<planet>-mask.png (white = repaint: the open sky of the flow mask's R channel, above the horizon band), and the queue
design/style-ac-skyplate-queue.json for scripts/ui-art/paint.mjs (ui-art.yml, queue input). Saturn's mask also takes the
record floating in its sky (client 2026-12-13: 空に浮いているレコードはいらない).
Run: python3 scripts/home-sky/prep.py
"""
import json
import numpy as np
from PIL import Image, ImageFilter

# Neptune's sky is light shafts and water, no painted clouds (its flow mask has no open sky): left as it is
# Mercury's cloud banks sit round the castles on its horizon (a repaint would take the castles too): left as it is
PLANETS = ['saturn', 'jupiter', 'mars', 'venus', 'uranus', 'pluto']
# the lowest the sky reaches in each painting (fraction of the height): below it nothing is repainted
LOW = {'saturn': 0.5, 'jupiter': 0.62, 'mercury': 0.35, 'mars': 0.42, 'venus': 0.6, 'uranus': 0.5, 'pluto': 0.3}
# the highest (Mercury: only the cloud banks on the horizon, the aurora above them stays)
TOP = {'mercury': 0.17}
# Saturn's record in the sky (fractions: centre, radius in widths)
RECORD = (0.851, 0.186, 0.14)
SRC = 'design/style-ac/skyplate/src'
W, H = 1024, 1536


def sky_mask(p):
    m = Image.open(f'apps/web/public/ac/flow/{p}.png').convert('RGBA').resize((W, H), Image.BILINEAR)
    r = np.asarray(m)[:, :, 0].astype(np.float32) / 255
    r[int(LOW[p] * H):, :] = 0
    r[:int(TOP.get(p, 0) * H), :] = 0
    if p == 'saturn':
        yy, xx = np.mgrid[0:H, 0:W]
        cx, cy, rad = RECORD[0] * W, RECORD[1] * H, RECORD[2] * W
        r = np.maximum(r, ((xx - cx) ** 2 + (yy - cy) ** 2 < rad ** 2).astype(np.float32))
    return r


def main():
    items = []
    for p in PLANETS:
        im = Image.open(f'apps/web/public/ac/stage/{p}.webp').convert('RGB')
        if im.size != (W, H):
            im = im.resize((W, H), Image.LANCZOS)
        im.save(f'{SRC}/{p}.jpg', quality=95)
        r = sky_mask(p)
        # a little wider than the sky, so the clouds' soft rims go too
        mk = Image.fromarray(((r > 0.35) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))
        mk.convert('RGB').save(f'{SRC}/{p}-mask.png')
        extra = {'saturn': ' Also remove the vinyl record disc floating in the sky (paint sky where it was).',
                 'mercury': ' Keep the starry night sky and the glow of the aurora above as they are; where the cloud banks were, paint the dark starry night sky down to the horizon.'}.get(p, '')
        items.append({
            'id': p,
            'model': 'openai:gpt-image@2.5-flare',
            'prompt': ('Edit the picture ONLY inside the white area of the mask; keep everything outside it exactly as it is. '
                       'Inside the mask, repaint the area as CLEAR OPEN SKY WITH NO CLOUDS AT ALL: continue the sky\'s own colour '
                       'gradient and light from around the mask (the same hues, the same brightness, the glow near the sun or moon), '
                       'keep the stars where the sky is starry, and paint it with the SAME visible painterly brush strokes and '
                       'texture as the rest of the painting (not smooth, not photographic). No clouds, no mist, no fog banks, no '
                       'new objects, no birds, no text.' + extra),
            'w': W, 'h': H, 'size': [W, H],
            'refs': [f'{SRC}/{p}.jpg'],
            'mask': f'{SRC}/{p}-mask.png',
            'always': False,
        })
    q = {
        'note': '依頼主 2026-12-13（空の雲が本当に流れるように）：惑星ごとの雲のない空（雲を切り抜いて動かす下地）。GPT のマスク修正。土星は空のレコードも消す。1 枚 約10〜20円、全部で 約150円まで。',
        'dir': '../../../design/style-ac/skyplate/out',
        'png': False,
        'always': '',
        'quality': 'medium',
        'redo': [],
        'ledger': 'design/style-ac/costs.md',
        'maxYen': 160,
        'items': items,
    }
    json.dump(q, open('design/style-ac-skyplate-queue.json', 'w'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
