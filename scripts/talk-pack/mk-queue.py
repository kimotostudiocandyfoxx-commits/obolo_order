#!/usr/bin/env python3
"""
The talk art pack (client 2026-12-09: the chat direction phase 3 — hand-lettered manga SFX and more poses for the
story characters). Writes design/talk-pack-queue.json for the UI art workflow (scripts/ui-art/paint.mjs, queue run by
hand with `queue=design/talk-pack-queue.json`). Pictures land in design/cast/talk-pack/ (committed by the workflow);
scripts/talk-pack/build.py turns the keepers into apps/web/public/talk/{sfx,poses}.

  python3 scripts/talk-pack/mk-queue.py [--pilot]
"""
import json
import sys

PILOT = '--pilot' in sys.argv

SFX = [
    ('don', 'ドン'), ('dodon', 'ドドン'), ('gogogo', 'ゴゴゴ'), ('babaan', 'ババーン'), ('kiraan', 'キラーン'),
    ('zukoo', 'ズコー'), ('gaan', 'ガーン'), ('doki', 'ドキッ'), ('wakuwaku', 'ワクワク'), ('shiin', 'シーン'),
    ('zawazawa', 'ザワザワ'), ('pachipachi', 'パチパチ'), ('do', 'ドッ'), ('hyuu', 'ヒュー'), ('pikaan', 'ピカーン'),
    ('jaan', 'ジャーン'), ('mogumogu', 'もぐもぐ'), ('suyaa', 'スヤァ'), ('muki', 'ムキッ'), ('zowa', 'ゾワッ'),
]

RULES = (
    'Original lettering design, not copied from any existing manga, anime, game or logo. '
    'The word written is exactly {t} ({n} characters) and nothing else — no brackets, no quotation marks, no punctuation '
    'added. Every character correct and complete, in the right order, reading left to right on one line, the whole word '
    'well inside the frame. No other text, no letters, no numbers, no signature, no watermark, '
    'no people, no characters, no frame, no panel border.'
)

INK = (
    'A single Japanese manga sound-effect (onomatopoeia) lettering artwork. Hand-drawn bold brush-ink katakana/hiragana, '
    'very thick confident black strokes with dry-brush texture at the stroke ends, a crisp clean white outline around '
    'every letter and a thin black outer keyline, a dynamic forward slant, letters slightly overlapping with energetic '
    'size variation, a few short speed strokes behind. Centred with generous empty margin all round. '
    'Isolated on a perfectly flat, plain, uniform light grey background (#d4d4d4), no gradient, no shadow on the background. '
)

MAGIC = (
    'A single Japanese manga sound-effect (onomatopoeia) lettering artwork with a magical, luxurious feel. Elegant '
    'hand-lettered katakana/hiragana in radiant pale gold to soft lavender light, glowing from within, fine sparkles, '
    'tiny four-pointed stars and a few light motes drifting around the letters, a thin glowing rim, refined and premium, '
    'never cheap. Centred with generous empty margin all round. Isolated on a perfectly flat pure black background '
    '(#000000), nothing else, so it can be added onto a scene with a screen blend. '
)

MARKS = [
    ('focus-burst', 'A manga focus-lines burst: sharp black speed lines radiating inward toward an empty white centre, '
     'drawn with ink, the centre clean and empty, the lines tapering, filling a square; isolated on a flat light grey '
     '(#d4d4d4) background around the outer edge.'),
    ('heart-pop', 'A manga heart-pop mark: two small glossy pink hearts popping with three little white sparkle stars and '
     'a curved motion line, thick clean black ink outline, cute and stylish; no face, no eyes, no mouth; isolated on a flat light grey (#d4d4d4) background.'),
    ('exclaim', 'A manga surprise mark: one bold slanted exclamation mark with three small impact lines around it, thick '
     'black ink with a white outline; isolated on a flat light grey (#d4d4d4) background.'),
    ('question', 'A manga puzzled mark: one bold tilted question mark with two small swirl lines, thick black ink with a '
     'white outline; isolated on a flat light grey (#d4d4d4) background.'),
    ('sparkles', 'A manga sparkle cluster: four crisp four-pointed sparkle stars of different sizes, white with a thin '
     'black ink outline and a soft gold inner tint; isolated on a flat light grey (#d4d4d4) background.'),
]
MARK_RULES = ' No text, no letters, no numbers, no characters, no watermark, no frame. Original design.'

# the story characters' poses: the client's six beats; MIKIE has a hook and a spice-gatling arm (no hands)
POSES = {
    'kimorin': {
        'ref': 'apps/web/public/talk/kimorin/stand.webp',
        'who': 'the same character as the reference image: a small white-masked fox-like mystic with round black '
               'sunglasses, blue ear tips and blue face swirls, a hooded dark-red embroidered robe with a blue jewel '
               'clasp, a fan of black-and-white feathers behind, white paws with blue pads',
        'size': [816, 900],
        'poses': {
            'laugh': 'laughing hard, head thrown back, mouth wide open, one paw on his belly',
            'shock': 'shocked and jumping back, both paws up, feathers flared, little sweat drops',
            'facepalm': 'facepalm: one paw over his sunglasses, head tilted down, exasperated',
            'thumbsup': 'a proud thumbs-up with one paw raised, confident little smile',
            'shy': 'shy: paws together in front of the robe, head tilted, a light blush on the mask',
            'point': 'a dramatic point straight at the viewer with one arm extended, robe swirling, very theatrical',
        },
    },
    'mikie': {
        'ref': 'apps/web/public/onboarding/mikie.webp',
        'who': 'the same character as the reference image: a small elderly woman with a black bob and fringe, big round '
               'black sunglasses, a hot-pink loose blouse, a colourful floral skirt and pale flat shoes; her right hand '
               'is a silver hook and her left arm is a silver multi-barrel spice-shaker gatling (keep both exactly; she has NO human hands at all — never draw a hand or fingers)',
        'size': [690, 1020],
        'poses': {
            'laugh': 'laughing hard, mouth wide open, leaning back, the hook raised',
            'shock': 'shocked and jumping back, the hook and the spice gatling both thrown up, mouth open',
            'facepalm': 'facepalm: the back of her hook against her forehead, exasperated',
            'thumbsup': 'proudly raising the shining hook high like a thumbs-up, big grin',
            'shy': 'shy: shoulders up, head tilted, a light blush, a small smile',
            'point': 'a dramatic point at the viewer with the tip of the hook (no hand, no finger), the gatling arm swung back, very theatrical',
        },
    },
    'misako': {
        'ref': 'apps/web/public/onboarding/misako.webp',
        'who': 'the same character as the reference image: a slim elegant elderly woman with black hair in a bun, black '
               'sunglasses, a long burgundy wool coat, a black top and trousers, long pearl necklaces, a small gold brooch '
               'and black shoes',
        'size': [600, 1020],
        'poses': {
            'laugh': 'laughing hard with a hand at her mouth, shoulders shaking, elegant',
            'shock': 'shocked and leaning back, one hand at her pearls, eyebrows up',
            'facepalm': 'facepalm: one hand over her forehead, tired, elegant',
            'thumbsup': 'a cool thumbs-up with one hand, a small confident smile',
            'shy': 'shy: hands together, head tilted, a light blush',
            'point': 'a dramatic point at the viewer with one arm extended, coat swirling, very theatrical',
        },
    },
}

POSE_STYLE = (
    'Keep EXACTLY the reference character\'s design, face, colours, outfit, proportions and painting style (the same '
    'semi-realistic illustrated look and line quality) — only the pose and expression change. ONE character, full body '
    'from the top of the head to the feet, feet flat on the ground at the bottom, facing the viewer, the whole figure '
    'inside the frame with margin. Isolated on a perfectly flat, plain light grey background (#d4d4d4), no floor, no '
    'shadow on the background, no other objects. No text, no letters, no watermark.'
)

items = []
# round 2 curation: ビュー drawn for ヒュー; a heart-pop that looked like a face; MIKIE drawn with a human hand
REDO = ['sfx/ink-hyuu', 'marks/heart-pop', 'poses/mikie/shock', 'poses/mikie/point']
# pictures painted but whose Runware cut failed: cut again only (no painting), as <id>-c
CUT_AGAIN = ['poses/kimorin/laugh', 'poses/misako/point']
sfx = SFX[:4] if PILOT else SFX
for sid, t in sfx:
    items.append({'id': f'sfx/ink-{sid}', 'model': 'bytedance:seedream@5.0-flash', 'w': 1536, 'h': 1024, 'size': [1152, 768],
                  'always': False, 'cut': False, 'ja': t, 'prompt': INK + RULES.format(t=t, n=len(t))})
    items.append({'id': f'sfx/magic-{sid}', 'model': 'bytedance:seedream@5.0-flash', 'w': 1536, 'h': 1024, 'size': [1152, 768],
                  'always': False, 'cut': False, 'ja': t, 'prompt': MAGIC + RULES.format(t=t, n=len(t))})
if not PILOT:
    for mid, p in MARKS:
        items.append({'id': f'marks/{mid}', 'model': 'bytedance:seedream@5.0-flash', 'w': 1024, 'h': 1024, 'size': [768, 768],
                      'always': False, 'cut': False, 'prompt': p + MARK_RULES})
for cid, c in POSES.items():
    names = ['laugh'] if PILOT else list(c['poses'])
    for pid in names:
        w, h = c['size']
        # painted at a larger size of the same aspect (the models want at least ~1MP)
        k = max(1.0, (1_100_000 / (w * h)) ** 0.5)
        pw, ph = int(round(w * k / 16) * 16), int(round(h * k / 16) * 16)
        items.append({'id': f'poses/{cid}/{pid}', 'model': 'bytedance:seedream@5.0-pro', 'w': pw, 'h': ph, 'size': [w, h],
                      'always': False, 'cut': True, 'refs': [c['ref']],
                      'prompt': f"{c['who']}. Pose: {c['poses'][pid]}. " + POSE_STYLE})

for cid in CUT_AGAIN:
    items.append({'id': f'{cid}-c', 'cutFrom': f'design/cast/talk-pack/{cid}.jpg', 'size': [1, 1]})

queue = {
    'note': '依頼主 2026-12-09：チャットの演出 第3弾の素材（手書きの効果音文字・ストーリーキャラの追加ポーズ）。描き直しは redo に id を足す。',
    'dir': '../../../design/cast/talk-pack',
    'always': '',
    'redo': REDO,
    'ledger': 'design/cast/talk-pack/costs.md',
    'budgetYen': 900,
    'expectYen': 6,
    'items': items,
}
json.dump(queue, open('design/talk-pack-queue.json', 'w'), ensure_ascii=False, indent=1)
print(len(items), 'items')
