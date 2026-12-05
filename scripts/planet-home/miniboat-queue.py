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
    'light-grey background (#C8C8C8): NO water, NO sea, NO waves, NO sky, NO reflection, NO shadow, NO glow on the '
    'background. No text, no letters, no logos.'
)
# client 2026-12-05 (changed direction): NOT very simple — the round-2 look the client loved (design/cast/home-miniboat
# kmini2-*: the player ship's look as a cute deformed mini, the chibi big and cute at the booth), improved: a neutral
# background cut by the background-removal model (no box, no key colour in the sails), crisper detail, readable small
LOOK = (
    'Strongly SUPER-DEFORMED like a chubby premium collectible toy boat: a big round hull, the boat only about 1.5 times '
    'as long as the character is tall, only the 1-2 signature motifs of the big ship kept and made cute, big readable '
    'shapes (it is seen small on a phone — keep it clean, not cluttered), premium soft-vinyl toy look (NOT cheap plastic, '
    'NOT a realistic ship), the same material feel ({mat}) simplified, warm little deck lights and a soft neon glow in '
    '{col} like the big ship. Crisp clean edges, sharp clean details, high quality anime illustration, night lighting. '
    "Keep the big ship's own colours on every part (sails, hull, trim). "
)
MINI = (
    'A TINY CUTE DEFORMED VERSION of THIS ship (the reference picture), with NOBODY aboard — keep its signature motifs '
    '({motifs}); a small DJ booth with a turntable in the middle of the deck with clear empty space right behind it for a '
    'small chibi character. ' + LOOK + BG
)
# round 2 of boat-* (the first came out as realistic little ships, one with a stray character and one with a record): the
# client's loved round-2 mini (home-miniboat mini2-*, on magenta) is the reference, repainted crisper on the light grey;
# the big ship's scene only for its true colours (the magenta of before bled into some sails)
REPAINT_MINI = (
    'Repaint THIS cute toy boat (the FIRST reference picture) exactly — the same chubby super-deformed shape, the same '
    'motifs, the same proportions, NOBODY aboard, the small DJ booth with a turntable on the deck with clear empty space '
    'behind it — but crisper and cleaner: sharp clean edges, clean details, high quality anime illustration, warm little '
    'deck lights and a soft {col} neon glow. Its colours follow the big ship in the SECOND reference picture ({mat}): no '
    'part of the boat is magenta or hot pink unless the big ship is pink. No record discs, no extra objects, no people. '
    + BG
)
MEMBER = (
    'Draw THIS character (the SECOND reference picture: keep the face, hood, ears, sunglasses, outfit and colours exactly '
    '— the same species and the same face) as a tiny cute chibi DJ standing behind the DJ booth of THIS mini boat (the '
    'FIRST reference picture: keep the boat exactly the same shape, motifs, colours and lights), hands on the turntable; '
    'the character big and cute — about half the height of the whole picture — the boat only a little bigger than the '
    'character. Crisp clean edges, sharp details. ' + BG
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
    import importlib.util
    spec = importlib.util.spec_from_file_location('r2', ROOT / 'scripts/planet-home/home-miniboat-queue.py')
    r2 = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(r2)
    items = []
    # round 1 (very simple, mini-*): kept only as a record
    for ship in SHIPS:
        m, mat, col = r2.SHIPS[ship]
        items.append({'id': f'boat-{ship}', 'model': FLASH, 'prompt': REPAINT_MINI.format(mat=mat, col=col), 'w': 1024, 'h': 1024, 'size': [1024, 1024], 'refs': [f'design/cast/home-miniboat/mini2-{ship}.jpg', f'apps/web/public/planets/mercury-ship/sea/sea-{ship}.jpg'], 'always': False})
    for who, ref, ship in SAMPLES:
        items.append({'id': f'test-{who}', 'model': KLEIN, 'prompt': MEMBER, 'w': 1024, 'h': 1024, 'size': [1024, 1024], 'refs': [f'{DIR}/boat-{ship}.jpg', ref], 'always': False})
    for k, ship in CAST.items():
        ref = CHIBI.format(k=k)
        if not (ROOT / ref).exists():
            ref = f'apps/web/public/planets/mercury-ship/dj-{k}.webp'
        items.append({'id': f'cast-{k}', 'model': FLASH, 'prompt': MEMBER, 'w': 1024, 'h': 1024, 'size': [1024, 1024], 'refs': [f'{DIR}/boat-{ship}.jpg', ref], 'always': False})
    q = {
        'note': '依頼主 2026-12-05（水星のホーム・決定）：ホームの船はシンプルな小さいボート＋DJブースだけ。色と素材の雰囲気だけ再生画面の船に合わせる。mini=船ごとに一度だけ（Flash）／test=会員の作り方（klein でミニ船にミニキャラを描きこむ）／cast=住人・KIMORIN・MIKIE（Flash で一度だけ）。うすいグレーの背景で描き、背景を取るモデルで切り抜く（<id>.png）。実行：Actions の「UI art」を queue=design/miniboat-art-queue.json。',
        'dir': '../../../' + DIR, 'png': False, 'cut': True, 'always': '', 'redo': [], 'ledger': f'{DIR}/costs.md', 'items': items,
    }
    OUT.write_text(json.dumps(q, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(len(items), 'items')


if __name__ == '__main__':
    main()
