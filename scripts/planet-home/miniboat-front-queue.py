#!/usr/bin/env python3
"""
Client 2026-12-05 (水星のホーム): on several minis the character DJed SIDEWAYS along the boat (the booth set lengthwise on
the deck — e.g. KIMORIN's). Everyone DJs facing the FRONT: the DJ booth placed ACROSS the deck with its front panel
facing the camera, turntables on top, the character behind it looking at the viewer, both hands on the decks. Already
wrong in the empty boats, so they are repainted too:

  boatf-<ship>  the 21 empty minis repainted (same look, motifs and colours; the booth facing the viewer), Flash, once
  testf-<who>   the member path re-tested (klein, the member prompt MERCURY_MINI_PROMPT)
  castf-<who>   the residents / KIMORIN / MIKIE on Flash, facing front and BIGGER (the chibi about as tall as the hull)
  castkf-<who>  the same on klein for those klein kept right before (CAST_KLEIN in miniboat-export.py)

Light-grey background, cut by the background-removal model (paint.mjs `cut`). Writes design/miniboat-front-art-queue.json
(pictures in design/cast/miniboat/). `--stage boats` writes only the boatf items (the others use them as references).
Sample looks and the cast chibis only — never a member's photo.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'design/miniboat-front-art-queue.json'
DIR = 'design/cast/miniboat'
FLASH = 'bytedance:seedream@5.0-flash'
KLEIN = 'runware:400@4'

BG = (
    'The WHOLE boat centred with a clear margin on every side. Alone on a plain flat light-grey background (#C8C8C8): NO '
    'water, NO sea, NO waves, NO sky, NO reflection, NO shadow, NO glow on the background. No text, no letters, no logos.'
)
FRONT = (
    'The DJ booth stands ACROSS the deck, its FRONT PANEL FACING THE VIEWER (the camera), two turntables and a mixer on '
    'top of it, seen from the front, with an EMPTY open space of deck right behind it. The boat itself may stay in a slight '
    'three-quarter view, but the booth is turned to face the camera — never set lengthwise along the boat, never seen from '
    'its side. '
)
# round 1 (boatf-*): Flash drew a tiny DJ person at every booth and made the boats look like realistic small ships —
# round 2 (boatg-*) forbids anyone aboard and asks for the chunky toy proportions of the reference
REPAINT = (
    'Repaint THIS cute toy boat (the reference picture) — keep exactly the same chubby super-deformed toy shape and '
    'proportions (big round hull, short and stubby, NOT a realistic ship), the same motifs, the same colours, materials and '
    'warm little lights — and give it a fairly big, chunky DJ booth in the middle of the deck. ' + FRONT + 'The boat is '
    'COMPLETELY EMPTY: absolutely NO person, NO figure, NO DJ, NO character, NO silhouette anywhere on it — the booth stands '
    'alone, unattended. Sharp clean edges, clean details, high quality anime illustration, premium soft-vinyl toy look. No '
    'record discs floating, no extra objects. ' + BG
)
DJ = (
    'Draw THIS character (the SECOND reference picture: keep the face, hood, ears, sunglasses, outfit and colours exactly — '
    'the same species and the same face) as a cute chibi DJ standing BEHIND the DJ booth of THIS mini boat (the FIRST '
    'reference picture: keep the boat exactly the same shape, motifs, colours and lights), the character FACING THE VIEWER, '
    'looking at the camera, BOTH hands on the turntables; the booth in front of the character with its front panel facing '
    'the camera. '
)
MEMBER = DJ + (
    'The character big and cute — about half the height of the whole picture — the boat only a little bigger than the '
    'character. Sharp clean edges, sharp details. ' + BG
)
CAST_PROMPT = DJ + (
    'SIZE: the character BIG — about as tall as the boat hull is high, the head and face large and clearly visible above '
    'the booth, the character taking about half of the picture height; the boat only a little bigger than the character. '
    'Keep a non-human character exactly the same creature (the same animal / food / object body). Sharp clean edges, '
    'sharp details. ' + BG
)

SHIPS = ['01', '02', '03', '04', '06', '07', '08', '09', '10', '11', '12', '13', '14', '16', '17', '18', '19', '20', '21', '22', '23']
CAST = {
    'kimorin': '08', 'mikie': '16', 'monban': '09', 'croco': '19', 'onimonk': '22', 'freezy': '02', 'kaiser': '21',
    'bossg': '07', 'longg': '12', 'hatg': '23', 'hipokin': '13', 'gari': '11', 'ebi': '01', 'uni': '06', 'ika': '18',
    'shari': '17', 'kani': '14', 'brother': '04', 'sister': '10', 'sapon': '03',
}
CAST_KLEIN = {'kimorin', 'mikie', 'monban', 'uni', 'hatg', 'ika', 'gari'}
CHIBI = 'apps/web/public/planets/sample/chibi-{k}.webp'
SAMPLES = [
    ('fox', 'art/review/saturn/gen-tests/look-photo1-chibi.png', '01'),
    ('fox18', 'art/review/saturn/gen-tests/look-photo1-chibi.png', '18'),
    ('fox11', 'art/review/saturn/gen-tests/look-photo1-chibi.png', '11'),
    ('rabbit', 'art/review/saturn/gen-tests/look-photo2-chibi.png', '16'),
    ('rabbit09', 'art/review/saturn/gen-tests/look-photo2-chibi.png', '09'),
    ('rabbit04', 'art/review/saturn/gen-tests/look-photo2-chibi.png', '04'),
]


def chibi(k: str) -> str:
    ref = CHIBI.format(k=k)
    return ref if (ROOT / ref).exists() else f'apps/web/public/planets/mercury-ship/dj-{k}.webp'


def main() -> None:
    boats_only = '--stage' in sys.argv and sys.argv[sys.argv.index('--stage') + 1] == 'boats'
    items = []
    for s in SHIPS:
        items.append({'id': f'boatg-{s}', 'model': FLASH, 'prompt': REPAINT, 'w': 1024, 'h': 1024, 'size': [1024, 1024], 'refs': [f'{DIR}/boat-{s}.jpg'], 'always': False})
    if not boats_only:
        for who, ref, s in SAMPLES:
            items.append({'id': f'testf-{who}', 'model': KLEIN, 'prompt': MEMBER, 'w': 1024, 'h': 1024, 'size': [1024, 1024], 'refs': [f'{DIR}/boatg-{s}.jpg', ref], 'always': False})
        for k, s in CAST.items():
            items.append({'id': f'castf-{k}', 'model': FLASH, 'prompt': CAST_PROMPT, 'w': 1024, 'h': 1024, 'size': [1024, 1024], 'refs': [f'{DIR}/boatg-{s}.jpg', chibi(k)], 'always': False})
            if k in CAST_KLEIN:
                items.append({'id': f'castkf-{k}', 'model': KLEIN, 'prompt': MEMBER, 'w': 1024, 'h': 1024, 'size': [1024, 1024], 'refs': [f'{DIR}/boatg-{s}.jpg', chibi(k)], 'always': False})
    q = {
        'note': '依頼主 2026-12-05（水星のホーム）：全員、船の正面（見る人のほう）を向いて DJ。DJ ブースは甲板に横向きに置き、前の面がカメラを向く。boatf=空のミニ船の描き直し（Flash）／testf=会員の作り方（klein）／castf=住人・KIMORIN・MIKIE（Flash・キャラを大きく）／castkf=klein 版。うすいグレーの背景で描き、背景を取るモデルで切り抜く。実行：Actions の「UI art」を queue=design/miniboat-front-art-queue.json。boatf を先に回してから、残りを回す（参照に boatf を使うため）。',
        'dir': '../../../' + DIR, 'png': False, 'cut': True, 'always': '', 'redo': [], 'ledger': f'{DIR}/costs.md', 'items': items,
    }
    OUT.write_text(json.dumps(q, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(len(items), 'items')


if __name__ == '__main__':
    main()
