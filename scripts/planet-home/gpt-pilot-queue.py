#!/usr/bin/env python3
"""GPT-Image-2.5 Sunburst pilot (client 2026-12-06): Mars and Mercury art painted from scratch on GPT, to measure the
real cost per picture (medium vs high) and the quality before mass production. Nothing is wired into the app.

Mars: 2 home backgrounds (low, wide, cinematic angle), 8 member riders on a thin translucent glowing disc in the
member's colour (fox / rabbit sample looks only, cut out), 2 theater rooms x 2 member colours.
Mercury: 1 night-sea home, 1 island x 2 colours, 1 sail-less ship sea scene x 2 colours.
Writes design/gpt-pilot-art-queue.json (run: Actions "UI art", queue=design/gpt-pilot-art-queue.json).
"""
import json

SB = 'openai:gpt-image@2.5-sunburst'
S = 'design/cast/gpt-test/src'

# the day-2 palette (packages/shared/src/lookGachaData.ts GACHA_PALETTE)
COL = {
    'red': 'bright strawberry red', 'orange': 'warm tangerine orange', 'yellow': 'sunny lemon yellow',
    'green': 'fresh leaf green', 'sky': 'clear sky blue', 'blue': 'deep royal blue', 'purple': 'rich violet purple',
    'pink': 'soft candy pink', 'white': 'pure snowy white', 'black': 'deep ink black',
}

STYLE = ('Polished semi-realistic anime key-art illustration, high-end anime film / game cinematic quality, rich '
         'painterly lighting, NOT photoreal. No text, no letters, no logos, no watermark.')

MARS_WORLD = ('a near-future city on Mars at dusk-into-night: a dark red-violet sky with stars and drifting crimson '
              'clouds, a huge red ringed planet low on the horizon, slender glowing crystal spires and needle towers, '
              'layered terraces of a city glittering with violet and pink light lines, red rock cliffs at the sides')

MARS_HOME = ('A dramatic LOW, WIDE, CINEMATIC camera angle looking slightly up across ' + MARS_WORLD + '. The camera is '
             'low over the city so the spires tower up dramatically. The upper two thirds is open dark sky with depth '
             'and a few faint glowing rings far away, kept calm and uncluttered so performers on floating discs can be '
             'placed there later; the city and cliffs fill the lower third and the sides. No people, no vehicles, no '
             'UFOs. Vertical portrait composition. ' + STYLE)

MARS_HOME_B = ('A dramatic LOW, WIDE, CINEMATIC angle from a dark rocky ridge looking out over ' + MARS_WORLD + ', a '
               'wide boulevard of light running toward a central crystal tower, mist in the valleys, the big red '
               'planet rising behind the tower. The upper sky is open and calm for performers on floating discs to be '
               'placed later. No people, no vehicles, no UFOs. Vertical portrait composition. ' + STYLE)


def rider(look, colour):
    return ('Draw THE CHARACTER from the reference picture as a stylish NEAR-REALISTIC ADULT (about 7-8 heads tall, '
            'tall and slim, NOT chibi) standing confidently and performing (one arm raised, a cool stage pose) on a '
            'THIN, SMART, SEMI-TRANSPARENT CIRCULAR DISC that floats in the air: a slim translucent glass-like '
            f'platform only a few centimetres thick with a softly glowing {COL[colour]} rim and a faint {COL[colour]} '
            'light underneath, minimal and elegant, NOT a big saucer. Keep the character\'s identity exactly: the same '
            'face, hood, ears, sunglasses, hair, AND their OWN OUTFIT and its colours from the reference (do not turn it '
            'into a generic suit); add only small near-future touches (thin glowing seams). Seen from a LOW camera angle '
            'slightly below and in front (looking up a little, three-quarter view), full body and the whole disc in '
            'frame, centred, with empty margin around. Plain flat light-grey background, nothing else in the picture, no '
            'shadow on the background. ' + STYLE)


def room(design, colour):
    c = COL[colour]
    base = {
        'a': ('a floating crystal amphitheater high above ' + MARS_WORLD + ': curved tiers of translucent crystal '
              'seats, slender crystal arches, light ribbons'),
        'b': ('an orbital glass lounge drifting above ' + MARS_WORLD + ': a sleek open deck with a low curved glass '
              'railing, floating light orbs, elegant futuristic architecture'),
    }[design]
    return ('A personal sky theater room on Mars: ' + base + '. In the centre, facing the viewer straight on, ONE large '
            'perfectly SQUARE blank dark screen in a refined frame (the screen surface itself is plain dark, nothing on '
            f'it). The room\'s accent lights, frame glow, light ribbons and trims are {c} (the owner\'s colour), woven '
            'naturally into the design together with the warm Mars glow. Around the lower half, empty air along a '
            'gentle arc where small square framed posters will float later (keep it clear, no posters drawn). On one '
            'side, an empty glowing spot in the air where a small disc can hover. No people. Vertical portrait '
            'composition, straight-on, the square screen in the upper middle. ' + STYLE)


MERC_WORLD = ('a fantasy night sea: shimmering aurora ribbons in green, teal and violet, a big full moon, a deep blue '
              'glittering sea with light reflections, distant softly lit fairy-tale castles on both shores, stars')

MERC_HOME = ('A wide calm view across ' + MERC_WORLD + '. The open sea in the middle and lower half is calm and empty '
             'so small boats can be placed later; castles on the left and right shores, the moon and aurora above. No '
             'boats, no people. Vertical portrait composition. ' + STYLE)


def island(colour):
    c = COL[colour]
    return ('A small beautiful island in the centre-back on ' + MERC_WORLD + '. The island has an elegant open plaza in '
            'its middle that is EMPTY (nothing on it, a clear open space - a big glowing disc will appear above it '
            f'later), lanterns and decorations whose lights and trims are {c} (the owner\'s colour) together with warm '
            'gold, a small wooden dock on one side with open water beside it where a little boat can moor, and a '
            'curved lantern-lit wooden pier / boardwalk sweeping across the lower part of the picture in front. No '
            'boats, no people, no text. Vertical portrait composition. ' + STYLE)


def ship(colour):
    c = COL[colour]
    return ('A gorgeous fantasy DJ ship with NO SAIL (masts and rigging are fine, no big sail or panel) sailing toward '
            'the viewer on ' + MERC_WORLD + ', low camera close to the water, the hull sitting IN the sea with white '
            'splash and spray at the waterline and glossy reflections of the ship\'s lights on the dark water. On the '
            'front deck an EMPTY DJ booth with turntables, its front facing the viewer, nobody there. The ship\'s '
            f'lanterns, light lines, speaker glow and trims are {c} (the owner\'s colour) with warm gold accents, '
            f'glowing sound-wave lines and a few music notes in {c}. The upper third is clear open sky (a big glowing '
            'disc will float there later). No people. Vertical portrait composition. ' + STYLE)


def it(id, prompt, w, h, refs=None, quality='medium', cut=False):
    x = {'id': id, 'model': SB, 'prompt': prompt, 'w': w, 'h': h, 'size': [w, h], 'quality': quality, 'always': False}
    if refs:
        x['refs'] = refs
    if cut:
        x['cut'] = True
    return x


items = [
    it('mars-home-a', MARS_HOME, 864, 1536),
    it('mars-home-a-high', MARS_HOME, 864, 1536, quality='high'),
    it('mars-home-b', MARS_HOME_B, 864, 1536),
]
for look, cols in [('fox', ['red', 'sky', 'purple', 'yellow']), ('rabbit', ['pink', 'blue', 'green', 'white'])]:
    for c in cols:
        items.append(it(f'mars-rider-{look}-{c}', rider(look, c), 1024, 1536, refs=[f'{S}/look-{look}-standee.jpg'], cut=True))
items.append(it('mars-rider-fox-red-high', rider('fox', 'red'), 1024, 1536, refs=[f'{S}/look-fox-standee.jpg'], quality='high', cut=True))
for d, cols in [('a', ['purple', 'sky']), ('b', ['red', 'green'])]:
    for c in cols:
        items.append(it(f'mars-room-{d}-{c}', room(d, c), 864, 1536))
items += [
    it('merc-home', MERC_HOME, 864, 1536),
    it('merc-island-pink', island('pink'), 864, 1536),
    it('merc-island-blue', island('blue'), 864, 1536),
    it('merc-ship-yellow', ship('yellow'), 864, 1536),
    it('merc-ship-purple', ship('purple'), 864, 1536),
]

q = {
    'note': '依頼主 2026-12-06：水星と火星の絵を GPT-Image-2.5 Sunburst で一から作る前の試し（本当の値段と質を見る。medium と high の差も）。サンプルの姿はキツネとウサギだけ。アプリには入れない。',
    'dir': '../../../design/cast/gpt-pilot',
    'png': False,
    'always': '',
    'quality': 'medium',
    'redo': [],
    'ledger': 'design/cast/gpt-pilot/costs.md',
    'items': items,
}
json.dump(q, open('design/gpt-pilot-art-queue.json', 'w'), ensure_ascii=False, indent=1)
print(len(items), 'items')
