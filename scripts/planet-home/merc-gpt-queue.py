#!/usr/bin/env python3
"""Mercury redesign on GPT-Image-2.5 Sunburst (client 2026-12-06): everything painted FROM SCRATCH, every design in the
member's colour (the 10 day-2 colours, GACHA_PALETTE). 12 designs: a sail-less DJ ship (player sea scene), its island
(the person's island page) and its home mini (cut out). Runs in rounds:
  python3 scripts/planet-home/merc-gpt-queue.py bases          -> home x2 + each design once (its first colour) + drift test
  python3 scripts/planet-home/merc-gpt-queue.py colours [1,2]  -> the other colours, painted with the design's base as reference
Writes design/merc-gpt-art-queue.json (Actions "UI art", queue=design/merc-gpt-art-queue.json).
"""
import json
import sys

SB = 'openai:gpt-image@2.5-sunburst'
OUT = 'design/cast/merc-gpt'
COL = {
    'red': 'bright strawberry red', 'orange': 'warm tangerine orange', 'yellow': 'sunny lemon yellow',
    'green': 'fresh leaf green', 'sky': 'clear sky blue', 'blue': 'deep royal blue', 'purple': 'rich violet purple',
    'pink': 'soft candy pink', 'white': 'pure snowy white', 'black': 'deep ink black with silver',
}
COLS = list(COL)
STYLE = ('Polished semi-realistic anime key-art illustration, high-end anime film / game cinematic quality, rich '
         'painterly lighting, NOT photoreal. No text, no letters, no logos, no watermark.')
WORLD = ('a fantasy night sea: shimmering aurora ribbons in green, teal and violet, a big full moon, a deep blue '
         'glittering sea with light reflections, distant softly lit fairy-tale castles on both shores, stars')

# (ship, island, mini) per design
D = [
    ('a lacquered red-and-gold lantern junk with a small pagoda cabin and hundreds of paper lanterns on its rigging',
     'a lantern pagoda island: a small red pagoda gate and stone lanterns around the plaza, pine trees',
     'a tiny lacquered junk with paper lanterns'),
    ('a translucent ice-crystal ship with frosted glass spires and icicle railings glowing from within',
     'a frozen crystal island: ice crystal spires and frosted arches around the plaza, snow-dusted rocks',
     'a tiny translucent ice-crystal boat'),
    ('a midnight-blue and brass star-chart clipper with constellation light lines along its hull, masts and rigging only',
     'an observatory island: a small brass telescope dome and star-map mosaic around the plaza',
     'a tiny midnight-blue clipper with constellation lines'),
    ('a great indigo whale with glowing spots carrying an ornate lantern-lit deck on its back',
     'a coral and shell island: pearly shells, coral arches and a whale-bone archway around the plaza',
     'a tiny cute indigo whale carrying a little deck'),
    ('a white marble and gold palace barge with small domes and colonnades',
     'a white palace island: marble colonnades, small golden domes and fountains around the plaza',
     'a tiny white-and-gold palace barge'),
    ('a vermilion floating shrine boat with a small torii gate and blossoming cherry trees',
     'a sakura shrine island: a vermilion torii, blossoming cherry trees and stone steps around the plaza',
     'a tiny vermilion shrine boat with a torii and cherry blossom'),
    ('an ornate carved arabian-nights dhow with small onion domes, brass lamps and silk awnings, no sail',
     'an oasis island: palms, small onion-domed pavilions and brass lamps around the plaza',
     'a tiny carved dhow with an onion dome'),
    ('a dragon-prow viking longship with round shields, war drums and braziers, no sail',
     'a fjord island: a carved wooden longhouse, rune stones and braziers around the plaza',
     'a tiny dragon-prow longship with round shields'),
    ('a pastel pink and gold party yacht with balloons, string lights and a disco ball',
     'a party island: pastel gazebos, balloons, string lights and confetti flowers around the plaza',
     'a tiny pastel party boat with balloons'),
    ('a black and gold baroque gondola barge with a crescent-moon prow and candelabras',
     'a moonlit canal island: small venetian bridges, candelabras and a crescent-moon arch around the plaza',
     'a tiny black-and-gold gondola with a crescent prow'),
    ('a black gothic ship with violet rose windows, spires and banners, no sail',
     'a gothic island: a small cathedral facade with rose windows and wrought-iron lamps around the plaza',
     'a tiny gothic black boat with a rose window'),
    ('a ship under a great glowing jellyfish dome with trailing light tentacles',
     'a bioluminescent garden island: glowing jellyfish-like flowers, mushrooms and soft light orbs around the plaza',
     'a tiny boat under a little glowing jellyfish dome'),
]

HOME = ('A wide calm view across ' + WORLD + '. The open sea in the middle and lower half is calm and empty so small '
        'boats can be placed later; castles on the left and right shores, the moon and aurora above. No boats, no '
        'people. Vertical portrait composition. ' + STYLE)
HOME_B = ('A wide view from a low point near the water across ' + WORLD + ', gentle waves catching moonlight and aurora '
          'colours, a broad open stretch of calm sea in the lower two thirds for small boats to be placed later, '
          'castles far away on both shores. No boats, no people. Vertical portrait composition. ' + STYLE)


def ship(d, c):
    return ('A gorgeous fantasy DJ ship with NO SAIL (masts and rigging are fine, no big sail or panel): ' + D[d][0] + ', '
            'sailing toward the viewer on ' + WORLD + ', low camera close to the water, the hull sitting IN the sea with '
            'white splash and spray at the waterline and glossy reflections of the ship\'s lights on the dark water. On '
            'the front deck an EMPTY DJ booth with turntables, its front facing the viewer straight on, nobody there. The '
            f'ship\'s lanterns, light lines, speaker glow and trims are {COL[c]} (the owner\'s colour) with warm gold '
            f'accents, a few glowing music notes in {COL[c]}. The upper third is clear open sky (a big glowing disc will '
            'float there later). No people. Vertical portrait composition. ' + STYLE)


def island(d, c):
    return ('A small beautiful island in the centre-back on ' + WORLD + ': ' + D[d][1] + '. The plaza in the middle of '
            'the island is EMPTY (a clear open space, nothing on it - a big glowing disc will appear above it later). '
            f'Lanterns, light lines and trims are {COL[c]} (the owner\'s colour) together with warm gold. A small wooden '
            'dock on the right side with open calm water beside it where a little boat can moor. A curved lantern-lit '
            'wooden pier / boardwalk sweeps across the lower part of the picture in front. No boats, no people. Vertical '
            'portrait composition. ' + STYLE)


def mini(d, c):
    return ('A cute deformed chibi-style toy version of a DJ boat: ' + D[d][2] + ', small rounded proportions, only a '
            'little bigger than a chibi person. On its deck an EMPTY DJ booth placed ACROSS the deck with its front '
            'panel facing the viewer straight on, turntables on top, nobody aboard. Its lights, lanterns and trims are '
            f'{COL[c]} (the owner\'s colour) with gold, soft {COL[c]} glow. Three-quarter view from slightly above, the '
            'whole boat in frame and centred with margin. Plain flat light-grey background, no water, no shadow on the '
            'background. ' + STYLE)


def mini2(d, c):
    # round 2 (the first minis were 3D toys with sails, booths sideways): made FROM the design's ship picture
    return ('Turn THIS ship (the reference picture) into a CUTE DEFORMED CHIBI version of the same ship: ' + D[d][2] + ' - '
            'the same design, signature motifs, colours and lights as the reference, but short, round and chunky with big '
            'cute toy proportions, only a little bigger than a chibi person. NO SAIL. In the middle of its deck an EMPTY DJ '
            'booth whose front panel faces the viewer STRAIGHT ON, turntables on top, nobody aboard. Seen from the front, '
            'slightly from above, the bow toward the viewer and turned a little (front three-quarter view), the whole boat '
            f'in frame and centred with a clear margin. Its lights, lanterns and trims glow {COL[c]} with gold. Anime '
            'illustration style with soft cel shading and glowing lights like the reference, NOT a 3D render. Alone on a '
            'plain flat light-grey background (#C8C8C8): no water, no sea, no shadow, no glow on the background. No text, '
            'no letters, no logos.')


# the member's painting (the same words as packages/ai MERCURY_SHIP_PROMPT / MERCURY_MINI_PROMPT): the reliability check
import re  # noqa: E402
_P = open('packages/ai/src/prompts/mercuryShip.ts', encoding='utf-8').read()


def _prompt(name):
    m = re.search(name + r" =\s*((?:'[^']*'\s*\+?\s*)+);", _P)
    return ''.join(re.findall(r"'([^']*)'", m.group(1)))


LOOKS = {'fox': 'art/review/saturn/gen-tests/look-photo1-chibi.png', 'rabbit': 'art/review/saturn/gen-tests/look-photo2-chibi.png'}
FLASH = 'bytedance:seedream@5.0-flash'
KLEIN = 'runware:400@4'
KLEIN_SAME = ('Repaint THIS picture exactly: the same composition, camera, shapes, design and every object in the same '
              'place, the same painterly anime style and detail. Change ONLY the colour of the glowing lights, lanterns, '
              'light lines, glow and coloured trims to {c}; keep the gold, the sky, the sea and everything else as it is.')


CAST_MINI = (
    'Draw THIS character (the SECOND reference picture) EXACTLY as it is: the same species, creature or body (an animal, '
    'a sushi, an object stays the same thing), the same face, hair, clothes, accessories and colours. Do NOT add a hood, '
    'animal ears or sunglasses it does not have, and do not remove the ones it has. Draw it as a cute chibi DJ standing '
    'BEHIND the DJ booth of THIS mini boat (the FIRST reference picture: keep the boat exactly the same shape, motifs, '
    'colours and lights), FACING THE VIEWER, both hands on the turntables; the booth in front of it with its front panel '
    'facing the camera. The character big and cute - about half the height of the whole picture - the boat only a little '
    'bigger. Sharp clean edges, sharp details. The WHOLE boat centred with a clear margin on every side. Alone on a plain '
    'flat light-grey background (#C8C8C8): NO water, NO sea, NO sky, NO reflection, NO shadow, NO glow on the background. '
    'No text, no letters, no logos.'
)


def it(id, prompt, w, h, refs=None, cut=False):
    x = {'id': id, 'model': SB, 'prompt': prompt, 'w': w, 'h': h, 'size': [w, h], 'quality': 'medium', 'always': False}
    if refs:
        x['refs'] = refs
    if cut:
        x['cut'] = True
    return x


def base_col(d):
    return COLS[d % len(COLS)]


SAME = ('Repaint THIS EXACT picture from the reference: keep the same composition, framing, camera, shapes, design and '
        'every object in the same place; ONLY change the accent colour so the lights, glow, light lines and trims are '
        '{c} instead. ')
KINDS = {'ship': (ship, 864, 1536, False), 'island': (island, 864, 1536, False), 'mini': (mini, 1024, 1024, True)}

mode = sys.argv[1] if len(sys.argv) > 1 else 'bases'
items = []
if mode == 'bases':
    items += [it('home-a', HOME, 864, 1536), it('home-b', HOME_B, 864, 1536)]
    for d in range(len(D)):
        c = base_col(d)
        for kind, (fn, w, h, cut) in KINDS.items():
            items.append(it(f'{kind}-{d+1:02d}-{c}', fn(d, c), w, h, cut=cut))
    # drift test: the same design in another colour as text only (vs. repainted from the base)
    for d in (0, 5):
        c = 'sky'
        items.append(it(f'drift-ship-{d+1:02d}-{c}', ship(d, c), 864, 1536))
        items.append(it(f'drift-island-{d+1:02d}-{c}', island(d, c), 864, 1536))
elif mode == 'round2':
    # minis again from each ship; the Flash check of the member's scene on every ship; recolour test (GPT vs klein)
    for d in range(len(D)):
        b = base_col(d)
        items.append(it(f'mini2-{d+1:02d}-{b}', mini2(d, b), 1024, 1024, refs=[f'{OUT}/ship-{d+1:02d}-{b}.jpg'], cut=True))
        for look, ref in LOOKS.items():
            items.append({'id': f'test-{d+1:02d}-{look}', 'model': FLASH, 'prompt': _prompt('MERCURY_SHIP_PROMPT'), 'w': 1152,
                          'h': 2048, 'size': [864, 1536], 'refs': [f'{OUT}/ship-{d+1:02d}-{b}.jpg', ref], 'always': False})
    for n, c in ((1, 'sky'), (6, 'green')):
        b = base_col(n - 1)
        for kind in ('ship', 'island'):
            fn, w, h, cut = KINDS[kind]
            ref = f'{OUT}/{kind}-{n:02d}-{b}.jpg'
            items.append(it(f'rgpt-{kind}-{n:02d}-{c}', SAME.format(c=COL[c]) + fn(n - 1, c), w, h, refs=[ref]))
            items.append({'id': f'rklein-{kind}-{n:02d}-{c}', 'model': KLEIN, 'prompt': KLEIN_SAME.format(c=COL[c]), 'w': w,
                          'h': h, 'size': [w, h], 'refs': [ref], 'always': False})
elif mode == 'round3':
    # tests first (a run paints at most 40): klein's member mini on every new mini, klein recolouring a mini, an island
    # repainted from a half-size reference (cheaper input); then every ship in its other colours, text only
    for d in range(len(D)):
        b = base_col(d)
        for look, ref in LOOKS.items():
            items.append({'id': f'kmini-{d+1:02d}-{look}', 'model': KLEIN, 'prompt': _prompt('MERCURY_MINI_PROMPT'), 'w': 1024,
                          'h': 1024, 'size': [512, 512], 'refs': [f'{OUT}/mini2-{d+1:02d}-{b}.jpg', ref], 'always': False, 'cut': True})
    for n, c in ((1, 'sky'), (6, 'green')):
        b = base_col(n - 1)
        items.append({'id': f'rklein-mini-{n:02d}-{c}', 'model': KLEIN, 'prompt': KLEIN_SAME.format(c=COL[c]) + ' Plain flat light-grey background.',
                      'w': 1024, 'h': 1024, 'size': [1024, 1024], 'refs': [f'{OUT}/mini2-{n:02d}-{b}.jpg'], 'always': False, 'cut': True})
        items.append(it(f'rhalf-island-{n:02d}-{c}', SAME.format(c=COL[c]) + island(n - 1, c), 864, 1536, refs=[f'{OUT}/ref/island-{n:02d}-{b}.jpg']))
    for d in range(len(D)):
        for c in COLS:
            if c != base_col(d):
                items.append(it(f'ship-{d+1:02d}-{c}', ship(d, c), 864, 1536))
elif mode == 'production':
    # client 2026-12-06 (decided after the tests, budget ≈ ¥800): ships in their other colours as text only (only the
    # member's own colour is ever seen; the record's place is set per design); islands repainted from the design's
    # island at half size (keeps the layout the pier is measured on; GPT ¥2.2 vs ¥3.0 full size, the same picture);
    # minis recoloured by klein from the design's mini (klein kept the boat exactly; GPT ¥2.9); the cast once each
    for d in range(len(D)):
        for c in COLS:
            if c != base_col(d):
                items.append(it(f'ship-{d+1:02d}-{c}', ship(d, c), 864, 1536))
    for d in range(len(D)):
        b = base_col(d)
        for c in COLS:
            if c == b:
                continue
            items.append({'id': f'bm-{d+1:02d}-{c}', 'model': KLEIN, 'prompt': KLEIN_SAME.format(c=COL[c]) + ' Plain flat light-grey background.',
                          'w': 1024, 'h': 1024, 'size': [1024, 1024], 'refs': [f'{OUT}/mini2-{d+1:02d}-{b}.jpg'], 'always': False, 'cut': True})
    for d in range(len(D)):
        b = base_col(d)
        for c in COLS:
            if c != b:
                items.append(it(f'island-{d+1:02d}-{c}', SAME.format(c=COL[c]) + island(d, c), 864, 1536, refs=[f'{OUT}/ref/island-{d+1:02d}-{b}.jpg']))
    # the cast (apps/web/lib/player/ship.ts CAST_SCENES): their scene on Flash (like a member's), their mini on klein
    block = re.search(r'CAST_SCENES[^=]*=\s*\{(.*?)\};', open('apps/web/lib/player/ship.ts', encoding='utf-8').read(), re.S).group(1)
    cast = {k: (n, c) for k, n, c in re.findall(r'(\w+):\s*"g(\d\d)-(\w+)"', block)}
    for key, (n, c) in cast.items():
        b = base_col(int(n) - 1)
        scene = f'{OUT}/ship-{n}-{c}.jpg'
        mini_ref = f'{OUT}/mini2-{n}-{b}.jpg' if c == b else f'{OUT}/bm-{n}-{c}.jpg'
        dj = f'apps/web/public/planets/mercury-ship/dj-{key}.webp'
        import os  # noqa: E402
        who = dj if os.path.exists(dj) else f'apps/web/public/planets/sample/chibi-{key}.webp'
        items.append({'id': f'cast-{key}', 'model': FLASH, 'prompt': _prompt('MERCURY_SHIP_PROMPT'), 'w': 1152, 'h': 2048,
                      'size': [864, 1536], 'refs': [scene, who], 'always': False})
        # cmini-*: the member's words gave most of the cast a hood and sunglasses — cmini2-* says to keep them as they are
        items.append({'id': f'cmini2-{key}', 'model': KLEIN, 'prompt': CAST_MINI, 'w': 1024, 'h': 1024, 'size': [512, 512],
                      'refs': [mini_ref, f'apps/web/public/planets/sample/chibi-{key}.webp'], 'always': False, 'cut': True})
elif mode in ('colours', 'reftest'):
    only = [int(x) for x in sys.argv[2].split(',')] if len(sys.argv) > 2 else range(1, len(D) + 1)
    cols = ['sky', 'green'] if mode == 'reftest' else COLS
    kinds = sys.argv[3].split(',') if len(sys.argv) > 3 else list(KINDS)
    for n in only:
        d = n - 1
        b = base_col(d)
        for c in cols:
            if c == b:
                continue
            for kind in kinds:
                fn, w, h, cut = KINDS[kind]
                ref = f'{OUT}/{kind}-{n:02d}-{b}.jpg'
                items.append(it(f'{kind}-{n:02d}-{c}', SAME.format(c=COL[c]) + fn(d, c), w, h, refs=[ref], cut=cut))
import os  # noqa: E402
# a cut-out whose cut failed (Runware's background removal answered 500: the .jpg is there, the .png not) is painted again
redo = [x['id'] for x in items if x.get('cut') and os.path.exists(f"{OUT}/{x['id']}.jpg") and not os.path.exists(f"{OUT}/{x['id']}.png")]
q = {
    'note': '依頼主 2026-12-06：水星の絵を GPT-Image-2.5 Sunburst（medium）で一から。12デザイン × メンバーカラー10色（船の場面・島・ホームのボート）。',
    'dir': '../../../' + OUT,
    'png': False,
    'always': '',
    'quality': 'medium',
    'redo': redo,
    'ledger': OUT + '/costs.md',
    'items': items,
}
json.dump(q, open('design/merc-gpt-art-queue.json', 'w'), ensure_ascii=False, indent=1)
print(mode, len(items), 'items')
