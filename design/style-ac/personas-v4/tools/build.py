"""Personas v4 (client 2026-12-12): looks first. 8 planets × (8 for women + 8 for men), every one with its own clear
individuality (no safe hoodie, no gag, no flashy idol/costume). One sample each: women on the synthetic young woman,
men on the synthetic young man. Writes design/style-ac-pv4-queue.json and design/style-ac/personas-v4/planets.json.
Run from the repo root: python3 design/style-ac/personas-v4/tools/build.py"""
import json, sys
sys.path.insert(0, 'scripts/style-ac')
from lookac import REFS, MODEL, CALM, END  # noqa: E402

PEOPLE = {'f': 'design/style-ac/personas/people/p1-teen-girl.jpg', 'm': 'design/style-ac/personas/people/p4-man-20s.jpg'}
OUT = 'design/style-ac/personas-v4/out'

# Sent like the humor and Saturn persona tests (GPT-Image with inputs + settings, Runware's default quality), NOT adStyle:
# adStyle drops `settings.background`, and these are cut-outs that need the transparent background.
# (id, gender b/f/m, ja, desc, direction, outfit (English; {f|m} variants allowed as a dict), main colours, accent, accent parts, reused-from, white?)
P = {
 'mercury': [
  ('navigator', 'b', '月夜の航海士', '星座の刺しゅうのコートで、夜の海をわたる', '冒険',
   'a long midnight-navy greatcoat embroidered with fine silver constellations, silver buttons, a crisp white shirt, dark trousers tucked into tall black boots, a silver astrolabe and a rolled star chart worn on the belt',
   'midnight navy, silver, white', 'aurora teal', 'the coat lining and the neck scarf', 'test-navigator', False),
  ('thief', 'b', '月夜の怪盗', '月の夜にだけ現れる、白い怪盗', '怪盗もの',
   {'f': 'a sharp white tailored tailcoat-style jacket with silver trim over a black waistcoat, slim black trousers, white gloves, a short white half-cape on one shoulder, a monocle on a fine silver chain, a small top hat tilted on the head (no mask)',
    'm': 'a sharp white tailored tailcoat with silver trim over a black waistcoat, slim black trousers, white gloves, a short white half-cape on one shoulder, a monocle on a fine silver chain, a white top hat (no mask)'},
   'pure white, black, silver', 'deep sapphire blue', 'the cravat and the cape lining', None, True),
  ('bard', 'b', '月の吟遊詩人', '海辺の町から町へ、歌をとどける旅人', 'ファンタジー',
   'a fitted plum-purple velvet jacket with silver frogging, a cream shirt with a soft collar, dark trousers and boots, a crystal lute slung across the BACK on a strap (worn, not held), a few small glowing musical notes floating nearby',
   'plum purple, charcoal, cream', 'moonlit aqua', 'the lute strap and the notes of light', 'test-bard', False),
  ('knight', 'b', '白銀の近衛騎士', '月の城を守る、静かで強い騎士', '騎士',
   'slim elegant SILVER-WHITE plate armour over a pale grey tunic, a short pure white cloak on one shoulder, no helmet, a sword sheathed at the hip (not held)',
   'silver-white, pale grey, white', 'pale aqua', 'the gem on the chest and the cloak clasp', None, True),
  ('poet', 'b', '海霧の詩人', '霧の夜の海で、クラゲの光と話す', '神秘',
   'a long pale silver-grey layered coat-robe, a sheer scarf drifting in the sea wind, soft boots, a few small glowing jellyfish lights floating around',
   'silver-grey, pearl white, slate', 'soft violet', 'the scarf and the jellyfish glow', None, True),
  ('stylist', 'b', '港町のスタイリスト', '港町でいちばん、冬のコートが似合う人', 'ファッション',
   'an oversized cream cable-knit sweater under a long charcoal wool coat, wide-leg trousers, polished leather boots, silver hoop earrings and a silver ring',
   'cream, charcoal, black', 'deep teal', 'a long knit scarf', None, False),
  ('captain', 'f', '夜の海の女船長', '七つの海を知る、若き女船長', '海賊もの（かっこよく）',
   'a long navy captain\'s coat with silver trim and turned-back cuffs, a white ruffled blouse, a wide sash at the waist, dark breeches and tall boots, a navy tricorn hat with one feather, a compass worn on the belt',
   'navy, white, dark brown', 'teal', 'the sash and the hat feather', 'humor-pirate (women\'s look)', False),
  ('marine', 'f', 'クラゲ灯りの海洋学者', '光るクラゲを追う、夜の海の研究者', '研究者',
   'a tailored cream field jacket with many neat pockets over a fitted dark turtleneck, slim trousers and waterproof boots, a small glowing jellyfish floating beside the shoulder',
   'cream, dark navy, sand', 'aqua', 'the jellyfish glow and the jacket piping', None, False),
  ('conductor', 'm', '夜の宮廷楽長', '城の舞踏会を、光の音符で指揮する', '貴族・音楽',
   'a black tailcoat with silver details and long tails, a white wing-collar shirt, a silver waistcoat, slim black trousers, polished shoes, a few glowing musical notes floating in the air',
   'black, silver, white', 'deep blue', 'the cravat and the tail lining', None, False),
  ('keeper', 'm', '灯台守の青年', '嵐の夜も、ひとりで灯りを守る', 'ドラマの主人公',
   'a heavy navy pea coat with the collar up, a cream fisherman knit sweater, dark trousers, worn leather boots, a knit cap',
   'navy, cream, charcoal', 'warm lighthouse orange', 'the scarf', None, False),
 ],
 'venus': [
  ('oracle', 'b', '光の神官', '夕陽の神殿で、祈りの声を空にとどける', '神々しい',
   'a flowing PURE WHITE priestly robe with fine silver trim, a thin silver circlet, a few petals drifting',
   'pure white, pearl, silver', 'coral rose', 'the sash and the petals', 'test-oracle', True),
  ('royal', 'b', '雲上の王族', '雲の海の上の宮殿で育った、気品ある後つぎ', '王族',
   {'f': 'an elegant ivory and dusk-blue formal gown-coat with a long sash across the chest, a fine silver circlet, long gloves',
    'm': 'an elegant ivory and dusk-blue formal military-cut coat with a long sash across the chest, a fine silver circlet, white trousers, tall boots'},
   'ivory, dusk blue, silver', 'coral', 'the sash', None, False),
  ('dj', 'b', '夕焼けのラジオDJ', '夕方の空に声をのせる、人気のパーソナリティ', 'ストリート',
   'a plain cream satin bomber jacket (no print), a white tee, wide navy trousers, clean sneakers, retro headphones WORN around the neck',
   'cream, navy, white', 'sunset orange', 'the bomber lining and the headphone band', None, False),
  ('swordsman', 'b', '黄昏の剣士', '名前を言わずに去る、旅の剣士', 'ファンタジー',
   'a long dark-teal travelling coat, a leather harness, a sword in its sheath on the BACK (not held), a long scarf moving in the wind, boots',
   'dark teal, brown leather, charcoal', 'sunset amber', 'the scarf', None, False),
  ('chancellor', 'b', '宮殿の若き宰相', 'ひと言で宮殿の空気を変える、若き知将', '政治ドラマ',
   'a sharp cream three-piece suit, a long camel coat draped over the shoulders, a silver lapel chain, polished shoes',
   'cream, camel, charcoal', 'dusky rose', 'the tie and the pocket square', None, False),
  ('herbalist', 'b', '天空庭園の薬師', '空の庭の花で、どんな傷も治す', '異世界',
   'layered sage-green and cream robes with wide sleeves, a leather satchel of herbs on the hip, soft boots, a few flower petals drifting',
   'sage green, cream, brown', 'coral', 'the satchel strap and the petals', None, False),
  ('aviator', 'b', '雲海の飛行士', '雲の海をすべるように飛ぶ、エース', '冒険',
   'a cropped brown leather aviator jacket with a shearling collar, a cream shirt, high-waist trousers and boots, flight goggles pushed up on the head, a long white scarf',
   'brown leather, cream, olive', 'sky blue', 'the goggles\' lenses and the scarf stripe', None, False),
  ('model', 'f', 'サンセット・モデル', '夕陽が当たると、だれもがふり返る', 'ファッション',
   'a flowing champagne satin blouse, high-waist wide trousers, a long sheer coat, statement silver earrings',
   'champagne, ivory, taupe', 'coral', 'a thin belt and the earrings\' stones', None, False),
  ('guard', 'm', '翼の近衛兵', '宮殿の門を守る、白い羽根の近衛兵', '軍服',
   'a tailored dusk-blue ceremonial uniform jacket with silver braid, a small mantle of white feathers on the shoulders, white trousers, tall black boots',
   'dusk blue, white, silver', 'coral', 'the sash', None, False),
 ],
 'mars': [
  ('battlemage', 'b', '戦いの魔法使い', '青い雷をまとう、火星の戦う魔法使い', 'バトルファンタジー',
   'black leather armour with fitted plates, a dark red cloak, boots, small blue lightning orbs floating around (not held)',
   'black, dark red, graphite', 'electric blue', 'the lightning and the gem at the collar', 'test-battlemage', False),
  ('bounty', 'b', 'ネオンの賞金稼ぎ', 'ネオンの街でうわさになる、無口な賞金稼ぎ', 'スペースウエスタン',
   'a long dark duster coat, a high collar and a scarf, a fitted vest, a belt with pouches, rugged boots',
   'charcoal, dark brown, black', 'neon magenta', 'the scarf and a thin line on the collar', None, False),
  ('star', 'b', '銀幕の主演', 'レッドカーペットの真ん中に立つ主演', '映画スター',
   {'f': 'a sleek black column dress with a sharp black tailored jacket over the shoulders, simple silver jewellery',
    'm': 'a black tuxedo jacket worn open over a white shirt, a loosened black bow tie, slim black trousers, polished shoes'},
   'black, white, silver', 'crimson', 'a single rose pin and the lining', None, False),
  ('astronaut', 'b', '火星基地の宇宙飛行士', '赤い星に最初に立った、基地のエース', '未来',
   'a sleek fitted white-and-graphite space suit with clean panel lines, the helmet clipped at the hip (not held), boots',
   'white, graphite, light grey', 'red-orange', 'the shoulder stripes and the suit lights', None, True),
  ('nomad', 'b', '赤い砂漠の放浪者', '砂嵐の向こうから来た、伝説の旅人', '砂漠の冒険',
   'layered sand-coloured wraps and a hooded cloak (hood down), goggles around the neck, leather straps and boots',
   'sand, rust, brown', 'deep red', 'the scarf', None, False),
  ('agent', 'b', '未確認調査局のエージェント', 'UFOの真実を追う、黒いスーツの調査員', 'ミステリー',
   'a sharp black suit, a white shirt, a thin black tie, a long black coat, sunglasses folded in the breast pocket',
   'black, white, charcoal', 'acid green', 'the pocket square and the coat lining', None, False),
  ('esports', 'b', 'eスポーツの王者', '大会のライトの中で、静かに勝つ', 'スポーツ',
   'a sleek black-and-white zip-up team jacket with clean panels (no text, no logos), slim trousers, clean sneakers, a slim headset worn around the neck',
   'black, white, graphite', 'neon cyan', 'the jacket piping and the headset light', None, False),
  ('racer', 'f', '紅のレーサー', '火星のサーキットで、いちばん速い', 'レース',
   'a fitted red racing jacket with white stripes, matching red trousers with white stripes, racing goggles pushed up on the head, sneakers with small white wings at the heels',
   'red, white, black', 'white', 'the stripes', 'humor-courier (women\'s look, no delivery box)', False),
  ('rider', 'm', '火星のバイクレーサー', '赤い砂の道を走りぬける、ライダー', 'バイク',
   'black-and-red racing leathers with armoured panels, a helmet clipped to the belt (not held), riding boots',
   'black, red, graphite', 'silver', 'the zips and the stripes', None, False),
 ],
 'jupiter': [
  ('ranger', 'b', '大樹の森の守り人', '大きな木の森を守る、静かな守り人', 'ファンタジー',
   'a deep green hooded cloak (hood down), a leather jerkin, bracers, fitted trousers and boots',
   'deep green, brown leather, cream', 'amber', 'the cloak clasp and the stitching', None, False),
  ('windmage', 'b', '風の精霊使い', '風と葉っぱを、ことばなしで動かす', '神秘',
   'flowing white and sage-green layered robes moving in the wind, a thin silver leaf circlet, leaves swirling around',
   'white, sage green, silver', 'leaf lime', 'the swirling leaves and the sash', None, True),
  ('alchemist', 'b', '錬金術師', '光る薬と飛ぶ本をあやつる、天才', '錬金術',
   'a fitted waistcoat and a long dark green coat, a white shirt, glowing potion vials worn on the belt, a book floating beside the shoulder',
   'dark green, brown leather, cream', 'emerald', 'the vials\' glow', 'test-alchemist', False),
  ('archer', 'b', '精霊の射手', '森でいちばん遠くまで矢がとどく', 'ファンタジー',
   'slim fitted leather armour, a cloak, a longbow and a quiver on the BACK (not held), boots',
   'brown leather, moss green, cream', 'crimson', 'the fletching and the cloak lining', None, False),
  ('explorer', 'b', '植物学者の冒険家', '幻の花を探して、滝をこえていく', '冒険映画',
   'a khaki field jacket with rolled sleeves, a wide-brim hat, a canvas satchel, sturdy trousers and boots',
   'khaki, sand, brown', 'teal', 'the neckerchief', None, False),
  ('royal', 'b', '大樹の王族', '大樹の王国を受けつぐ、若き王族', '王族',
   {'f': 'a forest-green velvet regal gown with a high collar and fitted sleeves, a fine leaf circlet',
    'm': 'a forest-green velvet regal long coat with a high collar, a cream shirt, dark trousers and boots, a fine leaf circlet'},
   'forest green, cream, dark brown', 'amber', 'the circlet\'s gem and the embroidery', None, False),
  ('forestmode', 'b', 'フォレスト・モード', '森の色を街で着こなす、おしゃれの主役', 'ファッション',
   'an oversized linen coat over earthy layered streetwear, wide trousers, chunky boots, a canvas tote worn on the shoulder',
   'oat, olive, brown', 'rust orange', 'a knit beanie and the socks', None, False),
  ('winged', 'f', '白い翼の旅人', '背中の翼で、大樹のてっぺんまで行ける', '神々しい',
   'light fitted silver-white armour over a cream tunic, a pair of folded white feathered wings on the BACK, boots',
   'white, cream, silver', 'leaf lime', 'the belt gem and the feather tips', None, True),
  ('climber', 'm', '滝のクライマー', 'どんな高い滝の崖も、素手でのぼる', 'スポーツ',
   'a fitted technical climbing jacket, a climbing harness, a coiled rope over one shoulder, slim trousers and approach shoes',
   'graphite, olive, sand', 'orange', 'the rope and the harness straps', None, False),
 ],
 'uranus': [
  ('balloonist', 'b', '気球乗りの冒険家', '大きな気球で、空の向こうの国へ', '冒険',
   'a brown leather flight coat, a cream shirt, a waistcoat, brass goggles pushed up on the head, a long scarf, boots',
   'brown leather, cream, brass', 'teal', 'the scarf', None, False),
  ('inventor', 'b', '天才発明家', 'こわれたものを、もっといいものにして返す', '発明家',
   'a work apron over a rolled-sleeve shirt and waistcoat, a tool belt, small brass gears floating around',
   'cream, brown, brass', 'cobalt blue', 'the apron straps and the gear glow', None, False),
  ('tailor', 'b', '星の仕立て屋', '一度会っただけで、その人の服が作れる', 'ファッション',
   {'f': 'a tailored tweed jacket and a pleated skirt with tights, a measuring tape around the neck, pins on the lapel, ankle boots',
    'm': 'a tailored tweed three-piece suit, a measuring tape around the neck, pins on the lapel, polished shoes'},
   'tweed grey, cream, brown', 'mustard', 'the measuring tape and the tie', None, False),
  ('patissier', 'b', '星のパティシエ', '空のお店で、星の形のお菓子を作る', 'ドラマの主人公',
   'a crisp PURE WHITE double-breasted chef jacket, a dark apron, dark trousers, neat hair',
   'pure white, charcoal', 'raspberry', 'the neckerchief and the jacket buttons', None, True),
  ('jeweler', 'b', '鉱石の宝石商', '空の鉱石から、世界にひとつの宝石を作る', '貴族・商人',
   'a rich dark plum long coat with fine embroidery, small gemstone brooches, fine silver chains, a cream shirt, boots',
   'dark plum, cream, silver', 'emerald', 'the gemstones', None, False),
  ('stormmage', 'b', '雷の魔術師', '天王星の嵐を、ひとりでしずめる', '神秘',
   'a storm-blue layered robe-coat with silver trim, small crackling orbs of lightning floating around (not held)',
   'storm blue, slate, silver', 'electric yellow', 'the lightning', None, False),
  ('aircaptain', 'b', '飛行船の若き船長', '空の船をまかされた、いちばん若い船長', '制服',
   'a cream and teal captain\'s uniform with brass buttons, a peaked cap, white gloves, tall boots',
   'cream, teal, brass', 'red', 'the sash and the cap band', None, False),
  ('florist', 'f', '空の花屋', '空のお店で、気持ちを花束にする', 'ドラマの主人公',
   'a soft linen blouse and a long linen skirt, a canvas apron, a few flowers floating around',
   'linen white, sage, sand', 'coral pink', 'the apron ribbon and the flowers', None, False),
  ('martial', 'm', '滝の修行者', '滝に打たれて、だれよりも強くなった', '武道',
   'a dark charcoal martial-arts gi with a black belt, wrapped forearms, bare-feet sandals',
   'charcoal, black, cream', 'red', 'the sash under the belt', None, False),
 ],
 'neptune': [
  ('diver', 'b', '深海の潜航士', 'だれも行ったことのない海の底へ', '未来',
   'a sleek fitted black-and-cyan dive suit with clean panel lines, a diving helmet clipped at the hip (not held), boots',
   'black, cyan, graphite', 'orange', 'the suit lights', None, False),
  ('royal', 'b', '海底王国の王族', '海の底の王国を受けつぐ、若き王族', '王族',
   {'f': 'an aquamarine regal gown with pearl embroidery, a pearl circlet',
    'm': 'an aquamarine regal long coat with pearl embroidery, a white shirt, dark trousers and boots, a pearl circlet'},
   'aquamarine, pearl white, silver', 'coral', 'the sash', None, False),
  ('arcade', 'b', 'アーケードの伝説', '海の底のゲームセンターで、記録をぜんぶ持っている', 'レトロ',
   'a retro 80s varsity jacket in plain colours (no letters, no patches), a white tee, straight jeans, high-top sneakers',
   'navy, cream, white', 'hot pink', 'the jacket sleeves\' stripes', None, False),
  ('priest', 'b', '海の神官', '潮の歌を聞いて、未来を知る', '神々しい',
   'flowing translucent sea-glass coloured robes, a pearl circlet, small bubbles floating',
   'sea-glass green, pearl white, silver', 'coral', 'the sash', None, True),
  ('subcaptain', 'b', '潜水艦の艦長', '深海の潜水艦をあやつる、若き艦長', '制服',
   'a deep navy naval uniform with brass buttons, a peaked cap, white gloves, polished boots',
   'deep navy, white, brass', 'red', 'the cap band and the collar tabs', None, False),
  ('treasure', 'b', '深海のトレジャーハンター', '沈んだ船の宝を、いちばんに見つける', '冒険',
   'a rugged canvas jacket, a satchel across the body, a coil of rope on the hip, diving goggles around the neck, boots',
   'canvas tan, brown, navy', 'teal', 'the satchel strap', None, False),
  ('surfer', 'b', 'ビッグウェーブ・サーファー', 'いちばん大きな波だけをねらう', 'スポーツ',
   {'f': 'a long-sleeve wetsuit jacket over a rash guard, surf leggings, a surfboard on the BACK on a strap (not held)',
    'm': 'a long-sleeve wetsuit jacket over a rash guard, board shorts, a surfboard on the BACK on a strap (not held)'},
   'black, sea blue, white', 'orange', 'the jacket panels', None, False),
  ('coralwitch', 'f', '珊瑚の魔女', '珊瑚の森にすむ、やさしい魔女', '神秘',
   'a coral-red layered dress with a high collar and flowing sleeves, a fitted bodice, small bubbles floating',
   'coral red, deep sea blue, cream', 'pearl white', 'the pearls', None, False),
  ('oceanlab', 'm', '深海研究所のエース', '深海の研究所で、だれより先に答えを出す', '未来',
   'a sleek white tech lab coat with clean panel lines over a dark fitted top, slim trousers, sneakers',
   'white, graphite, sea blue', 'cyan', 'the coat lights', None, True),
 ],
 'pluto': [
  ('monk', 'b', '書庫の修道士', '雪の書庫で、本と灯りを守る', '神秘',
   'a brown hooded monk robe with the hood DOWN on the shoulders, a rope belt, a small candle flame floating beside (not held)',
   'brown, cream, dark brown', 'amber', 'the candle flame and the rope', 'test-monk', False),
  ('archmage', 'b', '大魔導士', '本のページから、星の魔法を呼びだす', 'ファンタジー',
   'deep crimson robes with fine gold embroidery, a high collar, an amber crystal floating beside the shoulder (no staff)',
   'deep crimson, dark brown, cream', 'amber', 'the floating crystal', 'test-archmage', False),
  ('hunter', 'b', '雪原の狩人', 'オーロラの下を、ひとりで旅する狩人', '冒険',
   'a fur-lined long coat, a scarf, fitted trousers and tall boots, a bow on the BACK (not held)',
   'grey, brown, cream', 'deep red', 'the scarf', None, False),
  ('scholar', 'b', '名門校の首席', '大図書館に通う、学園の首席', '学園もの',
   {'f': 'a long charcoal coat over a cream blouse and a dark tie, a plaid pleated skirt with dark tights, loafers, a book strap on the belt',
    'm': 'a long charcoal coat over a cream shirt and a dark tie, a knit vest, plaid trousers, loafers, a book strap on the belt'},
   'charcoal, cream, dark plaid', 'burgundy', 'the tie', None, False),
  ('monarch', 'b', '氷晶の君主', '雪の国を治める、氷の冠の君主', '王族',
   {'f': 'an ice-blue and white regal gown with crystal embroidery, a fine crystal crown',
    'm': 'an ice-blue and white regal long coat with crystal embroidery, white trousers, tall boots, a fine crystal crown'},
   'ice blue, white, silver', 'deep sapphire', 'the crown gems and the sash', None, True),
  ('observer', 'b', 'オーロラの観測者', 'オーロラの色で、星の気持ちを読む', '未来',
   'a sleek white tech parka with clean panel lines, fitted trousers, snow boots',
   'white, light grey, graphite', 'aurora green', 'the parka lights', None, True),
  ('snowboarder', 'b', 'スノーボーダー', '雪の書庫の屋根から、いちばんに滑る', 'スポーツ',
   'a loose two-tone snowboard jacket, snow pants, goggles pushed up on a knit beanie, a snowboard on the BACK on a strap (not held)',
   'white, navy, grey', 'aurora green', 'the jacket panel and the beanie', None, False),
  ('iceknight', 'f', '氷晶の騎士', '雪の国をひとりで守る、氷の騎士', '騎士',
   'ice-crystal silver-white armour, a flowing pale blue cape, no helmet, a sword sheathed at the hip (not held)',
   'silver-white, pale blue, white', 'deep sapphire', 'the heart gem on the chest', 'humor-iceknight (women\'s look, no melting gag)', True),
  ('vampire', 'm', '古城の吸血貴族', '雪の古城で、千年本を読んでいる貴族', 'ゴシック',
   'a gothic black frock coat with a high collar, a white cravat, a dark waistcoat, slim trousers, polished boots',
   'black, white, dark grey', 'wine red', 'the coat lining and the cravat pin', None, False),
 ],
}

PERSON = ("The FIRST reference picture is the person: keep this exact person's face, age, gender presentation, skin tone, "
          "hair style and hair colour so they are clearly recognisable as the same person — do not make them younger or older "
          "and do not change their gender; only the outfit is new. The OTHER reference frames are ONLY for the painting style "
          "(brushwork, canvas texture, colour handling) — never copy their scenery, buildings, furniture or people. ")
CAMERA = ("Camera: slightly low, heroic but dignified, at about waist height looking a little up, never lower than the knees "
          "and never looking up under any clothing; the face is clearly legible and not too small. ")
HANDS = ("HANDS (most important): both hands are EMPTY — nothing is held in either hand; no item of any kind in the hands. "
         " The character's LEFT hand (it appears on the RIGHT side of the picture) "
         "is held out to the side at about waist-to-chest height, elbow gently bent, the OPEN PALM FACING STRAIGHT UP like "
         "presenting something, fingers relaxed and together, five fingers, anatomically clean and simple, clearly visible, away "
         "from the body and face. The palm is empty: nothing on it, no glow, no object. The other hand rests naturally at the "
         "side or on the hip, also empty, with clean simple fingers. Confident, cool pose. ")
TAIL = ("Full-body figure from head to feet, the whole figure inside the frame with a small margin. ISOLATED character, NO "
        "background, NO scenery, NO floor, NO cast shadow: a fully transparent background; any glow fades cleanly into "
        "transparency with no dark fringe. Fully covered, modest, tasteful outfit. Original design not resembling any existing "
        "character or brand. One person only.")
WHITE = ("Colour lock: the whites stay clean cool pure white and silver, NOT golden, NOT cream-yellow; the warm key light only "
         "touches the edges. ")


def prompt(concept_ja_dir, outfit, colours, accent, parts, white):
    return (PERSON + CALM + ' ' + CAMERA +
            f"The person, {concept_ja_dir}: {outfit}. Main colours: {colours}. ONE accent colour, {accent}, only on {parts} "
            "(a small accent, not a one-colour costume). A wearable, real-fabric outfit of a protagonist or a charismatic lead "
            "in a film, drama or manga world — stylish and genuinely good-looking, something a teenager would be proud to wear; "
            "never a costume-party look, never gaudy, nothing silly or embarrassing. " + (WHITE if white else '') + HANDS + TAIL)


EN_ROLE = {}


def main():
    items, types = [], []
    for planet, rows in P.items():
        for (tid, g, ja, desc, direction, outfit, colours, accent, parts, reused, white) in rows:
            for gg in (['f', 'm'] if g == 'b' else [g]):
                o = outfit[gg] if isinstance(outfit, dict) else outfit
                pid = f'{planet}/{gg}-{tid}'
                role = f"a {'young woman' if gg == 'f' else 'young man'}, the charismatic lead character of a story set in this world"
                items.append({
                    'id': pid, 'model': MODEL, 'w': 1024, 'h': 1536, 'size': [1024, 1536],
                    'background': 'transparent', 'quality': 'default',
                    'refs': [PEOPLE[gg], *REFS],
                    'prompt': prompt(role, o, colours, accent, parts, white),
                })
                types.append({'id': f'{planet}-v4-{gg}-{tid}', 'planet': planet, 'gender': gg, 'ja': ja, 'desc': desc,
                              'direction': direction, 'colour': colours, 'accent': accent, 'accentParts': parts,
                              'outfit': o, 'reused': reused, 'sample': f'{OUT}/{pid}.jpg', 'backdrop': None})
    # Saturn: the v3 protagonists (both people already painted, design/style-ac/personas-v2) + 星環の魔導楽士 (v2)
    sat = json.load(open('design/style-ac/personas-v2/saturn.json'))
    for a in sat['archetypes']:
        if a.get('safe'):
            continue
        short = a['id'].replace('saturn-v3-', '')
        for gg, who in (('f', 'p1-teen-girl'), ('m', 'p4-man-20s')):
            types.append({'id': f'saturn-v4-{gg}-{short}', 'planet': 'saturn', 'gender': gg, 'ja': a['name'], 'desc': a['concept'],
                          'direction': a['direction'], 'colour': ', '.join(a['palette']), 'accent': a['accentDefault'],
                          'accentParts': a['accentParts'], 'outfit': a['outfit'], 'reused': 'saturn v3',
                          'sample': f'design/style-ac/personas-v2/out/saturn3/{who}__{short}.jpg', 'backdrop': a.get('backdrop')})
    for gg, who in (('f', 'p1-teen-girl'), ('m', 'p4-man-20s')):
        types.append({'id': f'saturn-v4-{gg}-ringmage', 'planet': 'saturn', 'gender': gg, 'ja': '星環の魔導楽士',
                      'desc': '星の環と楽譜を織りこんだローブ。レコードがまわりを浮かぶ', 'direction': '神秘',
                      'colour': 'indigo, silver, violet', 'accent': None, 'accentParts': None, 'outfit': None, 'reused': 'saturn v2',
                      'sample': f'design/style-ac/personas-v2/out/saturn/{who}__ringmage.jpg',
                      'backdrop': 'design/style-ac/personas-v2/out/saturn/bg-ringmage.jpg'})
    q = {'note': '依頼主 2026-12-12（ペルソナ v4）：見た目がいいものだけ。各惑星 女性8・男性8（土星は v3＋v2 の使い回し）。本番は変えない。',
         'dir': '../../../' + OUT, 'png': False, 'always': END, 'maxYen': 1100, 'expectYen': 9, 'redo': [],
         'ledger': 'design/style-ac/costs.md', 'items': items}
    json.dump(q, open('design/style-ac-pv4-queue.json', 'w'), ensure_ascii=False, indent=1)
    json.dump({'version': 4, 'note': q['note'], 'types': types}, open('design/style-ac/personas-v4/planets.json', 'w'), ensure_ascii=False, indent=1)
    from collections import Counter
    print(len(items), 'pictures;', Counter((t['planet'], t['gender']) for t in types))


main()
