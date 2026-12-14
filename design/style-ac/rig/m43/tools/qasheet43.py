"""Member look 4.3, round 2 — the per-member expression sheet for the automatic vision check (like kororinQa).

  python3 qasheet43.py <id> [...]  → qa/sheets/<id>-<view>.jpg: the member's head (front, 3/4) at rest and in every
                                      state (visemes, blinks, smile, surprise, sad), labelled, as the app draws them
The vision check (scripts/m43-qa/qa.mjs, workflow m43-qa.yml) looks at each sheet and answers OK or NG with the reason;
the pipeline re-fits / re-paints a member on NG (facefit.qa's numeric checks run first and stay the gate).
"""
import json, sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import facefit  # noqa: E402
import faces43  # noqa: E402

OUT = HERE.parent / 'qa' / 'sheets'


def head_rgb(rig, pid, vid):
    v = rig['views'][vid]
    fp = next(p for p in v['parts'] if p['id'] == 'face')
    part = faces43.rgba(faces43.RIG / 'faces' / f'{pid}-{vid}.webp')
    head = faces43.view_image(rig, vid)
    X0, Y0 = fp['x'], fp['y']
    h, w = part.shape[:2]
    a = part[..., 3:].astype(np.float32) / 255
    reg = head[Y0:Y0 + h, X0:X0 + w].astype(np.float32)
    reg[..., :3] = reg[..., :3] * (1 - a) + part[..., :3] * a
    head[Y0:Y0 + h, X0:X0 + w] = reg.astype(np.uint8)
    pad = int(max(w, h) * 0.45)
    bx0, by0 = max(0, X0 - pad), max(0, Y0 - pad)
    rgb = head[by0:Y0 + h + pad, bx0:X0 + w + pad, :3].copy()
    rgb[head[by0:Y0 + h + pad, bx0:X0 + w + pad, 3] < 30] = 228
    return rgb


def sheet(pid):
    rig = json.load(open(faces43.RIG / 'rig.json'))
    OUT.mkdir(parents=True, exist_ok=True)
    for vid in ('front', 'q3'):
        try:
            rgb = head_rgb(rig, pid, vid)
            g = facefit.measure(rgb, trust=True)
        except Exception as e:  # noqa: BLE001
            print(pid, vid, 'skip', e)
            continue
        tiles = [('rest', rgb)]
        for n, st in facefit.states(g).items():
            img, _ = facefit.draw_state(rgb, g, st['vis'], st.get('eyes', 'open'), st.get('blink', 0))
            tiles.append((n, img))
        tw = 200
        th = round(tw * rgb.shape[0] / rgb.shape[1])
        cols = 5
        rows = (len(tiles) + cols - 1) // cols
        sh = Image.new('RGB', (tw * cols, (th + 18) * rows), (30, 26, 40))
        for i, (n, t) in enumerate(tiles):
            x, y = (i % cols) * tw, (i // cols) * (th + 18)
            sh.paste(Image.fromarray(t).resize((tw, th)), (x, y + 18))
            ImageDraw.Draw(sh).text((x + 4, y + 3), n, fill=(255, 230, 180))
        sh.save(OUT / f'{pid}-{vid}.jpg', quality=82)
    print('sheet', pid)


if __name__ == '__main__':
    for pid in sys.argv[1:]:
        sheet(pid)
