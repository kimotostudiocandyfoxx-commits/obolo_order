#!/usr/bin/env python3
"""Writes design/style-ac-showride2-<planet>-queue.json: the planet's watch / ride / sky pictures repainted ONCE with the
AC level-up method (design/style-ac/levelup/notes.md, client 2026-12-12): the current picture is the FIRST reference
(composition, layout, colours kept), the ad film's approved people-free location frames are the style references, and
the LOOK_AC prompt goes in full — ① (blockbuster) for scenes, ② (calm) for cut-out objects and frames. Medium quality.
Rooms are painted once per type (one colour as the base); the other colours are made from it in code (build2.py).
Usage: make-queue2.py <planet>"""
import json, os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUB = os.path.join(ROOT, 'apps/web/public')
planet = sys.argv[1]
REFS = ['design/style-ac/levelup/ref/loc-city.jpg', 'design/style-ac/levelup/ref/loc-classroom.jpg']
LOOK1 = ('Painterly animated feature film look (like a moving oil/gouache painting: clearly visible brush strokes and canvas texture, '
         'simplified bold shapes, minimal line art, rich warm-cool painterly colour) COMBINED WITH blockbuster cinematography: '
         'wide-angle lens with strong perspective, dramatic camera angle, intense golden backlight with volumetric light shafts and '
         'floating dust, deep shadows with warm bounce light, atmospheric depth, painted lens flare, foreground elements framing the '
         'shot, the composition of a movie poster. Camera never lower than her knees and never looks up her skirt; tasteful, dignified framing. ')
LOOK2 = ('Painterly animated feature film look, exactly like the style reference frames: a moving oil/gouache painting with clearly '
         'visible brush strokes and canvas texture, simplified bold shapes, minimal line art, rich warm-cool painterly colour, warm '
         'golden key light with soft bounce. Clearly an illustration, never a photograph. ')
HEAD = ('The FIRST reference image is the picture to repaint: keep its composition, layout, every object and its position, the camera '
        'angle and the proportions exactly, and keep its colour scheme; repaint it completely in the look of the OTHER reference frames. '
        'Take only the painting style from them — no city, no classroom, no streets, no school furniture, no buildings or objects from them. ')
END = 'No text, no labels, no letters, no numbers, no logos.'
MOOD = {
    'saturn': 'Saturn: a pastel rainbow-ringed sky, a giant vinyl record floor, floating marble terraces and waterfalls, warm golden dusk light',
    'jupiter': 'Jupiter: a giant enchanted forest with an ancient tree, glowing mushrooms and lanterns, floating islands with waterfalls, the banded planet Jupiter in a starry dusk sky',
    'mercury': 'Mercury: a night sea under a vivid green-violet aurora and a big golden moon, castle towns glowing on the far shores, music in the air',
    'venus': 'Venus: a golden sea of clouds at sunset, floating cloud islands and radio towers, warm glowing light',
    'neptune': 'Neptune: deep underwater, light rays from the shimmering surface far above, coral, glowing jellyfish and bubbles of many sizes',
    'pluto': 'Pluto: a snowy night under an aurora, snow-covered pines, a cosy glowing library house, floating open books and stars',
    'uranus': 'Uranus: a bright pastel sky with a huge ringed planet, hot-air balloons, a fashion street of boutiques and lamps',
    'mars': 'Mars: a dark neon night — deep red starry sky with red galaxy clouds, the huge red ringed planet, dark crystal spires, a polished stone plaza reflecting strong magenta and violet neon',
}[planet]
COLOURS = ['black', 'blue', 'green', 'orange', 'pink', 'purple', 'red', 'sky', 'white', 'yellow']

def gsize(w, h):
    r = w / h
    return (1536, 1024) if r > 1.25 else (1024, 1536) if r < 0.8 else (1024, 1024)

def has_alpha(p):
    im = Image.open(p)
    if 'A' not in im.mode:
        return False
    lo = sum(1 for v in im.getchannel('A').resize((64, 64)).getdata() if v < 200)
    return lo > 64 * 64 * 0.04

def human(path):
    n = os.path.basename(path).rsplit('.', 1)[0]
    return n.replace('-', ' ')

def item(path, what=None, fit='fit', room=None):
    src = os.path.join(PUB, path)
    w, h = Image.open(src).size
    cut = has_alpha(src)
    gw, gh = gsize(w, h)
    pid = path.replace('planets/', '').replace('/', '__').rsplit('.', 1)[0]
    what = what or f'A picture from the {planet} show ({human(path)}).'
    if cut:
        body = (f'{what} Repaint only the object itself on a fully transparent background: nothing behind it, clean edges, no ground, '
                'no shadow box, no frame around the picture; any empty window or screen inside it stays empty and transparent. ')
        prompt = HEAD + LOOK2 + body + f'Palette and light of {MOOD}. Empty: no people. ' + END
    else:
        body = f'{what} A full painted scene that fills the whole picture, looking up, mystical. '
        prompt = HEAD + LOOK1 + body + f'{MOOD}. No people. ' + END
    it = {'id': pid, 'model': 'openai:gpt-image@2.5-sunburst', 'w': gw, 'h': gh, 'size': [gw, gh],
          'refs': [f'apps/web/public/{path}'] + REFS, 'prompt': prompt, 'always': False,
          'target': path, 'kind': 'cut' if cut else 'plate', 'fit': fit}
    if cut:
        it['background'] = 'transparent'
    if room:
        it['room'] = room
    return it

def folder(d, skip=()):
    out = []
    for f in sorted(os.listdir(os.path.join(PUB, d))):
        if f.endswith('.webp') and not any(s in f for s in skip):
            out.append(item(f'{d}/{f}'))
    return out

def continents(p):
    out = []
    for f in sorted(os.listdir(os.path.join(PUB, f'planets/continents/{p}'))):
        if not f.endswith('.webp'):
            continue
        n = f.rsplit('.', 1)[0]
        g, _, kind = n.rpartition('-')
        if n == 'sea':
            what = f'The view from high above the {planet} sky: a vast night-or-dusk landscape far below, seen from the sky (portrait).'
        elif n == 'me':
            what = 'A small floating island seen from above at an angle (isometric): your own place in the sky.'
        elif kind == 'sky':
            what = f'A small floating island seen from above at an angle (isometric): the "{g}" district of {planet}.'
        elif kind == 'land':
            what = f'Standing in the "{g}" district of {planet}, looking up at its buildings and the sky (portrait).'
        else:
            what = f'The way leading into the "{g}" district of {planet}, looking up toward it (portrait).'
        out.append(item(f'planets/continents/{p}/{f}', what))
    return out

def rooms(d, prefix=''):
    out = []
    types = sorted({f.split('-')[-2] if prefix else f.split('-')[0] for f in os.listdir(os.path.join(PUB, d)) if f.endswith('.webp')})
    for t in types:
        base = f'{d}/{prefix}{t}-purple.webp'
        out.append(item(base, f'A cosy room of your own on {planet} (room type {t}), the inside of a room seen in one picture.',
                        room={'dir': d, 'prefix': f'{prefix}{t}-', 'colours': COLOURS}))
    return out

L = lambda p, ms: [item(f'planets/mode-logos/logo-{p}-{m}.webp', 'An ornate empty title plate for a show mode (the plate itself is plain, no words).', fit='fill') for m in ms]
items = []
if planet == 'saturn':
    items += folder('planets/saturn') + folder('planets/saturn/race') + L('saturn', ['cypher', 'race'])
    items += [item('planets/sky-jump/saturn-ramp.webp')] + continents('saturn') + rooms('planets/rooms/saturn')
elif planet == 'jupiter':
    items += folder('planets/jupiter') + folder('planets/jupiter/show') + L('jupiter', ['party', 'trip'])
    items += continents('jupiter') + rooms('planets/rooms/jupiter')
elif planet == 'mercury':
    items += [item('planets/mercury-ship/hop-boat.webp')] + folder('planets/ships') + L('mercury', ['islands', 'parade'])
    items += [item('planets/sky-jump/mercury-circle.webp'), item('planets/sky-jump/mercury-wing.webp')] + continents('mercury')
elif planet == 'venus':
    items += folder('planets/venus-show') + L('venus', ['dial', 'surf']) + continents('venus') + rooms('planets/rooms/venus')
elif planet == 'neptune':
    items += folder('planets/neptune-show') + L('neptune', ['aquarium', 'dive']) + [item('planets/sky-jump/neptune-whale.webp')]
    items += continents('neptune') + rooms('planets/rooms/neptune')
elif planet == 'pluto':
    items += folder('planets/pluto-show') + folder('planets/pluto-book') + L('pluto', ['meteor', 'sled'])
    items += [item('planets/sky-jump/pluto-skijump.webp')] + continents('pluto') + rooms('planets/rooms/pluto')
elif planet == 'uranus':
    items += folder('planets/uranus-show') + folder('planets/uranus-walk') + L('uranus', ['runway', 'walk'])
    items += continents('uranus') + rooms('planets/rooms/uranus')
elif planet == 'mars':
    items += folder('planets/mars-show', skip=('beams',)) + L('mars', ['drivein', 'ufo']) + continents('mars')
    items += rooms('planets/mars-room', prefix='room-')

q = {'png': False, 'always': '', 'ledger': 'design/style-ac/costs.md', 'quality': 'medium',
     'note': f'依頼主 2026-12-12：{planet} の見て楽しむ・旅して楽しむ・上空を、AC レベルアップの作り方（広告の手本＋①②全文、塗りなおし1回）で。',
     'dir': f'../../../design/style-ac/showride2/{planet}', 'maxYen': round(len(items) * 6.5), 'expectYen': 5, 'redo': [], 'items': items}
out = os.path.join(ROOT, f'design/style-ac-showride2-{planet}-queue.json')
json.dump(q, open(out, 'w'), ensure_ascii=False, indent=1)
print(planet, len(items), 'items', sum(1 for i in items if i['kind'] == 'cut'), 'cut')
