#!/usr/bin/env python3
"""
Client 2026-12-05 (水星のホーム): the home's ships become SMALL deformed boats with a DJ booth and the member's mini
character, the boat only a little bigger than the character. It must not feel unrelated to the member's player ship: the
same colour, plus 1–2 signature motifs of that ship, the same lighting mood and material feel — simplified and cute.
Patterns to compare (nothing wired):

  klein-<who>   per member, klein: chibi + their player ship → "a tiny cute deformed version of this ship" (≈¥0.3–0.5)
  flash-<who>   per member, the same on Seedream Flash (≈¥2.9)
  mini-<ship>   ONE empty mini boat per kept player ship (21, made once) → the chibi composited at its booth (¥0/member)
  kmini-<who>   per member, klein: their ship's mini boat + chibi, repainted together (≈¥0.5) — same boat, no pasting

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
SEA = 'apps/web/public/planets/mercury-ship/sea'

# the 21 kept player ships: their signature motifs, material and light colour in words (shared mercuryShip SHIP_SCENES glow)
SHIPS = {
    '01': ('lantern junk: a tiny red battened sail, strings of paper lanterns, a little gold dragon prow', 'dark lacquered wood and gold', 'warm amber'),
    '02': ('ice crystal ship: an icy translucent hull with little crystal spires', 'clear ice crystal glowing from inside', 'icy cyan'),
    '03': ('star-chart clipper: tiny sails with glowing constellation lines, a brass compass', 'midnight-blue wood and brass', 'starry blue'),
    '04': ('whale ship: the boat is a little whale-shaped tub with glowing spots, a tiny cabin on its back', 'smooth indigo whale skin and warm wood', 'warm amber'),
    '06': ('steampunk paddle-wheeler: a tiny paddle wheel and a little smoking brass chimney', 'brass, copper and dark wood', 'warm amber'),
    '07': ('neon cyber yacht: sleek tiny yacht traced with neon lines', 'glossy black hull', 'magenta and cyan neon'),
    '08': ('white-gold palace barge: a tiny dome and little columns', 'white marble and gold', 'soft gold'),
    '09': ('gothic black ship: a tiny rose window and little spires', 'black wood with violet glass', 'violet'),
    '10': ('coral and pearl mermaid ship: pink coral trim and strings of pearls, a seashell back', 'pink coral and mother-of-pearl', 'pink'),
    '11': ('sakura floating shrine: a mini vermilion torii and a little blossoming cherry tree', 'red lacquer and natural wood', 'warm coral'),
    '12': ('desert flying dhow: a little carved dhow on a puff of golden magic cloud, a tiny carpet', 'carved wood and gold', 'warm amber'),
    '13': ('jellyfish ship: a little glowing jellyfish dome over the deck with trailing light tentacles', 'translucent glowing jelly and dark wood', 'violet blue'),
    '14': ('dragon longship: a tiny dragon prow, round shields and little drums', 'dark carved wood and iron', 'fiery orange'),
    '16': ('pop party yacht: balloons, a tiny disco ball, pastel stripes', 'pastel pink and gold', 'pink'),
    '17': ('cloud dream ship: little white wings, the boat resting on a soft cloud', 'pearly white and gold', 'pale blue'),
    '18': ('aurora sailship: slender silver hull trailing little ribbons of aurora light', 'silver and glass', 'mint green'),
    '19': ('moon gondola: a crescent-moon prow and tiny candelabras', 'black lacquer and gold', 'warm gold'),
    '20': ('ancient ruins ship: little broken stone columns with glowing vines and a floating runestone', 'weathered stone and moss', 'lime green'),
    '21': ('art-deco jazz riverboat: tiny marquee bulbs and a gold sunburst', 'black lacquer and gold', 'warm gold'),
    '22': ('obsidian fire ship: a glassy black hull cracked with glowing magma veins', 'black obsidian glass', 'fiery orange'),
    '23': ('origami crane ship: the boat is a little white-and-gold paper crane with tiny paper lanterns', 'folded paper with gold edges', 'soft gold'),
}

# who, chibi reference, their player ship (cast: shared CAST_SCENES; the samples: a spread of ships)
SAMPLES = [
    ('fox', 'art/review/saturn/gen-tests/look-photo1-chibi.png', '01'),
    ('rabbit', 'art/review/saturn/gen-tests/look-photo2-chibi.png', '18'),
    ('kimorin', 'apps/web/public/planets/sample/chibi-kimorin.webp', '08'),
    ('mikie', 'apps/web/public/planets/sample/chibi-mikie.webp', '16'),
    ('monban', 'apps/web/public/planets/sample/chibi-monban.webp', '09'),
    ('croco', 'apps/web/public/planets/sample/chibi-croco.webp', '19'),
]

LOOK = (
    'super-deformed, round and chunky like a premium collectible toy (NOT cheap plastic), the same material feel ({mat}) '
    'simplified and cute, warm little deck lights and a soft neon glow in {col} like the big ship, soft anime illustration '
    'quality, night lighting. '
)
END = (
    'Seen from the side, three-quarter view. The WHOLE boat inside the picture with a clear margin on every side, centred. '
    'Alone on a plain solid pure green (#00FF00) background: NO water, NO sea, NO waves, NO sky, NO reflection, NO shadow. '
    'No text, no letters, no logos, no other people.'
)
PER_MEMBER = (
    'Draw THIS character (the FIRST reference picture: keep the face, hood, ears, sunglasses, outfit and colours exactly) as a '
    'tiny cute chibi DJ standing behind a small DJ booth with a turntable, hands on the turntable, aboard a TINY CUTE DEFORMED '
    'VERSION of THIS ship (the SECOND reference picture) — keep its signature motifs ({motifs}) and its colours. The boat is '
    'only a LITTLE bigger than the character (the character about half the height of the whole picture). ' + LOOK + END
)
MINI = (
    'A TINY CUTE DEFORMED VERSION of THIS ship (the reference picture), with NOBODY aboard — keep its signature motifs '
    '({motifs}) and its colours; a small DJ booth with a turntable in the middle of the deck with clear empty space right '
    'behind it for a small chibi character (the boat is meant to be only a little bigger than that character). ' + LOOK + END
)
REPAINT = (
    'Draw THIS character (the SECOND reference picture: keep the face, hood, ears, sunglasses, outfit and colours exactly) as a '
    'tiny cute chibi DJ standing behind the DJ booth of THIS mini boat (the FIRST reference picture: keep the boat exactly the '
    'same shape, motifs, colours and lights), hands on the turntable; the character about half the height of the whole '
    'picture, the boat only a little bigger than the character. ' + END
)


# round 2 (round 1: on the green the sails came out green, and the minis were hardly deformed): a magenta key, a much
# stronger deformation, and the character bigger against the boat
LOOK2 = (
    'Strongly SUPER-DEFORMED like a chubby collectible toy boat: a big round bathtub-like hull, the boat only about 1.5 times '
    'as long as the character is tall, very few details, big simple shapes, only the 1-2 signature motifs kept and made '
    'cute — premium soft-vinyl toy look (NOT cheap plastic, NOT a realistic ship), the same material feel ({mat}) simplified, '
    'warm little deck lights and a soft neon glow in {col} like the big ship, soft anime illustration quality, night lighting. '
    'Keep the big ship\'s own colours on every part (sails, hull, trim) — nothing is green or magenta. '
)
END2 = END.replace('plain solid pure green (#00FF00)', 'plain solid pure magenta (#FF00FF)')
MINI2 = (
    'A TINY CUTE DEFORMED VERSION of THIS ship (the reference picture), with NOBODY aboard — keep its signature motifs '
    '({motifs}); a small DJ booth with a turntable in the middle of the deck with clear empty space right behind it for a '
    'small chibi character. ' + LOOK2 + END2
)
PER_MEMBER2 = (
    'Draw THIS character (the FIRST reference picture: keep the face, hood, ears, sunglasses, outfit and colours exactly) as a '
    'tiny cute chibi DJ standing behind a small DJ booth with a turntable, hands on the turntable, aboard a TINY CUTE DEFORMED '
    'VERSION of THIS ship (the SECOND reference picture) — keep its signature motifs ({motifs}). The character is big: about '
    'half the height of the whole picture; the boat only a LITTLE bigger than the character. ' + LOOK2 + END2
)
REPAINT2 = (
    'Draw THIS character (the SECOND reference picture: keep the face, hood, ears, sunglasses, outfit and colours exactly — '
    'the same species and the same face) as a tiny cute chibi DJ standing behind the DJ booth of THIS mini boat (the FIRST '
    'reference picture: keep the boat exactly the same shape, motifs, colours and lights), hands on the turntable; the '
    'character big — about half the height of the whole picture — the boat only a little bigger than the character. '
    'Nothing is green or magenta except the background. ' + END2
)


def words(ship: str) -> dict:
    m, mat, col = SHIPS[ship]
    return dict(motifs=m, mat=mat, col=col)


def main() -> None:
    items = []
    for ship in SHIPS:
        items.append({'id': f'mini-{ship}', 'model': FLASH, 'prompt': MINI.format(**words(ship)), 'w': 1024, 'h': 1024, 'size': [768, 768], 'refs': [f'{SEA}/sea-{ship}.jpg'], 'always': False})
    for who, ref, ship in SAMPLES:
        w = words(ship)
        for mk, model in (('klein', KLEIN), ('flash', FLASH)):
            items.append({'id': f'{mk}-{who}', 'model': model, 'prompt': PER_MEMBER.format(**w), 'w': 1024, 'h': 1024, 'size': [768, 768], 'refs': [ref, f'{SEA}/sea-{ship}.jpg'], 'always': False})
        # waits for mini-<ship> (paint.mjs paints an item after the queue items its refs name)
        items.append({'id': f'kmini-{who}', 'model': KLEIN, 'prompt': REPAINT, 'w': 1024, 'h': 1024, 'size': [768, 768], 'refs': [f'{DIR}/mini-{ship}.jpg', ref], 'always': False})
    # round 2
    for ship in SHIPS:
        items.append({'id': f'mini2-{ship}', 'model': FLASH, 'prompt': MINI2.format(**words(ship)), 'w': 1024, 'h': 1024, 'size': [768, 768], 'refs': [f'{SEA}/sea-{ship}.jpg'], 'always': False})
    for who, ref, ship in SAMPLES:
        items.append({'id': f'flash2-{who}', 'model': FLASH, 'prompt': PER_MEMBER2.format(**words(ship)), 'w': 1024, 'h': 1024, 'size': [768, 768], 'refs': [ref, f'{SEA}/sea-{ship}.jpg'], 'always': False})
        items.append({'id': f'kmini2-{who}', 'model': KLEIN, 'prompt': REPAINT2, 'w': 1024, 'h': 1024, 'size': [768, 768], 'refs': [f'{DIR}/mini2-{ship}.jpg', ref], 'always': False})
    q = {
        'note': '依頼主 2026-12-05：水星のホームの船を、ミニキャラより少し大きいだけのデフォルメした小さな船＋DJブースに。再生画面の船と無関係に見えないよう、色＋その船の目印（1〜2個）＋光の雰囲気＋素材感を引き継いで、かわいく簡単にする。比べるパターン（まだアプリにはつながない）：klein/flash=一人ずつ（ミニキャラ＋その人の船を参照）／mini=船ごとに一度だけ作る空のミニ船21隻（＋ミニキャラを合成）／kmini=そのミニ船を参照に klein で一人ずつ。実行：Actions の「UI art」を queue=design/home-miniboat-art-queue.json。',
        'dir': '../../../' + DIR, 'png': True, 'always': '', 'redo': [], 'ledger': f'{DIR}/costs.md', 'items': items,
    }
    OUT.write_text(json.dumps(q, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(len(items), 'items')


if __name__ == '__main__':
    main()
