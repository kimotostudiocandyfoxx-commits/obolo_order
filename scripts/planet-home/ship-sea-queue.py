#!/usr/bin/env python3
"""
Client 2026-12-05 (水星の船): sail-less ships painted WITH the night sea — one Seedream 5.0 Pro scene per catalog design
(no one aboard: the empty scene is also the fallback), then a Seedream Flash test per design that draws a sample
member (fox / rabbit sample looks, never a member photo) at the booth. Writes design/ship-sea-art-queue.json.

  python3 scripts/planet-home/ship-sea-queue.py            # the Pro bases
  python3 scripts/planet-home/ship-sea-queue.py --tests    # + the Flash tests on the bases (kept candidates)
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CAT = json.loads((ROOT / 'design/ship-catalog-art-queue.json').read_text(encoding='utf-8'))
OUT = ROOT / 'design/ship-sea-art-queue.json'

FIX = {
    '01': 'A mystic Chinese-style junk ship with tall bare lacquered masts (all sails taken down) strung with hundreds of glowing paper lanterns, dark lacquered hull with gold dragon carvings, incense smoke curling, warm amber light.',
    '02': 'An ice-crystal ship carved from translucent blue crystal and frost, glass-like faceted hull glowing from inside with cold cyan light, slender icicle spires (no sails).',
    '03': 'A celestial clipper ship of midnight-blue enamel and brass astrolabes, bare masts and rigging traced with glowing constellation lines and tiny stars (no sails), orbiting brass rings, starlight sparkles.',
    '12': 'An Arabian-nights carved teak dhow with its sails furled on a bare curved yard, brass lamps, colourful silk carpets and cushions on deck, a soft golden magic sand-glow mist around the hull touching the water.',
    '17': 'A dream ship of pearly white with feathered wings folded along the hull, billowing cloud decorations on its sides, little golden stars hanging from bare masts, pastel moonlight, ethereal.',
    '18': 'An aurora ship with a slender silver hull, long ribbon banners of flowing green-violet aurora light streaming low behind it from short bare masts (no sails), crystal lamps, northern-lights magic.',
}
# the sky above the ship must stay open for the floating record
SKIP = {'05': 'the balloon fills the sky', '15': 'the speaker towers fill the sky', '24': 'the solar-sail panels'}

BASE = (
    "Paint ONE complete night-sea scene, vertical 9:16, a premium, richly detailed anime feature-film illustration in the style, mood and lighting of the LAST reference picture (only its style - never copy its ship, character, text or buttons). "
    "THE SHIP: {d} The design may follow the FIRST reference picture, but this ship has NO SAILS and NO big flat panel, screen or sign at all (bare masts, rigging, spires and lanterns are fine). "
    "Composition: a LOW camera close to the water level, a side three-quarter view, the ship big (about 85% of the picture width), centred horizontally, its waterline at about 62% of the picture height; the ship's highest point (mast tips, spires) stays BELOW 36% from the top. "
    "The UPPER THIRD of the picture, above the ship's middle, is OPEN NIGHT SKY with nothing of the ship in it except at most a thin mast tip - a big glowing round record will float there later. "
    "The ship truly sits IN the sea: the bottom of the hull hidden in the water, white splash and spray along the waterline and at the bow, a foamy wake, strong glossy reflections of its lights stretching down on the dark water. "
    "On the FRONT DECK, clearly visible, facing the viewer and not hidden: an open DJ stage with an EMPTY DJ booth with two turntables, lit by spotlights (no people). "
    "The sea is a dark navy with a fine glittering ripple pattern catching the colours of the ship's lights. The sky is deep night: blue-violet aurora along the horizon, a SMALL full moon in the top-left corner, distant softly lit pagoda and castle silhouettes low on the horizon on both sides (like the SECOND reference picture). "
    "Magic neon effects in the colour of the ship's own lights: glowing sound-wave lines from its speakers or portholes, a few floating music notes. The lower 30% of the picture is calm dark water with reflections only. "
    "NO vinyl record, disc, gong or any big round object anywhere above the deck or behind the ship. "
    "No people, no characters, no animals other than the ship itself, no other ships, no text, no letters, no numbers, no logos, no UI, no border."
)

# the member's painting (the same words as packages/ai MERCURY_SHIP_PROMPT)
sys.path.insert(0, str(ROOT / 'scripts/planet-home'))
MEMBER = (ROOT / 'packages/ai/src/prompts/mercuryShip.ts').read_text(encoding='utf-8')
m = re.search(r"MERCURY_SHIP_PROMPT =\s*((?:'[^']*'\s*\+?\s*)+);", MEMBER)
MEMBER_PROMPT = ''.join(re.findall(r"'([^']*)'", m.group(1))) if m else ''

LOOKS = {'fox': 'art/review/saturn/gen-tests/look-photo1-chibi.png', 'rabbit': 'art/review/saturn/gen-tests/look-photo2-chibi.png'}


def main() -> None:
    desc = {}
    for i in CAT['items']:
        mm = re.search(r'A gorgeous DJ music ship: (.*?) Somewhere', i['prompt'])
        desc[i['id'][4:]] = (i['ja'], mm.group(1))
    items = []
    keys = [k for k in desc if k not in SKIP]
    for k in keys:
        ja, d = desc[k]
        items.append({
            'id': f'sea-{k}', 'ja': ja, 'prompt': BASE.format(d=FIX.get(k, d)), 'w': 1152, 'h': 2048, 'size': [864, 1536],
            'refs': [f'design/cast/ship-catalog/cat-{k}.jpg', 'apps/web/public/planets/bg-mercury.webp', 'design/cast/ship-blend/ref-style.jpg'],
            'always': False,
        })
    if '--tests' in sys.argv:
        only = [a for a in sys.argv[1:] if a.isdigit()] or keys
        skip_t = {k for a in sys.argv[1:] if a.startswith('notest=') for k in a[7:].split(',')}
        only = [k for k in only if k not in skip_t]
        for k in only:
            for look, ref in LOOKS.items():
                items.append({
                    'id': f'test-{k}-{look}', 'model': 'bytedance:seedream@5.0-flash', 'prompt': MEMBER_PROMPT, 'w': 1152, 'h': 2048, 'size': [864, 1536],
                    'refs': [f'design/cast/ship-sea/sea-{k}.jpg', ref], 'always': False,
                })
    if '--cast' in sys.argv:
        # the residents', KIMORIN's and MIKIE's scenes (apps/web/lib/player/ship.ts CAST_SCENES), from their DJ figures
        block = re.search(r'CAST_SCENES[^=]*=\s*\{(.*?)\};', (ROOT / 'apps/web/lib/player/ship.ts').read_text(encoding='utf-8'), re.S).group(1)
        cast = dict(re.findall(r'(\w+):\s*"(\d\d)"', block))
        for key, k in cast.items():
            items.append({
                'id': f'cast-{key}', 'model': 'bytedance:seedream@5.0-flash', 'prompt': MEMBER_PROMPT, 'w': 1152, 'h': 2048, 'size': [864, 1536],
                'refs': [f'design/cast/ship-sea/sea-{k}.jpg', f'apps/web/public/planets/mercury-ship/dj-{key}.webp'], 'always': False,
            })
    redo = [a[5:] for a in sys.argv[1:] if a.startswith('redo=')]
    redo = [f'sea-{k}' for r in redo for k in r.split(',') if k]
    q = {
        'note': '依頼主 2026-12-05：水星の船は「帆なし・海ごと描く・円盤①」に決定。帆のない船を、夜の海に浮かんだ場面ごと Seedream 5.0 Pro で1回ずつ描く（人は乗っていない＝フォールバックにも使う）。会員ごとの絵は Flash でこの場面にキャラを描き足す（test-*：サンプルの姿キツネ・ウサギだけ、会員の写真は使わない）。05 気球・15 スピーカーの塔・24 ソーラーパネルは空をふさぐので外す。実行：Actions の「UI art」を queue=design/ship-sea-art-queue.json。',
        'dir': '../../../design/cast/ship-sea', 'png': True, 'always': '', 'redo': redo, 'ledger': 'design/cast/ship-sea/costs.md', 'items': items,
    }
    OUT.write_text(json.dumps(q, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(len(items), 'items')


if __name__ == '__main__':
    main()
