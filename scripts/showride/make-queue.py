#!/usr/bin/env python3
"""Writes design/style-ac-showride-<planet>-queue.json: the planet's show / ride / sky pictures repainted in the AC
touch (client 2026-12-12: 見て楽しむ・旅して楽しむ・上空 at production level). Each item keeps the old picture's
composition (first reference), takes the painting style from style-ref-1 and the palette / light from the planet's
new home stage. Usage: make-queue.py mars"""
import json, os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUB = os.path.join(ROOT, 'apps/web/public')
planet = sys.argv[1] if len(sys.argv) > 1 else 'mars'
STYLE = 'design/style-ac/refs/style-ref-1.jpg'
STAGE = f'apps/web/public/ac/stage/{planet}.webp'
MOOD = {
    'mars': 'Mars: a dark neon night — deep red starry sky with red galaxy clouds, the huge red ringed planet, dark crystal spires, a polished stone plaza reflecting strong magenta and violet neon',
}[planet]

def gsize(w, h):
    r = w / h
    return (1536, 1024) if r > 1.25 else (1024, 1536) if r < 0.8 else (1024, 1024)

def has_alpha(p):
    im = Image.open(p)
    if 'A' not in im.mode:
        return False
    lo = sum(1 for v in im.getchannel('A').resize((64, 64)).getdata() if v < 200)
    return lo > 64 * 64 * 0.04

def item(path, what, kind=None, fit='fit'):
    src = os.path.join(PUB, path)
    w, h = Image.open(src).size
    cut = has_alpha(src) if kind is None else kind == 'cut'
    gw, gh = gsize(w, h)
    pid = path.replace('planets/', '').replace('/', '__').rsplit('.', 1)[0]
    head = ('The first reference picture is the old picture to repaint: keep its content, composition, shapes, proportions '
            'and placement closely (same subject, same framing, same silhouette). ')
    style = ('Repaint it in a painterly animated feature film look with thick visible brush strokes and canvas texture, '
             'the same painting style as the second reference picture, with richer light and a more mystical atmosphere. '
             f'Match the palette, light and mood of the third reference picture ({MOOD}). ')
    tail = ('Empty: no people, no characters, no creatures, no animals. No text, no letters, no numbers, no logos.')
    if cut:
        body = (f'{what} It is a cut-out element on a fully transparent background: only the object itself, nothing behind '
                'it, clean edges, no ground, no shadow box, no frame around the picture. ')
    else:
        body = f'{what} A full painted scene that fills the whole picture. '
    it = {'id': pid, 'model': 'openai:gpt-image@2.5-sunburst', 'w': gw, 'h': gh, 'size': [gw, gh],
          'refs': [f'apps/web/public/{path}', STYLE, STAGE], 'prompt': head + body + style + tail,
          'target': path, 'kind': 'cut' if cut else 'plate', 'fit': fit}
    if cut:
        it['background'] = 'transparent'
    return it

items = []
if planet == 'mars':
    S = 'planets/mars-show/'
    items += [
        item(S + 'sky-a.webp', 'The Mars drive-in theater show: the night sky over a neon crystal city, looking up a long neon avenue toward the ringed planet (portrait).'),
        item(S + 'drivein.webp', 'The Mars drive-in theater: a neon-lit open plaza with glowing floor lines where cars and riders gather to watch a giant floating screen (portrait).'),
        item(S + 'sky-b.webp', 'The same night sky over the neon crystal city, wide.'),
        item(S + 'drivein-wide.webp', 'The Mars drive-in theater plaza, wide.'),
        item(S + 'neon-haze.webp', 'A neon street haze with glowing magenta and violet bokeh lights, for a dreamy transition.'),
        item(S + 'card-drive.webp', 'A title card picture: the drive-in theater with its giant bright screen and light beams over the neon city.'),
        item(S + 'card-chase.webp', 'A title card picture: a high-speed neon chase down a glowing city highway with light trails.'),
        item(S + 'skyline-far.webp', 'The far neon crystal city skyline layer.', fit='fill'),
        item(S + 'skyline-mid.webp', 'The middle neon crystal city skyline layer with glowing towers.', fit='fill'),
    ]
    for t in 'abcdefghi':
        items.append(item(S + f'tower-{t}.webp', 'One tall dark crystal-and-metal tower of the neon city with glowing magenta and violet lights, a single standing building.'))
    for f, w in [('screen-frame', 'An ornate neon movie screen frame (the inside of the screen is empty and transparent).'),
                 ('board-a', 'An ornate neon billboard frame (the inside of the board is empty and transparent).'),
                 ('board-b', 'An ornate neon billboard frame (the inside of the board is empty and transparent).'),
                 ('board-c', 'An ornate square neon billboard frame (the inside of the board is empty and transparent).'),
                 ('sky-screen', 'A floating neon screen frame in the sky (the inside of the screen is empty and transparent).')]:
        items.append(item(S + f + '.webp', w, 'cut', fit='fill'))
    items += [
        item(S + 'arch-ring.webp', 'A glowing neon ring gate made of crystal and metal.', 'cut', fit='fill'),
        item(S + 'arch-holo.webp', 'A glowing neon arch gate over a road, made of crystal spires and a light bridge.', 'cut', fit='fill'),
        item(S + 'bridge.webp', 'A long neon sky bridge seen from the side.', 'cut', fit='fill'),
        item(S + 'ufo-back.webp', 'A sleek flying saucer (UFO) seen from behind and slightly above, a ride for one person, glowing neon rim and engines.', 'cut'),
        item(S + 'deck-front.webp', 'A long low glass-and-metal railing deck seen from the front with small glowing lamps.', 'cut', fit='fill'),
    ]
    for d in 'abcd':
        items.append(item(S + f'disc-{d}.webp', 'A small round hovering neon energy disc (a floating platform to stand on), seen from slightly above.', 'cut'))
    for m, w in [('drivein', 'An ornate empty title plate for the drive-in theater mode: film reels, a star and neon marquee lights around an empty plate (the plate itself is plain, no words).'),
                 ('ufo', 'An ornate empty title plate for the UFO ride mode: a flying saucer crest with rings and sparkles around an empty plate (the plate itself is plain, no words).')]:
        items.append(item(f'planets/mode-logos/logo-mars-{m}.webp', w, 'cut', fit='fill'))
    C = 'planets/continents/mars/'
    items.append(item(C + 'sea.webp', 'The view from high above the Mars sky: a vast night landscape of neon crystal cities and canyons far below, seen from the sky (portrait).'))
    items.append(item(C + 'me.webp', 'A small floating island seen from above at an angle (isometric): a neon crystal city block with a grand movie theater, your own place in the sky.', 'cut'))
    for g, d in [('anison', 'anime-song district with bright idol stages'), ('ballad', 'quiet romantic ballad district with soft lamps'),
                 ('chill', 'calm chill district with rooftop gardens and soft lights'), ('citypop', 'retro city-pop district with pastel neon and palm trees'),
                 ('edm', 'electronic dance district with laser lights and big speakers'), ('hiphop', 'hip-hop street district with graffiti and boom boxes'),
                 ('jazz', 'smoky jazz district with a golden old theater'), ('matsuri', 'festival district with lanterns and stalls'),
                 ('rain', 'rainy night district with reflections and umbrellas'), ('rock', 'rock district with a big concert hall and stage lights')]:
        items.append(item(C + f'{g}-land.webp', f'Standing in the Mars {d}, a movie theater at its heart, looking up at the buildings and the night sky (portrait).'))
        items.append(item(C + f'{g}-shore.webp', f'The street leading into the Mars {d}, wet reflective ground, looking up toward its glowing buildings (portrait).'))
        items.append(item(C + f'{g}-sky.webp', f'A small floating island seen from above at an angle (isometric): the Mars {d} with its movie theater.', 'cut'))

q = {'png': False, 'always': 'No text, no labels, no letters, no numbers, no logos.', 'ledger': 'design/style-ac/costs.md',
     'note': f'依頼主 2026-12-12：{planet} の見て楽しむ・旅して楽しむ・上空の絵を、新しいホームと同じ AC のタッチで本番レベルに（基準の星）。',
     'dir': f'../../../design/style-ac/showride/{planet}', 'quality': 'medium', 'maxYen': 330, 'expectYen': 6, 'redo': [], 'items': items}
out = os.path.join(ROOT, f'design/style-ac-showride-{planet}-queue.json')
json.dump(q, open(out, 'w'), ensure_ascii=False, indent=1)
print(out, len(items), sum(1 for i in items if i['kind'] == 'cut'), 'cut')
