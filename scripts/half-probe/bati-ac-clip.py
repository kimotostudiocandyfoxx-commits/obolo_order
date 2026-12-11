"""client 2026-12-11 (Bati AC lab): a numeric style score to support the blind sheet.

Each lab picture (its cut-out on mid grey) is embedded with OpenCLIP ViT-B-32 and compared with
  AC  = the AC character sheets (design/style-ac/charref/*/front, the painterly world) and
  OLD = the classic looks (apps/api/assets/bati2-style-*.jpg, design/style-ac/charref/old/*).
ac_score = cos(img, mean AC) - cos(img, mean OLD)  (higher = closer to the AC touch than to the old one)
variety  = 1 - mean pairwise cosine inside one method and kind (higher = the 8 differ more)
Writes clip.json beside results.json.
"""
import glob, json, os, sys, itertools
import numpy as np
import torch, open_clip
from PIL import Image

mode = sys.argv[1] if len(sys.argv) > 1 else 'lab'
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
out = os.path.join(root, 'design/style-ac', {'audit': 'bati2-audit', 'lab2': 'bati2-lab2'}.get(mode, 'bati2-lab'))

model, _, pre = open_clip.create_model_and_transforms('ViT-B-32', pretrained='laion2b_s34b_b79k')
model.eval()


def load(p):
    im = Image.open(p)
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        bg = Image.new('RGBA', im.size, (128, 128, 128, 255))
        bg.alpha_composite(im)
        im = bg
    return im.convert('RGB')


@torch.no_grad()
def emb(paths):
    xs = torch.stack([pre(load(p)) for p in paths])
    e = model.encode_image(xs)
    e = e / e.norm(dim=-1, keepdim=True)
    return e.numpy()


ac_refs = sorted(glob.glob(os.path.join(root, 'design/style-ac/charref/*/front.alpha.png')))
old_refs = sorted(glob.glob(os.path.join(root, 'apps/api/assets/bati2-style-*.jpg')) + glob.glob(os.path.join(root, 'design/style-ac/charref/old/*.jpg')))
A = emb(ac_refs).mean(0)
A /= np.linalg.norm(A)
O = emb(old_refs).mean(0)
O /= np.linalg.norm(O)

res = json.load(open(os.path.join(out, 'results.json')))
rows = [r for r in res['results'] if not r.get('summary') and not r.get('error')]
scores = {}
groups = {}
for r in rows:
    base = os.path.join(out, f"{r['method']}-{r['set']}")
    p = base + '.png' if os.path.exists(base + '.png') else base + '.jpg'
    if not os.path.exists(p):
        continue
    e = emb([p])[0]
    scores[f"{r['method']}-{r['set']}"] = {'ac': float(e @ A), 'old': float(e @ O), 'ac_score': float(e @ A - e @ O)}
    groups.setdefault(f"{r['kind']}:{r['method']}", []).append(e)
    # lab2: the four forms of one birth (do the four differ enough?)
    if r.get('birth') and r['kind'] == 'b2':
        groups.setdefault(f"birth:{r['method']}:{r['birth']}", []).append(e)
variety = {}
for g, es in groups.items():
    if len(es) < 2:
        continue
    cs = [float(a @ b) for a, b in itertools.combinations(es, 2)]
    variety[g] = 1 - float(np.mean(cs))
json.dump({'refs': {'ac': [os.path.relpath(p, root) for p in ac_refs], 'old': [os.path.relpath(p, root) for p in old_refs]}, 'scores': scores, 'variety': variety}, open(os.path.join(out, 'clip.json'), 'w'), indent=2)
print(json.dumps(variety, indent=2))
