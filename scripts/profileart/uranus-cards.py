# Painted cut-out cards and strips for My Uranus from the wave B sheets -> public/uranus-balloon/: cards.webp (one atlas: clouds, bush, pots, islet, plinth), ring bands, rope, wood, sky.
import numpy as np, json
from PIL import Image
from scipy import ndimage as nd
D = 'design/concepts/moon/profile-art/uranus-uranus%s.webp'; O = 'apps/web/public/uranus-balloon/'
def cut(im):  # background connected to the edge -> alpha, edge colour bled outwards so mips stay clean
    a = np.asarray(im.convert('RGB')).astype(np.int16); bg = np.median(a[:20, :20].reshape(-1, 3), 0); hue = nd.gaussian_filter((a[..., 2] - a[..., 0]).astype(float), 1.2) - (bg[2] - bg[0]); near = (np.abs(a - bg).max(2) < 16) & (hue < 7); lab, n = nd.label(near)
    e = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}; fg = nd.binary_opening(~np.isin(lab, list(e))); fg = nd.binary_erosion(fg)
    return bleed(a, fg)
def bleed(a, fg):
    i = nd.distance_transform_edt(~fg, return_distances=False, return_indices=True); rgb = a[i[0], i[1]]; al = np.clip(nd.gaussian_filter(fg.astype(float), .8) * 255, 0, 255)
    return Image.fromarray(np.dstack([rgb, al]).astype(np.uint8), 'RGBA')
def cells(im):  # the four objects by connected mass in each quadrant
    al = np.asarray(im)[..., 3] > 40; lab, n = nd.label(nd.binary_dilation(al, iterations=6)); H, W = al.shape; out = []
    sz = nd.sum(al, lab, range(1, n + 1)); big = [k + 1 for k in np.argsort(-sz)[:4]]; sl = nd.find_objects(lab)
    for k in sorted(big, key=lambda k: (sl[k - 1][0].start + sl[k - 1][0].stop > H, sl[k - 1][1].start)):
        y, x = sl[k - 1]; c = np.asarray(im)[y, x].copy(); c[..., 3] = np.where(lab[y, x] == k, c[..., 3], 0); out.append(Image.fromarray(c))
    return out
clouds = Image.open(D % 'C1').convert('RGBA'); ca = np.asarray(clouds).astype(np.int16); clouds = bleed(ca[..., :3], nd.binary_erosion(ca[..., 3] > 200))
cl = cells(clouds); pr = cells(cut(Image.open(D % 'P1')))
# the islet's own cloud is almost the paper colour and cuts badly: its rocks stand behind the painted wide cloud instead
ro = pr[0].crop((round(pr[0].width * .24), 0, round(pr[0].width * .74), round(pr[0].height * .58))); w2 = round(ro.width * 1.75); c0 = cl[0].resize((w2, round(w2 / cl[0].width * cl[0].height)), Image.LANCZOS); isl = Image.new('RGBA', (w2, round(ro.height * .62) + c0.height), (238, 232, 246, 0))
isl.alpha_composite(ro, ((w2 - ro.width) // 2, 0)); isl.alpha_composite(c0, (0, round(ro.height * .62))); pr[0] = isl
names = ['cloudWide', 'cloudTall', 'cloudPuff', 'cloudFlat', 'islet', 'plinth', 'pots', 'bush']; W, H, G = 1024, 1024, 4; cw = W // 2; ch = H // 4
at = Image.new('RGBA', (W, H), (238, 232, 246, 0)); rect = {}
for i, (n, c) in enumerate(zip(names, cl + pr)):
    s = min((cw - 2 * G) / c.width, (ch - 2 * G) / c.height); c2 = c.resize((round(c.width * s), round(c.height * s)), Image.LANCZOS); x, y = (i % 2) * cw + G, (i // 2) * ch + G
    at.paste(c2, (x, y)); rect[n] = [round(x / W, 4), round(y / H, 4), round(c2.width / W, 4), round(c2.height / H, 4), round(c.width / c.height, 3)]
at.save(O + 'cards.webp', quality=90, alpha_quality=92, exact=True); print(json.dumps(rect))
r = np.asarray(Image.open(D % 'R1').convert('RGB'))  # six bands
h = r.shape[0]; ed = [0, 172, 344, 515, 685, 855, 1024] if h == 1024 else [round(k * h / 6) for k in range(7)]
bands = np.concatenate([np.asarray(Image.fromarray(r[a + 3:b - 3]).resize((1024, 128), Image.LANCZOS)) for a, b in zip(ed, ed[1:])], 0)
Image.fromarray(bands).resize((1024, 768)).save(O + 'bands.webp', quality=88)
# sky: cross-fade the sideways seam, 2048 wide
s = np.asarray(Image.open(D % 'K1').convert('RGB')).astype(float); f = 120; w = s.shape[1]; k = np.linspace(0, 1, f)[None, :, None]; s2 = s[:, :w - f].copy(); s2[:, :f] = s[:, w - f:] * (1 - k) + s[:, :f] * k
Image.fromarray(s2.astype(np.uint8)).resize((2048, 1024), Image.LANCZOS).save(O + 'sky.webp', quality=86)
