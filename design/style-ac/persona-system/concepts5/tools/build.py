"""Women's likeness fix (client 2026-12-13: the women's swaps in concepts4 did not look like the person at all — the
painted face barely changed). Round A tries, on the 3 failing women × 2 bodies each:
 - canon: a painted head-and-shoulders portrait of the person, front, in the body's own touch (made once per member —
   the persona v5 head set) — Seedream 5.0 pro and GPT-Image, to compare
 - V1 tight: a TIGHT crop around the head (side ~2.1× the head width) blown up to 1024, so the face is big for the model
 - V2 canon: V1 plus the painted canonical head as an extra in-style identity reference (Seedream flash)
 - V3 canon pro: V2 on Seedream 5.0 pro
Run from the repo root: python3 design/style-ac/persona-system/concepts5/tools/build.py [canon|swap]"""
import json, sys
from PIL import Image
sys.path.insert(0, 'design/style-ac/persona-system/concepts4/tools')
from heads import H, HOODLESS  # noqa: E402

C4 = 'design/style-ac/persona-system/concepts4'
C = 'design/style-ac/persona-system/concepts5'
PEOPLE = 'design/style-ac/personas/people'
WHO = {'p1': 'p1-teen-girl', 'p3': 'p3-woman-20s', 'p5': 'p5-woman-40s', 'p7': 'p7-woman-70s',
       'p2': 'p2-teen-boy', 'p4': 'p4-man-20s', 'p6': 'p6-man-50s', 'p8': 'p8-nb-20s'}
DESC = {
 'p1': 'a Japanese girl of about 17: a soft round face, full cheeks, straight thick eyebrows, single-lidded slightly narrow eyes, a small low nose bridge, small lips, fair skin, long straight black hair with heavy blunt bangs down to the eyebrows',
 'p3': 'a Southeast Asian woman of about 28: a broad rounded face, a wide flat nose with a low bridge, full lips, warm brown eyes, thick dark eyebrows, warm tan-brown skin, a chin-length dark brown bob with a side part',
 'p5': 'a Latina woman of about 45: an oval face with defined cheekbones, olive skin with visible smile lines and nasolabial folds, dark brown eyes, a straight nose, a mature face (clearly in her mid forties, not young), shoulder-length wavy dark hair with grey strands',
 'p7': 'a Japanese woman of about 72: short white hair, thin round metal glasses, gentle wrinkles',
 'p2': 'a Black teenage boy, about 16, very dark brown skin, short tightly curled black hair',
 'p4': 'a Japanese man in his 20s, short spiky black hair, light skin',
 'p6': 'a white man in his 50s, short grey hair, a short grey beard, blue eyes, lined face',
 'p8': 'a South Asian person in their 20s, brown skin, a short dark teal undercut, androgynous look',
}
PLAN = {'p1': ['c05-f', 'c01-f'], 'p3': ['c03-f', 'c07-f'], 'p5': ['c09-f', 'c16-f']}
STYLE = ('the painterly animated feature-film touch of the FIRST picture: visible brush strokes, simplified bold shapes, '
         'minimal line art, warm golden light against cool blue-violet shadows')


def tight(b):
    cx, cy, rx, ry, _, _ = H[b]
    side = int(rx * 2 * 2.1)
    x0, y0 = cx - side // 2, cy - int(side * 0.42)
    im = Image.open(f'{C4}/bodies/{b}.jpg').convert('RGB')
    im.crop((x0, y0, x0 + side, y0 + side)).resize((1024, 1024), Image.LANCZOS).save(f'{C}/crops/{b}.png')
    json.dump({'box': [x0, y0, x0 + side, y0 + side], 'size': list(im.size)}, open(f'{C}/crops/{b}.json', 'w'))


def canon_items():
    out = []
    for p in PLAN:
        refs = [f'{C}/crops/{PLAN[p][0]}.png', f'{PEOPLE}/{WHO[p]}.jpg', f'{C4}/refs/{p}-face.jpg']
        pr = (f'Paint a head-and-shoulders portrait of the real person in the SECOND and THIRD pictures (a photo and a close-up '
              f'of the same face), facing the viewer, calm, plain softly lit dark background, in {STYLE}. The FIRST picture is '
              f'only the STYLE reference — do NOT copy its face. The person is {DESC[p]}. Likeness is the most important thing: '
              f'their exact face shape, eye shape, nose, mouth, jaw, age, skin tone and hairstyle must be clearly recognisable '
              f'as them; do not make them younger, slimmer or prettier, do not turn them into a generic anime face. One person only.')
        out.append({'id': f'canon/{p}-sdpro', 'model': 'bytedance:seedream@5.0-pro', 'w': 1024, 'h': 1024, 'size': [1024, 1024],
                    'always': False, 'refs': refs, 'prompt': pr})
        out.append({'id': f'canon/{p}-gpt', 'model': 'openai:gpt-image@2.5-sunburst', 'quality': 'high', 'w': 1024, 'h': 1024,
                    'size': [1024, 1024], 'always': False, 'refs': refs, 'prompt': pr})
    return out


def swap_prompt(b, p, canon):
    if b in HOODLESS:
        head = 'The character wears NO hood: keep the head uncovered and the collar and clothes exactly as they are. '
    else:
        head = ('Keep the HOOD exactly (shape, edge, lining, shadow); the hair is tucked under it, only fringe and side hair '
                'show inside the hood opening. ')
    who = ('The SECOND and THIRD pictures are the same real person (a photo and a face close-up)' +
           (', and the FOURTH picture is that same person already painted in this style — match the FOURTH picture\'s face' if canon else '') +
           '. ')
    return ('Edit the FIRST picture, a close crop of a finished character painting (hooded head and shoulders). REPLACE the '
            'face entirely with the real person below — the old painted face must disappear, do not blend it. ' + head + who +
            f'The person is {DESC[p]}. Their exact face shape, eye shape, nose, mouth, jaw, age and skin tone must be clearly '
            'recognisable; do not make them younger or prettier, no generic anime face. Keep the same head angle, tilt, size and '
            f'position, the same light direction, and paint in {STYLE}, so head and body are one painting with no seam. '
            'Change nothing outside the face, hair and neck.')


def swap_items(variants):
    out = []
    for p, bodies in PLAN.items():
        for b in bodies:
            base = [f'{C}/crops/{b}.png', f'{PEOPLE}/{WHO[p]}.jpg', f'{C4}/refs/{p}-face.jpg']
            for v in variants:
                canon = v != 'tight'
                refs = base + ([f'{C}/out/canon/{p}-{CANON_PICK}.jpg'] if canon else [])
                model = 'bytedance:seedream@5.0-pro' if v == 'canonpro' else 'bytedance:seedream@5.0-flash'
                out.append({'id': f'swap/{b}-{p}-{v}', 'model': model, 'w': 1024, 'h': 1024, 'size': [1024, 1024],
                            'always': False, 'refs': refs, 'prompt': swap_prompt(b, p, canon)})
    return out


CANON_PICK = 'sdpro'
if __name__ == '__main__':
    mode = sys.argv[1]
    for d in ('crops', 'out'):
        __import__('os').makedirs(f'{C}/{d}', exist_ok=True)
    for bs in PLAN.values():
        for b in bs:
            tight(b)
    if len(sys.argv) > 2:
        CANON_PICK = sys.argv[2]
    items = canon_items() + swap_items(['tight']) if mode == 'canon' else swap_items(['tight', 'canon', 'canonpro'])
    q = {'note': '依頼主 2026-12-13：女性のペルソナが本人に似ない問題の打開（架空の人だけ、本番は変えない）',
         'dir': '../../../' + C + '/out', 'always': '', 'maxYen': 120, 'expectYen': 9, 'redo': [],
         'ledger': 'design/style-ac/costs.md', 'items': items}
    json.dump(q, open(f'design/style-ac-like-{mode}-queue.json', 'w'), ensure_ascii=False, indent=1)
    print(len(items), 'items')
