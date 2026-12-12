#!/usr/bin/env python3
"""The remaining old app art repainted in the AC touch (client 2026-12-12, design/style-ac/audit-remaining.md).
Each item: the current picture is the content reference (keep subject, pose, composition, framing); the two AC
style refs give the painting style. Writes design/style-ac/oldart/ref/<id>.png and design/style-ac-oldart-queue.json.
scripts/oldart/build.py puts the results back at the same paths and sizes."""
import json, os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUB = os.path.join(ROOT, 'apps/web/public')
REF = 'design/style-ac/oldart/ref'
STYLE = ['design/style-ac/refs/style-ref-1.jpg', 'design/style-ac/refs/style-ref-2.jpg']
CH = 'design/style-ac/charref'

LOOK = ('Painterly animated feature film look: thick, clearly visible painterly brush strokes and canvas texture (not a smooth '
        'digital render, not flat vector, not 3D plastic), like the newest big-screen anime feature film: rich cinematic light, '
        'glowing particles, mystical and exciting, refined and elegant.')
CUT = ('Only the object itself on a fully transparent background: no floor, no backdrop, no frame, no cast shadow on a '
       'background, nothing else in the picture, centred with a small margin.')
NOPEOPLE = 'No people, no figures, no characters, no animals unless named. No text, no letters, no numbers, no logos.'

# id, path, kind (cut = transparent object, plate = full picture), extra refs, what it is
ITEMS = [
  # gag effects (chat escalation ladder)
  ('arm-demon', 'ui/chatfx/arm-demon.webp', 'cut', [], 'a PAIR of dark demonic forearms and clawed hands with violet smoke, used as a gag overlay; keep the two arms, their pose and placement'),
  ('arm-muscle-crossed', 'ui/chatfx/arm-muscle-crossed.webp', 'cut', [], 'a pair of hugely muscular arms crossed, with white shirt cuffs, a gag overlay; keep pose and cuffs'),
  ('arm-muscle-fist', 'ui/chatfx/arm-muscle-fist.webp', 'cut', [], 'one hugely muscular arm raising a fist, white shirt cuff, a gag overlay; keep pose and cuff'),
  ('arm-muscle-flex', 'ui/chatfx/arm-muscle-flex.webp', 'cut', [], 'a pair of muscular arms flexing biceps, white shirt cuffs, a gag overlay; keep pose and cuffs'),
  ('arm-muscle-peace', 'ui/chatfx/arm-muscle-peace.webp', 'cut', [], 'one hugely muscular arm making a peace sign, white cuff, a gag overlay; keep pose'),
  ('arm-muscle-thumbs', 'ui/chatfx/arm-muscle-thumbs.webp', 'cut', [], 'one hugely muscular arm giving a thumbs up, white cuff, a gag overlay; keep pose'),
  ('arm-robot', 'ui/chatfx/arm-robot.webp', 'cut', [], 'a pair of sleek white robot arms with glowing cyan joints, a gag overlay; keep pose'),
  ('arm-rune', 'ui/chatfx/arm-rune.webp', 'cut', [], 'a pair of pale forearms covered in glowing silver magic rune tattoos, hands open, a gag overlay; keep pose'),
  ('fx-heroic-eyes', 'ui/chatfx/fx-heroic-eyes.webp', 'cut', [], 'a pair of intense heroic glowing golden eyes with sharp brows and star sparkles, a gag overlay; keep layout'),
  ('fx-tears', 'ui/chatfx/fx-tears.webp', 'cut', [], 'two dramatic waterfall streams of comic tears with splashes, a gag overlay; keep layout'),
  ('bg-celebrate', 'ui/chatfx/bg-celebrate.webp', 'plate', [], 'a celebration mood background: the crystal Moon temple under a burst of golden light, falling petals and confetti of light'),
  ('bg-laugh', 'ui/chatfx/bg-laugh.webp', 'plate', [], 'a cheerful laughing mood background: bright moonlit crystal terrace, playful sparkles and bubbles of light'),
  ('bg-love', 'ui/chatfx/bg-love.webp', 'plate', [], 'a romantic mood background: a moonlit balcony with a huge full moon, soft pink glow, floating lanterns and petals'),
  ('bg-magic', 'ui/chatfx/bg-magic.webp', 'plate', [], 'a magic mood background: a crystal hall with a huge glowing magic circle and runes spiralling up into the stars'),
  ('bg-storm', 'ui/chatfx/bg-storm.webp', 'plate', [], 'a stormy, dramatic mood background: dark storm clouds and lightning over a night city by the water, rain'),
  ('bg-surprise', 'ui/chatfx/bg-surprise.webp', 'plate', [], 'a surprise mood background: a blinding starburst of light exploding from the centre of a night sky over crystal spires, speed rays'),
  # Bluena
  ('orb-closed', 'ui/bluena/orb-closed.webp', 'cut', [], 'Bluena, a closed magical crystal orb holding a swirling galaxy, wrapped in gold bands with tiny glowing beads'),
  ('orb-opening', 'ui/bluena/orb-opening.webp', 'cut', [], 'the same Bluena galaxy orb opening, its gold-banded halves just parting with light spilling out'),
  ('orb-open', 'ui/bluena/orb-open.webp', 'cut', [], 'the same Bluena galaxy orb fully open into two tilted halves like a shell, light inside'),
  ('phone', 'ui/bluena/phone.webp', 'cut', [], 'a small moon phone: a pearl-white rounded device with a deep blue starry screen and one small glowing star'),
  # book
  ('book-cover', 'ui/book/cover.webp', 'cut', [], 'a closed dark navy leather book with gold corner filigree, a small gold owl emblem and a blank gold-framed label on the cover, seen straight on'),
  ('book-desk', 'ui/book/desk.jpg', 'plate', [], 'a quiet study nook: a wooden desk under a tall arched window looking onto a starry night and the Moon, bookshelves, warm and cool light'),
  ('book-spread', 'ui/book/spread.webp', 'cut', [], 'an open blank book seen from above, two cream parchment pages ready to write on, navy leather edges; pages must stay plain and empty'),
  ('button', 'ui/parts/button.webp', 'cut', [], 'a long, thin, horizontal ornate decision button plaque for an app: deep night-blue enamel centre that is completely PLAIN and EMPTY, a thin elegant gold filigree frame with small crystal accents at both ends; extremely wide and short (about 4 to 1)'),
  # spell book
  ('book-closed', 'bati/spellbook/book-closed.webp', 'cut', [], 'a closed ancient spell book, brown leather with a gold crescent-moon emblem and gold glow around it'),
  ('book-open', 'bati/spellbook/book-open.webp', 'cut', [], 'the same spell book open, golden light and sparkles rising from its pages'),
  ('page', 'bati/spellbook/page.webp', 'plate', [], 'a tall parchment page with an ornate border of gold leaf and glowing small lights along the edges; the inside area is plain parchment, completely empty'),
] + [
  (f'm-{k}', f'bati/spellbook/m-{k}.webp', 'cut', [], f'a round magic seal medallion with an ornate gold rim and an enamel centre showing {v}')
  for k, v in [('art', 'a paintbrush in swirling fire light'), ('book', 'an open book with glowing letters'), ('craft', 'crafting tools and a small gear'), ('game', 'a game controller made of light'), ('movie', 'a film reel and a beam of light'), ('radio', 'an old radio microphone with sound waves'), ('search', 'a magnifying glass over stars'), ('song', 'musical notes in a swirl'), ('voice', 'a mouth-shaped sound wave of light')]
] + [
  ('m-sealed', 'bati/spellbook/m-sealed.webp', 'cut', [], 'a round dark iron magic seal medallion, still locked: dark metal, a faint keyhole and riveted cross bands, no symbol'),
  # atelier furniture (the user's room on the Moon)
] + [
  (k, f'atelier/{k}.webp', 'cut', [], v) for k, v in [
    ('bookshelf', 'a small wooden bookshelf full of colourful books with a little globe on top'),
    ('cat', 'a cream white cat curled up asleep on a round cushion'),
    ('clock', 'a round wall clock with a sleeping crescent-moon face and stars'),
    ('crystal', 'a cluster of violet amethyst crystals glowing on a lavender cushion'),
    ('easel', 'a wooden easel with a blank canvas and a paint palette'),
    ('garland', 'a hanging garland of little stars and crescent moons on a string'),
    ('lamp', 'a pink glass mushroom-shaped floor lamp glowing softly'),
    ('plant', 'a round-leaf potted plant in a terracotta pot'),
    ('rocket', 'a small cream and gold toy rocket standing upright'),
    ('rug', 'a round cream rug with pastel stars, seen at a gentle angle from above'),
    ('shelf', 'a small wall shelf with a potted plant, a candle and a hanging bear charm'),
    ('sofa', 'a small mint-green two-seat sofa with pink cushions'),
    ('table', 'a small round wooden side table with a teacup on it'),
    ('window', 'an arched window with lace curtains showing a crescent moon and stars outside'),
  ]
] + [
  # place rooms
  ('neptune-arcade', 'places/neptune-arcade.webp', 'plate', [], "Neptune's arcade: an underwater hall of glowing arcade cabinets under a dome of water and light, looking up"),
  ('pluto-door', 'places/pluto-door.webp', 'plate', [], "Pluto's door: a tall crystal ice doorway standing alone on a snowy plain under the night sky, a warm library glowing inside"),
  ('pluto-library', 'places/pluto-library.webp', 'plate', [], "Pluto's library: a towering gothic library of ice-blue stone, shelves rising to vaulted arches, a long aisle, snow light"),
  ('venus-radio', 'places/venus-radio.webp', 'plate', [], "Venus's radio room: a cosy radio booth high above golden sunset clouds, an ON AIR lamp (no letters), a microphone and mixing desk by a big round window"),
  # Saturn story kororins (takoyaki balls dressed as the characters)
  ('kororin-brother', 'saturn/kororin-brother.webp', 'cut', [], 'a kororin: a round takoyaki ball creature with sauce, mayonnaise and bonito flakes on top, round sunglasses, tiny arms, wearing a yellow waistband; the takoyaki brother version'),
  ('kororin-sister', 'saturn/kororin-sister.webp', 'cut', [], 'a kororin: a round takoyaki ball creature with pale tentacle-like hair strands, round sunglasses, a red and brown waistband; the takoyaki sister version'),
  ('kororin-kimorin', 'saturn/kororin-kimorin.webp', 'cut', [f'{CH}/kimorin/front.alpha.png'], "a kororin: a round takoyaki ball creature dressed as KIMORIN (the LAST reference: white fox ears with blue insides, white feather fringe, round sunglasses), a blue-white waistband"),
  ('kororin-kimorin-sing', 'saturn/kororin-kimorin-sing.webp', 'cut', [f'{CH}/kimorin/front.alpha.png'], "the same KIMORIN kororin singing with its mouth wide open"),
  ('kororin-monban', 'saturn/kororin-monban.webp', 'cut', [f'{CH}/monban/front.alpha.png'], 'a kororin: a round takoyaki ball creature wearing MONBAN\'s black hood (the LAST reference), round sunglasses, a red and gold waistband'),
  ('kororin-dachi', 'saturn/kororin-dachi.webp', 'cut', [], "a kororin: a plain round takoyaki ball creature with round sunglasses and a blue waistband (a friend's kororin)"),
  ('kororin-dachi-sing', 'saturn/kororin-dachi-sing.webp', 'cut', [], 'the same friend kororin singing, mouth wide open, holding a tiny stick'),
  ('kororin-mine', 'saturn/kororin-mine.webp', 'cut', [], 'a kororin: a plain round takoyaki ball creature with round sunglasses and an orange waistband (your own kororin)'),
  ('kororin-mine-sing', 'saturn/kororin-mine-sing.webp', 'cut', [], 'the same orange-band kororin singing, mouth open'),
  # half-moon eggs and gems
  ('egg-pick-summer', 'half/egg-pick-summer.webp', 'plate', [], 'the summer egg: a pearly egg split in a yin-yang swirl of golden sunlight and a summer sea sky, on a soft summer backdrop'),
  ('egg-pick-winter', 'half/egg-pick-winter.webp', 'plate', [], 'the winter egg: a pearly egg split in a yin-yang swirl of icy white frost with a snowflake and deep blue night, on a snowy backdrop'),
  ('gem-new', 'half/gem-new.webp', 'plate', [], 'a moon-phase gem: an egg-shaped clear crystal with a thin crescent moon of light inside, dark background'),
  ('gem-half', 'half/gem-half.webp', 'plate', [], 'a moon-phase gem: an egg-shaped golden crystal with a half moon inside, dark background'),
  ('gem-full', 'half/gem-full.webp', 'plate', [], 'a moon-phase gem: an egg-shaped golden crystal glowing with a full moon inside, dark background'),
] + [
  (f'cover-{k}', f'art/cover-{k}.jpg', 'plate', [], f'a square artwork cover: {v}') for k, v in [
    ('candy', 'a dreamy candy-coloured night sky with pink clouds and a glowing lantern'),
    ('city', 'a neon city at night seen from below'),
    ('dawn', 'a dawn horizon over a calm sea with first light'),
    ('fire', 'swirling magical flames'),
    ('forest', 'a mystical forest with light rays'),
    ('moon', 'a huge full moon over a gently waving sea'),
    ('ocean', 'a deep blue ocean wave under stars'),
    ('rain', 'rain falling over a quiet night street with reflections'),
    ('sakura', 'cherry blossoms drifting in the moonlight'),
    ('space', 'a deep space nebula with stars'),
  ]
] + [
  (f'orb-{k}', f'look/gacha/orbs/{k}.webp', 'cut', [], f'a glass magic orb filled with a swirling {v} galaxy, glossy highlights')
  for k, v in [('black', 'black and silver'), ('blue', 'deep blue'), ('green', 'emerald green'), ('orange', 'warm orange'), ('pink', 'soft pink'), ('purple', 'violet purple'), ('red', 'crimson red'), ('sky', 'sky blue'), ('white', 'pearl white'), ('yellow', 'golden yellow'), ('omakase', 'rainbow')]
] + [
  ('icon', 'icon-512.png', 'plate', [], 'an app icon: a perfect black eclipse disc with a radiant painterly golden flame corona ring and a few golden rays, centred on deep black; bold and simple so it reads at small sizes'),
  ('og', 'og.jpg', 'plate', [], 'a wide share banner: a black eclipse disc with a radiant painterly golden flame corona, centred, on a deep starry black sky'),
]

def size_for(w, h):
    r = w / h
    return (1024, 1536) if r < 0.85 else (1536, 1024) if r > 1.18 else (1024, 1024)

def main():
    os.makedirs(os.path.join(ROOT, REF), exist_ok=True)
    items = []
    for id_, path, kind, extra, what in ITEMS:
        src = os.path.join(PUB, path)
        im = Image.open(src)
        w, h = im.size
        ref = f'{REF}/{id_}.png'
        im.convert('RGBA' if kind == 'cut' else 'RGB').save(os.path.join(ROOT, ref))
        gw, gh = size_for(w, h)
        if path.endswith('button.webp'):
            gw, gh = 1536, 1024
        n = 2 + 1 + len(extra)
        prompt = (f'The first two reference pictures are ONLY for the painting style - never copy their scenery or any person. '
                  f'The THIRD reference picture is the current app picture to repaint: keep its subject, design, pose, layout, '
                  f'framing and colour scheme so it is clearly the same thing and fits the same place in the app, only repainted in '
                  f'the new style and made more beautiful. '
                  + ('The LAST reference picture is the character design to follow for the costume. ' if extra else '')
                  + f'It is {what}. {LOOK} '
                  + (CUT + ' ' if kind == 'cut' else 'Fill the whole frame edge to edge. ')
                  + NOPEOPLE)
        it = {'id': id_, 'target': path, 'kind': kind, 'model': 'openai:gpt-image@2.5-sunburst', 'w': gw, 'h': gh, 'size': [gw, gh],
              'always': False, 'refs': STYLE + [ref] + extra, 'prompt': prompt}
        if kind == 'cut':
            it['background'] = 'transparent'
        items.append(it)
    q = {'note': '残っていた古い絵を AC の絵のタッチで描き直す（依頼主 2026-12-12、design/style-ac/audit-remaining.md）。いまの絵を内容の見本に。scripts/oldart/build.py で同じ場所・同じ大きさに戻す。',
         'dir': '../../../design/style-ac/oldart/out', 'png': False, 'always': '', 'quality': 'medium', 'maxYen': 700, 'expectYen': 9,
         'ledger': 'design/style-ac/costs.md', 'redo': [], 'items': items}
    json.dump(q, open(os.path.join(ROOT, 'design/style-ac-oldart-queue.json'), 'w'), ensure_ascii=False, indent=1)
    print(len(items), 'items')

main()
