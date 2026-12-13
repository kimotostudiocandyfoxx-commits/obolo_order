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


MASKS = {
 'kitsune': 'a white Japanese kitsune (fox) HALF-mask covering the forehead, eyes area and nose but leaving the mouth and chin free, with red and gold painted markings and two small fox ears, eye holes open',
 'masquerade': 'an elegant masquerade EYE mask in deep violet with fine gold filigree, covering only the area around the eyes and the top of the nose, eye holes open, a thin ribbon at the sides',
 'veil': 'a respectful, elegant mystic cloth VEIL covering the lower face from just under the eyes down over the nose, mouth and chin (like a niqab face veil), soft dark indigo fabric with a thin gold embroidered edge, gently draped',
 'society': 'a FULL ornate secret-society mask covering the whole face, smooth porcelain white with engraved gold rune lines and a crescent emblem on the forehead, narrow eye slits, calm and mysterious',
 'oni': 'a Japanese ONI-style HALF mask covering the upper face (forehead, eyes, nose) with two short horns, deep red lacquer with black and gold details, eye holes open, the mouth free',
}


def masks_items():
    out = []
    for k, d in MASKS.items():
        out.append({'id': f'mask/{k}', 'model': GPT, 'w': 1536, 'h': 1024, 'size': [1536, 1024], 'background': 'transparent',
                    'quality': 'default', 'refs': ['design/style-ac/levelup/ref/loc-city.jpg', 'design/style-ac/levelup/ref/loc-classroom.jpg'],
                    'prompt': ('Painterly animated feature film look, exactly like the style reference frames: a moving oil/gouache '
                               'painting with clearly visible brush strokes, simplified bold shapes, minimal line art, warm golden '
                               'key light with soft bounce. Clearly an illustration, never a photograph. A product-style sheet of '
                               f'ONE face mask ONLY (no face, no head, no person, no straps behind): {d}. Show the SAME mask three '
                               'times in a row, evenly spaced, the same size, at face height: LEFT = seen straight from the front; '
                               "MIDDLE = turned three-quarters to the viewer's LEFT; RIGHT = turned three-quarters to the viewer's "
                               'RIGHT. Fully transparent background, nothing else in the picture.')})
    return out


def write(name, items, max_yen, expect):
    q = {'note': '依頼主 2026-12-13：ペルソナを世界中のだれにでも（髪・肌・かぶりもの）。架空の人だけ、本番は変えない',
         'dir': '../../../' + C7 + '/out', 'always': '', 'maxYen': max_yen, 'expectYen': expect, 'redo': [],
         'ledger': 'design/style-ac/costs.md', 'items': items}
    json.dump(q, open(f'design/style-ac-p7{name}-queue.json', 'w'), ensure_ascii=False, indent=1)
    print(name, len(items), 'items')


COVER_HOOD = {
 'hijab': 'HEAD COVERING (keep it, the member chose to keep it): her hijab is worn UNDER the hood — the hijab fabric frames her face and covers her hair and neck completely; no hair shows.',
 'turban': 'HEAD COVERING (keep it, the member chose to keep it): his turban stays on; the hood sits pushed back around and behind the turban, which shows clearly inside the hood opening. Keep his full beard.',
 'cap': 'His flat cap is removed for this hooded outfit (a casual cap, not a religious covering): show his real receding hairline and short white side hair inside the hood.',
}
COVER_BARE = {
 'hijab': 'HEAD COVERING: keep her hijab exactly, covering her hair and neck and draping over the shoulders; no hair shows.',
 'turban': 'HEAD COVERING: keep his turban exactly. Keep his full beard.',
 'cap': 'HEAD COVERING: keep his grey flat cap exactly.',
}


def swap_prompt7(k, ang, kind):
    p = P[k]
    head = ('Edit the FIRST picture, a crop of a finished character painting. Paint the face, hair and any beard of the real '
            'person below into it; the template face must disappear completely. The SECOND picture is a photo of that person'
            + (', the THIRD a face close-up' if p.get('face') else '') + ', and the LAST picture is that same person already '
            f'painted in this style, {ANGLE[ang]} — match its face, skin tone and angle. The person is {p["desc"]}. Their exact '
            'face shape, eye shape, nose, mouth, jaw, age and skin tone (exactly as dark or as fair as in the photo, with every '
            'freckle, patch, mark, wrinkle and any makeup kept) must be clearly recognisable; do not make them younger, lighter '
            'or prettier, no generic anime face. ')
    if kind == 'hood':
        cover = COVER_HOOD.get(p['cover'], '')
        hair = ('HAIR, true to its real length and texture: short hair stays inside the hood opening framing the face; LONG '
                'hair (straight, wavy, curly, braids, dreadlocks) comes out of the hood opening and falls naturally FORWARD over '
                'the front of the shoulders and down the chest (hair longer than the chest disappears naturally inside the front of the cloak), never cut off abruptly, never crossing the hood '
                'rim at the sides or top; very voluminous hair (an afro) is gently compressed inside the hood with its volume '
                'filling the opening; a ponytail or bun stays inside the hood; any beard keeps its full length over the chest. '
                'No stray strands of another colour. ')
        keep = ('Keep the HOOD exactly (shape, rim, lining, shadow) and every part of the outfit not covered by hair unchanged. ')
    else:
        cover = COVER_BARE.get(p['cover'], '')
        hair = ('The template head is bald: paint the person\'s full real hairstyle with its true length, volume and texture: '
                'long hair falls naturally over the shoulders and down the back and chest; big hair (an afro) keeps its full '
                'volume around the head; braids and dreadlocks hang naturally; buns and ponytails sit where they really are; '
                'short or no hair stays short or bald; any beard keeps its full length. ')
        keep = 'Keep the clothes, neckline and body unchanged except where hair or beard lies over them. '
    return (head + cover + ' ' + hair + keep + 'Keep the head angle, tilt, size and position and the light direction, and paint '
            f'in {STYLE} — simplified painted planes on the face, not a realistic photographic face — one seamless painting.')


SWAP_BODIES = {'f': [('c09-f-hairless', 'r', 'hood'), ('c03-f-hairless', 'f', 'hood'), ('h1-f', 'r', 'bare')],
               'm': [('c04-m-hairless', 'r', 'hood'), ('c04-m-front', 'f', 'hood'), ('h1-m', 'r', 'bare')]}
OLD_CANON = {('p1', 'f'): f'{C5}/out/canon/p1-gpt.jpg', ('p2', 'f'): f'{C5}/out/canon/p2-gpt.jpg',
             ('p3', 'f'): f'{C5}/out/canon/p3-gpt.jpg', ('p5', 'f'): f'{C5}/out/canon/p5-gpt.jpg',
             ('p7', 'f'): f'{C5}/out/canon/p7-gpt.jpg', ('p8', 'f'): f'{C6}/out/canon/p8-f.jpg'}


def canon_path(k, ang):
    if k.startswith('q'):
        return f'{C7}/out/canon/{k}-{ang}.jpg'
    return OLD_CANON.get((k, ang), f'{C6}/out/canon/{k}-{ang}.jpg')


def swap_items(only=None, tries=1, suffix=''):
    import os
    out = []
    for k, p in P.items():
        g = 'f' if p['g'] == 'f' else 'm'
        for b, ang, kind in SWAP_BODIES[g]:
            if only and (k, b) not in only:
                continue
            refs = [f'{C7}/crops/{b}.png', p['photo']] + ([p['face']] if p.get('face') else []) + [canon_path(k, ang)]
            w, h = 1024, 1536
            for t in range(tries):
                out.append({'id': f'swap/{b}-{k}{suffix}' + (f'-{t + 1}' if t else ''), 'model': SD_PRO, 'w': w, 'h': h,
                            'size': [w, h], 'always': False, 'refs': refs, 'prompt': swap_prompt7(k, ang, kind)})
    return out


if __name__ == '__main__':
    if sys.argv[1] == 'r1':
        write('r1', r1_items(), 70, 5)
    elif sys.argv[1] == 'r2':
        write('r2', canon_items() + masks_items(), 330, 12)
    elif sys.argv[1] == 'r3':
        write('r3', swap_items(), 520, 10)
