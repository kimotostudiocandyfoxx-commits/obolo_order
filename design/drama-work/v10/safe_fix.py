# -*- coding: utf-8 -*-
"""絵の部分修正を安全にやる道具（M-R607）。
手順: (1) 元の raw(1536x1024) を参照にして、直したい所だけ変えるよう編集生成 (2) 直す範囲(マスク)だけ元の raw に重ねる
      (3) 元の ac 画像と同じ切り出しで 1920x1080 にする (4) 範囲の外側が元と同じか数値で確認（drift）。
使い方:
  python3 safe_fix.py detect <name>                 # 元の ac が raw からどう切り出されたか調べる
  python3 safe_fix.py merge <name> <newraw> <x0,y0,x1,y1> [feather]   # raw 空間の矩形だけ重ねて <name>-fx を作る
"""
import sys, os, numpy as np
from PIL import Image, ImageFilter
A = '/home/user/obolo_order/design/mv-art/out/mikiemv/ac/'

def _crop(raw, squeeze, off):
    im = raw
    if squeeze: im = im.resize((round(im.width * 0.844), im.height), Image.LANCZOS)
    h = round(im.width * 9 / 16); y = round((im.height - h) * off)
    return im.crop((0, y, im.width, y + h)).resize((1920, 1080), Image.LANCZOS)

def detect(name):
    raw = Image.open(A + 'raw/' + name + '.jpg').convert('RGB'); ac = np.asarray(Image.open(A + name + '.jpg').convert('RGB').resize((480, 270)), float)
    best = None
    for sq in (0, 1):
        for off in [i / 20 for i in range(21)]:
            c = np.asarray(_crop(raw, sq, off).resize((480, 270)), float)
            e = float(np.abs(c - ac).mean())
            if best is None or e < best[0]: best = (e, sq, off)
    return best

def merge(name, newraw, box, feather=24, out=None):
    e, sq, off = detect(name)
    o = Image.open(A + 'raw/' + name + '.jpg').convert('RGB'); n = Image.open(newraw).convert('RGB')
    if n.size != o.size: n = n.resize(o.size, Image.LANCZOS)
    m = Image.new('L', o.size, 0); boxes = box if isinstance(box[0], (tuple, list)) else [box]
    for (x0, y0, x1, y1) in boxes: m.paste(255, (x0, y0, x1, y1)); m = m.filter(ImageFilter.GaussianBlur(feather))
    r = Image.composite(n, o, m)
    out = out or name + '-fx'
    r.save(A + 'raw/' + out + '.jpg', quality=95)
    fin = _crop(r, sq, off); fin.save(A + out + '.jpg', quality=92)
    # drift: 範囲の外側（フェザー分の余白を含む）が元と同じか
    oa = np.asarray(o, float); ra = np.asarray(r, float); mm = np.asarray(m, float) > 1
    drift = float(np.abs(oa - ra)[~mm].mean()) if (~mm).any() else 0.0
    return dict(detect_err=round(e, 2), squeeze=sq, offset=off, outside_drift=round(drift, 4), out=out)

if __name__ == '__main__':
    if sys.argv[1] == 'detect': print(detect(sys.argv[2]))
    elif sys.argv[1] == 'merge':
        box = [tuple(int(v) for v in b.split(',')) for b in sys.argv[4].split(';')]
        print(merge(sys.argv[2], sys.argv[3], box, int(sys.argv[5]) if len(sys.argv) > 5 else 24))
