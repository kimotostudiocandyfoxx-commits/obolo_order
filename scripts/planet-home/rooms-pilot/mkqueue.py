"""client 2026-12-06: each planet's personal room in several types x member colours (like the Mars theater rooms).
Pilot: 8 types per planet in one colour (sky) -> design/rooms-pilot-art-queue.json. Run from the repo root."""
import json, os

COL = 'clear sky blue'
END = ("No people, no characters, no animals. Polished semi-realistic anime key-art illustration, high-end anime film / game cinematic "
       "quality, rich painterly lighting, intricate detail, NOT photoreal, NOT a 3D render. No text, no letters, no numbers, no logos, "
       "no watermark, no UI.")
P = {
 'saturn': dict(room="personal RECORD ROOM (the owner's own music room) on Saturn",
  style="in a dreamy pastel kawaii space look: soft rainbow light, cotton-candy clouds, glowing pastel planet rings, iridescent shimmer, vinyl records",
  focal="ONE big perfectly SQUARE album-jacket display frame (exactly 1:1) facing the viewer straight on, about 58% of the picture width, its top edge about 16% from the top; its inside BLANK, plain and dark, nothing on it",
  lower="The lower third: an open low shelf / ledge running across, empty (small square record sleeves will be placed there later, so draw none)",
  types=[('a', '雲の上のレコードカフェ', 'a cosy record cafe floating on pastel cotton-candy clouds, round windows, a counter with a turntable'),
         ('b', '土星の輪のレコード屋', "a record shop built right on Saturn's glittering rings, the giant ringed planet curving behind"),
         ('c', '巨大ターンテーブルの部屋', 'a round room standing on top of a gigantic vinyl turntable platter, a huge tonearm arching overhead'),
         ('d', 'ネオンのジュークボックスルーム', 'a retro-future jukebox room, giant glowing jukebox arches, chrome and neon tubes'),
         ('e', '星空のリスニングドーム', 'a glass listening dome under a starry pastel galaxy sky, big soft floor cushions'),
         ('f', 'レコード棚の塔', 'a tall spiral tower whose walls are endless curving record shelves rising up into light'),
         ('g', '虹のDJブース', 'a rainbow DJ stage room, a rainbow arch, light bars, speakers stacked like candy'),
         ('h', 'シャボン玉のレコード部屋', 'a room inside a giant soap bubble, vinyl records floating in smaller bubbles around')]),
 'jupiter': dict(room="personal ART GALLERY / ATELIER (the owner's own picture room) on Jupiter",
  style="in a lush storybook fantasy forest look: giant ancient trees, mossy green, warm golden sunbeams, fireflies, glowing butterflies, picture-book warmth",
  focal="ONE big empty picture FRAME (about 3:4, portrait) on the wall facing the viewer straight on, about 55% of the picture width, its top edge about 15% from the top; its inside BLANK plain warm canvas, nothing painted on it",
  lower="The lower third: an open floor area / low ledge with nothing on it (small framed pictures will be placed there later, so draw none)",
  types=[('a', '大樹の中のアトリエ', 'an atelier carved inside a giant hollow tree, round windows, an easel, lanterns'),
         ('b', '森の天空ギャラリー', 'a treetop canopy gallery high in the trees, rope bridges and wooden platforms'),
         ('c', '蝶の温室ギャラリー', 'a glass greenhouse gallery full of flowers and glowing butterflies'),
         ('d', 'きのこの光る美術館', 'a museum hall among giant glowing mushrooms and moss, soft bioluminescence'),
         ('e', '滝の裏のギャラリー', 'a hidden gallery cave behind a shining waterfall, light through falling water'),
         ('f', '木漏れ日の絵本の部屋', 'a sunbeam-filled picture-book room, giant open books as walls, dappled light'),
         ('g', 'ツリーハウスの屋根裏', 'a cosy treehouse attic studio, slanted wooden roof, paint jars and string lights'),
         ('h', '星降る森の野外展示', 'an open-air exhibition in a night forest under falling stars, paper lanterns hanging from branches')]),
 'uranus': dict(room="personal GOODS SHOP (the owner's own merch shop) on Uranus",
  style="in a bright pastel candy-pop sky look: mint and pink pastels, fluffy clouds, floating pastel rings and stars, glossy toy-like shapes, sweets",
  focal="ONE big empty display STAGE / showcase niche in the upper middle facing the viewer straight on, about 58% of the picture width, its top edge about 16% from the top, a clean empty spot-lit pedestal inside with NOTHING on it",
  lower="The lower third: an open counter / shelf running across, empty (small goods will be placed there later, so draw none)",
  types=[('a', 'わたあめ雲のグッズ屋', 'a goods shop made of cotton-candy clouds, striped awning'),
         ('b', '宇宙のガチャガチャ屋', 'a capsule-toy shop with walls of giant gacha machines and capsules'),
         ('c', '回転木馬のショップ', 'a shop inside a carousel, pastel horses and mirrors around the edge'),
         ('d', 'お菓子の家のブティック', 'a boutique built like a gingerbread candy house, icing and lollipops'),
         ('e', '浮かぶ気球マーケット', 'a market stall hanging under a giant pastel hot-air balloon in the sky'),
         ('f', 'ネオンのポップアップストア', 'a trendy neon pop-up store, glowing sign shapes (no letters), glossy floor'),
         ('g', 'ドーナツ型ショーケース', "a ring-shaped glass showcase room following the planet's pastel rings"),
         ('h', 'おもちゃ箱の屋根裏ショップ', 'an attic shop inside a giant toy box, building blocks and plush shapes')]),
 'venus': dict(room="personal RADIO STATION on-air booth (the owner's own radio station) on Venus",
  style="in a warm cinematic sunset look: golden-orange light, glowing clouds, rose and amber sky, film-like warmth, cosy lights",
  focal="ONE big perfectly SQUARE window / on-air screen (exactly 1:1) facing the viewer straight on, about 58% of the picture width, its top edge about 16% from the top; its inside BLANK, plain and dark, nothing in it",
  lower="The lower third: a broadcasting desk with a microphone and a mixer at the front, its top surface otherwise clear",
  types=[('a', '雲の上の放送塔', 'an on-air booth high in a slender tower above a sea of sunset clouds'),
         ('b', '気球のスタジオ', 'a radio studio in the cabin of a big hot-air balloon drifting in the sunset'),
         ('c', '黄金ドームの放送局', 'a broadcasting room under a golden dome of glass and brass'),
         ('d', '灯台のラジオ', 'a radio room at the top of a lighthouse by a glittering sunset sea'),
         ('e', '路面電車スタジオ', 'a cosy studio inside a retro tram car riding a bridge in the clouds'),
         ('f', '飛行船の放送室', 'a broadcast cabin inside an airship gondola, brass instruments, big windows'),
         ('g', 'ガラス温室スタジオ', 'a studio inside a glass greenhouse full of flowers and fairy lights'),
         ('h', '屋上のネオン放送局', 'a rooftop radio booth over a city at dusk, neon sign shapes (no letters), antennas')]),
 'neptune': dict(room="personal GAME CENTER (the owner's own arcade) under the sea of Neptune",
  style="in a magical deep-sea look: deep indigo and violet water, bioluminescent glows, bubbles, light rays from above, coral and pearls",
  focal="ONE big perfectly SQUARE game screen (exactly 1:1) facing the viewer straight on, about 58% of the picture width, its top edge about 16% from the top, set in a grand arcade-cabinet frame; the screen BLANK, unlit and near-black, nothing on it",
  lower="The lower third: a control deck with joysticks and buttons in front, and an open ledge (small game covers will be placed there later, so draw none)",
  types=[('a', '巨大な貝殻のアーケード', 'an arcade inside a giant pearly seashell'),
         ('b', '沈没船のゲームセンター', 'a game center inside a sunken pirate ship, wooden beams and lanterns'),
         ('c', '珊瑚礁のゲーム広場', 'an open game plaza in a glowing coral reef'),
         ('d', 'クラゲのドーム', 'a dome room lit by giant floating glowing jellyfish'),
         ('e', '潜水艦のアーケード', 'an arcade inside a brass submarine, round portholes'),
         ('f', '海底神殿のゲーム室', 'a game hall in an ancient underwater temple, pillars and rune shapes (no letters)'),
         ('g', '泡のカプセル部屋', 'a game room inside a big floating bubble capsule'),
         ('h', 'クジラのお腹のアーケード', 'a cosy arcade inside the belly of a gentle giant whale, ribs like arches')]),
 'pluto': dict(room="personal LIBRARY (the owner's own library) on Pluto",
  style="in a quiet painterly night look: icy blue and silver, crystal, snow, moonlight, warm golden lamp light for contrast",
  focal="ONE big reading lectern with a large OPEN BOOK in the upper middle facing the viewer, about 58% of the picture width, its top edge about 18% from the top; both pages BLANK and plain, nothing written or drawn",
  lower="The lower third: an open low shelf running across, empty (small books will be placed there later, so draw none)",
  types=[('a', '浮かぶ螺旋階段の図書館', 'a library of floating spiral staircases and book towers in the air'),
         ('b', '氷の大聖堂の図書館', 'a library in a cathedral of clear ice, tall arches'),
         ('c', '巨大な本の中の図書館', 'a library built inside a gigantic open book, its pages rising as walls'),
         ('d', '天文台の図書館', 'a library in an observatory under a starry dome with a telescope'),
         ('e', '凍った湖のガラス図書館', 'a glass library standing on a frozen lake under the moon'),
         ('f', '雪の森の木の図書館', 'a library inside a great snowy tree, shelves in its trunk'),
         ('g', 'オーロラの塔の図書館', 'a tower library under a sweeping aurora, high windows'),
         ('h', '月明かりの洞窟の図書館', 'a crystal cave library lit by moonlight through cracks')]),
}

items, ja = [], {}
for pl, d in P.items():
    for t, name, desc in d['types']:
        pr = (f"A breathtaking {d['room']}: {desc}, {d['style']}. The room's accent lights, glow, light ribbons, trims and highlights are {COL} - "
              f"the owner's colour, clearly the main accent colour of the room, woven naturally into the design. COMPOSITION (vertical 9:16, "
              f"important): centred in the upper middle, {d['focal']}. {d['lower']}. Keep the area right around the frame calm and uncluttered "
              f"so pictures placed there read clearly. {END}")
        i = f'{pl}-{t}-sky'
        items.append(dict(id=i, model='openai:gpt-image@2.5-sunburst', prompt=pr, w=864, h=1536, size=[864, 1536], quality='medium', always=False, ja=name))
        ja[i] = name
# v2 (looser): the place itself leads — a wide establishing view, the frame smaller and built into the concept, so the
# types of one planet look clearly different (the strict v1 composition made them too alike)
V2 = {'saturn': 'cdfh', 'jupiter': 'bceh', 'uranus': 'bceg', 'venus': 'bdeh', 'neptune': 'bdeh', 'pluto': 'acde'}
for pl, d in P.items():
    for t, name, desc in d['types']:
        if t not in V2[pl]:
            continue
        pr = (f"A breathtaking {d['room']}: {desc}, {d['style']}. Show the PLACE itself boldly - its unique architecture and shape clearly "
              f"recognisable at first glance, a wide dramatic establishing view with strong depth and a distinctive silhouette, like a "
              f"memorable game location. The room's accent lights, glow, trims and highlights are {COL} - the owner's colour, the main "
              f"accent colour. Built naturally into this place, in the upper middle, {d['focal'].replace('about 58% of the picture width', 'about 46% of the picture width').replace('about 55% of the picture width', 'about 46% of the picture width')}. "
              f"Leave some calm open space in the lower third (small items will be placed there later, so draw none). Vertical 9:16. {END}")
        i = f'{pl}-{t}-v2-sky'
        items.append(dict(id=i, model='openai:gpt-image@2.5-sunburst', prompt=pr, w=864, h=1536, size=[864, 1536], quality='medium', always=False, ja=name + '（v2）'))
        ja[i] = name + '（v2）'
# colour variants of type A per planet (klein recolour of the painted sky one; the colour system demo)
VAR = {'pink': 'soft candy pink', 'black': 'obsidian black with cool silver-white edge light'}
for pl in P:
    if not os.path.exists(f'design/cast/rooms-pilot/{pl}-a-sky.jpg'):
        continue
    for c, words in VAR.items():
        items.append(dict(id=f'{pl}-a-{c}', model='runware:400@4', w=864, h=1536, size=[864, 1536], always=False,
                          refs=[f'design/cast/rooms-pilot/{pl}-a-sky.jpg'],
                          prompt=("Repaint THIS picture exactly: the same composition, camera, shapes, room design and every object in the same "
                                  "place and the same size, the same polished anime illustration style and detail. Change ONLY the colour of the "
                                  f"sky-blue accent lights, glow, light ribbons, trims and highlights to {words}; keep every shape, the empty frame "
                                  "and everything else exactly as it is. No people, no text.")))
q = dict(note='依頼主 2026-12-06：各惑星の個人の部屋（マイレコード／ギャラリー／グッズ屋／ラジオ局／ゲームセンター／図書館）を火星のシアターのように「何タイプか×メンバーカラー」で割り当てる案の試し。1惑星8タイプ、空色1色。',
         dir='../../../design/cast/rooms-pilot', png=False, always='', quality='medium', redo=[], ledger='design/cast/rooms-pilot/costs.md', items=items)
os.makedirs('design/cast/rooms-pilot', exist_ok=True)
json.dump(q, open('design/rooms-pilot-art-queue.json', 'w'), ensure_ascii=False, indent=1)
json.dump(ja, open('design/cast/rooms-pilot/names.json', 'w'), ensure_ascii=False, indent=1)
print(len(items))
