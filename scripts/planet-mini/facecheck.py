"""facecheck.py sheet.jpg cw ch cols n --labels a,b,... : Bati face check on solo renders (plain white, member hidden).
Counts the dark compact marks (eye dots) per form: a calm Bati face has exactly ONE eye pair and no
marks just above the eyes (brows); a second pair = a doubled face. Prints one line per form and exits 1 if any form is off."""
import sys, numpy as np
sys.path.insert(0, '/tmp/claude-0/pylib')
from PIL import Image
from scipy import ndimage
f, cw, ch, cols, n = sys.argv[1], *map(int, sys.argv[2:6])
labels = sys.argv[sys.argv.index('--labels') + 1].split(',') if '--labels' in sys.argv else [str(i) for i in range(n)]
im = np.asarray(Image.open(f).convert('RGB')).astype(float); bad = 0
for k in range(n):
    c = im[(k // cols) * ch:(k // cols + 1) * ch, (k % cols) * cw:(k % cols + 1) * cw]
    c = c[int(ch * 0.06):]  # skip the label
    lum = c.mean(2); sat = c.max(2) - c.min(2)
    for TH in (95, 125):  # light-brown painted eyes (the trike) need the second threshold
        dark = (lum < TH) & (sat < 90)  # near-black/brown ink, not pastel paint
        lab, m = ndimage.label(dark); marks = []
        for i, sl in enumerate(ndimage.find_objects(lab), 1):
            comp = lab[sl] == i; a = comp.sum(); h, w = comp.shape
            if a < 5 * (cw / 300) ** 2 or a > 900 * (cw / 300) ** 2: continue
            if max(h, w) / max(1, min(h, w)) > 1.9 or a / (h * w) < 0.45: continue  # outlines, mouths, ropes: not compact
            marks.append(((sl[1].start + sl[1].stop) // 2, (sl[0].start + sl[0].stop) // 2))
        # the eye pair: two marks at the same height; brows = marks just above an eye; a second pair = a doubled face
        pairs = [(p, q) for i, p in enumerate(marks) for q in marks[i + 1:] if abs(p[1] - q[1]) <= 6 and 15 < abs(p[0] - q[0]) < 0.6 * cw]
        brows = []
        if pairs:
            (p, q) = pairs[0]; sp = abs(p[0] - q[0])
            brows = [m for m in marks if m not in (p, q) and any(-sp < m[1] - e[1] < -3 and abs(m[0] - e[0]) < sp * 0.45 for e in (p, q))]

        if pairs: break
    ok = len(pairs) == 1 and not brows
    bad += not ok
    print(f"{labels[k]:10s} eye pairs {len(pairs)} brow-like {len(brows)} {'OK' if ok else 'CHECK'}")
sys.exit(1 if bad else 0)
