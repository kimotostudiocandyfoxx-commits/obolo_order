#!/usr/bin/env python3
"""
Mars rebuild, phase 2 (client 2026-12-05): the decided home (home-1) and sky (sky-2) from phase 1, and NEW art:

  room-01..18   theater rooms (= Mercury's island: the place a person's video works are shown) — flying theater rooms in
                the near-future Mars style, each with a big blank SQUARE screen facing the viewer (unlit, near-black, so
                the app can find it), a curved glowing light rail in the lower part where the person's works float as
                square framed posters (drawn by the app), and open sky on one side where their UFO hovers. Seedream Pro.
  cast-<who>    the residents / KIMORIN / MIKIE / MISAKO performing on their own UFO (catalog ufo-NN), Flash, cut.

Writes design/mars3-art-queue.json (pictures in design/cast/mars3/). Never a member photo.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'design/mars3-art-queue.json'
DIR = 'design/cast/mars3'
PRO = 'bytedance:seedream@5.0-pro'
FLASH = 'bytedance:seedream@5.0-flash'

TOUCH = (
    'Rich painterly anime feature-film background illustration, intricate detail, cinematic lighting, luminous, magical '
    'and thrilling, the touch of a high-end Japanese anime film. NOT photoreal, NOT a 3D render, NOT glossy CG. No people, '
    'no characters, no text, no letters, no logos, no UI.'
)
MARS = (
    'High above a near-future city on Mars at dusk turning into night: the sky from deep red-orange at the horizon through '
    'magenta to violet and indigo above, a huge ringed planet in the sky, slender glowing crystal spires of the city far '
    'below, glowing light-lines in the city, stars.'
)
LAYOUT = (
    'COMPOSITION (portrait 9:16, important): in the upper-middle of the picture, centred, a BIG SQUARE cinema screen facing '
    'the viewer straight on (a perfect square, about 60% of the picture width), its surface BLANK, UNLIT and NEAR-BLACK '
    '(nothing shown on it), held in a beautiful glowing frame that belongs to this room. In the lower third, a gently '
    'curved glowing light rail / floating walkway of light sweeping from left to right in an arc in front of the screen, '
    'with open air above it (the works will float there as framed posters, so leave that band clear and uncluttered). On '
    'the right side at mid height, open sky with nothing in it (a small flying stage will hover there).'
)
ROOMS = [
    ('room-01', '水晶の円形劇場', 'A floating amphitheater carved of rose-and-violet crystal hovering among the crystal spires, faceted crystal arches around the screen, crystal shards orbiting slowly.'),
    ('room-02', '雲の上の輪のシネマ', 'An open-air cinema on a huge glowing halo ring floating above a sea of pink dusk clouds, the ring of light circling the screen.'),
    ('room-03', '星の天文ドーム', 'A starlit observatory dome open to the sky, brass telescopes and star charts glowing on the dome ribs, the dome framing the screen.'),
    ('room-04', 'ネオンの空中クラブ', 'A neon sky-club screening deck: black glass floor with magenta and cyan neon lines, speaker towers pulsing with light on both sides of the screen.'),
    ('room-05', '浮かぶ庭のシアター', 'A floating garden theater: a small island of grass and glowing flowers hanging in the sky, strings of warm lanterns draped around the screen, vines with light.'),
    ('room-06', '鏡の湖のステージ', 'A stage floating over a mirror-like sky lake that reflects the screen and the ringed planet, ripples of light, crystal pillars rising from the water.'),
    ('room-07', '軌道のガラスの泡', 'A transparent glass bubble room in orbit, the ringed planet huge behind it, thin silver structure, soft glowing panels around the screen.'),
    ('room-08', 'ホログラムのパビリオン', 'A holographic pavilion made of floating translucent light panels and wireframe arches in cyan and violet, half real, half hologram.'),
    ('room-09', '金のオペラ桟敷', 'A golden opera box on a floating ring: gilded balconies, red velvet curtains drawn open around the screen, crystal chandeliers, luxurious.'),
    ('room-10', '赤い砂の峡谷アリーナ', 'A red-sand canyon arena floating on a mesa, glowing light-lines carved into the rust-red rock, ancient Martian stone arches around the screen.'),
    ('room-11', '光の花びらの舞台', 'A stage inside a giant blooming flower of glowing pink-white light petals floating in the sky, petals curving up around the screen.'),
    ('room-12', '月の銀細工ホール', 'A hall of silver filigree shaped like a crescent moon, hanging lanterns, soft moonlight glow, the filigree crescent framing the screen.'),
    ('room-13', 'オーロラのテラス', 'A floating terrace under sweeping magenta and violet aurora ribbons, thin glass railings, the aurora curling around the screen.'),
    ('room-14', '宇宙船の展望デッキ', 'The observation deck of a sleek starship: curved white panels, blue light strips, a huge panoramic window to space behind the screen.'),
    ('room-15', 'プラズマの塔', 'The glowing top of a tall crystal tower, a swirling ring of violet plasma and small lightning arcs around the screen, dramatic.'),
    ('room-16', '音の波の円盤', 'A floating disc stage ringed by concentric rings of glowing sound waves and tall equalizer bars of light rising around the screen.'),
    ('room-17', '火と黒曜石の神殿', 'A black obsidian temple floating in the sky, glowing orange magma cracks, braziers with embers on both sides of the screen.'),
    ('room-18', 'クラゲの浮遊劇場', 'A floating theater under a giant translucent glowing jellyfish canopy, light tentacles drifting down around the screen, iridescent.'),
]
UFO_ITEMS = {
    'kimorin': '04', 'mikie': '03', 'misako': '12', 'monban': '07', 'croco': '14', 'onimonk': '13', 'freezy': '02',
    'kaiser': '15', 'bossg': '06', 'longg': '16', 'hatg': '05', 'hipokin': '10', 'gari': '08', 'ebi': '09', 'uni': '11',
    'ika': '01', 'shari': '14', 'kani': '09', 'brother': '16', 'sister': '08', 'sapon': '01',
}
PERFORM = (
    'Draw THIS character (the SECOND reference picture: keep the face, outfit, colours and body exactly — the same species '
    'and the same face; a non-human character stays exactly the same creature) as a cute chibi performer STANDING ON THE TOP '
    'STAGE of THIS flying stage UFO (the FIRST reference picture: keep the UFO exactly the same shape, materials, colours and '
    'lights), facing the viewer, singing with one hand raised. SIZE: the character BIG, about half the picture height, the '
    'head clearly visible; the UFO only a little bigger than the character. Sharp clean edges, sharp details. Alone on a '
    'plain flat light-grey background (#C8C8C8): NO sky, NO city, NO shadow. No text, no letters, no logos.'
)


def chibi(k: str) -> str:
    return f'apps/web/public/planets/sample/chibi-{k}.webp'


# client idea to TEST (2026-12-05): on Mars only, the person on the UFO in near-real adult proportions (7–8 heads),
# cool near-future styling, still clearly their look — Seedream Flash per member, the empty UFO + their look (standee)
REAL = (
    'Draw THIS character (the SECOND reference picture: keep their identity exactly — the same face, hood, ears, sunglasses, '
    'hair and colours; a non-human character stays exactly the same creature) with NEAR-REALISTIC ADULT PROPORTIONS (about '
    '7–8 heads tall, a tall slim stylish figure, NOT chibi, NOT super-deformed), in cool near-future stage styling: a sleek '
    'fitted outfit with glowing light lines and small visor / tech accents in the character\'s own colours, keeping their hood '
    '/ ears / sunglasses. Polished semi-realistic anime illustration (a high-end anime film or game key art, NOT photoreal), '
    'standing and performing on the TOP STAGE of THIS flying stage UFO (the FIRST reference picture: keep the UFO exactly the '
    'same shape, materials, colours and lights), facing the viewer, one hand raised, a confident pose. The whole figure and the '
    'whole UFO in the picture, the figure about 60% of the picture height. Sharp clean edges, sharp details. Alone on a plain '
    'flat light-grey background (#C8C8C8): NO sky, NO city, NO shadow. No text, no letters, no logos.'
)
REAL_SAMPLES = [
    ('fox', 'art/review/saturn/gen-tests/look-photo1-standee.png'),
    ('rabbit', 'art/review/saturn/gen-tests/look-photo2-standee.png'),
]
REAL_UFOS = ['02', '03', '04', '08']
REAL_CAST = {'kimorin': ('04', 'apps/web/public/onboarding/kimorin-sun.webp'), 'mikie': ('03', 'apps/web/public/onboarding/mikie.webp'), 'misako': ('12', 'apps/web/public/onboarding/misako.webp')}


def real_items() -> list:
    out = []
    for u in REAL_UFOS:
        for s, ref in REAL_SAMPLES:
            out.append({'id': f'real-{u}-{s}', 'model': FLASH, 'prompt': REAL, 'w': 1024, 'h': 1024, 'size': [1024, 1024],
                        'refs': [f'design/cast/mars2/ufo-{u}.jpg', ref], 'cut': True, 'always': False})
    for k, (u, ref) in REAL_CAST.items():
        out.append({'id': f'real-cast-{k}', 'model': FLASH, 'prompt': REAL, 'w': 1024, 'h': 1024, 'size': [1024, 1024],
                    'refs': [f'design/cast/mars2/ufo-{u}.jpg', ref], 'cut': True, 'always': False})
    return out


def main() -> None:
    import sys
    if '--stage' in sys.argv and sys.argv[sys.argv.index('--stage') + 1] == 'real':
        old = json.loads(OUT.read_text())
        old['items'] = [x for x in old['items'] if not x['id'].startswith('real-')] + real_items()
        OUT.write_text(json.dumps(old, ensure_ascii=False, indent=1) + '\n')
        print(len(old['items']), 'items')
        return
    items = []
    for i, ja, desc in ROOMS:
        items.append({'id': i, 'ja': ja, 'model': PRO, 'prompt': f'A breathtaking flying theater room for showing films: {desc} {MARS} {LAYOUT} {TOUCH}',
                      'w': 1440, 'h': 2560, 'size': [720, 1280], 'always': False})
    for k, u in UFO_ITEMS.items():
        items.append({'id': f'cast-{k}', 'model': FLASH, 'prompt': PERFORM, 'w': 1024, 'h': 1024, 'size': [1024, 1024],
                      'refs': [f'design/cast/mars2/ufo-{u}.jpg', chibi(k)], 'cut': True, 'always': False})
    q = {
        'note': '依頼主 2026-12-05：火星の作り直し第2段。シアタールーム（水星のアイランドにあたる、その人の映像作品が並ぶ部屋）18種類と、住人・KIMORIN・MIKIE・MISAKO の UFO（Flash）。実行：Actions の「UI art」を queue=design/mars3-art-queue.json。',
        'dir': f'../../../{DIR}', 'png': False, 'always': '', 'redo': [], 'ledger': f'{DIR}/costs.md',
        'items': items,
    }
    OUT.write_text(json.dumps(q, ensure_ascii=False, indent=1) + '\n')
    print(len(items), 'items')


if __name__ == '__main__':
    main()
