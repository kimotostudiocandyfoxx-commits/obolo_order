#!/usr/bin/env python3
"""The v1plus curation (client 2026-12-09): the app's own background remover judges every painting.

  python3 scripts/look-lab/v1plus-masks.py queue   — add every design/cast/look-v1plus/*.jpg to design/cut-mask-queue.json
                                                     (the cut-masks workflow sends each once through runware:109@1, the
                                                     API's CUTOUT_MODEL, and keeps the mask in art/cut-masks/)
  python3 scripts/look-lab/v1plus-masks.py check   — per picture: how far the model's mask and the flat key disagree
                                                     (share of the figure), stray islands, holes; worst first
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image

D = "design/cast/look-v1plus"
Q = "design/cut-mask-queue.json"
KEYS = {"green": (0, 255, 0), "magenta": (255, 0, 255), "blue": (0, 0, 255), "red": (255, 0, 0), "cyan": (0, 255, 255)}


def queue():
    q = json.load(open(Q))
    have = {i["name"] for i in q["items"]}
    n = 0
    for p in sorted(glob.glob(f"{D}/*.jpg")):
        name = "v1p-" + os.path.basename(p)[:-4]
        if name not in have:
            q["items"].append({"name": name, "src": p})
            n += 1
    with open(Q, "w") as f:
        json.dump(q, f, indent=1, ensure_ascii=False)
        f.write("\n")
    print(f"{n} added")


def key_of(rgb):
    # the flat background: the corner colour, matched to the nearest key
    c = np.concatenate([rgb[:20, :20].reshape(-1, 3), rgb[:20, -20:].reshape(-1, 3)]).mean(0)
    return min(KEYS, key=lambda k: sum((c - np.array(KEYS[k])) ** 2))


def islands(mask):
    from scipy import ndimage

    lab, n = ndimage.label(mask)
    if n <= 1:
        return 0, 0.0
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    big = sizes.max()
    stray = sizes[sizes < big]
    return int((stray > 200).sum()), float(stray.sum() / big)


def check():
    rows = []
    for p in sorted(glob.glob(f"{D}/*.jpg")):
        name = "v1p-" + os.path.basename(p)[:-4]
        mp = f"art/cut-masks/{name}.png"
        if not os.path.exists(mp):
            continue
        rgb = np.asarray(Image.open(p).convert("RGB")).astype(np.int32)
        m = np.asarray(Image.open(mp).convert("L").resize((rgb.shape[1], rgb.shape[0]))) > 127
        k = np.array(KEYS[key_of(rgb)])
        dist = np.sqrt(((rgb - k) ** 2).sum(-1))
        fig = dist > 120  # not the key colour
        area = max(1, m.sum())
        model_only = (m & ~fig).sum() / area  # the model keeps background
        key_only = (fig & ~m).sum() / area  # the model drops figure (or the shadow / glow the key sees)
        n_isl, isl = islands(m)
        rows.append((model_only + key_only, os.path.basename(p)[:-4], model_only, key_only, n_isl, isl))
    rows.sort(reverse=True)
    for r in rows:
        print(f"{r[0]:.3f}  {r[1]:44s} model+bg {r[2]:.3f}  key-only {r[3]:.3f}  islands {r[4]} ({r[5]:.3f})")


{"queue": queue, "check": check}[sys.argv[1]]()
