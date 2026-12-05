#!/usr/bin/env python3
"""
Client 2026-12-05 (水星のホーム): the home's ships become SMALL deformed boats with a DJ booth and the member's mini
character, the boat only a little bigger than the character; only the colour follows their player ship (its light
colour). Patterns to compare (nothing wired):

  1 klein   per member: chibi → a tiny deformed boat with a DJ booth in their colour (≈¥0.3–0.5)
  2 flash   per member: the same prompt on Seedream Flash (≈¥2.9)
  3 boat    pre-made empty deformed boats (made once, per colour) + the chibi composited at the booth (¥0 per member)
  4 kboat   the pre-made boat as reference + the chibi, repainted per member on klein (≈¥0.5): same boat, no pasting

Writes design/home-miniboat-art-queue.json (pictures in design/cast/home-miniboat/). Sample looks only (the fox / rabbit
looks the app made earlier and the cast chibis) — never a member's photo.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'design/home-miniboat-art-queue.json'
DIR = 'design/cast/home-miniboat'
FLASH = 'bytedance:seedream@5.0-flash'
KLEIN = 'runware:400@4'

# who, chibi reference, the player ship's light colour (shared mercuryShip SHIP_SCENES glow) in words, the boat shape
SAMPLES = [
    ('fox', 'art/review/saturn/gen-tests/look-photo1-chibi.png', 'violet purple', 'a round little tub boat'),
    ('rabbit', 'art/review/saturn/gen-tests/look-photo2-chibi.png', 'mint green', 'a little swan boat'),
    ('kimorin', 'apps/web/public/planets/sample/chibi-kimorin.webp', 'warm gold', 'a tiny round-bellied yacht'),
    ('mikie', 'apps/web/public/planets/sample/chibi-mikie.webp', 'pink', 'a little rowboat'),
    ('monban', 'apps/web/public/planets/sample/chibi-monban.webp', 'sky blue', 'a round little raft with a canopy'),
    ('croco', 'apps/web/public/planets/sample/chibi-croco.webp', 'amber orange', 'a tiny gondola'),
]

BOAT = (
    '{shape} painted mainly {colour}, with gold trim, two or three tiny glowing lanterns in {colour}, a small DJ booth with a '
    'turntable on it; super-deformed, round and chunky like a premium collectible toy (NOT cheap plastic), soft anime '
    'illustration quality, gentle night lighting with its lights glowing {colour}. '
)
END = (
    'Seen from the side, three-quarter view. The WHOLE boat inside the picture with a clear margin on every side, centred. '
    'Alone on a plain solid pure green (#00FF00) background: NO water, NO sea, NO waves, NO reflection, NO shadow. '
    'No text, no letters, no logos, no other people.'
)
PER_MEMBER = (
    'Draw THIS character (the first reference picture: keep the face, hood, ears, sunglasses, outfit and colours exactly) as '
    'a tiny cute chibi DJ standing behind a small DJ booth on a tiny deformed boat, hands on the turntable. The boat is only a '
    'LITTLE bigger than the character (the character about half the height of the whole picture). The boat: ' + BOAT + END
)
EMPTY = (
    'A tiny cute deformed boat with NOBODY aboard, made for a small chibi DJ to stand on: ' + BOAT +
    'The DJ booth stands in the middle of the deck with clear empty space right behind it for a small character. ' + END
)
REPAINT = (
    'Draw THIS character (the SECOND reference picture: keep the face, hood, ears, sunglasses, outfit and colours exactly) '
    'as a tiny cute chibi DJ standing behind the DJ booth of THIS boat (the FIRST reference picture: keep the boat exactly '
    'the same shape, colours, trim and lanterns), hands on the turntable; the character about half the height of the '
    'whole picture, the boat only a little bigger than the character. ' + END
)


def main() -> None:
    items = []
    for who, ref, colour, shape in SAMPLES:
        words = dict(colour=colour, shape=shape)
        items.append({'id': f'klein-{who}', 'model': KLEIN, 'prompt': PER_MEMBER.format(**words), 'w': 1024, 'h': 1024, 'size': [768, 768], 'refs': [ref], 'always': False})
        items.append({'id': f'flash-{who}', 'model': FLASH, 'prompt': PER_MEMBER.format(**words), 'w': 1024, 'h': 1024, 'size': [768, 768], 'refs': [ref], 'always': False})
        items.append({'id': f'boat-{who}', 'model': FLASH, 'prompt': EMPTY.format(**words), 'w': 1024, 'h': 1024, 'size': [768, 768], 'always': False})
        # waits for boat-<who> (paint.mjs paints an item after the queue items its refs name)
        items.append({'id': f'kboat-{who}', 'model': KLEIN, 'prompt': REPAINT, 'w': 1024, 'h': 1024, 'size': [768, 768], 'refs': [f'{DIR}/boat-{who}.jpg', ref], 'always': False})
    q = {
        'note': '依頼主 2026-12-05：水星のホームの船を、ミニキャラより少し大きいだけのデフォルメした小さな船＋DJブースに。色だけ再生画面の船にそろえる。比べるパターン（まだアプリにはつながない）：klein=一人ずつ klein／flash=一人ずつ Flash／boat=一度だけ作る空の船（＋ミニキャラを合成）／kboat=その空の船を参照に klein で一人ずつ。実行：Actions の「UI art」を queue=design/home-miniboat-art-queue.json。',
        'dir': '../../../' + DIR, 'png': True, 'always': '', 'redo': [], 'ledger': f'{DIR}/costs.md', 'items': items,
    }
    OUT.write_text(json.dumps(q, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(len(items), 'items')


if __name__ == '__main__':
    main()
