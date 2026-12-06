"""client 2026-12-06: the personal rooms of Saturn, Jupiter, Uranus, Venus, Neptune and Pluto — 6 types per planet in the
planet's own home style (round 3 of the pilot: pop for Saturn/Jupiter/Uranus, dreamy fantasy anime for Venus/Neptune/Pluto),
each type clearly different (time of day, main colour, camera, how works are shown), painted once per member colour with
GPT-2.5 Sunburst (never klein: it shifts the whole mood). Saturn has NO screen or frame: the floor is records where the
person's kororins hop. Venus: strong outside silhouettes, not similar interiors.

  python3 scripts/planet-home/rooms/mkqueue.py sky      -> design/rooms-art-queue.json (the sky version of each new type)
  python3 scripts/planet-home/rooms/mkqueue.py colours  -> + the other 9 colours, each repainting its sky version
Run from the repo root. Pictures: design/cast/rooms/<planet>-<type>-<colour>.jpg (the kept round-3 pictures are copied in
as <planet>-<type>-sky.jpg)."""
import json
import sys

COLOURS = {
    'red': 'vivid ruby red', 'orange': 'bright tangerine orange', 'yellow': 'sunny lemon yellow', 'green': 'fresh emerald green',
    'sky': 'clear sky blue', 'blue': 'deep royal blue', 'purple': 'rich violet purple', 'pink': 'candy pink',
    'white': 'pearl white and silver', 'black': 'glossy obsidian black with silver edge light',
}
POP = ("STYLE: match the attached reference picture's art style exactly - a bright, cheerful, CUTE POP anime illustration, "
       "playful rounded shapes, candy colours, clean line art, soft cel shading with glossy highlights, highly detailed and "
       "polished like a top anime film background, inviting and fun. NOT realistic, NOT gritty, NOT photoreal, NOT a 3D render.")
DREAM = ("STYLE: match the attached reference picture's art style - a DREAMY FANTASY ANIME illustration, soft glowing light, gentle "
         "painterly anime background art with clean shapes, whimsical and magical, highly detailed and polished like a top anime "
         "film, cosy rather than grand. NOT realistic, NOT photoreal, NOT a 3D render.")
END = "No people, no characters, no animals. No text, no letters, no numbers, no logos, no watermark, no UI. Vertical 9:16."
SAT_FLOOR = ("NO screen, NO picture frame, NO display anywhere. The lower 45% of the picture is a BIG FLAT open record surface (a "
             "giant vinyl record lying flat, seen from slightly above, its grooves shining) - an uncluttered stage where little "
             "round characters will hop; nothing standing on it, its middle completely clear.")
SQ = "ONE big SQUARE screen (1:1, about 46% of the width) in the upper middle, facing the viewer; the screen BLANK plain near-black, unlit"
FR = "ONE big portrait picture FRAME (3:4, about 46% of the width) in the upper middle, facing the viewer; its inside BLANK plain near-black"
CASE = "ONE big empty SQUARE display case with a BLANK plain near-black back panel (1:1, about 46% of the width) in the upper middle, facing the viewer, NOTHING inside"
BOOK = "ONE big OPEN BOOK (about 50% of the width) in the upper middle, facing the viewer, both pages BLANK"


def floor(finish):
    """the record floor in its own finish (round 1 had the same black vinyl on every type)"""
    return SAT_FLOOR.replace('a giant vinyl record lying flat', f'a giant {finish} record lying flat')


def at(s, where):
    return s.replace('in the upper middle', where + ', in the upper middle')


# planet, key, ja, room, place, time/light, main colour, camera, display, style, kept (a round-3 sky picture)
T = [
    # 土星 マイレコード: the person's kororins hop on records (no frame, no screen)
    ('saturn', 'a', '巨大ターンテーブルのステージ', 'a record world on Saturn', 'the stage IS the platter of a gigantic turntable, a huge tonearm arching overhead like a bridge, candy-striped speaker towers at the far edges', "bright NOON sunshine, pastel rainbow sky with Saturn's rings", 'mint green and cream', 'slightly HIGH ANGLE over the platter', SAT_FLOOR, POP, None),
    ('saturn', 'b', '雲の上のレコード階段', 'a record world on Saturn', 'records float as stepping stones rising through fluffy clouds into the sky, the nearest one a huge flat record', 'soft pink MORNING, sunrise glow', 'peach and baby blue', 'HIGH ANGLE looking down the record steps', floor('marbled cotton-candy pink-and-blue vinyl'), POP, None),
    ('saturn', 'c', 'シャボン玉のレコード', 'a record world on Saturn', 'inside a giant iridescent soap bubble floating in the sky, smaller bubbles with tiny records drifting around', 'lilac and peach SUNSET', 'lilac and peach', 'slightly HIGH ANGLE into the bubble', floor('clear iridescent glass-like bubble vinyl'), POP, None),
    ('saturn', 'd', '虹のレコードトラック', 'a record world on Saturn', 'a rainbow road made of records curving away into the sky like a playful race track, candy clouds and stars', 'sunny AFTERNOON', 'rainbow pastels on cream', '3/4 SIDE view', floor('rainbow-striped picture-disc'), POP, None),
    ('saturn', 'e', 'ジュークボックスの夜', 'a record world on Saturn', 'on top of a gigantic glowing jukebox, neon tubes and bubbling light columns around, records spinning in the air', 'NIGHT, pastel neon glow, starry sky', 'magenta and cyan neon', 'LOW ANGLE across the record', SAT_FLOOR, POP, None),
    ('saturn', 'f', '土星の輪のレコード', 'a record world on Saturn', "Saturn's ring itself is a giant record you stand on, the striped planet glowing behind, little moons", 'TWILIGHT, violet sky with sparkling stars', 'gold and lavender', 'HIGH ANGLE over the ring', floor('gold glitter vinyl'), POP, None),
    # 木星 マイアトリエ
    ('jupiter', 'a', '滝の裏のギャラリー', 'a personal ART GALLERY on Jupiter', 'a cosy hidden gallery cave behind a sparkling waterfall, moss, round wooden doors, little lanterns', 'fresh MORNING light through the water curtain, rainbows in the spray', 'emerald and aqua', '3/4 SIDE view from the left', FR + '; a low mossy ledge in the lower third, empty', POP, 'v3-jupiter-e-sky'),
    ('jupiter', 'b', 'きのこの光る美術館', 'a personal ART GALLERY on Jupiter', 'a playful museum hall among giant glowing mushrooms, curly vines, fireflies', 'NIGHT, glowing mushrooms, deep blue-violet night', 'violet and glowing teal', 'straight-on WIDE view', FR + ' on a mushroom-stem pedestal; glass cases on small mushrooms in the lower third, empty', POP, 'v3-jupiter-d-sky'),
    ('jupiter', 'c', '天空の森ギャラリー', 'a personal ART GALLERY on Jupiter', 'a gallery walkway high in the giant treetops, rope bridges, leafy canopy, sunflowers in pots', 'bright NOON, dappled sunlight, blue sky through the leaves', 'leaf green and sunflower yellow', 'LOW ANGLE up into the canopy', at(FR, 'hanging between two tree trunks') + '; a wooden plank ledge in the lower third, empty', POP, None),
    ('jupiter', 'd', '蝶の温室ギャラリー', 'a personal ART GALLERY on Jupiter', 'a round glass greenhouse full of flowers and fluttering butterflies, white iron arches', 'warm AFTERNOON light', 'rose pink and lime', 'HIGH ANGLE', at(FR, 'on a flowered easel') + '; flower pots on a low step in the lower third', POP, None),
    ('jupiter', 'e', '星降る森の野外展示', 'a personal ART GALLERY on Jupiter', 'an open-air exhibition in a forest clearing, wooden easels, fairy lights strung between trees, a shooting-star sky', 'NIGHT with a meteor shower, indigo sky', 'indigo and warm gold', 'LOW ANGLE', at(FR, 'on a big wooden easel') + '; a picnic blanket and empty little easels in the lower third', POP, None),
    ('jupiter', 'f', '大樹のアトリエ', 'a personal ART GALLERY on Jupiter', 'an artist studio carved inside a giant tree trunk, spiral wooden stairs, paint pots, round windows', 'amber SUNSET light through round windows', 'amber and terracotta', '3/4 SIDE view from the right', at(FR, 'on the curved wooden wall') + '; a paint-splashed work table in the lower third, its top clear', POP, None),
    # 天王星 マイショップ
    ('uranus', 'a', '回転木馬のショップ', 'a personal GOODS SHOP on Uranus', 'a goods shop built inside a pastel CAROUSEL, merry-go-round horses and swans, striped canopy, mirrors and bulbs', 'sunny AFTERNOON, pastel sky and fluffy clouds', 'strawberry pink and butter yellow', 'LOW ANGLE', 'ONE big empty spot-lit display PEDESTAL on the carousel centre column in the upper middle, facing the viewer, NOTHING on it; empty little shelves between the poles in the lower third', POP, 'v3-uranus-c-sky'),
    ('uranus', 'b', '宇宙のガチャガチャ屋', 'a personal GOODS SHOP on Uranus', 'a capsule-toy shop, walls of giant colourful gacha machines and floating capsules', 'NIGHT with pastel neon glow and stars outside the window', 'mint and lavender neon', 'HIGH ANGLE', 'ONE big empty GLASS CASE (about 50% of the width) on a counter in the upper middle, facing the viewer, NOTHING inside; empty open capsules on a shelf in the lower third', POP, 'v3-uranus-b-sky'),
    ('uranus', 'c', '気球マーケット', 'a personal GOODS SHOP on Uranus', 'a little market stall in the basket of a big striped hot-air balloon floating among candy clouds, bunting flags', 'clear MORNING sky', 'sky blue and peach', 'slightly LOW ANGLE from outside the basket', at(CASE, 'hanging from the balloon ropes') + '; empty crates along the basket rim in the lower third', POP, None),
    ('uranus', 'd', 'お菓子の家のショップ', 'a personal GOODS SHOP on Uranus', 'a shop inside a candy house, cookie walls, icing trims, lollipop lamps, gumdrop stools', 'warm AFTERNOON', 'chocolate brown and strawberry', 'straight-on WIDE view', at(CASE, 'on a cake-shaped counter') + '; empty cookie shelves in the lower third', POP, None),
    ('uranus', 'e', 'ドーナツ型ショーケース', 'a personal GOODS SHOP on Uranus', 'a giant floating donut-shaped glass showcase ring in the sky, sprinkles, little floating planets', 'coral SUNSET sky', 'coral and cream', '3/4 SIDE view', at(CASE, 'in the hole of the donut') + '; empty sprinkle-shaped pedestals in the lower third', POP, None),
    ('uranus', 'f', 'おもちゃ箱の屋根裏', 'a personal GOODS SHOP on Uranus', 'a cosy attic shop inside a giant toy box, building blocks, a toy train track, star garlands, a round skylight', 'NIGHT, warm lamp light and stars in the skylight', 'teal and cherry red', 'HIGH ANGLE', at(CASE, 'made of toy blocks') + '; empty block shelves in the lower third', POP, None),
    # 金星 マイラジオ局: strong silhouettes seen from OUTSIDE
    ('venus', 'a', '灯台の放送ブース', 'a personal RADIO STATION on Venus', 'a tall seaside lighthouse seen from OUTSIDE, its glass lamp room at the top turned into a radio booth with on-air lights, a glittering sea of clouds below', 'golden SUNSET, amber sky', 'amber and rose', 'LOW ANGLE from the rocks below the lighthouse', at(SQ, 'as the big window of the lamp room at the top of the lighthouse'), DREAM, None),
    ('venus', 'b', '飛行船のゴンドラ', 'a personal RADIO STATION on Venus', 'a whimsical airship seen from OUTSIDE, its round gondola a radio studio with antennas, propellers and little flags, flying over a sea of clouds', 'pale pink DAWN', 'peach and pale gold', '3/4 SIDE view from outside', at(SQ, 'as the big front window of the gondola'), DREAM, None),
    ('venus', 'c', '熱気球の放送局', 'a personal RADIO STATION on Venus', 'a huge hot-air balloon seen from OUTSIDE, its basket a radio studio with a microphone boom and antennas, floating above fluffy clouds', 'bright NOON, blue sky', 'sky blue and cream', 'LOW ANGLE up at the balloon', at(SQ, 'mounted on the basket'), DREAM, None),
    ('venus', 'd', '雲の橋の路面電車', 'a personal RADIO STATION on Venus', 'a retro tram car seen from OUTSIDE, parked on a bridge of clouds, turned into a radio studio with antennas on its roof, street lamps', 'TWILIGHT, lilac and orange sky', 'mint green and lilac', '3/4 SIDE view from the bridge', at(SQ, "as the tram's big side window"), DREAM, None),
    ('venus', 'e', '空中庭園の鐘楼', 'a personal RADIO STATION on Venus', 'a bell tower on a floating garden island seen from OUTSIDE, vines and flowers, the belfry a radio booth with a big antenna, little waterfalls falling into the clouds', 'starry NIGHT with a big moon', 'midnight blue and silver', 'LOW ANGLE', at(SQ, 'in the open belfry'), DREAM, None),
    ('venus', 'f', '雲の島のガラスドーム', 'a personal RADIO STATION on Venus', 'a glass dome greenhouse on a small cloud island seen from OUTSIDE, plants inside, a radio mast on top, birds flying', 'clearing MORNING after rain, a rainbow', 'pale green and pearl', 'HIGH ANGLE from the sky', at(SQ, 'inside the dome, seen through the glass'), DREAM, None),
    # 海王星 マイゲームセンター
    ('neptune', 'a', '沈没船のゲームセンター', "a personal GAME CENTER under Neptune's sea", 'a game center inside a sunken ship, wooden beams, treasure chests, coral growing through portholes, little fish', 'turquoise DAYLIGHT rays from the surface', 'turquoise and gold', 'HIGH ANGLE', at(SQ, "in a ship's-wheel arcade frame") + '; a control deck with joysticks in the lower third', DREAM, 'v3-neptune-b-sky'),
    ('neptune', 'b', 'クジラのお腹のアーケード', "a personal GAME CENTER under Neptune's sea", 'a cosy arcade inside the belly of a gentle giant whale, ribs like arches, glowing plankton, soft cushions', 'deep NIGHT, violet and pink bioluminescence', 'violet and coral pink', 'LOW ANGLE', at(SQ, 'floating between the ribs') + '; an empty game-cover shelf in the lower third', DREAM, 'v3-neptune-h-sky'),
    ('neptune', 'c', 'クラゲのドーム', "a personal GAME CENTER under Neptune's sea", 'a domed arcade made of a giant glowing jellyfish, its tentacles hanging like light curtains, bubble seats', 'deep blue NIGHT sea', 'aqua and sakura pink', 'straight-on WIDE view', at(SQ, 'under the jellyfish bell') + '; bubble-shaped seats in the lower third', DREAM, None),
    ('neptune', 'd', '潜水艦の操縦室', "a personal GAME CENTER under Neptune's sea", 'the cockpit of a round retro submarine, brass pipes, levers, a big round porthole with fish outside', 'bright blue DAYLIGHT sea', 'brass gold and ocean blue', 'LOW ANGLE', at(SQ, 'set into the cockpit wall beside the porthole') + '; a control console with levers in the lower third', DREAM, None),
    ('neptune', 'e', '貝殻のゲームパレス', "a personal GAME CENTER under Neptune's sea", 'a palace inside a giant open seashell, pearls, sea anemones, shimmering mother-of-pearl walls', 'golden SUNSET light filtering down through the water', 'pearl and coral orange', 'HIGH ANGLE', at(SQ, 'framed by the shell') + '; a pearl-studded game table in the lower third', DREAM, None),
    ('neptune', 'f', '海底神殿のアーケード', "a personal GAME CENTER under Neptune's sea", 'an arcade in a sunken temple, stone columns with seaweed, glowing runes, schools of fish', 'cool MOONLIGHT shafts from above', 'sea green and moon silver', '3/4 SIDE view', at(SQ, 'between two columns') + '; carved stone game pedestals in the lower third', DREAM, None),
    # 冥王星 マイ図書館
    ('pluto', 'a', '巨大な本の中の図書館', 'a personal LIBRARY on Pluto', 'a library inside a gigantic open book, pages curving up as walls, paper staircases, paper birds', 'soft snowy MORNING, pale blue sky', 'cream and powder blue', 'HIGH ANGLE looking down into the book', at(BOOK, 'on a reading lectern') + '; an empty low shelf in the lower third', DREAM, 'v3-pluto-c-sky'),
    ('pluto', 'b', '天文台の図書館', 'a personal LIBRARY on Pluto', 'a library in a round observatory, a big brass telescope, a starry glass dome, ladders and curved shelves', 'AURORA NIGHT, green and purple aurora through the dome', 'midnight blue and aurora green', 'LOW ANGLE', at(BOOK, 'floating in the air') + '; an empty curved shelf in the lower third', DREAM, 'v3-pluto-d-sky'),
    ('pluto', 'c', '浮かぶ螺旋階段の図書館', 'a personal LIBRARY on Pluto', 'spiral staircases lined with books floating in a snowy sky, little lanterns, drifting pages', 'lavender TWILIGHT', 'lavender and silver', 'LOW ANGLE up the spirals', at(BOOK, 'on a floating platform') + '; a curved empty shelf in the lower third', DREAM, None),
    ('pluto', 'd', '雪の森の木の図書館', 'a personal LIBRARY on Pluto', 'a cosy library built inside a giant snowy fir tree, wooden shelves in the branches, warm windows, snow falling outside', 'bright snowy MORNING', 'pine green and snow white', '3/4 SIDE view', at(BOOK, 'on a wooden lectern') + '; an empty branch shelf in the lower third', DREAM, None),
    ('pluto', 'e', '氷の大聖堂の図書館', 'a personal LIBRARY on Pluto', 'a cathedral of clear ice, tall frozen arches, shelves of books in ice niches, light refracting into rainbows', 'crisp bright NOON light', 'ice blue and crystal white', 'straight-on WIDE view', at(BOOK, 'on an ice altar') + '; empty ice shelves in the lower third', DREAM, None),
    ('pluto', 'f', '月明かりの洞窟の図書館', 'a personal LIBRARY on Pluto', 'a moonlit crystal cave with glowing crystals, bookshelves carved into the rock, a quiet underground pool', 'NIGHT, silver moonlight through a hole in the cave roof', 'silver and deep teal', 'HIGH ANGLE', at(BOOK, 'on a crystal stand') + '; an empty rock shelf in the lower third', DREAM, None),
]


def prompt(room, place, time, colour, cam, disp, style, col, saturn):
    accent = f"with the room's accent lights, glow and trims in {COLOURS[col]} (the owner's colour, clearly the accent)"
    calm = '' if saturn else ' Keep the area right around the display calm so pictures placed there read clearly.'
    return (f"{room}: {place}. Light and time: {time}. Main colour scheme: {colour}, {accent}. Camera: {cam}. "
            f"{'Stage' if saturn else 'Works display'}: {disp}.{calm} {style} {END}")


def main(mode):
    items, ja = [], {}
    for pl, k, name, room, place, time, colour, cam, disp, style, kept in T:
        sat = pl == 'saturn'
        base = f'{pl}-{k}'
        ja[base] = name
        if kept is None:
            items.append(dict(id=f'{base}-sky', model='openai:gpt-image@2.5-sunburst', prompt=prompt(room, place, time, colour, cam, disp, style, 'sky', sat),
                              w=864, h=1536, size=[864, 1536], quality='medium', always=False, refs=[f'apps/web/public/planets/bg-{pl}.webp'], ja=name))
        if mode != 'colours':
            continue
        for col in COLOURS:
            if col == 'sky':
                continue
            keep = 'the same flat record floor' if sat else 'the display in exactly the same place and size, still blank'
            pr = ("Repaint the FIRST reference picture exactly - the same place, the same composition, the same camera, the same objects "
                  f"in the same positions and sizes, {keep} - changing ONLY the accent colour: the accent lights, glow and trims become "
                  f"{COLOURS[col]}, keeping the planet's mood and the main colour scheme. " + prompt(room, place, time, colour, cam, disp, style, col, sat))
            items.append(dict(id=f'{base}-{col}', model='openai:gpt-image@2.5-sunburst', prompt=pr, w=864, h=1536, size=[864, 1536], quality='medium',
                              always=False, refs=[f'design/cast/rooms/{base}-sky.jpg', f'apps/web/public/planets/bg-{pl}.webp'], ja=f'{name}（{col}）'))
    q = dict(note='依頼主 2026-12-06：各惑星の個人の部屋（土星・木星・天王星・金星・海王星・冥王星）を6種類ずつ、星のホームのタッチで、メンバーの10色それぞれを GPT で。'
             '土星は画面も額もなし（レコードの床でコロリンが跳ねる）。金星は外から見た形のはっきりした場所。',
             dir='../../../design/cast/rooms', png=False, always='', quality='medium', redo=[], ledger='design/cast/rooms/costs.md', items=items)
    json.dump(q, open('design/rooms-art-queue.json', 'w'), ensure_ascii=False, indent=1)
    json.dump(ja, open('scripts/planet-home/rooms/names.json', 'w'), ensure_ascii=False, indent=1)
    print(len(items))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'sky')
