"""Write design/ship-select-art-queue.json: every catalog ship painted with Seedream Flash with each sample look's chibi
DJing at its booth (client 2026-12-04: one Flash ship per member; pick the ships Flash paints well).
Round 2 (flash2-*): the prompt of packages/ai/src/prompts/mercuryShip.ts (round 1's characters were too big — their
ears and hoods ran into the sail on most ships). The sample looks are looks the app made earlier
(art/review/saturn/gen-tests), never a member's photo."""
import json
import pathlib
import re

root = pathlib.Path(__file__).resolve().parents[2]
src = (root / 'packages/ai/src/prompts/mercuryShip.ts').read_text()
prompt = re.search(r'MERCURY_SHIP_PROMPT =\s*\n?\s*((?:\'[^\']*\'\s*\+?\s*)+);', src).group(1)
prompt = ''.join(re.findall(r"'([^']*)'", prompt))
looks = {
    'fox': 'art/review/saturn/gen-tests/look-photo1-chibi.png',
    'rabbit': 'art/review/saturn/gen-tests/look-photo2-chibi.png',
}
items = []
for n in range(1, 25):
    for who, ref in looks.items():
        items.append({
            'id': f'flash2-{n:02d}-{who}',
            'model': 'bytedance:seedream@5.0-flash',
            'prompt': prompt,
            'w': 1536,
            'h': 2048,
            'size': [768, 1024],
            'refs': [f'design/cast/ship-catalog/cat-{n:02d}.jpg', ref],
            'always': False,
        })
out = {
    'note': '依頼主 2026-12-04：Flash で一人1枚の船（船＋その人のミニキャラが DJ）。24隻を見本の姿（キツネ・ウサギ、会員の写真は使わない）2人で試して、使える船を選ぶ。2回目（flash2-*）はキャラを小さく、帆にかからない指示（packages/ai の MERCURY_SHIP_PROMPT）。アプリにはつながない。実行：Actions の「UI art」を queue=design/ship-select-art-queue.json。',
    'dir': '../../../design/cast/ship-select',
    'png': True,
    'always': '',
    'redo': [],
    'ledger': 'design/cast/ship-select/costs.md',
    'items': items,
}
(root / 'design/ship-select-art-queue.json').write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
print(len(items))
