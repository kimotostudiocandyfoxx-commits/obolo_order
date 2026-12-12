#!/usr/bin/env python3
"""KIMORIN's story sprites in the AC world style (client 2026-12-11: the whole game in the new painterly touch, newest
anime feature film, mystical; the AC character sheet design/style-ac/charref/kimorin is the approved identity).

Same layout as scripts/kimorin/make-queue.py (the stage's layers are cut by scripts/kimorin/build.py), only the look
changes. Writes design/style-ac-kimorin-queue.json for scripts/ui-art/paint.mjs (ui-art.yml, queue input):
  <stem>          the pose on flat chroma green, painted on GPT Image 2.5 Sunburst from the AC sheet (identity) and the two
                  people-free AC style references
  <stem>-o        the same picture with only the mouth open (an edit of <stem>)   → the talking mouth
  <stem>-notail   the same picture without the tail feathers (an edit of <stem>) → the swaying tail layer
Saved under design/style-ac/chars/kimorin/; KIMORIN_RAW=design/style-ac/chars/kimorin python3 scripts/kimorin/build.py
cuts them into apps/web/public/onboarding (the same file names the stage already uses).

Only the look the story uses now is painted: kimorin-xs (the red robe, sunglasses on, no wing) — kimorin-sun is its
standing picture. (kimorin-i / -iu, the inventor's coat, are not used by any day's script any more.)
Run: python3 scripts/kimorin/make-queue-ac.py [stem …] [--edit-model M] [--trial]
  --trial: also the two edits on Seedream 5.0 Pro (ids <stem>-o.sd / <stem>-notail.sd) to compare with Sunburst's
"""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'lib'))
import keying  # noqa: E402

KEY = keying.key_for('KIMORIN')[0]
KW = keying.KEY_WORDS[KEY]
COLOUR = KEY

ARGS = [a for a in sys.argv[1:]]
TRIAL = '--trial' in ARGS
EDIT_MODEL = ARGS[ARGS.index('--edit-model') + 1] if '--edit-model' in ARGS else 'openai:gpt-image@2.5-sunburst'
ONLY = {a for a in ARGS if a.startswith('kimorin')}

SUNBURST = 'openai:gpt-image@2.5-sunburst'
SEEDREAM = 'bytedance:seedream@5.0-pro'
RAW = 'design/style-ac/chars/kimorin'
STYLE = ['design/style-ac/refs/style-ref-1.jpg', 'design/style-ac/refs/style-ref-2.jpg']
SHEET = 'design/style-ac/charref/kimorin/front.jpg'
FACE = 'design/style-ac/charref/kimorin/bust-1.jpg'

LOOK = (
    "The FIRST two reference pictures are ONLY for the painting style (thick painterly brushwork, canvas texture, rich warm "
    "light, the look of a newest hand-painted anime feature film) — never copy their scenery, buildings or any person. "
    "The THIRD reference picture is KIMORIN's approved character design and the FOURTH his face close up: keep his exact "
    "identity from them — the same character in every detail. "
    "KIMORIN is a small fox-spirit character, about three and a half heads tall. His face: a smooth round pure-white "
    "porcelain fox-mask face with no nose and no muzzle, a small blue three-petal leaf mark on the forehead, a blue spiral "
    "on each cheek, a tiny thin dark ω-shaped cat mouth. Round black sunglasses with a thin silver frame sit ON his face over "
    "the eyes and hide them completely. Big pointed white fox ears with deep blue insides poke out of the hood. He wears a "
    "deep red velvet hooded robe with ornate silver-white embroidered trim and wide sleeves, the hood up between his ears, a "
    "blue jewel brooch at the collar with two blue tassels and a string of silver beads, dark baggy trousers, white furry "
    "paw hands and feet with blue paw pads. Behind him a large round fan of tail feathers: white inside, black outside with "
    "red-orange tips. NO wings of any kind."
)
POSES = {
    'stand': "Pose: standing relaxed and upright facing the viewer, arms down at his sides, calm and a little mysterious. Mouth closed.",
    'talk': "Pose: facing the viewer, one paw held out forward, open palm up, as if calmly explaining something. Mouth closed.",
    'lecture': "Pose: facing the viewer, one paw raised with the index finger pointing straight up like a teacher, the other paw open at his side. Mouth closed.",
    'joy': "Pose: both arms spread wide open, delighted and happy, the robe flaring, body bouncing. A wide closed-mouth smile.",
    'point': "Pose: facing the viewer, pointing one paw straight at the viewer, confident, the other paw on his hip. Mouth closed.",
    'shock': "Pose: startled, leaning back a little, both paws raised up beside his head, tiny round surprised mouth.",
    'smug': "Pose: one paw under his chin, the other paw on his hip, chin raised proudly, smug and pleased with himself. Mouth closed in a smug little smile.",
    'tears': "Pose: both paws clasped together in front of his chest, deeply moved, small drops of glowing blue light falling like tears from under his sunglasses. Mouth closed.",
    'think': "Pose: one paw at his chin, head tilted slightly, thinking hard. Mouth closed.",
    'blush': "Pose: shy and flustered, shoulders raised, both paws held together in front of his chest, fidgeting. Soft pink-red blush across both cheeks, "
             "two small embarrassed sweat drops beside his head, tiny wobbly closed mouth. (Only the blush is new; the face design stays the same.)",
}
BG = ("Seen from a slightly low, heroic camera angle, full body. Transparent background: nothing around him — no floor, no "
      "shadow, no glow or halo, no other objects. The whole body is in the picture, centred, from the ear tips to the feet with a "
      "small margin, the feet near the bottom, the figure fills about 88% of the picture's height. Clean painted edges. "
      "Painted light falls warm from the upper left. No text, no letters, no logos.")
KEEP = "Edit the first picture: keep everything exactly the same, pixel for pixel — the same character, pose, framing, size, colours, brushwork, light and the transparent background — "
OPEN = KEEP + ("and change ONLY his tiny mouth: it is now open as if saying 'a', a small rounded open mouth with dark red inside and a little pink tongue, "
               "in the same place as the closed mouth. Nothing else changes: not the sunglasses, not the face marks, not the cheeks or any blush on them, not the paws. No text.")
NOTAIL = KEEP + ("but remove the whole fan of tail feathers behind him, so the transparent background shows where they were. "
                 "Everything else stays exactly as it is. No text.")

T = {'background': 'transparent', 'always': False, 'w': 1024, 'h': 1536, 'size': [1024, 1536]}
VIEWS = {
    'q3': "Angle: a three-quarter view, body and head turned about 45 degrees toward the LEFT side of the picture, calm standing pose. His face is a smooth round porcelain mask with no nose and no muzzle.",
    'side': "Angle: a strict side profile facing the LEFT side of the picture, calm standing pose. His face is a smooth round flat porcelain mask with NO nose, NO snout: in profile one smooth rounded curve, the round sunglasses sitting on it.",
    'back': "Angle: seen exactly from behind — the back of the hood with the two fox ears, the plain back of the robe, the huge fan of tail feathers spread wide on both sides. The face, brooch and tassels are NOT visible.",
}
items = []
for pose, how in POSES.items():
    stem = 'kimorin-sun' if pose == 'stand' else f'kimorin-xs-{pose}'
    if ONLY and stem not in ONLY:
        continue
    src = f'{RAW}/{stem}.alpha.png'
    items.append({'id': stem, 'model': SUNBURST, **T, 'refs': STYLE + [SHEET, FACE], 'prompt': f"{LOOK} {how} {BG}"})
    items.append({'id': f'{stem}-o', 'model': EDIT_MODEL, **T, 'refs': [src], 'prompt': OPEN})
    items.append({'id': f'{stem}-notail', 'model': EDIT_MODEL, **T, 'refs': [src], 'prompt': NOTAIL})
for v, how in VIEWS.items():
    stem = f'kimorin-sun-{v}'
    if ONLY and stem not in ONLY:
        continue
    items.append({'id': stem, 'model': SUNBURST, **T, 'refs': STYLE + [SHEET, f'design/style-ac/charref/kimorin/{"q3" if v == "q3" else v}.jpg'], 'prompt': f"{LOOK} {how} {BG}"})

queue = {
    'note': 'キモリンの立ち絵を AC の画風で描き直す（依頼主 2026-12-11）。見た目は design/style-ac/charref/kimorin（OK 済み）のまま。'
            '緑の背景（クロマキー）。<stem>-o は口だけ開いた絵、<stem>-notail は尾羽なし。KIMORIN_RAW=design/style-ac/chars/kimorin '
            'python3 scripts/kimorin/build.py で切り抜いて onboarding/<stem>.webp に入れる',
    'dir': '../../../' + RAW,
    'png': False,
    'always': '',
    'quality': 'high',
    'maxYen': 400,
    'expectYen': 9,
    'ledger': 'design/style-ac/costs.md',
    'redo': [],
    'items': items,
}
json.dump(queue, open('design/style-ac-kimorin-queue.json', 'w'), ensure_ascii=False, indent=1)
print(len(items), 'items')
