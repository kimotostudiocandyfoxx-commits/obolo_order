"""Persona v7 (client 2026-12-13: bullet-proof for anyone). Run from the repo root.
r1: 10 new synthetic portrait photos (edge cases) + 2 hoodless 'bald' template bodies
r2: canonical painted heads (front + 3/4 right) for the new people
r3: swaps (all people x hood 3/4 + hood front + hoodless 3/4)"""
import json, sys
sys.path.insert(0, 'design/style-ac/persona-system/concepts7/tools')
from people import P, C7  # noqa: E402

C6 = 'design/style-ac/persona-system/concepts6'
C5 = 'design/style-ac/persona-system/concepts5'
GPT = 'openai:gpt-image@2.5-sunburst'
SD_PRO = 'bytedance:seedream@5.0-pro'
SD_FLASH = 'bytedance:seedream@5.0-flash'
STYLE = ('the painterly animated feature-film touch of the reference: visible brush strokes, simplified bold shapes, '
         'minimal line art, warm golden light against cool blue-violet shadows')
ANGLE = {'r': "turned about 30 degrees toward the viewer's RIGHT (a three-quarter view: the face's left cheek is the far side), eyes looking at the viewer",
         'f': 'facing the viewer straight on'}
NEW = [k for k in P if k.startswith('q')]


def r1_items():
    out = []
    for k in NEW:
        out.append({'id': f'photo/{k}', 'model': SD_FLASH, 'w': 1024, 'h': 1024, 'size': [1024, 1024], 'always': False,
                    'refs': ['design/style-ac/personas/people/p3-woman-20s.jpg'],
                    'prompt': ('A realistic, natural ID-style studio photograph of a FICTIONAL person (not any real or famous '
                               f'individual): {P[k]["desc"]}. Head and upper chest, facing the camera, relaxed neutral expression, '
                               'plain light grey background, soft even light, a plain black T-shirt. Match only the framing, '
                               'background and lighting of the reference photo; the person is completely different. '
                               'Natural skin texture, no retouching, no filters.')})
    body = ('Paint a NEW full-body character in exactly the same painting touch, background, light, framing, scale and '
            'three-quarter pose (turned toward the viewer\'s right) as the reference picture, standing, one hand forward with '
            'the palm up and open (empty), the other relaxed. {who}. Outfit: {outfit}. NO HOOD, no hat, no scarf, no high '
            'collar: the neck, both shoulders and the upper back are clear and visible. The head is COMPLETELY BALD — a smooth '
            'bare scalp with no hair at all and no head covering (this is a template; hair is added later). Calm neutral face. '
            f'Paint in {STYLE}.')
    out.append({'id': 'body/h1-f', 'model': GPT, 'quality': 'high', 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'always': False,
                'refs': [f'{C6}/out/body/c09-f-hairless.jpg'],
                'prompt': body.format(who='A young woman, slim average build',
                                      outfit='a secret-society night-blue fitted tunic-coat with gold rune trim, a wide open '
                                             'boat neckline that leaves the collarbones and shoulders bare, long sleeves, '
                                             'a sash belt, dark trousers and boots')})
    out.append({'id': 'body/h1-m', 'model': GPT, 'quality': 'high', 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'always': False,
                'refs': [f'{C6}/out/body/c04-m-hairless.jpg'],
                'prompt': body.format(who='A young man, average build',
                                      outfit='a secret-society charcoal long coat with violet rune embroidery, open at the '
                                             'neck with a low V, no collar, the neck and the tops of the shoulders clear, '
                                             'a belt, dark trousers and boots')})
    return out


def canon_items():
    out = []
    for k in NEW:
        g = P[k]['g']
        style_ref = f'{C6}/out/body/{"c09-f-hairless" if g == "f" else "c04-m-hairless"}.jpg'
        for ang in ('r', 'f'):
            cover = {'hijab': 'Keep her hijab exactly (same colour, covering all hair and the neck).',
                     'turban': 'Keep his turban exactly (same colour and shape).',
                     'cap': 'Keep his flat cap exactly.'}.get(P[k]['cover'], '')
            pr = (f'Paint a portrait of the person in the SECOND picture (a photo), {ANGLE[ang]}, from the top of the head down '
                  'to the chest so their FULL hair length and volume (and any beard) shows, calm, plain softly lit dark '
                  f'background, in {STYLE}. The FIRST picture is only the STYLE reference — do NOT copy its face, hood or '
                  f'clothes. The person is {P[k]["desc"]}. {cover} Likeness is the most important thing: their exact face '
                  'shape, eye shape, nose, mouth, jaw, age, skin tone (exactly as dark or as fair as in the photo, with any '
                  'freckles, patches or marks kept) and hairstyle must be clearly recognisable; do not make them younger, '
                  'slimmer, lighter-skinned or prettier, no generic anime face. One person only.')
            out.append({'id': f'canon/{k}-{ang}', 'model': GPT, 'quality': 'high', 'w': 1024, 'h': 1024, 'size': [1024, 1024],
                        'always': False, 'refs': [style_ref, P[k]['photo']], 'prompt': pr})
    return out


def write(name, items, max_yen, expect):
    q = {'note': '依頼主 2026-12-13：ペルソナを世界中のだれにでも（髪・肌・かぶりもの）。架空の人だけ、本番は変えない',
         'dir': '../../../' + C7 + '/out', 'always': '', 'maxYen': max_yen, 'expectYen': expect, 'redo': [],
         'ledger': 'design/style-ac/costs.md', 'items': items}
    json.dump(q, open(f'design/style-ac-p7{name}-queue.json', 'w'), ensure_ascii=False, indent=1)
    print(name, len(items), 'items')


if __name__ == '__main__':
    if sys.argv[1] == 'r1':
        write('r1', r1_items(), 70, 5)
    elif sys.argv[1] == 'r2':
        write('r2', canon_items(), 260, 12)
