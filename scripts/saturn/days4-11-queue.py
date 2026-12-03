#!/usr/bin/env python3
"""Client 2026-12-03: the missing pictures of days 4–11 → design/days4-11-art-queue.json (painted by .github/workflows/ui-art.yml
into design/cast/days4-11, then copied to apps/web/public/onboarding/s at 720×1280).

Usage: python3 scripts/saturn/days4-11-queue.py
"""
import json

S = 'apps/web/public/onboarding/s/'
STYLE = (' Vertical still of a premium Japanese anime feature film, in exactly the painterly look of the reference pictures '
         '(the same light, detail and colour richness). No text, no letters, no numbers, no logos, no watermark.')
NOBODY = ' Nobody in the picture: no people, no characters.'
items = []


def add(i, refs, p, extra=NOBODY):
    items.append({'id': i, 'refs': refs, 'prompt': p + extra + STYLE, 'w': 1152, 'h': 2048, 'size': [1080, 1920]})


add('mend-rocket-planets', [S + 'rocket-earth.jpg'],
    "Inside the same brass-and-wood rocket cabin as the reference, looking out of its big round window: out in the starry sea of "
    "space, eight planets lined up in a gentle arc, each small and glowing - Saturn ringed with giant black records, green forested "
    "Jupiter, blue ocean Mercury, red Mars with tower lights, golden Venus with radio rings, small icy Pluto with tiny lights, deep "
    "blue Neptune, pale teal Uranus with its rings on their side. Warm cabin light, wonder.")
add('mend-window-works', [S + 'rocket-earth.jpg', S + 'arr-venus.jpg'],
    "Through the round window of the rocket cabin, the planets glow with the members' works rising like lights: tiny glowing kororin "
    "balls over Saturn, butterflies over Jupiter, little ships over Mercury, small UFOs over Mars, rings of radio waves over Venus, lit "
    "shop windows over Uranus, lanterns over Pluto and neon over Neptune, all drifting up into the stars like a festival of light.")
add('mend-bluena-obolon', [S + 'bluena.jpg', 'apps/web/public/onboarding/obolon.webp'],
    "A close-up of a square glowing magic screen floating in a dark room; the screen shows a pure black orb (copy the black orb with "
    "two calm eyes from the second picture) in its centre, and behind the orb a thin brilliant GOLDEN RING of light like a solar "
    "eclipse corona spreads out. Mysterious, solemn.", extra='')
add('eclipse-ring', [S + 'sun-inside.jpg'],
    "The same warm white world of light inside the Sun as the reference, white pillars in a misty circle; far away the blinding ball of "
    "light is now covered exactly by a perfectly black orb: only a brilliant GOLDEN RING of light (an eclipse corona) remains around "
    "it, golden rays streaming, the white world dims to warm amber.")
add('mars-sand', [S + 'mars-screens.jpg'],
    "Mars, the movie planet: at the foot of the tall towers covered with giant screens (as in the reference, the screens glowing soft "
    "pink), an open plaza of RED SAND under a dusky purple-orange sky; the sand in the foreground is smooth and empty, a few "
    "footprints, as if someone has just arrived. Camera at standing eye level.")
add('bati-compass', ['apps/web/public/talk/moon/temple-bati.webp'],
    "The same Moon temple terrace with the wide white marble bowl of glowing water as the reference; down a soft pillar of light from "
    "the starry sky, a beautiful ornate GOLDEN COMPASS (an old brass and gold compass with star engravings and a glowing needle) "
    "descends slowly above the bowl, sparkles around it, the needle spinning.")
for i, ref, p in [
    ('fly-butterfly', 'arr-jupiter-canopy.jpg', "Above the giant forest of Jupiter, a single luminous BUTTERFLY whose wings are a painted picture flies up and away toward the green banded sky, trailing sparkles."),
    ('fly-ship', 'arr-mercury-sea.jpg', "Over the endless blue sea of Mercury, a small glowing paper-like SHIP with a music-note sail sails off toward the bright horizon, little musical sparkles in its wake."),
    ('fly-ufo', 'arr-mars-city.jpg', "Above the red city of screen towers on Mars, a small round glowing UFO with a film-reel rim zooms up into the dusky sky, its light beam sparkling."),
    ('fly-radio', 'arr-venus.jpg', "Over the golden clouds of Venus, a small vintage RADIO with little wings flies up, rings of radio waves rippling around it, toward the floating glass broadcast booths."),
    ('fly-owl', 'arr-pluto.jpg', "Over the dark ice plain of Pluto with its scattered small lights, a white OWL carrying an open glowing book in its talons flies up toward the stars."),
    ('fly-sub', 'arr-neptune.jpg', "Deep in Neptune's sea among the neon shell buildings, a small round-windowed SUBMARINE glides away upward, bubbles and neon light trailing behind it."),
    ('fly-balloon', 'arr-uranus.jpg', "Above the cloud-top meadow town of Uranus, a small colourful hot-air BALLOON carrying a gift box drifts up past the rope bridges toward the huge pale planet."),
]:
    add(i, [S + ref], p)

q = {
    'note': '依頼主 2026-12-03：4〜11日目の足りない絵（M-ENDの窓とOBOLONのスクリーン、日食の金の輪、火星の砂の上のMIKIE登場の背景、コンパス、はじめての作品が飛んでいく差し込み絵）。',
    'dir': '../../../design/cast/days4-11', 'png': True, 'always': '', 'redo': [], 'items': items,
}
json.dump(q, open('design/days4-11-art-queue.json', 'w'), ensure_ascii=False, indent=1)
print(len(items))
