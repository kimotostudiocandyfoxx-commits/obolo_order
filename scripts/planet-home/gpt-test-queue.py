#!/usr/bin/env python3
"""GPT-Image-2.5 (Flare / Sunburst, inpaint) vs Seedream 5.0 Flash lab queue (client 2026-12-05).

Mars: the near-realistic rider on 3 catalog UFOs; the Flash column is the other lab's design/cast/mars3/real-*.
Mercury: the chibi DJ on 3 sail-less sea scenes; the Flash column is design/cast/ship-sea/test-*.
Writes design/gpt-test-art-queue.json (run: Actions "UI art", queue=design/gpt-test-art-queue.json).
"""
import json

S = 'design/cast/gpt-test/src'
MODELS = {'flare': 'openai:gpt-image@2.5-flare', 'sunburst': 'openai:gpt-image@2.5-sunburst'}

MARS = (
    'Edit the FIRST picture ONLY inside the white area of the mask; keep everything else exactly as it is (the flying '
    'stage UFO, its shape, materials, colours and lights, and the plain light-grey background). Add THIS character (the '
    'SECOND reference picture: keep their identity exactly - the same face, hood, ears, sunglasses, hair and colours) '
    'standing and performing on the TOP STAGE of the UFO, facing the viewer, one hand raised, a confident pose, with '
    'NEAR-REALISTIC ADULT PROPORTIONS (about 7-8 heads tall, a tall slim stylish figure, NOT chibi), in cool near-future '
    'stage styling: a sleek fitted outfit with glowing light lines and small visor / tech accents in the character\'s '
    'own colours, keeping the hood, ears and sunglasses. Polished semi-realistic anime illustration (high-end anime film '
    'or game key art, NOT photoreal), sharp clean edges, the feet standing on the stage deck. No text, no letters, no logos.'
)
MERC = (
    'Edit the FIRST picture ONLY inside the white area of the mask; keep EXACTLY the same scene everywhere else - the '
    'same ship, night sea, splash, reflections, sky, aurora and moon. The ONLY addition: the character of the SECOND '
    'reference picture, drawn as a cute deformed chibi mini character (big head, small body, about 2.5 heads tall) in the '
    'same anime illustration style as the scene, standing BEHIND the DJ booth on the front deck, FACING THE VIEWER, both '
    'hands on the turntables, happily DJing, lit by the ship\'s own lights so it truly belongs in the scene. The '
    'character keeps EXACTLY the face, hair, hood, ears, sunglasses, outfit and colours of the second reference. SCALE: '
    'SMALL - its whole height including hood and ears is at most one tenth of the picture height, only its upper body '
    'above the booth. Nothing added to the open sky. No other people, no text, no letters, no logos.'
)

items = []
for m, air in MODELS.items():
    for n in ['02', '03', '04']:
        for k in ['fox', 'rabbit']:
            items.append({'id': f'mars-{m}-{n}-{k}', 'model': air, 'prompt': MARS, 'w': 1024, 'h': 1024, 'size': [1024, 1024],
                          'refs': [f'{S}/mars-base-{n}.jpg', f'{S}/look-{k}-standee.jpg'], 'mask': f'{S}/mars-mask-{n}.png', 'always': False})
    for n in ['09', '11', '19']:
        for k in ['fox', 'rabbit']:
            items.append({'id': f'merc-{m}-{n}-{k}', 'model': air, 'prompt': MERC, 'w': 864, 'h': 1536, 'size': [864, 1536],
                          'refs': [f'{S}/merc-base-{n}.jpg', f'{S}/look-{k}-chibi.jpg'], 'mask': f'{S}/merc-mask-{n}.png', 'always': False})

q = {
    'note': '依頼主 2026-12-05：GPT-Image-2.5（Flare / Sunburst）の部分の描き直し（マスク）と Seedream 5.0 Flash の比べ。火星＝リアル頭身の人を UFO に、水星＝ミニキャラを船の DJ 台に。Flash 側はすでにある design/cast/mars3/real-* と design/cast/ship-sea/test-* を使う。品質は medium。アプリには入れない。',
    'dir': '../../../design/cast/gpt-test',
    'png': False,
    'always': '',
    'quality': 'medium',
    'redo': [],
    'ledger': 'design/cast/gpt-test/costs.md',
    'items': items,
}
json.dump(q, open('design/gpt-test-art-queue.json', 'w'), ensure_ascii=False, indent=1)
print(len(items), 'items')
