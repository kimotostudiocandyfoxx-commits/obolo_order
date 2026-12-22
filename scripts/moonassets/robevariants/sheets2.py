"""Sheets for R5 + S1..S4 (and R1 + S as the fallback comparison)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sv import *
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../design/spec/moon-core/member-color/robe-variants/')
NAVY = (32, 41, 96); CREAM = (255, 241, 207); LAV = (214, 204, 232); ids = list(HEX)
def paste(sh, t, x, y, bg=None):
    if bg is not None: sh.paste(Image.new('RGB', (t.width, t.height), bg), (x, y))
    sh.paste(t, (x, y), t)
if __name__ == '__main__':
    best = sys.argv[1:3] if len(sys.argv) > 2 else ['S1', 'S3']
    SV = ['S1', 'S2', 'S3', 'S4']
    # d: sakura x 3 characters: original | R2+S1..S4 (row) / R3+S1..S4 (row), plus R2 / R3 alone
    sh = Image.new('RGB', (300 * 11, 450 * 6), LAV); d = ImageDraw.Draw(sh)
    for ci, f in enumerate(['e01', 'e05', 'e04']):
        for ri, rv in enumerate(['R2', 'R3']):
            r = ci * 2 + ri
            for c, (rr, sv_) in enumerate([('orig', None), (rv, None)] + [(rv, s) for s in SV]):
                paste(sh, render2(f, 'sakura', rr, sv_, (300, 450)), c * 300, r * 450); d.text((c * 300 + 6, r * 450 + 6), f'{f} {rr}{"+" + sv_ if sv_ else ""}', fill=(40, 30, 60))
    sh = sh.crop((0, 0, 300 * 6, 450 * 6)); sh.save(OUT + 'd-sakura-R2-R3-with-S1-S4.png', optimize=True)
    for rv in ['R2', 'R3']:
        for sv_ in best:
            fw, fh = 170, 255; sh = Image.new('RGB', (fw * 9, fh * 4), LAV); d = ImageDraw.Draw(sh)
            for r, (f, bg) in enumerate([('e01', CREAM), ('e10', CREAM), ('e01', NAVY), ('e10', NAVY)]):
                for c, cid in enumerate(['orig'] + ids):
                    paste(sh, render2(f, cid, 'orig' if cid == 'orig' else rv, None if cid == 'orig' else sv_, (fw, fh)), c * fw, r * fh, bg)
                    if r == 0: d.text((c * fw + 4, 4), 'original' if cid == 'orig' else cid, fill=(40, 30, 60))
            sh.save(OUT + f'e-{rv}-{sv_}-8colours.png', optimize=True)
    trio = [('e01', 'sakura'), ('e04', 'mint'), ('e10', 'ruri')]; trio2 = [('e05', 'tamago'), ('e03', 'coral'), ('e12', 'fuji')]
    sh = Image.new('RGB', (1000, 420 * 4), NAVY); d = ImageDraw.Draw(sh)
    for r, (tr_, rv) in enumerate([(trio, 'R2'), (trio, 'R3'), (trio2, 'R2'), (trio2, 'R3')]):
        top = Image.new('RGB', (1000, 420), NAVY)
        for y in range(420): ImageDraw.Draw(top).line((0, y, 1000, y), fill=tuple(int(NAVY[i] + (LAV[i] - NAVY[i]) * max(0, (y - 190) / 230)) for i in range(3)))
        sh.paste(top, (0, r * 420))
        for k, (f, cid) in enumerate(tr_): t = render2(f, cid, rv, best[0], (250, 375)); sh.paste(t, (120 + k * 270, r * 420 + 40), t)
        d.text((8, r * 420 + 6), f'{rv}+{best[0]}  ' + ' / '.join(c for _, c in tr_), fill=(255, 255, 255))
    sh.save(OUT + 'f-friends-R2-R3-with-S.png', optimize=True)
    # phone size strip: 4 figures at 96 px high on navy and on cream
    sh = Image.new('RGB', (110 * 12, 150 * 2), NAVY); 
    for row, bg in enumerate([NAVY, CREAM]):
        sh.paste(Image.new('RGB', (sh.width, 150), bg), (0, row * 150))
        for k, (rv, s_, cid) in enumerate([('R2', 'S1', 'sakura'), ('R3', 'S1', 'sakura'), ('R2', 'S3', 'sakura'), ('R3', 'S3', 'sakura'), ('R2', 'S1', 'tamago'), ('R3', 'S1', 'tamago'), ('R2', 'S1', 'wakaba'), ('R3', 'S1', 'wakaba'), ('R2', 'S1', 'ruri'), ('R3', 'S1', 'ruri'), ('R2', 'S1', 'mint'), ('R3', 'S1', 'mint')]):
            t = render2('e01', cid, rv, s_, (96, 144)); sh.paste(t, (k * 110 + 7, row * 150 + 3), t)
    sh.save(OUT + 'g-phone-size-R2-vs-R3.png', optimize=True)
    # ---- F (full-colour coat) sheets
    FV = ['F1', 'F2', 'F3']
    sh = Image.new('RGB', (300 * 6, 450 * 5), LAV); d = ImageDraw.Draw(sh)
    for r, rv in enumerate(['R2', 'R3', 'F1', 'F2', 'F3']):
        for c, (rr, sv_) in enumerate([('orig', None), (rv, None)] + [(rv, s) for s in SV]):
            paste(sh, render2('e01', 'sakura', rr, sv_, (300, 450)), c * 300, r * 450); d.text((c * 300 + 6, r * 450 + 6), f'e01 {rr}{"+" + sv_ if sv_ else ""}', fill=(40, 30, 60))
    sh.save(OUT + 'd2-sakura-R2-R3-F1-F3-with-S1-S4.png', optimize=True)
    for fv in FV:
        fw, fh = 170, 255; sh = Image.new('RGB', (fw * 9, fh * 4), LAV); d = ImageDraw.Draw(sh)
        for r, (f, bg) in enumerate([('e01', CREAM), ('e10', CREAM), ('e01', NAVY), ('e10', NAVY)]):
            for c, cid in enumerate(['orig'] + ids):
                paste(sh, render2(f, cid, 'orig' if cid == 'orig' else fv, None, (fw, fh)), c * fw, r * fh, bg)
                if r == 0: d.text((c * fw + 4, 4), 'original' if cid == 'orig' else cid, fill=(40, 30, 60))
        sh.save(OUT + f'h-{fv}-8colours.png', optimize=True)
    sh = Image.new('RGB', (300 * 6, 450 * 6), LAV); d = ImageDraw.Draw(sh)
    for r, (f, cid) in enumerate([(f_, c_) for c_ in ['sakura', 'mint', 'ruri'] for f_ in ['e01', 'e10']]):
        for c, rr in enumerate(['orig', 'R2', 'R3', 'F1', 'F2', 'F3']):
            paste(sh, render2(f, cid, rr, None, (300, 450)), c * 300, r * 450); d.text((c * 300 + 6, r * 450 + 6), f'{f} {cid} {rr}', fill=(40, 30, 60))
    sh.save(OUT + 'i-F1-F3-vs-R2-R3-sakura-mint-ruri.png', optimize=True)
    mixes = [([('e01', 'sakura', 'F2'), ('e04', 'mint', 'R2'), ('e10', 'ruri', 'F2')], 'mix A'), ([('e05', 'tamago', 'F2'), ('e03', 'coral', 'R3'), ('e12', 'fuji', 'F2')], 'mix B'),
             ([('e01', 'sakura', 'F1'), ('e04', 'mint', 'R3'), ('e10', 'ruri', 'F3')], 'mix C')]
    sh = Image.new('RGB', (1000, 420 * 3), NAVY); d = ImageDraw.Draw(sh)
    for r, (tr_, nm) in enumerate(mixes):
        top = Image.new('RGB', (1000, 420), NAVY)
        for y in range(420): ImageDraw.Draw(top).line((0, y, 1000, y), fill=tuple(int(NAVY[i] + (LAV[i] - NAVY[i]) * max(0, (y - 190) / 230)) for i in range(3)))
        sh.paste(top, (0, r * 420))
        for k, (f, cid, rv) in enumerate(tr_): t = render2(f, cid, rv, 'S1', (250, 375)); sh.paste(t, (120 + k * 270, r * 420 + 40), t)
        d.text((8, r * 420 + 6), nm + ': ' + ' / '.join(f'{c}:{v}' for _, c, v in tr_) + ' (+S1)', fill=(255, 255, 255))
    sh.save(OUT + 'j-friends-mixed-styles.png', optimize=True)
