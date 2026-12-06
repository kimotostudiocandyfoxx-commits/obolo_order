"""The queue for the 13 cast game covers on Neptune (client 2026-12-06): design/neptune-covers-art-queue.json."""
import json

d = json.load(open('apps/web/lib/planetTemplate/castWorks.json'))
by = {c['key']: c for c in d}
kinds = {
    'spin': 'spinning round and round in a swirl of motion lines',
    'puff': 'floating up gently like a rising bubble',
    'jump': 'jumping high in a big bouncy leap',
    'scatter': 'with many little sparkling bits scattering around in all directions',
    'snap': 'snapping forward in a quick, punchy action pose',
}
looks = {
    'brother': 'たこ焼きブラザー: a muscular navy-blue body with a big golden takoyaki ball as his head and a huge happy grin',
    'sister': 'たこ焼きシスター: a cute girl with long teal hair, a cracked golden takoyaki shell on top of her head, in a long black dress',
    'kaiser': '大根カイザー: a white daikon radish head with green leaves on top and a fanged grin, in a white suit',
    'freezy': 'フリージー: a tall wooden box monster with three eyes, a curly moustache and long shaggy black hair, holding a hand fan',
    'hipokin': 'ヒポキン: a grey hippo gentleman in a black three-piece suit and red tie',
    'bossg': 'ボスG: a black gorilla boss with black sunglasses, gold chains and a banana in his mouth',
    'longg': 'ロングG: a black gorilla with long blonde braids, round sunglasses, headphones and a psychedelic patterned robe',
    'hatg': 'ハットG: a black gorilla with a yellow bucket hat, round glasses and a gold chain, holding a spray can',
    'croco': 'クロコパトラ: a green crocodile queen with a small crown, a pink and gold royal gown and a hand fan',
    'onimonk': 'オニモンク: a blue-skinned oni monk with a straw hat, a dark robe and orange trousers, carrying a big boombox',
    'monban': 'MONBAN: a hooded figure in a black robe with exactly ONE big golden eye and a black face mask',
    'kimorin': 'KIMORIN: a white fox-mask face with blue markings and round sunglasses, a red hooded cloak and many white fox tails',
    'mikie': 'MIKIE: a small cheerful woman with a black bob, black round sunglasses, a hot-pink blouse, a colourful floral skirt, a hook hand and a toy gatling gun',
}
items = []
for k, look in looks.items():
    c = by[k]
    items.append({
        'id': f'cover-{k}',
        'model': 'openai:gpt-image@2.5-sunburst',
        'prompt': (
            f'A video game cover illustration for a cute tap game on Neptune, the underwater planet. The hero is the character from the reference pictures: {look}. '
            'Keep EXACTLY this character\'s design from the references (same species, face, colours, outfit, accessories; sunglasses and eye count exactly as in the references), '
            f'drawn as a cute chibi, big in the middle, {kinds[c["gameKind"]]}. Dreamy fantasy anime style: a glowing deep-sea scene with bubbles, soft light rays from above, '
            'jellyfish and coral glow, rich colours, polished game key art, the character clearly readable at small size. Centred composition with margin on every side. '
            'No text, no letters, no numbers, no title, no logos, no UI, no watermark.'
        ),
        'w': 1024, 'h': 1024, 'size': [768, 768],
        'refs': [f'apps/web/public/planets/sample/chibi-{k}.webp', f'apps/web/public/planets/cast/{k}/art.webp'],
        'quality': 'medium', 'always': False,
    })
q = {
    'note': '依頼主 2026-12-06：海王星のゲームセンターで表紙のないキャスト13人のゲーム表紙を描く（承認済み、約¥29–46）。実行：Actions の「UI art」を queue=design/neptune-covers-art-queue.json。',
    'dir': '../../../design/cast/neptune-covers', 'png': False, 'always': '', 'quality': 'medium', 'redo': [],
    'ledger': 'design/cast/neptune-covers/costs.md', 'items': items,
}
json.dump(q, open('design/neptune-covers-art-queue.json', 'w'), ensure_ascii=False, indent=1)
print(len(items))
