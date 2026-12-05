#!/usr/bin/env python3
"""
Client 2026-12-05 (水星のホーム, decided): the home's boats are SIMPLE — a plain small cute boat with just a small DJ
booth on it, nothing else (the earlier minis copied the player ships and were far too busy). Only the colour and the
material mood follow the member's player ship (its light colour, wood / gold / pearl / crystal feel, warm deck light and a
soft neon glow in that colour). The boat only a little bigger than the chibi.

  mini-<ship>   ONE empty simple mini per kept player ship (21), Seedream Flash, made once
  test-<who>    the member path: klein repaints the member's mini with their chibi DJing at the booth (≈¥0.3)
  cast-<who>    the residents', KIMORIN⭐︎'s and MIKIE⭐︎'s minis, painted once on Flash (keeps non-human characters right)

Painted on a plain light-grey background (no key colour to bleed into the boat) and cut with the background-removal
model (paint.mjs `cut`: <id>.png next to <id>.jpg). Writes design/miniboat-art-queue.json (pictures in
design/cast/miniboat/). Sample looks and the cast chibis only — never a member's photo.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'design/miniboat-art-queue.json'
DIR = 'design/cast/miniboat'
FLASH = 'bytedance:seedream@5.0-flash'
KLEIN = 'runware:400@4'

# the 21 kept player ships → the simple mini's hull material, its glow colour (shared SHIP_SCENES glow) and one tiny accent
SHIPS = {
    '01': ('dark lacquered wood with thin gold trim', 'warm amber', 'one tiny red paper lantern on the booth'),
    '02': ('clear pale-blue ice crystal glowing softly from inside', 'icy cyan', 'a few tiny crystal facets on the rim'),
    '03': ('midnight-blue wood with brass trim', 'starry blue', 'one tiny gold star on the bow'),
    '04': ('smooth indigo wood with warm wood trim', 'warm amber', 'a few tiny glowing dots along the hull'),
    '06': ('warm brass and copper with dark wood', 'warm amber', 'tiny brass rivets on the rim'),
    '07': ('glossy black with a thin neon line', 'magenta and cyan neon', 'nothing more'),
    '08': ('white marble-like enamel with gold trim', 'soft gold', 'nothing more'),
    '09': ('black wood with violet glass inlays', 'violet', 'one tiny violet glass gem on the bow'),
    '10': ('pink pearly mother-of-pearl', 'pink', 'a thin string of tiny pearls on the rim'),
    '11': ('red lacquer with natural wood trim', 'warm coral', 'two or three tiny cherry-blossom petals on the rim'),
    '12': ('carved warm wood with gold trim', 'warm amber', 'a tiny patterned rug under the booth'),
    '13': ('dark wood with a translucent glowing violet-blue rim', 'violet blue', 'nothing more'),
    '14': ('dark wood with iron bands', 'fiery orange', 'one tiny round shield on the side'),
    '16': ('pastel pink and gold, glossy', 'pink', 'two tiny balloons tied to the booth'),
    '17': ('pearly white with gold trim', 'pale blue', 'nothing more'),
    '18': ('silver with clear glass trim', 'mint green', 'nothing more'),
    '19': ('black lacquer with gold trim', 'warm gold', 'a tiny gold crescent moon on the bow'),
    '20': ('weathered grey stone with a little moss', 'lime green', 'one tiny glowing vine on the side'),
    '21': ('black lacquer with gold art-deco lines', 'warm gold', 'nothing more'),
    '22': ('glassy black obsidian with thin glowing orange cracks', 'fiery orange', 'nothing more'),
    '23': ('folded white paper with gold edges', 'soft gold', 'nothing more'),
}

BG = (
    'Seen from the side, three-quarter view, the WHOLE boat centred with a clear margin on every side. Alone on a plain flat '
    'light-grey background (#C8C8C8): NO water, NO sea, NO waves, NO sky, NO reflection, NO shadow. No text, no letters, '
    'no logos.'
)
SIMPLE = (
    'very simple big shapes, very few details, cute and chunky like a premium soft-vinyl toy (NOT cheap plastic, NOT a '
    'realistic ship); nothing else on the boat: NO sails, NO masts, NO cabin, NO buildings, NO towers, NO flags, NO '
    'props. Soft anime illustration quality, night lighting. '
)
MINI = (
    'A small, simple, cute little boat with NOBODY aboard: a plain round-bottomed little dinghy, and in the middle of it '
    'one small DJ booth with a turntable, with clear empty space right behind the booth for a small chibi character (the '
    'boat only a little bigger than that character). Hull: {mat}; {acc}. Warm little lights on the DJ booth and a soft '
    '{col} neon glow line along the rim of the hull. ' + SIMPLE + BG
)
MEMBER = (
    'Draw THIS character (the SECOND reference picture: keep the face, hood, ears, sunglasses, outfit and colours exactly '
    '— the same species and the same face) as a tiny cute chibi DJ standing in THIS little boat (the FIRST reference '
    'picture: keep the boat exactly the same — shape, colours, lights), behind its DJ booth, hands on the turntable. The '
    'character about half the height of the whole picture; the boat only a little bigger than the character. Nothing '
    'else added. ' + BG
)

# the residents / KIMORIN / MIKIE: their player ship (apps/web lib/player/ship.ts CAST_SCENES) and their chibi
CAST = {
    'kimorin': '08', 'mikie': '16', 'monban': '09', 'croco': '19', 'onimonk': '22', 'freezy': '02', 'kaiser': '21',
    'bossg': '07', 'longg': '12', 'hatg': '23', 'hipokin': '13', 'gari': '11', 'ebi': '01', 'uni': '06', 'ika': '18',
    'shari': '17', 'kani': '14', 'brother': '04', 'sister': '10', 'sapon': '03',
}
CHIBI = 'apps/web/public/planets/sample/chibi-{k}.webp'
SAMPLES = [
    ('fox', 'art/review/saturn/gen-tests/look-photo1-chibi.png', '01'),
    ('fox18', 'art/review/saturn/gen-tests/look-photo1-chibi.png', '18'),
    ('rabbit', 'art/review/saturn/gen-tests/look-photo2-chibi.png', '16'),
    ('rabbit09', 'art/review/saturn/gen-tests/look-photo2-chibi.png', '09'),
]


def main() -> None:
    items = []
    for ship, (mat, col, acc) in SHIPS.items():
        items.append({'id': f'mini-{ship}', 'model': FLASH, 'prompt': MINI.format(mat=mat, col=col, acc=acc), 'w': 1024, 'h': 1024, 'size': [768, 768], 'always': False})
    for who, ref, ship in SAMPLES:
        items.append({'id': f'test-{who}', 'model': KLEIN, 'prompt': MEMBER, 'w': 1024, 'h': 1024, 'size': [768, 768], 'refs': [f'{DIR}/mini-{ship}.jpg', ref], 'always': False})
    for k, ship in CAST.items():
        ref = CHIBI.format(k=k)
        if not (ROOT / ref).exists():
            ref = f'apps/web/public/planets/mercury-ship/dj-{k}.webp'
        items.append({'id': f'cast-{k}', 'model': FLASH, 'prompt': MEMBER, 'w': 1024, 'h': 1024, 'size': [768, 768], 'refs': [f'{DIR}/mini-{ship}.jpg', ref], 'always': False})
    q = {
        'note': '依頼主 2026-12-05（水星のホーム・決定）：ホームの船はシンプルな小さいボート＋DJブースだけ。色と素材の雰囲気だけ再生画面の船に合わせる。mini=船ごとに一度だけ（Flash）／test=会員の作り方（klein でミニ船にミニキャラを描きこむ）／cast=住人・KIMORIN・MIKIE（Flash で一度だけ）。うすいグレーの背景で描き、背景を取るモデルで切り抜く（<id>.png）。実行：Actions の「UI art」を queue=design/miniboat-art-queue.json。',
        'dir': '../../../' + DIR, 'png': False, 'cut': True, 'always': '', 'redo': [], 'ledger': f'{DIR}/costs.md', 'items': items,
    }
    OUT.write_text(json.dumps(q, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(len(items), 'items')


if __name__ == '__main__':
    main()
