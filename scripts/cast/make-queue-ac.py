#!/usr/bin/env python3
"""The story cast besides KIMORIN, in the AC world style (client 2026-12-11: every character in the new painterly touch;
the identities of design/style-ac/charref are approved).

Writes design/style-ac-cast-queue.json for scripts/ui-art/paint.mjs (ui-art.yml, queue input). Every picture is painted
on GPT Image 2.5 Sunburst with a transparent background (kept as <id>.alpha.png — no key colour to cut), from:
  the two people-free AC style references + the character's AC sheet front (design/style-ac/charref/<dir>/front.alpha.png),
  or, for the ones without a sheet, the picture the app shows now (identity kept, only the touch changes).
  <stem>        a pose (the friends: talk / joy / shock; MONBAN: talk / point / arms / stop) or an angle (q3 / side, facing LEFT)
  <stem>-o      the same pose with only the mouth open (an edit of <stem>) → the talking mouth layer
scripts/cast/build-ac.py turns them into apps/web/public/onboarding/<stem>.webp (+ -mouth.webp) with the file names the
stage already uses. Standing pictures and backs come straight from the AC sheets (no painting).
Run: python3 scripts/cast/make-queue-ac.py [id …]
"""
import json
import sys

SUNBURST = 'openai:gpt-image@2.5-sunburst'
RAW = 'design/style-ac/chars/cast'
STYLE = ['design/style-ac/refs/style-ref-1.jpg', 'design/style-ac/refs/style-ref-2.jpg']
OLD = 'apps/web/public/onboarding'
ONLY = set(sys.argv[1:])

# id on stage → (AC sheet folder or None, the picture the app shows now, a one-line description that keeps the identity)
CAST = {
    'takoyaki-brother': ('takoyaki-brother', None, "the takoyaki brother: a hulking muscular sea-monster brute with a round takoyaki-ball head, blue-grey scaled skin, rope and chain wrappings"),
    'takoyaki-sister': ('takoyaki-sister', None, "the takoyaki sister: a tall elegant figure with a round takoyaki-ball head, long pale-blue tentacle hair, a long dark purple gown with gold embroidery"),
    'unchi-pinpon': ('unchi', None, "うんちピンポンくん: a small cute golden swirl-shell mascot with big sparkling brown eyes, a happy smile, little stars and hearts on its shell"),
    'hipokin': ('hipokin', None, "ヒポキン: a big hippo gentleman boss in a dark three-piece pinstripe suit with a gold watch chain and a red tie"),
    'freezy': ('freezy', None, "フリージー: a tall shaggy black-furred yeti-like creature with a wooden plank face with three yellow eyes and a moustache, holding a fan, purple magic wisps"),
    'kaiser1': ('kaiser', None, "大根カイザー: a stern giant white daikon radish with a grumpy face, leafy green top and a mass of long tangled roots for legs"),
    'bossg': ('bossg', None, "ボスG: a massive black gorilla boss with a gold chain, a big gold medallion and mechanical gold-and-cyan gauntlets"),
    'mikie': ('mikie', None, "MIKIE⭐︎DRILL: a small cheerful older woman with a black bob, round black sunglasses, a hot-pink blouse, a flower-print skirt, a silver hook for one hand and a golden gatling arm"),
    'misako': ('misako', None, "MISAKO⭐︎: a small elegant old lady with dark hair, gold cat-eye sunglasses, a long burgundy coat, pearls"),
    'monban': ('monban', None, "MONBAN: a tall faceless gatekeeper in a long black hooded robe with gold sigil embroidery, a single polished gold eye glinting in the hood"),
    'crocopatra': (None, 'crocopatra.webp', "クロコパトラ: the crocodile madam of Uranus in a wine-red gown"),
    'onimonk': (None, 'onimonk.webp', "オニモンク: Neptune's oni monk with a boombox"),
    'hatg': (None, 'hatg.webp', "ハットG: a gorilla in a hat"),
    'longg': (None, 'longg.webp', "ロングG: a long-haired gorilla"),
    'mii': (None, 'mii.webp', "ミーちゃん: MIKIE⭐︎'s small cat companion"),
    **{f'sushi-{s}': (None, f'sushi-{s}.webp', f"a small cute sushi mascot ({s})") for s in ['sapon', 'gari', 'ebi', 'uni', 'shari', 'kani']},
    'sushi-ika': (None, 'sushi-ika.webp', "いかチョロ: a tall muscular gekiga-style squid sushi man, about four heads tall"),
}
FRIEND_POSES = {
    'talk': "Pose: facing the viewer, talking calmly, one hand slightly raised in a natural gesture. Mouth closed.",
    'joy': "Pose: delighted and happy, arms open, bouncing with joy. A big happy closed-mouth smile.",
    'shock': "Pose: startled, leaning back a little, hands raised, eyes wide, small round surprised mouth.",
}
MONBAN_POSES = {
    'talk': "Pose: standing tall and still, facing the viewer, speaking with quiet authority, one hand slightly raised from the robe.",
    'point': "Pose: pointing one gloved hand straight ahead toward the viewer's side, commanding: go.",
    'arms': "Pose: arms folded inside the wide sleeves, solemn, guarding a secret.",
    'stop': "Pose: one gloved palm raised flat toward the viewer: stop, wait.",
}
FRIENDS = ['takoyaki-brother', 'takoyaki-sister', 'unchi-pinpon', 'hipokin', 'freezy', 'kaiser1']
# the angle views the stage turns to (lib/story/views.json): these have them now
ANGLES = ['takoyaki-brother', 'takoyaki-sister', 'unchi-pinpon', 'hipokin', 'freezy', 'kaiser1', 'bossg', 'mikie']
SINGLES = ['crocopatra', 'onimonk', 'hatg', 'longg', 'mii', 'sushi-sapon', 'sushi-gari', 'sushi-ebi', 'sushi-uni', 'sushi-shari', 'sushi-kani', 'sushi-ika']

LOOK = ("The first two reference pictures are ONLY for the painting style (thick painterly brushwork, canvas texture, rich "
        "light, the look of a newest hand-painted anime feature film) — never copy their scenery or any person. The THIRD "
        "reference picture is the character design to keep: its exact identity — silhouette, species and body type, face, "
        "colours, outfit, materials, accessories and props — so it is instantly the same character, only painted in this style. ")
END = ("Full body, centred, from the top of the head to the feet with a small margin, the figure fills about 88% of the "
       "picture's height. Seen from a slightly low, heroic camera angle. Transparent background: nothing around the "
       "character — no floor, no shadow, no glow, no halo, no other objects. Clean painted edges. No text, no letters, no logos.")
OPEN = ("Edit the first picture: keep everything exactly the same — the same character, pose, framing, size, colours, "
        "brushwork, light and the transparent background — and change ONLY the mouth: it is now open as if speaking, a small "
        "natural open mouth in the same place. Nothing else changes. No text.")


def ident(cid):
    sheet, old, _ = CAST[cid]
    return f'design/style-ac/charref/{sheet}/front.alpha.png' if sheet else f'{OLD}/{old}'


def paint(i, cid, prompt):
    return {'id': i, 'model': SUNBURST, 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'always': False, 'background': 'transparent',
            'refs': STYLE + [ident(cid)], 'prompt': f"{LOOK}This is {CAST[cid][2]}. {prompt} {END}"}


def edit(i, src):
    return {'id': i, 'model': SUNBURST, 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'always': False, 'background': 'transparent',
            'refs': [src], 'prompt': OPEN}


items = []
for cid in CAST:
    if ONLY and cid not in ONLY:
        continue
    poses = FRIEND_POSES if cid in FRIENDS else MONBAN_POSES if cid == 'monban' else {}
    for p, how in poses.items():
        stem = f'{cid}-x-{p}'
        items.append(paint(stem, cid, how))
        if cid != 'monban':
            items.append(edit(f'{stem}-o', f'{RAW}/{stem}.alpha.png'))
    if cid in ANGLES:
        items.append(paint(f'{cid}-q3', cid, "Angle: a three-quarter view, the body turned to face the LEFT side of the picture, calm standing pose."))
        items.append(paint(f'{cid}-side', cid, "Angle: a full side profile facing LEFT, calm standing pose."))
    if cid in SINGLES:
        items.append(paint(cid, cid, "Pose: standing, facing the viewer, in a calm characteristic pose."))
if not ONLY or 'monban' in ONLY:
    close = paint('monban-close', 'monban', '')
    close['prompt'] = (LOOK + f"This is {CAST['monban'][2]}. A cinematic CLOSE-UP, NOT full body: only his hooded head and chest fill the "
                       "picture, cut off at the middle of the chest at the bottom edge; the hood fills the top half, the gold eye glinting "
                       "in the shadow of the hood, looking down at the viewer from a slightly low camera angle. Transparent background: "
                       "nothing around him, no glow, no halo. No text, no letters, no logos.")
    items.append(close)
if not ONLY or 'obolon' in ONLY:
    items.append({'id': 'obolon-back', 'model': SUNBURST, 'w': 1024, 'h': 1024, 'size': [1024, 1024], 'always': False, 'background': 'transparent',
                  'refs': STYLE + ['design/style-ac/charref/obolon/front.alpha.png'],
                  'prompt': LOOK + "This is OBOLON: a pitch-black sphere with a blazing gold solar corona. Paint the same sphere seen from BEHIND: no face, no eyes — only the black orb with its gold corona. Centred, transparent background, no text."})

queue = {
    'note': '物語のキャラ（キモリン以外）を AC の画風で描き直す（依頼主 2026-12-11）。見た目は design/style-ac/charref（OK 済み）か、いまの絵のまま。'
            '透明な背景（GPT Image）。<stem>-o は口だけ開いた絵。scripts/cast/build-ac.py で onboarding/<stem>.webp と口の層にする',
    'dir': '../../../' + RAW,
    'png': False,
    'always': '',
    'quality': 'high',
    'maxYen': 900,
    'expectYen': 9,
    'ledger': 'design/style-ac/costs.md',
    'redo': [],
    'items': items,
}
json.dump(queue, open('design/style-ac-cast-queue.json', 'w'), ensure_ascii=False, indent=1)
print(len(items), 'items')
