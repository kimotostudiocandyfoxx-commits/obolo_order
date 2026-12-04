"""Write design/ship-select-art-queue.json: every catalog ship not tried yet, painted with Seedream Flash with each
sample look's chibi DJing at its booth (client 2026-12-04: one Flash ship per member; pick the ships Flash paints well).
The sample looks are looks the app made earlier (art/review/saturn/gen-tests), never a member's photo."""
import json
import pathlib

root = pathlib.Path(__file__).resolve().parents[2]
lab = json.loads((root / 'design/ship-userfit-art-queue.json').read_text())
base = next(i for i in lab['items'] if i['id'] == 'flash-11-fox')
looks = {
    'fox': 'art/review/saturn/gen-tests/look-photo1-chibi.png',
    'rabbit': 'art/review/saturn/gen-tests/look-photo2-chibi.png',
}
done = {1, 4, 11, 19}
items = []
for n in range(1, 25):
    if n in done:
        continue
    for who, ref in looks.items():
        it = dict(base)
        it['id'] = f'flash-{n:02d}-{who}'
        it['refs'] = [f'design/cast/ship-catalog/cat-{n:02d}.jpg', ref]
        items.append(it)
out = {
    'note': '依頼主 2026-12-04：Flash で一人1枚の船（船＋その人のミニキャラが DJ）。24隻のうち残り20隻を、見本の姿（キツネ・ウサギ、会員の写真は使わない）2人で試して、使える船を選ぶ。アプリにはつながない。実行：Actions の「UI art」を queue=design/ship-select-art-queue.json。',
    'dir': '../../../design/cast/ship-select',
    'png': True,
    'always': '',
    'redo': [],
    'ledger': 'design/cast/ship-select/costs.md',
    'items': items,
}
(root / 'design/ship-select-art-queue.json').write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
print(len(items))
