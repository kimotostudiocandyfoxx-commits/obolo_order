"""Write design/mercury-cast-ships-art-queue.json: the residents', KIMORIN⭐︎'s and MIKIE⭐︎'s own Mercury ships — a kept
catalog ship each (chosen to fit them), painted once on Seedream Flash with them DJing at its booth, like a member's
(packages/ai MERCURY_SHIP_PROMPT; the reference of the person: their DJ figure, public/planets/mercury-ship/dj-<key>)."""
import json
import pathlib
import re

root = pathlib.Path(__file__).resolve().parents[2]
src = (root / 'packages/ai/src/prompts/mercuryShip.ts').read_text()
body = re.search(r'MERCURY_SHIP_PROMPT =\s*((?:\'[^\']*\'\s*\+?\s*)+);', src).group(1)
prompt = ''.join(re.findall(r"'([^']*)'", body))
# the person → the catalog ship that fits them (only kept ships: packages/shared mercuryShip.ts SHIP_CATALOG)
CAST = {
    'kimorin': '08', 'mikie': '16', 'monban': '20', 'croco': '19', 'onimonk': '18', 'freezy': '02', 'kaiser': '08',
    'bossg': '03', 'longg': '12', 'hatg': '23', 'hipokin': '17', 'gari': '11', 'ebi': '01', 'uni': '12', 'ika': '18',
    'shari': '23', 'kani': '14', 'brother': '19', 'sister': '16', 'sapon': '17',
}
items = [
    {
        'id': f'cast-{k}',
        'model': 'bytedance:seedream@5.0-flash',
        'prompt': prompt,
        'w': 1536,
        'h': 2048,
        'size': [768, 1024],
        'refs': [f'design/cast/ship-catalog/cat-{n}.jpg', f'apps/web/public/planets/mercury-ship/dj-{k}.webp'],
        'always': False,
    }
    for k, n in CAST.items()
]
out = {
    'note': '依頼主 2026-12-04（水星の船）：住人・KIMORIN⭐︎・MIKIE⭐︎の船（会員と同じ作り方：残した船に、その人がDJをする姿を描きこむ。一人1枚、一度だけ）。実行：Actions の「UI art」を queue=design/mercury-cast-ships-art-queue.json。',
    'dir': '../../../design/cast/mercury-cast-ships',
    'png': True,
    'always': '',
    'redo': ['cast-onimonk', 'cast-kaiser', 'cast-sapon'],
    'ledger': 'design/cast/mercury-cast-ships/costs.md',
    'items': items,
}
(root / 'design/mercury-cast-ships-art-queue.json').write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
(root / 'design/cast/mercury-cast-ships-map.json').write_text(json.dumps(CAST, indent=1) + '\n')
print(len(items))
