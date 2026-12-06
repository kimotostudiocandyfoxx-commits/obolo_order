"""client 2026-12-06 (round 3): rooms whose STYLE matches each planet's home (pop/cute for Saturn/Jupiter/Uranus, dreamy fantasy
anime for Venus/Neptune/Pluto), each type clearly different by time of day, main colour, camera angle and how works are shown.
2 types per planet, sky accent -> design/rooms-v3-art-queue.json. Run from the repo root."""
import json

COL = 'clear sky blue'
POP = ("STYLE: match the attached reference picture's art style exactly - a bright, cheerful, CUTE POP anime illustration, "
       "playful rounded shapes, candy colours, clean line art, soft cel shading with glossy highlights, highly detailed and "
       "polished like a top anime film background, inviting and fun. NOT realistic, NOT gritty, NOT dark, NOT photoreal, NOT a 3D render.")
DREAM = ("STYLE: match the attached reference picture's art style - a DREAMY FANTASY ANIME illustration, soft glowing light, gentle "
         "painterly anime background art with clean shapes, whimsical and magical, highly detailed and polished like a top anime "
         "film, cosy rather than grand. NOT realistic, NOT photoreal, NOT a 3D render.")
END = "No people, no characters, no animals. No text, no letters, no numbers, no logos, no watermark, no UI. Vertical 9:16."
# planet, key, ja, room, place, time/light, main colour, camera, display of works, style
T = [
 ('saturn', 'c', '巨大ターンテーブルの部屋', "a personal RECORD ROOM on Saturn",
  "the room IS a gigantic vinyl turntable: you stand on the spinning record platter, a huge tonearm arching overhead like a bridge, candy-striped speaker towers",
  "bright NOON, sparkling sunshine, pastel rainbow sky with Saturn's rings", "mint green and cream", "LOW ANGLE looking up at the tonearm",
  "ONE big SQUARE album-jacket frame (1:1, about 50% of the width) standing upright on the platter in the upper middle, facing the viewer; its inside BLANK plain dark; small empty record-sleeve stands around the platter edge in the lower third (draw them empty)", POP),
 ('saturn', 'h', 'シャボン玉のレコード部屋', "a personal RECORD ROOM on Saturn",
  "a room inside a giant iridescent soap bubble floating in the sky, smaller bubbles drifting around, a cushion sofa and a little turntable",
  "pink and lilac SUNSET, warm glow", "lilac and peach", "HIGH ANGLE looking slightly down into the bubble",
  "ONE big SQUARE frame (1:1, about 48% of the width) FLOATING inside its own bubble in the upper middle, facing the viewer; its inside BLANK plain dark; a few empty smaller floating bubbles in the lower third for small sleeves (draw them empty)", POP),
 ('jupiter', 'e', '滝の裏のギャラリー', "a personal ART GALLERY on Jupiter",
  "a cosy hidden gallery cave behind a sparkling waterfall, the water curtain glowing, moss, round wooden doors, little lanterns",
  "fresh MORNING light shining through the water curtain, rainbows in the spray", "emerald and aqua", "3/4 SIDE view from the left",
  "ONE big portrait picture FRAME (about 3:4, about 48% of the width) on the rock wall in the upper middle, facing the viewer; its inside BLANK warm canvas; a low mossy ledge in the lower third, empty", POP),
 ('jupiter', 'd', 'きのこの光る美術館', "a personal ART GALLERY on Jupiter",
  "a playful museum hall among giant glowing mushrooms, mushroom-cap lamps, curly vines, fireflies",
  "NIGHT, glowing bioluminescent mushrooms and fireflies, deep blue-violet night", "violet and glowing teal", "straight-on WIDE view",
  "ONE big portrait FRAME (about 3:4, about 46% of the width) on a mushroom-stem PEDESTAL in the upper middle, facing the viewer; its inside BLANK warm canvas; glass display cases on small mushrooms in the lower third, empty", POP),
 ('uranus', 'c', '回転木馬のショップ', "a personal GOODS SHOP on Uranus",
  "a goods shop built inside a pastel CAROUSEL, merry-go-round horses and swans, striped canopy, mirrors and bulbs",
  "sunny AFTERNOON, pastel sky and fluffy clouds", "strawberry pink and butter yellow", "LOW ANGLE",
  "ONE big empty spot-lit display PEDESTAL on the carousel's centre column in the upper middle, facing the viewer, NOTHING on it; empty little shelves between the carousel poles in the lower third", POP),
 ('uranus', 'b', '宇宙のガチャガチャ屋', "a personal GOODS SHOP on Uranus",
  "a capsule-toy shop, walls of giant colourful gacha machines and floating capsules, glossy toy shapes",
  "NIGHT with pastel neon glow and stars outside the window", "mint and lavender neon", "HIGH ANGLE",
  "ONE big empty GLASS CASE (about 50% of the width) on a counter in the upper middle, facing the viewer, NOTHING inside; empty open capsules on a shelf in the lower third", POP),
 ('venus', 'd', '灯台のラジオ', "a personal RADIO STATION booth on Venus",
  "a cosy radio room at the top of a seaside lighthouse, the lamp turning, round windows, a glittering sea far below",
  "golden SUNSET, warm amber sky", "amber and rose", "3/4 SIDE view",
  "ONE big SQUARE on-air screen (1:1, about 48% of the width) in the upper middle, facing the viewer; its inside BLANK plain dark; a broadcasting desk with a microphone in the lower third, its top otherwise clear", DREAM),
 ('venus', 'f', '飛行船の放送室', "a personal RADIO STATION booth on Venus",
  "a broadcast cabin inside a whimsical airship gondola, brass dials, big curved windows, propellers outside",
  "early MORNING, pale pink dawn above a sea of clouds", "peach and pale gold", "LOW ANGLE",
  "ONE big SQUARE screen (1:1, about 48% of the width) built into the cabin in the upper middle, facing the viewer; its inside BLANK plain dark; a small desk with a microphone in the lower third, otherwise clear", DREAM),
 ('neptune', 'b', '沈没船のゲームセンター', "a personal GAME CENTER under Neptune's sea",
  "a game center inside a sunken ship, wooden beams, treasure chests, coral growing through portholes, little fish",
  "turquoise DAYLIGHT rays slanting down from the surface", "turquoise and gold", "HIGH ANGLE",
  "ONE big SQUARE game screen (1:1, about 48% of the width) in a ship's-wheel arcade frame in the upper middle, facing the viewer; the screen BLANK unlit near-black; a control deck with joysticks and an empty ledge in the lower third", DREAM),
 ('neptune', 'h', 'クジラのお腹のアーケード', "a personal GAME CENTER under Neptune's sea",
  "a cosy arcade inside the belly of a gentle giant whale, the ribs like arches, glowing plankton lights, soft cushions",
  "deep NIGHT, glowing violet and pink bioluminescence", "violet and coral pink", "LOW ANGLE",
  "ONE big SQUARE game screen (1:1, about 48% of the width) floating between the ribs in the upper middle, facing the viewer; the screen BLANK unlit near-black; an empty game-cover shelf in the lower third", DREAM),
 ('pluto', 'c', '巨大な本の中の図書館', "a personal LIBRARY on Pluto",
  "a library built inside a gigantic open book, its pages curving up as walls, paper staircases, little paper birds",
  "soft snowy MORNING light, pale blue sky", "cream and powder blue", "HIGH ANGLE looking down into the book",
  "ONE big OPEN BOOK on a reading lectern in the upper middle (about 50% of the width), facing the viewer, both pages BLANK; an empty low shelf in the lower third", DREAM),
 ('pluto', 'd', '天文台の図書館', "a personal LIBRARY on Pluto",
  "a library in a round observatory, a big brass telescope, a starry glass dome, ladders and curved shelves",
  "AURORA NIGHT, green and purple aurora through the dome", "midnight blue and aurora green", "LOW ANGLE",
  "ONE big OPEN BOOK FLOATING in the air in the upper middle (about 50% of the width), facing the viewer, both pages BLANK; an empty curved shelf in the lower third", DREAM),
]
items, ja = [], {}
for pl, k, name, room, place, time, colour, cam, disp, style in T:
    pr = (f"{room}: {place}. Light and time: {time}. Main colour scheme: {colour}, with the room's accent lights, glow and trims in {COL} "
          f"(the owner's colour, clearly the accent). Camera: {cam}. Works display: {disp}. Keep the area right around the display calm "
          f"so pictures placed there read clearly. {style} {END}")
    i = f'v3-{pl}-{k}-sky'
    items.append(dict(id=i, model='openai:gpt-image@2.5-sunburst', prompt=pr, w=864, h=1536, size=[864, 1536], quality='medium',
                      always=False, refs=[f'apps/web/public/planets/bg-{pl}.webp'], ja=name + '（v3）'))
    ja[i] = name + '（v3）'
q = dict(note='依頼主 2026-12-06（3回目の試し）：タッチは星ごとにホームとそろえる（土星・木星・天王星＝ポップでかわいい、金星・海王星・冥王星＝夢のファンタジーアニメ）。種類ごとに時間帯・色・カメラ・飾り方を変える。1惑星2種類、空色。',
         dir='../../../design/cast/rooms-pilot', png=False, always='', quality='medium', redo=[], ledger='design/cast/rooms-pilot/costs.md', items=items)
json.dump(q, open('design/rooms-v3-art-queue.json', 'w'), ensure_ascii=False, indent=1)
names = json.load(open('design/cast/rooms-pilot/names.json'))
names.update(ja)
json.dump(names, open('design/cast/rooms-pilot/names.json', 'w'), ensure_ascii=False, indent=1)
print(len(items))
