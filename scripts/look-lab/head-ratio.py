#!/usr/bin/env python3
"""Head ratio of a figure (client 2026-12-08, v3: "they look 6–7 heads, not the recommended 4.5").

  python3 scripts/look-lab/head-ratio.py <pic.png|.jpg|.webp> [...] [--strip out.png]

Figure: the alpha of a cut-out, or everything that is not the flat border colour. Figure height = the figure's bounding
box (hair top to shoe soles, upright animal ears left out — see the crown). The face is found by the anime-face cascade
(scripts/look-lab/lbpcascade_animeface.xml, MIT, nagadomi): the chin is just under the face box. The crown is the first
row, inside the face's columns, where the figure is at least 55 % of the face box wide — so a pair of upright ears does
not count as head, hair does. Heads = (sole − crown) / (chin − crown). Prints `heads<TAB>path` (or `?` with no face).
The --strip draws the crown (green), chin (red) and the face box on every picture, so a wrong find shows at a glance.
"""
import os
import sys
import cv2
import numpy as np
from PIL import Image, ImageDraw

CASCADE = cv2.CascadeClassifier(os.path.join(os.path.dirname(os.path.abspath(__file__)), "lbpcascade_animeface.xml"))


def mask_of(path):
    im = Image.open(path)
    if im.mode in ("RGBA", "LA") and np.array(im.getchannel("A")).min() < 250:
        a = np.array(im.getchannel("A"))
        bg = Image.new("RGB", im.size, (235, 235, 240))
        bg.paste(im.convert("RGB"), mask=im.getchannel("A"))
        return a > 128, bg
    rgb = np.array(im.convert("RGB")).astype(int)
    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    vals, counts = np.unique(border // 8, axis=0, return_counts=True)
    key = vals[counts.argmax()] * 8 + 4
    # the painter's key is never perfectly flat (soft gradients, a faint floor shadow): background is any pixel whose
    # dominant channels match the key's (magenta: R and B well over G; green: G well over R and B …)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    kr, kg, kb = key
    hi = [c > 160 for c in (kr, kg, kb)]
    chans = (r, g, b)
    up = [chans[i] for i in range(3) if hi[i]]
    down = [chans[i] for i in range(3) if not hi[i]]
    if up and down:
        bg = np.ones(r.shape, bool)
        for u in up:
            for d in down:
                bg &= (u - d) > 70
    else:
        bg = np.abs(rgb - key).sum(axis=2) < 110
    fg = ~bg
    # specks off: a row or column needs a few figure pixels
    fg = cv2.morphologyEx(fg.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)) > 0
    return fg, im.convert("RGB")


def measure(mask, rgb):
    rows = np.where(mask.sum(axis=1) > 3)[0]
    top, sole = int(rows[0]), int(rows[-1])
    h = sole - top + 1
    grey = cv2.equalizeHist(cv2.cvtColor(np.array(rgb), cv2.COLOR_RGB2GRAY))
    faces = CASCADE.detectMultiScale(grey, scaleFactor=1.05, minNeighbors=4, minSize=(max(24, h // 30), max(24, h // 30)))
    # the face of the figure: the biggest found in the top half of the figure
    faces = [f for f in faces if f[1] < top + h * 0.5]
    if not len(faces):
        return None
    x, y, w, fh = max(faces, key=lambda f: f[2] * f[3])
    chin = int(y + fh * 1.04)
    cols = mask[:, x:x + w]
    wide = np.where(cols[top:y + fh // 3].sum(axis=1) >= 0.55 * w)[0]
    crown = top + int(wide[0]) if len(wide) else top
    return (sole - crown) / max(chin - crown, 1), top, crown, chin, sole, (x, y, w, fh)


def main():
    args = sys.argv[1:]
    strip = None
    if "--strip" in args:
        i = args.index("--strip")
        strip = args[i + 1]
        del args[i:i + 2]
    tiles = []
    for p in args:
        m, rgb = mask_of(p)
        r = measure(m, rgb)
        print(f"{r[0]:.2f}\t{p}" if r else f"?\t{p}")
        if strip:
            t = rgb.copy()
            d = ImageDraw.Draw(t)
            lw = max(3, t.size[1] // 250)
            if r:
                _, top, crown, chin, sole, (x, y, w, fh) = r
                d.rectangle([x, y, x + w, y + fh], outline=(255, 160, 0), width=lw)
                for yy, c in ((crown, (0, 200, 0)), (chin, (255, 0, 0)), (sole, (0, 120, 255))):
                    d.line([(0, yy), (t.size[0], yy)], fill=c, width=lw)
            t.thumbnail((300, 400))
            d = ImageDraw.Draw(t)
            d.rectangle([0, 0, 70, 16], fill="white")
            d.text((4, 2), f"{r[0]:.2f}" if r else "no face", fill=(0, 0, 0))
            tiles.append(t)
    if strip and tiles:
        n = min(len(tiles), 8)
        sheet = Image.new("RGB", (300 * n, 400 * ((len(tiles) + 7) // 8)), "white")
        for i, t in enumerate(tiles):
            sheet.paste(t, (300 * (i % 8), 400 * (i // 8)))
        sheet.save(strip)


if __name__ == "__main__":
    main()
