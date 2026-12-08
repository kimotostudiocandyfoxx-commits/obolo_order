"""
The homes' times of day (client 2026-12-08, step 4: 「現実世界が昼だったらどの惑星も全部昼…夜になったらどこの惑星も全部夜」 —
and 「ワクワクする神秘的な…どの惑星のどの時間帯もいいものになるなら」): each stage-set home (scripts/home-set) relit for the
bands it is not already painted in — 朝 morning, 昼 day, 夕 evening, 夜 night. The source is the clean plate (the home with
the three taken out, apps/web/public/planets/home-set/<planet>-<p|w>.webp), relit in place by a GPT edit: the composition,
the ground, the landmarks stay exactly; only the light, the sky, the colours and the lamps change. The three things are
relit on the page (HomeObjects: a light tint per band), so they keep their exact spots.

Nights are never scary (the client's rule): magical, lit, glowing — Neptune's night is bioluminescent, Pluto's lanterns
and aurora, Mars's neon.

  python3 scripts/home-set/mk-tod-queue.py design/home-tod-art-queue.json
"""
import json
import sys

# the band each home is painted in already (its plate is that band as it is)
NATIVE = {
    'saturn': 'day', 'jupiter': 'day', 'mercury': 'night', 'mars': 'night',
    'venus': 'evening', 'neptune': 'day', 'pluto': 'night', 'uranus': 'day',
}
LAYOUTS = {
    'saturn': ('p',),  # Saturn sideways keeps its old picture (its record floor), relit on the page
    'jupiter': ('p', 'w'), 'mercury': ('p', 'w'), 'mars': ('p', 'w'), 'venus': ('p', 'w'),
    'neptune': ('p', 'w'), 'pluto': ('p', 'w'), 'uranus': ('p', 'w'),
}
LIGHT = {
    'saturn': dict(
        morning="a soft pastel SUNRISE: a pink-and-gold dawn glow low in the sky, dewy pastel morning mist drifting between the clouds, gentle warm light, fresh and sweet",
        evening="a candy SUNSET: the sky glowing coral, peach, lilac and gold, the rainbow lit warm, long soft rosy light across the clouds and the record, a few first sparkles",
        night="a dreamy pastel NIGHT, bright and cute, never dark: a lavender-indigo sky full of twinkling stars and soft pastel nebula swirls, a glowing crescent moon, pastel fairy lights and glowing candy lamps among the clouds, the record shimmering with starlight",
    ),
    'jupiter': dict(
        morning="a fresh MORNING: soft misty dawn light, pale gold sunrays slanting through the trees, dew sparkling on the moss, a gentle peach-gold sky swirl",
        evening="a golden EVENING: warm amber sunset light pouring through the trees, long soft shadows, the Jupiter sky swirl glowing orange and rose, the first fireflies",
        night="a magical NIGHT forest, inviting and never scary: a starry deep-blue sky with the Jupiter swirl softly moonlit, hundreds of fireflies, glowing mushrooms, glowing fairy lights on the trees, the winding path softly luminous",
    ),
    'mercury': dict(
        morning="a pastel DAWN over the harbour: a pink, peach and gold sunrise sky, the aurora fading into soft ribbons, the sea sparkling rose-gold, the far castle towns catching the first light",
        day="a bright sunny DAY: a clear blue sky with soft white clouds and faint glowing aurora ribbons, the sea a sparkling turquoise and deep blue in the sunshine, the far castle towns white and gold",
        evening="a golden SUNSET harbour: an orange, rose and violet sky, the sun low over the far shore, the sea glittering gold, lanterns and town windows just lighting up",
    ),
    'mars': dict(
        morning="a rose-gold DAWN on Mars: a soft pink and apricot sky, the ringed planet pale and pearly, the crystal spires catching golden light, the neon still softly glowing",
        day="a bright clear Martian MIDDAY, clearly daytime and NOT a sunset: a high bright sun, a light airy sky of pale butterscotch fading to soft lavender-blue at the top with a few white clouds, the ringed planet pale and faint like a daytime moon, the crystal spires white and gleaming, crisp short shadows, the deck bright with sunlit reflections, the neon lights off or faint",
        evening="a magenta DUSK: a sky of hot pink, orange and violet, the ringed planet glowing, the neon lights turning on all over the city, warm reflections on the deck",
    ),
    'venus': dict(
        morning="a pearly SUNRISE above the clouds: soft pink, lilac and pale gold light, the cloud sea glowing gently, fresh and luminous",
        day="a bright luminous DAY above the clouds: a clear sky blue, the cloud sea white and soft gold in the sunshine, crisp and airy",
        night="a magical NIGHT above the clouds, never dark: a deep blue-violet sky full of stars and a bright crescent moon, the cloud sea lit silver by the moon, little glowing lanterns floating, the observatory windows glowing warm",
    ),
    'neptune': dict(
        morning="a soft MORNING in the sea: rosy-gold sunbeams slanting down from the surface, pastel pink and turquoise water, gentle sparkles",
        evening="an EVENING in the sea: amber and violet light filtering down from the surface, warm coral glow, the first glowing jellyfish lighting up",
        night="a bioluminescent NIGHT in the sea, wondrous and friendly, NOT dark and NOT scary: deep teal-blue water made bright by glowing plankton, cute glowing jellyfish like lanterns, coral and seaweed glowing neon pink, turquoise and violet, the sand softly lit",
    ),
    'pluto': dict(
        morning="a pastel DAWN on the snow: a pink and lavender sky, the snowfield glowing soft gold and rose, the lanterns still faintly lit, the tower catching the first light",
        day="a bright crisp snowy DAY: a pale clear blue sky with a faint moon, the snowfield sparkling white in the sun, soft blue shadows, the tower's stone and windows clear",
        evening="a violet-gold TWILIGHT: the sky deep violet fading to gold at the horizon, the first stars, the lanterns and the tower windows lighting up warm, the snow tinted lilac",
    ),
    'uranus': dict(
        morning="a soft peachy MORNING: a pastel pink and peach sky, gentle morning mist over the town, fresh soft light on the promenade",
        evening="a candy SUNSET: a pink, orange and lilac sky, the pastel rings glowing, shop lights and heart lamps turning on, warm reflections on the glossy tiles",
        night="a pastel NIGHT, cute and bright, never dark: a soft indigo-lilac sky full of stars, the pastel rings glowing, glowing pastel neon signs, heart-shaped lamps and lit-up shop windows along the street, the glossy tiles reflecting the lights",
    ),
}
BANDS = ('morning', 'day', 'evening', 'night')


def prompt(p: str, band: str) -> str:
    return (
        f"Relight THIS EXACT picture to {LIGHT[p][band]}. "
        "Keep EVERYTHING else exactly as it is: the same composition and framing, the same horizon line, the same ground, floor, "
        "water and cloud shapes in the same places, the same landmarks, buildings, trees and props at the same positions and sizes, "
        "the same camera angle and perspective. The empty areas stay empty. Change ONLY the light, the sky, the colours, the shadows "
        "and the lamps or glows. Keep the same high-end anime film key-art style, painterly cel shading, crisp and detailed. "
        "Add no people, no characters, no animals, no vehicles, no furniture, no new buildings, no text, no logos."
    )


def main(out: str) -> None:
    items = []
    first = {('jupiter', 'p', 'night'), ('mercury', 'p', 'day'), ('neptune', 'p', 'night'), ('uranus', 'w', 'evening')}
    allv = []
    for p, lays in LAYOUTS.items():
        for lay in lays:
            for band in BANDS:
                if band == NATIVE[p]:
                    continue
                w, h = (864, 1536) if lay == 'p' else (1536, 864)
                allv.append(((p, lay, band) not in first, dict(
                    id=f"tod/{p}-{lay}-{band}", ja=f"{p} {'たて' if lay == 'p' else 'よこ'} {band}",
                    model="openai:gpt-image@2.5-sunburst", w=w, h=h, size=[w, h], quality="high", always=False,
                    refs=[f"apps/web/public/planets/home-set/{p}-{lay}.webp"], prompt=prompt(p, band))))
    items = [x for _, x in sorted(allv, key=lambda t: t[0])]
    q = {
        "note": "依頼主 2026-12-08（ステップ4・時間帯）：舞台のホームを 朝・昼・夕・夜 に描き分ける（今の絵の時間帯はそのまま）。3つを抜いた背景を同じ構図のまま光だけ変える。夜は怖くしない（神秘的でワクワク）。scripts/home-set/mk-tod-queue.py で作る。",
        "dir": "../../../design/cast/home-set", "png": False, "always": "", "quality": "high", "redo": [],
        "ledger": "design/cast/home-set/tod/costs.md", "maxYen": 700, "budgetYen": 700, "expectYen": 11, "items": items,
    }
    with open(out, 'w') as f:
        json.dump(q, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(len(items), 'items')


if __name__ == '__main__':
    main(sys.argv[1])
