"""Persona head swap, round 6 (client 2026-12-13): face touch matched in code, head angle matched to the body, hair errors.
Round 1 (bodies + canonical heads):
 - hairless bodies: the body repainted (GPT mask edit, head + shoulders only) so no hair shows at all — the hood holds
   it, the shoulders are clear; the swap later paints the member's own hair inside the hood opening
 - a front-facing version of the men's body (to compare 3/4 vs front)
 - canonical painted heads AT the body angle (3/4 to the viewer's right) for all 8 test people, and front for p6/p8
Round 2 (swaps): python3 build.py swap
Run from the repo root."""
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, 'design/style-ac/persona-system/concepts4/tools')
sys.path.insert(0, 'design/style-ac/persona-system/concepts5/tools')
from heads import H  # noqa: E402
from build import DESC, WHO  # noqa: E402

C4 = 'design/style-ac/persona-system/concepts4'
C5 = 'design/style-ac/persona-system/concepts5'
C = 'design/style-ac/persona-system/concepts6'
PEOPLE = 'design/style-ac/personas/people'
GPT = 'openai:gpt-image@2.5-sunburst'
STYLE = ('the painterly animated feature-film touch of the reference: visible brush strokes, simplified bold shapes, '
         'minimal line art, warm golden light against cool blue-violet shadows')
BODIES = {'c09-f': 'r', 'c03-f': 'f', 'c04-m': 'r'}  # head angle: r = 3/4 turned to the viewer's right, f = front
WOMEN, MEN = ['p1', 'p3', 'p5', 'p7'], ['p2', 'p4', 'p6', 'p8']
ANGLE = {'r': 'turned about 30 degrees toward the viewer\'s RIGHT (a three-quarter view: the face\'s left cheek is the far side), eyes looking at the viewer',
         'f': 'facing the viewer straight on'}


def head_mask(b, size=(1024, 1536)):
    cx, cy, rx, ry, nw, nb = H[b]
    m = Image.new('L', size, 0)
    d = ImageDraw.Draw(m)
    d.ellipse((cx - rx * 1.7, cy - ry * 1.5, cx + rx * 1.7, cy + ry * 1.35), fill=255)
    # the shoulders and chest where long hair falls
    d.rectangle((cx - rx * 2.6, cy + ry * 0.6, cx + rx * 2.6, nb + 150), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(6)).point(lambda v: 255 if v > 127 else 0)
    p = f'{C}/masks/{b}-edit.png'
    m.save(p)
    return p


def body_items():
    out = []
    hairless = ('Edit only the white masked area of this character painting. The character must show NO HAIR AT ALL: '
                'all hair is short and completely hidden inside the hood — not one strand on the forehead, cheeks, '
                'shoulders, chest or back, nothing falling out of the hood. Inside the hood opening only the face and a '
                'soft shadow show. Keep the hood exactly (shape, rim, lining, colour) and the outfit, collar and light '
                'exactly as they are. The face is a calm, neutral young adult face. Keep the same head size, angle and '
                f'position. Paint in {STYLE}, seamless with the rest of the picture.')
    for b in BODIES:
        out.append({'id': f'body/{b}-hairless', 'model': GPT, 'quality': 'high', 'w': 1024, 'h': 1536, 'size': [1024, 1536],
                    'always': False, 'refs': [f'{C4}/bodies/{b}.jpg'], 'mask': head_mask(b), 'prompt': hairless})
    out.append({'id': 'body/c04-m-front', 'model': GPT, 'quality': 'high', 'w': 1024, 'h': 1536, 'size': [1024, 1536],
                'always': False, 'refs': [f'{C4}/bodies/c04-m.jpg'],
                'prompt': ('Repaint this exact character and outfit (same hood, same garments, same colours, same accessories, '
                           'same painting touch and light), full body, standing and FACING THE VIEWER STRAIGHT ON: head, '
                           'shoulders and torso square to the camera, one hand forward with the palm up and open (empty), '
                           'the other relaxed. The hood is up; NO HAIR shows at all (short hair hidden inside the hood, '
                           'nothing on the shoulders). A calm neutral young man\'s face. Same plain background. '
                           f'Paint in {STYLE}.')})
    return out


def canon_items():
    out = []
    for p in WOMEN + MEN:
        for ang in (['r'] + (['f'] if p in ('p6', 'p8') else [])):
            style_ref = f'{C4}/bodies/{"c09-f" if p in WOMEN else "c04-m"}.jpg'
            refs = [style_ref, f'{PEOPLE}/{WHO[p]}.jpg', f'{C4}/refs/{p}-face.jpg']
            pr = (f'Paint a head-and-shoulders portrait of the real person in the SECOND and THIRD pictures (a photo and a '
                  f'close-up of the same face), {ANGLE[ang]}, calm, plain softly lit dark background, in {STYLE}. The FIRST '
                  f'picture is only the STYLE reference — do NOT copy its face, hood or clothes. The person is {DESC[p]}. '
                  'Likeness is the most important thing: their exact face shape, eye shape, nose, mouth, jaw, age, skin tone '
                  'and hairstyle must be clearly recognisable as them, seen from this angle; do not make them younger, slimmer '
                  'or prettier, no generic anime face. One person only.')
            out.append({'id': f'canon/{p}-{ang}', 'model': GPT, 'quality': 'high', 'w': 1024, 'h': 1024, 'size': [1024, 1024],
                        'always': False, 'refs': refs, 'prompt': pr})
    return out


def write(name, items, max_yen):
    q = {'note': '依頼主 2026-12-13：ペルソナの顔（タッチ・角度・髪の毛）の打開（架空の人だけ、本番は変えない）',
         'dir': '../../../' + C + '/out', 'always': '', 'maxYen': max_yen, 'expectYen': 14, 'redo': [],
         'ledger': 'design/style-ac/costs.md', 'items': items}
    json.dump(q, open(f'design/style-ac-p6{name}-queue.json', 'w'), ensure_ascii=False, indent=1)
    print(name, len(items), 'items')



# ---------------- round 2: swaps on the hairless bodies ----------------
# head ellipses (cx, cy, rx, ry, neck half-width, neck bottom): the hairless edits keep the original geometry; the front
# body is measured by hand after it is painted (H6 below is filled in then)
H6 = {'c09-f-hairless': H['c09-f'], 'c03-f-hairless': H['c03-f'], 'c04-m-hairless': H['c04-m'],
      'c04-m-front': (502, 150, 64, 74, 30, 240)}
PLAN6 = {p: [('c09-f-hairless', 'r'), ('c03-f-hairless', 'f')] for p in WOMEN}
PLAN6.update({p: [('c04-m-hairless', 'r'), ('c04-m-front', 'f')] for p in MEN})


def body_path(b):
    return f'{C}/out/body/{b}.jpg'


def crop6(b):
    cx, cy, rx, ry, _, _ = H6[b]
    side = int(rx * 2 * 2.1)
    x0, y0 = cx - side // 2, cy - int(side * 0.42)
    im = Image.open(body_path(b)).convert('RGB')
    im.crop((x0, y0, x0 + side, y0 + side)).resize((1024, 1024), Image.LANCZOS).save(f'{C}/crops/{b}.png')
    json.dump({'box': [x0, y0, x0 + side, y0 + side], 'size': list(im.size)}, open(f'{C}/crops/{b}.json', 'w'))
    # the paste mask: head ellipse + neck (as concepts4), a little wider so the member's own hair volume fits
    cx, cy, rx, ry, nw, nb = H6[b]
    m = Image.new('L', im.size, 0)
    d = ImageDraw.Draw(m)
    d.ellipse([cx - rx * 1.12, cy - ry * 1.08, cx + rx * 1.12, cy + ry * 1.02], fill=255)
    d.rectangle([cx - nw, cy + ry * 0.6, cx + nw, nb], fill=255)
    m.filter(ImageFilter.GaussianBlur(4)).point(lambda v: 255 if v > 127 else 0).save(f'{C}/crops/{b}.mask.png')


def canon_of(p, ang):
    if ang == 'r' or p in ('p6', 'p8'):
        return f'{C}/out/canon/{p}-{ang}.jpg'
    return f'{C5}/out/canon/{p}-gpt.jpg'


def swap_prompt6(p, ang):
    return ('Edit the FIRST picture, a close crop of a finished hooded character painting (head and shoulders). Paint the '
            'face and hair of the real person below into it; the old face must disappear completely. The SECOND and THIRD '
            'pictures are the same real person (a photo and a face close-up), and the FOURTH picture is that same person '
            f'already painted in this style, {ANGLE[ang]} — match the FOURTH picture\'s face and its angle. '
            f'The person is {DESC[p]}. Their exact face shape, eye shape, nose, mouth, jaw, age and skin tone must be clearly '
            'recognisable; do not make them younger or prettier, no generic anime face. HAIR: only their own hair, and only '
            'inside the hood opening (fringe and side hair framing the face); nothing crosses the hood rim, nothing falls on '
            'the shoulders or chest, no stray strands of another colour. Keep the HOOD exactly (shape, rim, lining, shadow) '
            'and everything outside the face, hair and neck unchanged. Keep the head angle, tilt, size and position, the '
            f'same light direction, and paint in {STYLE} — simplified painted planes on the face, not a realistic '
            'photographic face — so head and body are one painting with no seam.')


def swap6_items(tries=1):
    out = []
    for p, plan in PLAN6.items():
        for b, ang in plan:
            refs = [f'{C}/crops/{b}.png', f'{PEOPLE}/{WHO[p]}.jpg', f'{C4}/refs/{p}-face.jpg', canon_of(p, ang)]
            for t in range(tries):
                out.append({'id': f'swap/{b}-{p}' + (f'-{t + 1}' if t else ''), 'model': 'bytedance:seedream@5.0-pro',
                            'w': 1024, 'h': 1024, 'size': [1024, 1024], 'always': False, 'refs': refs,
                            'prompt': swap_prompt6(p, ang)})
    return out



# ---------------- round 3: re-rolls, and the two other hair methods for comparison ----------------
def r3_items():
    out = []
    # the auto re-roll rule (likeness < 0.48 on the head crop): p4 on the 3/4 men's body, 2 more tries
    b, ang, p = 'c04-m-hairless', 'r', 'p4'
    refs = [f'{C}/crops/{b}.png', f'{PEOPLE}/{WHO[p]}.jpg', f'{C4}/refs/{p}-face.jpg', canon_of(p, ang)]
    for t in (2, 3):
        out.append({'id': f'swap/{b}-{p}-{t}', 'model': 'bytedance:seedream@5.0-pro', 'w': 1024, 'h': 1024, 'size': [1024, 1024],
                    'always': False, 'refs': refs, 'prompt': swap_prompt6(p, ang)})
    # (b) layered: the hood of the hairless women's body painted alone on transparent (laid over the finished swap,
    # so no hair can ever cross the rim)
    out.append({'id': 'hood/c03-f-hood', 'model': GPT, 'quality': 'high', 'w': 1024, 'h': 1536, 'size': [1024, 1536],
                'always': False, 'background': 'transparent', 'refs': [f'{C}/out/body/c03-f-hairless.jpg'],
                'prompt': ('From this character painting, keep ONLY the hood: its outer shell, the lining and the rim around '
                           'the face opening, exactly as painted (same shape, position, size, colours and brush strokes). '
                           'Everything else is fully transparent: the face, the face opening, the hair, the body, the '
                           'clothes below the hood and the background. Do not add anything.')})
    # (c) clean-up: the old way's leftover long hair on the shoulders painted out (a concepts5 result with dark strands)
    m = head_mask('c07-f')
    mk = Image.open(m).convert('L')
    cx, cy, rx, ry, nw, nb = H['c07-f']
    d = ImageDraw.Draw(mk)
    d.ellipse([cx - rx * 1.05, cy - ry * 1.05, cx + rx * 1.05, cy + ry * 1.0], fill=0)  # the head stays
    mk.save(f'{C}/masks/c07-f-shoulders.png')
    out.append({'id': 'clean/c07-f-p7', 'model': GPT, 'quality': 'medium', 'w': 1024, 'h': 1536, 'size': [1024, 1536],
                'always': False, 'refs': [f'{C5}/final/c07-f-p7-canonpro.jpg'], 'mask': f'{C}/masks/c07-f-shoulders.png',
                'prompt': ('Edit only the white masked area: remove every strand of hair on the shoulders, chest and around '
                           'the neck (they do not belong to this person, whose short white hair stays under the hood). '
                           'Repaint the hood, collar and clothes there exactly as they would be without the hair, same '
                           f'colours and light, in {STYLE}, seamless.')})
    return out


if __name__ == '__main__':
    if sys.argv[1] == 'r1':
        write('r1', body_items() + canon_items(), 230)
    elif sys.argv[1] == 'swap':
        __import__('os').makedirs(f'{C}/crops', exist_ok=True)
        for b in H6:
            crop6(b)
        write('r2', swap6_items(), 170)
    elif sys.argv[1] == 'r3':
        write('r3', r3_items(), 60)


