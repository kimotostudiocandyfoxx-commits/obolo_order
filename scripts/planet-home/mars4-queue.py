#!/usr/bin/env python3
"""
Mars on GPT-Image-2.5 Sunburst (client 2026-12-06: Mars and Mercury a cut above the other planets, all their art painted
FROM SCRATCH on GPT, medium quality; pilot design/cast/gpt-pilot). Mars only here — Mercury is another queue.

  home-a, home-b     the home: a dramatic low, wide, cinematic angle over the red-violet crystal city (the client's
                     reference: performers on thin glowing discs floating over the city), open sky for the riders
  sky-a, sky-b       the sky view: the city seen from high above
  room-<d>-<colour>  8 theater room designs x the 10 member colours (the day-2 palette, GACHA_PALETTE): the colour woven
                     into the room from the start (frame, light ribbons, trims) so people can tell each other's rooms by it
  rider-<cast>       the residents / KIMORIN⭐︎ / MIKIE⭐︎ / MISAKO⭐︎ on their thin glowing disc, once each, cut out

Members' riders are painted per member and look by the API (apps/api look.ufo, MARS_RIDER_PROMPT) with the same words.
Writes design/mars4-art-queue.json (run: Actions "UI art", queue=design/mars4-art-queue.json). Never a member photo.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'design/mars4-art-queue.json'
DIR = 'design/cast/mars4'
SB = 'openai:gpt-image@2.5-sunburst'

# the day-2 palette (packages/shared/src/lookGachaData.ts GACHA_PALETTE) as light colours
COL = {
    'red': 'bright strawberry red', 'orange': 'warm tangerine orange', 'yellow': 'sunny lemon yellow',
    'green': 'fresh leaf green', 'sky': 'clear sky blue', 'blue': 'deep royal blue', 'purple': 'rich violet purple',
    'pink': 'soft candy pink', 'white': 'pure snowy white', 'black': 'obsidian black with cool silver-white edge light',
}

STYLE = ('Polished semi-realistic anime key-art illustration, high-end anime film / game cinematic quality, rich painterly '
         'lighting, intricate detail, NOT photoreal, NOT a 3D render. No text, no letters, no logos, no watermark, no UI.')

WORLD = ('a near-future city on Mars at night: a dark red-violet sky full of stars and drifting crimson clouds, a huge red '
         'ringed planet low on one side, slender glowing crystal spires and needle towers, layered terraces of a vast city '
         'glittering with violet and pink light lines, dark red rock cliffs at the sides')

HOME_A = ('A dramatic LOW, WIDE, CINEMATIC camera angle, the camera low over the city looking slightly UP across ' + WORLD +
          ', the spires towering up dramatically at the sides and far behind, a glowing grid of light-lines on the city '
          'floor rushing toward the horizon in perspective. The upper two thirds is open dark sky with depth, kept calm '
          'and uncluttered (performers standing on thin floating discs will be placed there later). No people, no '
          'vehicles, no UFOs, no discs. Vertical portrait composition. ' + STYLE)
HOME_B = ('A dramatic LOW, WIDE, CINEMATIC angle from a dark rocky ledge just above the city, looking slightly UP across '
          + WORLD + ', a wide boulevard of light running toward a central crystal tower, the big red planet rising behind '
          'it, mist in the valleys. The upper two thirds is open calm sky for performers on thin floating discs to be '
          'placed later. No people, no vehicles, no UFOs, no discs. Vertical portrait composition. ' + STYLE)
SKY_A = ('The same near-future Mars city seen from HIGH ABOVE at night, looking down: ' + WORLD + ' — glowing violet and '
         'pink light-line avenues converging on a central crystal tower, canyons and terraces, faint glowing rings far '
         'below. Calm, readable as a map, no text. Vertical portrait composition. ' + STYLE)
SKY_B = ('A high bird\'s-eye view at night over ' + WORLD + ', crystal spires seen from above casting long light, '
         'luminous avenues weaving between red canyons, the edge of the red planet glowing at the top. Calm, readable '
         'as a map, no text. Vertical portrait composition. ' + STYLE)

# the 8 theater room designs (= Mercury's island: the person's room where their video works are shown)
ROOMS = [
    ('a', '水晶の円形劇場', 'a floating crystal amphitheater high above the city: curved tiers of translucent crystal, slender crystal arches rising around the screen'),
    ('b', 'ガラスの軌道ラウンジ', 'an orbital glass lounge drifting above the city: a sleek open deck, a low curved glass railing, floating light orbs, elegant futuristic architecture'),
    ('c', '星の天文ドーム', 'an open observatory dome of slender ribs and star-chart glass, the night sky and the ringed planet seen through it'),
    ('d', '光の輪のステージ', 'a stage on a great floating halo ring of light above the clouds, smaller rings orbiting the screen'),
    ('e', '黒曜石の神殿', 'a floating temple of black obsidian and polished stone with tall pillars and glowing carved lines'),
    ('f', '鏡の湖のテラス', 'a terrace over a mirror-still sky lake that reflects the screen and the planet, crystal pillars rising from the water'),
    ('g', '空中庭園のシアター', 'a floating garden island with sculpted trees and lantern strings, futuristic glass pavilions around the screen'),
    ('h', 'ネオンのスカイデッキ', 'a sleek sky-club deck of black glass and chrome, speaker towers and light bars on both sides of the screen'),
]
LAYOUT = ('COMPOSITION (vertical 9:16, important): centred in the upper middle, ONE big perfectly SQUARE (1:1, exactly as tall as it is wide, NOT a wide rectangle) cinema screen '
          'facing the viewer straight on (about 60% of the picture width, its top edge about 18% from the top), its '
          'surface BLANK, UNLIT and NEAR-BLACK, nothing on it, in a refined glowing frame. The lower third: a gently '
          'curved glowing walkway / light rail sweeping across in front of the screen, with clear open air above it '
          '(small square framed posters will float there later, so draw none). On the RIGHT side, from mid height down to '
          'the walkway, open air with nothing in it (a performer on a thin disc will hover there). No people.')


def room(ja_desc: str, colour: str) -> str:
    c = COL[colour]
    return (f'A breathtaking personal sky theater room on Mars: {ja_desc}, high above {WORLD}. The room\'s accent lights, '
            f'the screen\'s frame glow, the light ribbons, the walkway\'s light and the trims are {c} — the owner\'s colour, '
            f'clearly the main accent colour of the room, woven naturally into the design together with the warm Mars glow. '
            + LAYOUT + ' ' + STYLE)


# client 2026-12-06 (mars5): the first riders read almost straight-on — a worm's-eye camera, clearly from below
LOW_CAMERA = ('a dramatic WORM\'S-EYE VIEW: the camera is BELOW the disc, looking steeply UP at the performer (about 30-40 '
              'degrees upward). We see the UNDERSIDE of the disc as a glowing ellipse seen from beneath (its bottom face, not '
              'its top), strong upward perspective and foreshortening: the boots and legs large and close, the head smaller and '
              'higher, the figure TOWERING heroically against the sky, three-quarter view.')

RIDER = ('Draw THE CHARACTER from the reference picture as a stylish performer standing confidently on a THIN, SMART, '
         'SEMI-TRANSPARENT CIRCULAR DISC that floats in the air: a slim glass disc only a few centimetres thick with a '
         'CRISP, BRIGHT, GLOWING {c} RIM (a clear unbroken glowing ellipse) and a faint {c} glow inside and underneath, '
         'minimal and elegant, NOT a big saucer. {body} Keep the character\'s identity exactly: the same face, hood, ears, '
         'sunglasses, hair, AND their OWN OUTFIT and its colours from the reference (do not turn it into a generic suit); '
         'add only small near-future touches (thin glowing seams in {c}). One arm raised, a cool stage pose. CAMERA: '
         + LOW_CAMERA + ' Full body and the whole '
         'disc in frame, centred, empty margin all around. Plain flat light-grey background (#C8C8C8), nothing else in the '
         'picture, no shadow on the background. ' + STYLE)
HUMAN = 'A NEAR-REALISTIC ADULT (about 7-8 heads tall, tall and slim, NOT chibi).'
CREATURE = ('A non-human character stays EXACTLY the same creature (the same shape, species, face and colours), just drawn '
            'big, cool and stylish in this polished semi-realistic style.')

# the cast: (reference, colour, human?)
CAST = {
    'kimorin': ('apps/web/public/onboarding/kimorin-sun.webp', 'yellow', True),
    'mikie': ('apps/web/public/onboarding/mikie.webp', 'pink', True),
    'misako': ('apps/web/public/onboarding/misako.webp', 'red', True),
    'monban': ('apps/web/public/planets/mercury-ship/dj-monban.webp', 'purple', True),
    'croco': ('apps/web/public/planets/mercury-ship/dj-croco.webp', 'yellow', False),
    'onimonk': ('apps/web/public/planets/mercury-ship/dj-onimonk.webp', 'orange', False),
    'freezy': ('apps/web/public/planets/mercury-ship/dj-freezy.webp', 'sky', False),
    'kaiser': ('apps/web/public/planets/mercury-ship/dj-kaiser.webp', 'green', False),
    'bossg': ('apps/web/public/planets/mercury-ship/dj-bossg.webp', 'orange', False),
    'longg': ('apps/web/public/planets/mercury-ship/dj-longg.webp', 'blue', False),
    'hatg': ('apps/web/public/planets/mercury-ship/dj-hatg.webp', 'pink', False),
    'hipokin': ('apps/web/public/planets/mercury-ship/dj-hipokin.webp', 'purple', False),
    'gari': ('apps/web/public/planets/mercury-ship/dj-gari.webp', 'pink', False),
    'ebi': ('apps/web/public/planets/mercury-ship/dj-ebi.webp', 'red', False),
    'uni': ('apps/web/public/planets/mercury-ship/dj-uni.webp', 'orange', False),
    'ika': ('apps/web/public/planets/mercury-ship/dj-ika.webp', 'white', False),
    'shari': ('apps/web/public/planets/mercury-ship/dj-shari.webp', 'white', False),
    'kani': ('apps/web/public/planets/mercury-ship/dj-kani.webp', 'red', False),
    'brother': ('apps/web/public/planets/mercury-ship/dj-brother.webp', 'orange', False),
    'sister': ('apps/web/public/planets/mercury-ship/dj-sister.webp', 'pink', False),
    'sapon': ('apps/web/public/planets/mercury-ship/dj-sapon.webp', 'sky', False),
}


def rider(colour: str, human: bool = True) -> str:
    return RIDER.format(c=COL[colour], body=HUMAN if human else CREATURE)


def it(id, prompt, w, h, refs=None, cut=False, ja=None):
    x = {'id': id, 'model': SB, 'prompt': prompt, 'w': w, 'h': h, 'size': [w, h], 'quality': 'medium', 'always': False}
    if ja:
        x['ja'] = ja
    if refs:
        x['refs'] = refs
    if cut:
        x['cut'] = True
    return x


def main() -> None:
    items = [it('home-a', HOME_A, 864, 1536), it('home-b', HOME_B, 864, 1536), it('sky-a', SKY_A, 864, 1536), it('sky-b', SKY_B, 864, 1536)]
    for k, (ref, c, human) in CAST.items():
        items.append(it(f'rider-{k}', rider(c, human), 1024, 1536, refs=[ref], cut=True))
    # the members' look (sample looks only, never a member photo): what the API paints per member
    items.append(it('member-fox-sky', rider('sky'), 1024, 1536, refs=['design/cast/gpt-test/src/look-fox-standee.jpg'], cut=True))
    items.append(it('member-rabbit-black', rider('black'), 1024, 1536, refs=['design/cast/gpt-test/src/look-rabbit-standee.jpg'], cut=True))
    for d, ja, desc in ROOMS:
        for c in COL:
            items.append(it(f'room-{d}-{c}', room(desc, c), 864, 1536, ja=ja))
    q = {
        'note': '依頼主 2026-12-06：火星を GPT-Image-2.5 Sunburst（medium）で一から。ホーム2・上空2・シアタールーム8デザイン×メンバーカラー10色・住人の乗る人（薄い光る円盤、下からの角度）。実行：Actions の「UI art」を queue=design/mars4-art-queue.json。',
        'dir': f'../../../{DIR}', 'png': False, 'always': '', 'quality': 'medium', 'redo': [], 'ledger': f'{DIR}/costs.md',
        'items': items,
    }
    OUT.write_text(json.dumps(q, ensure_ascii=False, indent=1) + '\n')
    print(len(items), 'items')


if __name__ == '__main__':
    main()
