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


if __name__ == '__main__':
    if sys.argv[1] == 'r1':
        write('r1', body_items() + canon_items(), 230)
