"""Round B (after round A: Seedream pro + GPT-painted canonical head + tight crop won clearly for A=p3 and E=p5; C=p1 still
weak by score). b1: canonical heads for the confirm set (G=p7, men p2/p4) + 2 more Seedream-pro tries and 1 GPT-Image edit
for p1 on both bodies. b2: the confirm swaps (best method) on G and 2 men. usage: round_b.py b1|b2"""
import json, sys
sys.path.insert(0, 'design/style-ac/persona-system/concepts5/tools')
import build as B  # noqa: E402
from build import C, C4, PEOPLE, WHO, STYLE, DESC  # noqa: E402

mode = sys.argv[1]
items = []
if mode == 'b1':
    B.PLAN.update({'p7': ['c16-f', 'c07-f'], 'p2': ['c04-m'], 'p4': ['c18-m']})
    for b in ['c16-f', 'c07-f', 'c04-m', 'c18-m']:
        B.tight(b)
    for it in B.canon_items():
        p = it['id'].split('/')[1].split('-')[0]
        if p in ('p7', 'p2', 'p4') and it['id'].endswith('-gpt'):
            items.append(it)
    for b in ['c05-f', 'c01-f']:
        base = [f'{C}/crops/{b}.png', f'{PEOPLE}/{WHO["p1"]}.jpg', f'{C4}/refs/p1-face.jpg', f'{C}/out/canon/p1-gpt.jpg']
        for k in (2, 3):
            items.append({'id': f'swap/{b}-p1-canonpro{k}', 'model': 'bytedance:seedream@5.0-pro', 'w': 1024, 'h': 1024,
                          'size': [1024, 1024], 'always': False, 'refs': base, 'prompt': B.swap_prompt(b, 'p1', True)})
        items.append({'id': f'swap/{b}-p1-gptedit', 'model': 'openai:gpt-image@2.5-sunburst', 'quality': 'high', 'w': 1024,
                      'h': 1024, 'size': [1024, 1024], 'always': False, 'refs': base, 'prompt': B.swap_prompt(b, 'p1', True)})
else:
    for p, b in [('p7', 'c16-f'), ('p7', 'c07-f'), ('p2', 'c04-m'), ('p4', 'c18-m')]:
        base = [f'{C}/crops/{b}.png', f'{PEOPLE}/{WHO[p]}.jpg', f'{C4}/refs/{p}-face.jpg', f'{C}/out/canon/{p}-gpt.jpg']
        items.append({'id': f'swap/{b}-{p}-canonpro', 'model': 'bytedance:seedream@5.0-pro', 'w': 1024, 'h': 1024,
                      'size': [1024, 1024], 'always': False, 'refs': base, 'prompt': B.swap_prompt(b, p, True)})
q = {'note': '依頼主 2026-12-13：女性のペルソナが本人に似ない問題の打開・第2回（架空の人だけ、本番は変えない）',
     'dir': '../../../' + C + '/out', 'always': '', 'maxYen': 90, 'expectYen': 11, 'redo': [],
     'ledger': 'design/style-ac/costs.md', 'items': items}
json.dump(q, open(f'design/style-ac-like-{mode}-queue.json', 'w'), ensure_ascii=False, indent=1)
print(len(items), 'items')
