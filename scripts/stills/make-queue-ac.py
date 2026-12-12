#!/usr/bin/env python3
"""The story stills with characters painted in, repainted in the AC world style (client 2026-12-11: every background and
character in the new painterly touch, like the newest anime feature film; design/style-ac/bg/inventory.md 人入り・次回).

Writes design/style-ac-stills-queue.json for scripts/ui-art/paint.mjs (ui-art.yml, queue input). Each still is painted on
GPT Image 2.5 Sunburst from: the still the app shows now (the story moment and composition to keep) + the AC plate of
its place (design/style-ac/bg/<place>-base.jpg: the new look of the background) + the approved AC character sheets
(design/style-ac/charref/<who>/front.jpg) + the two people-free style references.
  <still>     the repaint (2:3, cropped to the still's 9:16 by scripts/stills/build-ac.py)
  <still>-o   for the stills where KIMORIN talks (media.ts STILL_MOUTH): the same picture with only the mouth open
Also the two weak plates of the backgrounds pass: moonwall-kimorin / moonwall-monban (too close to the base) and
sunsphere-base (odd structures) → design/style-ac/bg (their own queue items, painted into that folder by build-ac.py).
Run: python3 scripts/stills/make-queue-ac.py [--open] [id …]   (--open: only the open-mouth edits of the picked stills)
"""
import json
import os
import sys

SUNBURST = 'openai:gpt-image@2.5-sunburst'
STYLE = ['design/style-ac/refs/style-ref-1.jpg', 'design/style-ac/refs/style-ref-2.jpg']
OLD = 'apps/web/public/onboarding/s'
RAW = 'design/style-ac/stills'
BG = 'design/style-ac/bg'
ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
OPEN_ONLY = '--open' in sys.argv

CHAR = {
    'kc': ('design/style-ac/charref/kimorin/front.jpg',
           "KIMORIN as on his first day: a small fox-like spirit with a white mask-like face with blue markings, big white ears "
           "with blue insides, a fluffy white-and-black tail of many plumes — wearing the WHITE LAB COAT and the brass goggles "
           "(and the small gadget) exactly as in the first picture; paint his face, fur and proportions like the KIMORIN design "
           "reference, but keep the white coat and goggles of the first picture (not the red robe)"),
    'kr': ('design/style-ac/charref/kimorin/front.jpg',
           "KIMORIN: a small fox-like spirit with a white mask-like face with blue markings and blue swirl cheeks, big white "
           "ears with blue insides, round black sunglasses, a deep red hooded robe with white embroidery and blue jewels, a "
           "fluffy white-and-black plumed tail — exactly the KIMORIN design reference"),
    'o': ('design/style-ac/charref/obolon/front.jpg',
          "OBOLON: a floating black orb with two calm crescent-moon eyes and a blazing GOLD corona around it (the OBOLON "
          "design reference; never a white ring)"),
    'm': ('design/style-ac/charref/monban/front.jpg',
          "MONBAN: a tall faceless gatekeeper in a long black hooded robe with gold sigil embroidery, a single gold glint in "
          "the dark hood (the MONBAN design reference)"),
    'u': ('design/style-ac/charref/unchi/front.jpg',
          "うんちピンポンくん: a small cute golden swirl-shell mascot with big sparkling brown eyes and a happy smile (the "
          "design reference)"),
}

# still → (AC place plate, characters, the moment, open-mouth layer?)
STILLS = {
    'd2-gate-near-ots': ('earthgate', ['kc'], "over KIMORIN's shoulder, the colossal golden gate of the Earth temple ahead, glowing", False),
    'rv-kimorin': ('earthgate', ['kc'], "KIMORIN turns back toward us in front of the gate, curious and a little smug", True),
    'pp-hand': ('earthgate', ['kc'], "close-up: KIMORIN's white gloved paw holding out a small silver gadget toward us, offering it", False),
    'pp-head': ('earthgate', ['kc'], "close-up from below: the small silver gadget with a glowing ring screen worn on KIMORIN's head, goggles below it", False),
    'pp-show-coat': ('earthgate', ['kc'], "chest-up: KIMORIN in the white coat holding the glowing gadget in both paws, showing it to us", False),
    'd2-invite-hand': ('earthgate', ['m', 'kc'], "at the gate, MONBAN bends and hands a glowing invitation to KIMORIN; warm light from the open gate", False),
    'd2-gate-kimorin-face': ('earthgate', ['kc'], "close-up, KIMORIN facing us at the gate, goggles down over his eyes, serious", True),
    'd2-gate-kimorin-face-goggles-up': ('earthgate', ['kc'], "close-up, KIMORIN facing us at the gate, goggles pushed up on his forehead, eyes visible", True),
    'tk-kimorin-shock': ('greathall', ['kc'], "KIMORIN in the great hall, jumping back in shock, one paw up, eyes wide", True),
    'd2-hall-noorb-kb': ('greathall', ['kc'], "from behind KIMORIN's shoulder, the great hall's golden rings of light ahead, the orb not there yet", False),
    'tk-kimorin': ('greathall', ['kc'], "KIMORIN standing in the great hall under the golden rings, talking", True),
    'd2-hall-sky-monban': ('greathall', ['m', 'o', 'kc'], "wide low shot: MONBAN on the left, the black orb OBOLON floating in the middle under a beam of light, KIMORIN small on the right, the Earth hanging above in the starry sky", False),
    'tk-kimorin-sky2': ('greathall', ['kc'], "KIMORIN in the hall under the starry sky with the Earth above, thinking, paw at his chin", True),
    'tk-kimorin-cough': ('greathall', ['kc'], "KIMORIN coughs into his paw, embarrassed, under the starry sky with the Earth above", True),
    'tk-kimorin-sly': ('greathall', ['kc'], "KIMORIN with a sly knowing look, paw at his chin, under the starry sky with the Earth above", True),
    'tk-kimorin-surprised2': ('greathall', ['kc'], "KIMORIN surprised, paws up, under the starry sky with the Earth above", True),
    'tk-kimorin-wary': ('greathall', ['kc'], "KIMORIN wary, glancing aside, under the starry sky with the Earth above", True),
    'd2-hall-run-goggles-up': ('greathall', ['m', 'o', 'kc'], "in the great hall under the golden rings, MONBAN at the back left, OBOLON floating, KIMORIN in front, goggles up, running in", True),
    'gh-hall-low-b': ('launchhall', [], "very low angle: the colossal rocket standing in the launch hall, glowing rings around it, a glowing stair up to its door; no characters", False),
    'gh-ots-base-kb': ('launchhall', ['kc'], "over KIMORIN's shoulder (his back and ears in the lower left), the colossal rocket ahead in the launch hall", False),
    'gh-reverse': ('launchhall', [], "reverse shot: from the rocket's foot looking back at the launch hall's dark gothic spires and the starry sky; no characters", False),
    'gh-gem-monban': ('launchhall', ['m'], "close-up: MONBAN's black-gloved hand holding out a glowing golden gem, the launch hall behind", False),
    'gh-gem-kimorin-c': ('launchhall', ['kc'], "KIMORIN, goggles on his head, holding the glowing golden gem in both paws, amazed, its light on his face", False),
    'bw-kimorin': ('moonbowl', ['kc'], "KIMORIN beside the great water bowl in the Moon temple, talking, the bowl glowing in front", True),
    'd2-kimorin-after-nowing': ('moonhall', ['kr'], "KIMORIN in his red robe standing in the Moon temple hall, the Moon glowing through the arch behind him", True),
    'egg-bowl-stir': ('moonbowl', [], "the great water bowl of the Moon temple, its water slowly swirling with light; no characters", False),
    'egg-bowl-rise': ('moonbowl', [], "two eggs rise out of the swirling bowl: a blue Earth-patterned egg and a fiery golden Sun egg; no characters", False),
    'egg-bowl-float': ('moonbowl', [], "the two eggs (blue Earth egg and fiery Sun egg) float above the bowl, glowing; no characters", False),
    'egg-bowl-gem-sun': ('moonbowl', [], "a golden gem drops into the bowl toward the fiery Sun egg floating above; no characters", False),
    'egg-bowl-gem-moon': ('moonbowl', [], "the blue Earth egg and a cracked Sun egg float high above the bowl, the Moon temple behind; no characters", False),
    'pp-hand-robe': ('moonbowl', ['kr'], "close-up: KIMORIN's white paw (red robe sleeve) holding out the small silver gadget toward us", False),
    'pp-head-robe': ('moonbowl', ['kr'], "chest-up: KIMORIN in the red robe holding the glowing ring-screen gadget in both paws, showing it", False),
    'egg-bowl-crack-moon': ('moonbowl', [], "the glowing egg in the bowl cracks open with light pouring out; no characters", False),
    'hatch-pinpon-earth': ('moonbowl', ['u'], "うんちピンポンくん bursts out of the Earth egg in the bowl, joyful, light and shell pieces flying", False),
    'egg-bowl-crack-sun': ('moonbowl', [], "the fiery Sun egg in the bowl cracks open, golden light bursting out; no characters", False),
    'hatch-pinpon-sun': ('moonbowl', ['u'], "うんちピンポンくん pops out of the fiery Sun egg, shell pieces flying, golden light", False),
    'kimorin-holds-pinpon': ('moonbowl', ['kr', 'u'], "KIMORIN in his red robe holds うんちピンポンくん up in both paws, eyes closed, gentle smile", False),
    'd2-moon-bed-nowing': ('moonnight', ['kr', 'u'], "night: KIMORIN asleep in a white bed in the Moon temple, うんちピンポンくん sleeping beside him, the Earth in the sky", False),
    'moon-wall-monban': ('moonwall', ['m'], "the rune wall of the Moon temple shows MONBAN's image inside a glowing window, like a vision", False),
    'kimorin-cough-calm-1': ('earthhq', ['kr'], "KIMORIN in his red robe coughs into his paw, calm and dignified, in the Earth headquarters hall", False),
    'cutin-kimorin-thunder-b-2': ('', ['kr'], "dramatic close-up cut-in: KIMORIN thunderstruck, mouth open in shock, sweat drops, violet lightning bolts and speed lines behind him (gag cut-in background, no place)", False),
    'kimorin-collapse-1': ('earthhq', ['kr'], "KIMORIN collapsed to his knees on the polished floor, exhausted, a glowing Earth sigil high above", False),
    'kimorin-walkaway-noglobe-2': ('earthhq', ['kr'], "from behind: small KIMORIN in his red robe walking away down the long dark hall toward a glowing doorway", False),
    'kimorin-feet-stop-2': ('earthhq', ['kr'], "low close-up: KIMORIN's feet and robe hem stopping suddenly on the reflective floor", False),
    'kimorin-detective-2': ('', ['kr'], "dramatic close-up: KIMORIN with a sharp detective look, paw at his chin, one eye glinting, radiating gold light rays behind (cut-in background)", False),
    'sun-gold6-tree-two-1': ('suntree', ['kr', 'o'], "the giant tree of light on the Sun: tiny KIMORIN and OBOLON seen small from behind at the bottom, looking up at it", False),
    'sun-gold6-tree-two-2': ('suntree', ['kr', 'o'], "the same giant tree of light, KIMORIN and OBOLON tiny at the bottom, a little closer", False),
    'sun-gold6-eclipse-two-2': ('suntree', ['kr', 'o'], "the giant tree of light with a black eclipse orb (OBOLON) rising in front of it, tiny KIMORIN below", False),
}

BASE = ("Repaint the FIRST reference picture as the SAME story moment in a new painting style. Keep from it exactly: the "
        "composition, the camera position and angle, the framing and crop, which characters are in it and where, their "
        "poses, gestures, expressions and props, and the direction of the main light. ")
PLACE = ("The SECOND reference picture is the new painted look of this place: paint the background as that place (its "
         "architecture, palette and light), seen from the first picture's camera. ")
LOOK = ("The LAST two reference pictures are ONLY for the painting style — never copy their scenery or any person. Style: "
        "a painterly animated feature film (thick, clearly visible brush strokes and canvas texture, rich cinematic light, "
        "glowing particles, deep atmosphere), like the newest big-screen anime feature film: breathtaking, exciting and "
        "mystical. ")
END = ("Keep everything important inside the middle 84% of the width (the sides are trimmed to 9:16). No other characters, "
       "no people, no humans. No text, no letters, no numbers, no logos, no captions.")
MOON = (" COLOUR: the approved Moon temple palette exactly — cool violet, silver and moon-white light, deep blue-violet "
        "night, glowing crystal; NO warm gold or yellow light on the architecture (only the Sun egg and gems may glow gold).")
OPEN = ("Edit the first picture: keep everything exactly the same — the same characters, poses, framing, size, colours, "
        "brushwork, background and light — and change ONLY KIMORIN's mouth: it is now open as if speaking, a small natural "
        "open mouth in the same place. Nothing else changes. No text.")


def item(sid):
    place, who, moment, _ = STILLS[sid]
    old = f'{OLD}/{sid}.jpg'
    refs = [old] + ([f'{BG}/{place}-base.jpg'] if place else []) + [CHAR[w][0] for w in who] + STYLE
    chars = ''
    if who:
        n = 3 if place else 2
        parts = []
        for w in who:
            parts.append(f"reference {n} is {CHAR[w][1]}")
            n += 1
        chars = "Character designs to keep (identity, colours, outfit, proportions — only painted in the new style): " + '; '.join(parts) + '. '
    return {'id': sid, 'model': SUNBURST, 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'always': False,
            'refs': refs, 'prompt': BASE + (PLACE if place else '') + chars + LOOK + f"The moment: {moment}. " + END + (MOON if place.startswith('moon') else '')}


# the two weak plates of the backgrounds pass (design/style-ac/bg/angles.json cameras)
FIX = {
    'moonwall-kimorin': ("design/style-ac/bg/moonwall-base.jpg",
                         "Paint the SAME place as the first reference picture (the rune wall of the Moon's crystal temple) but from a "
                         "completely different camera: we stand right in front of the glowing rune wall with our back to it and look "
                         "the OTHER way, low and upward, across the crystal hall toward the far arched entrance and the starry night "
                         "beyond; the rune wall is NOT in view (only its faint glow on the floor from behind). "),
    'moonwall-monban': ("design/style-ac/bg/moonwall-base.jpg",
                        "Paint the SAME place as the first reference picture (the rune wall of the Moon's crystal temple) but from a "
                        "very different camera: a steep low angle from the side, close to the wall, looking UP along the towering rune "
                        "wall as it rises into the dark vaulted ceiling, the runes glowing silver-violet, crystal columns framing it; "
                        "the wall's glowing window is high in the frame. "),
    'sunsphere-base': ("design/style-ac/bg/sunsphere-base.jpg",
                       "Paint the place of the first reference picture again, cleaner: on the Sun, a vast plain of golden light under "
                       "a blazing sky, and above it the huge perfect black sphere (an eclipse-like orb) with a fiery gold corona; "
                       "a smooth mirror-like golden ground reflecting it. Remove every odd structure, pillar or broken shape: only the "
                       "sphere, the sky, the light and the ground. "),
}
FIX_END = ("Painterly animated feature film look (thick, clearly visible brush strokes and canvas texture), like the newest "
           "big-screen anime feature film: breathtaking, exciting and mystical, cinematic light, glowing particles. Low camera "
           "looking UP (見上げる). Portrait 2:3. Everything empty: no people, no figures, no creatures, no characters. Keep the "
           "lower third fairly calm. No text.")


def fix(fid):
    ref, p = FIX[fid]
    moon = (" COLOUR: the Moon temple palette — cool violet, silver and moon-white light, deep blue-violet night; NO warm gold."
            if fid.startswith('moon') else '')
    return {'id': fid, 'model': SUNBURST, 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'always': False,
            'refs': [ref] + STYLE, 'prompt': p + FIX_END + moon}


def main():
    items = []
    if OPEN_ONLY:
        for sid in (ARGS or [s for s, v in STILLS.items() if v[3]]):
            items.append({'id': f'{sid}-o', 'model': SUNBURST, 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'always': False,
                          'refs': [f'{RAW}/{sid}.jpg'], 'prompt': OPEN})
    else:
        ids = ARGS or [*STILLS, *FIX]
        for i in ids:
            base = i.split('~')[0]
            it = item(base) if base in STILLS else fix(base)
            it['id'] = i
            items.append(it)
    q = {'note': '人入りの静止画を AC の画風で描き直す（依頼主 2026-12-11）。いまの静止画の場面と構図＋場所の AC の絵＋キャラ参照シート。'
                 '<id>-o は口だけ開いた絵（キモリンが話す静止画の口の層）。scripts/stills/build-ac.py で onboarding/s/<id>.jpg にする',
         'dir': '../../../design/style-ac/stills', 'png': False, 'always': '', 'quality': 'medium', 'maxYen': 330, 'expectYen': 9,
         'ledger': 'design/style-ac/costs.md', 'redo': [], 'items': items}
    json.dump(q, open('design/style-ac-stills-queue.json', 'w'), ensure_ascii=False, indent=2)
    print(len(items), 'items')


if __name__ == '__main__':
    main()
