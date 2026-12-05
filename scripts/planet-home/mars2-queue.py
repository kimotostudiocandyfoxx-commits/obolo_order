#!/usr/bin/env python3
"""
Client 2026-12-04 (story M-R412 追記, 画面設計/mars.md): Mars rebuilt the way Mercury was — a near-future Mars in the same
rich anime-illustration touch (people never photoreal). PHASE 1 = art candidates for the client to choose (not wired):

  home-1..3    the Mars home background (9:16, calm open sky where the UFOs float, the city below)    Seedream Pro
  sky-1..2     the overhead / sky view of the same city                                               Seedream Pro
  theater-1..2 マイシアター: a cinema on a glowing ring stage floating in the sky, big screen facing us  Seedream Pro
  ufo-01..16   flying-stage UFO designs (a stage on top for a person, no person), light grey bg, cut  Seedream Pro
  `--stage tests --picks ufo-01,...`: the member path tried on 4 UFOs × the fox / rabbit sample looks (never a member photo)
  testf-*      Flash: this UFO with this character performing on its stage (home-size mini)
  testk-*      klein: the same, the UFO as the first reference

Writes design/mars2-art-queue.json (pictures in design/cast/mars2/).
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'design/mars2-art-queue.json'
DIR = 'design/cast/mars2'
PRO = 'bytedance:seedream@5.0-pro'
FLASH = 'bytedance:seedream@5.0-flash'
KLEIN = 'runware:400@4'

TOUCH = (
    'Rich painterly anime feature-film background illustration, intricate detail, cinematic lighting, luminous and '
    'magical, awe-inspiring, the touch of a high-end Japanese anime film. NOT photoreal, NOT a 3D render, NOT glossy CG. '
    'No people, no characters, no text, no letters, no logos, no UI.'
)
MARS = (
    'A near-future city on Mars at dusk turning into night: the sky shifting from deep red-orange at the horizon through '
    'magenta to violet and indigo above, a huge ringed planet hanging in the sky, thin red dust haze, scattered stars. '
    'Slender, very tall crystal-like spires of glass and light (faceted, translucent, glowing from inside in rose, violet '
    'and cyan) rise from rust-red mesas; glowing light-lines run along the streets and between the towers like circuits; '
    'several glowing ring stages (thin halo-like rings of light around a flat stage disc) float in the air between the '
    'towers.'
)
HOME = [
    ('home-1', 'The city fills only the LOWER third: the spires seen from a high balcony, their tips glowing; the whole '
               'UPPER two-thirds is calm open sky (the gradient, the big planet small at upper-left, faint glowing rings far '
               'away) with plenty of empty space where flying stages can float.'),
    ('home-2', 'Seen from a red mesa top looking across a canyon to the crystal city on the far side, which sits low in the '
               'picture; three floating ring stages hang in mid-air at different depths; a vast calm sky above with the '
               'giant ringed planet rising behind the spires; a soft open middle area.'),
    ('home-3', 'A wide bay of red sand with a mirror-like shallow lake reflecting the glowing spires along the bottom of the '
               'picture; the city skyline low and wide; aurora-like magenta light ribbons and the huge planet in the upper '
               'sky; lots of clean open sky in the middle and top.'),
]
SKY = [
    ('sky-1', 'Seen from straight above, high in the sky: the crystal city as a glowing pattern of spires and plazas on the '
              'red ground, bright light-lines running between districts like a circuit of light, several glowing ring '
              'stages floating above the city at different heights casting soft halos, canyons and mesas around the edges, '
              'red-violet haze.'),
    ('sky-2', "A high bird's-eye view tilted slightly toward the horizon: the city spread out below with glowing light-line "
              'avenues converging on a central crystal tower, floating ring stages like halos over each district, the '
              'curved horizon of Mars and the giant planet at the top, dusk colours.'),
]
THEATER = [
    ('theater-1', 'A small luxurious open-air cinema built ON TOP of a huge glowing ring stage floating high in the Mars '
                  'sky: rows of plush velvet seats in the foreground (seen from behind, empty), warm aisle lights, and a '
                  'BIG BLANK cinema screen facing the viewer straight on in the centre (plain dark, nothing on it, a clean '
                  'flat rectangle about 60% of the width), framed by elegant crystal pillars and red curtains pulled '
                  'aside; around it the twilight sky, the crystal spires far below, the giant planet. The screen area calm '
                  'and readable.'),
    ('theater-2', 'An elegant domed cinema of glass and light standing on a floating glowing ring stage above the crystal '
                  'city; seen from inside the dome: a few rows of curved seats at the bottom (empty), soft spotlights, and '
                  'one big BLANK screen facing the viewer straight on in the middle (plain dark, nothing on it, a flat '
                  'rectangle about 60% of the width); through the glass dome above, the red-violet Mars sky and the giant '
                  'planet; light-lines and floating rings outside.'),
]
UFO_TAIL = (
    'It is a FLYING STAGE: a flat open round stage deck on its top, clearly visible, EMPTY and ready for one performer '
    '(no person, no figure, no character on it), small stage lights around its rim, a glowing underside / thrusters of '
    'light. Seen from the front at a slight angle from above so the top stage is visible, centred, the WHOLE craft inside '
    'the frame with a clear margin on every side. Premium and exciting, NOT a toy, NOT plastic, NOT a 3D render. Rich '
    'painterly anime illustration, crisp clean edges, sharp details. Alone on a plain flat light-grey background '
    '(#C8C8C8): NO sky, NO city, NO shadow, NO glow on the background. No people, no text, no letters, no logos.'
)
UFOS = [
    ('ufo-01', '銀の流線型ステージ', 'A sleek silver flying saucer with flowing aerodynamic lines and a mirror finish, a ring of soft white light under it.'),
    ('ufo-02', '水晶のステージ', 'A flying stage carved of translucent rose-and-violet crystal, faceted like a gem, glowing from inside, small crystal shards orbiting it.'),
    ('ufo-03', 'ネオンのクラブ円盤', 'A black flying disc traced with magenta and cyan neon lines, speaker rings on its sides pulsing with light, club vibes.'),
    ('ufo-04', '金の王宮円盤', 'A luxurious gold and ivory flying platform with ornate filigree, tiny domes and gilded rails, warm golden light.'),
    ('ufo-05', '光る輪の舞台', 'A small stage disc floating inside two crossed glowing halo rings that circle around it, pure light and white metal.'),
    ('ufo-06', '赤い砂の古代円盤', 'An ancient Martian flying stage of rust-red stone with glowing carved runes and a bronze rim, mysterious and old.'),
    ('ufo-07', '夜空のドーム円盤', 'A deep navy flying saucer whose surface shows a starry night sky with a glowing constellation pattern, silver trims.'),
    ('ufo-08', '花びらの円盤', 'A flying stage shaped like a blooming lotus of glowing pink-white petals around the deck, gentle and magical.'),
    ('ufo-09', '未来のレースクラフト', 'A sharp angular racing hovercraft-stage in white and red with fins and blue thrusters, fast and futuristic.'),
    ('ufo-10', 'クラゲの浮遊ステージ', 'A floating stage under a translucent glowing jellyfish-like canopy with trailing light tentacles below, iridescent.'),
    ('ufo-11', 'ホログラムの円盤', 'A thin transparent disc made of holographic light panels and wireframe lines in cyan and violet, half real, half hologram.'),
    ('ufo-12', '月の銀細工円盤', 'A crescent-moon shaped flying stage of silver filigree with small hanging lanterns and a soft moonlight glow.'),
    ('ufo-13', 'プラズマの円盤', 'A dark metal saucer with a swirling core of violet plasma under a glass ring, lightning-like arcs crackling around it.'),
    ('ufo-14', '雲の上の円盤', 'A white and pearl flying stage resting on a small cloud of glowing pink mist, wings of light at its sides, dreamy.'),
    ('ufo-15', '火星の火の円盤', 'A black obsidian flying disc with glowing orange magma cracks and ember sparks drifting from its rim.'),
    ('ufo-16', '音波の円盤', 'A flying stage ringed by concentric rings of glowing sound waves and equalizer bars of light rising around the deck.'),
]
SAMPLES = [
    ('fox', 'art/review/saturn/gen-tests/look-photo1-chibi.png'),
    ('rabbit', 'art/review/saturn/gen-tests/look-photo2-chibi.png'),
]
PERFORM = (
    'Draw THIS character (the SECOND reference picture: keep the face, hood, ears, sunglasses, outfit and colours exactly) '
    'as a cute chibi performer STANDING ON THE TOP STAGE of THIS flying stage UFO (the FIRST reference picture: keep the '
    'UFO exactly the same shape, materials, colours and lights), facing the viewer, singing with one hand raised. The '
    'character big and cute, about half the picture height; the UFO only a little bigger than the character. Sharp clean '
    'edges, sharp details. Alone on a plain flat light-grey background (#C8C8C8): NO sky, NO city, NO shadow. No text, no '
    'letters, no logos.'
)


def items(stage, picks):
    out = []
    if stage == 'cands':
        for group, ja in ((HOME, 'ホーム候補'), (SKY, '上空候補'), (THEATER, 'シアター候補')):
            for i, extra in group:
                out.append({'id': i, 'ja': ja, 'model': PRO, 'prompt': f'{MARS} {extra} Portrait 9:16 composition. {TOUCH}',
                            'w': 1440, 'h': 2560, 'size': [720, 1280], 'always': False})
        for i, ja, desc in UFOS:
            out.append({'id': i, 'ja': ja, 'model': PRO, 'prompt': f'A gorgeous futuristic flying stage UFO for Mars: {desc} {UFO_TAIL}',
                        'w': 2048, 'h': 2048, 'size': [1024, 1024], 'cut': True, 'always': False})
    else:
        for u in picks:
            for s, ref in SAMPLES:
                for tag, model in (('testf', FLASH), ('testk', KLEIN)):
                    out.append({'id': f'{tag}-{u}-{s}', 'model': model, 'prompt': PERFORM, 'w': 1024, 'h': 1024,
                                'size': [1024, 1024], 'refs': [f'{DIR}/{u}.jpg', ref], 'cut': True, 'always': False})
    return out


if __name__ == '__main__':
    stage = 'tests' if '--stage' in sys.argv and sys.argv[sys.argv.index('--stage') + 1] == 'tests' else 'cands'
    picks = sys.argv[sys.argv.index('--picks') + 1].split(',') if '--picks' in sys.argv else []
    new = items(stage, picks)
    old = json.loads(OUT.read_text()) if OUT.exists() else {'items': []}
    keep = [x for x in old['items'] if all(x['id'] != y['id'] for y in new)]
    q = {
        'note': '依頼主 2026-12-04（M-R412 追記）：火星を水星と同じ作り方で作り直す。第1段＝候補の絵（ホーム3・上空2・シアター2・UFO16）と、会員の作り方の試し（UFO4種×見本のキツネ/ウサギ、Flash と klein）。アプリにはまだ入れない。実行：Actions の「UI art」を queue=design/mars2-art-queue.json。',
        'dir': f'../../../{DIR}', 'png': False, 'always': '', 'redo': [], 'ledger': f'{DIR}/costs.md',
        'items': keep + new,
    }
    OUT.write_text(json.dumps(q, ensure_ascii=False, indent=1) + '\n')
    print(len(q['items']), 'items')
