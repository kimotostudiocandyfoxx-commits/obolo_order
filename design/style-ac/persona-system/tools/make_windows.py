# persona v5: the face window of each body — the head crop with the face, neck and the visible hair inside the hood
# filled with flat magenta by a cheap edit (Seedream flash); tools/window.py keys it and maps it back to the body
import json, glob, os
items = []
for c in sorted(glob.glob('design/style-ac/persona-system/crops/*.png')):
    n = os.path.basename(c)[:-4]
    items.append({'id': f'win/{n}', 'model': 'bytedance:seedream@5.0-flash', 'w': 1024, 'h': 1024, 'size': [512, 512], 'refs': [c], 'always': False,
      'prompt': ("Edit this picture: keep EVERYTHING exactly as it is — the hood, the cloak, the collar, the background, the framing and the painting — "
        "except ONE thing: fill the person's face, ears, neck skin and all hair visible inside the hood with ONE flat solid saturated MAGENTA colour (#FF00FF), "
        "a clean flat silhouette with no shading, no features and no texture, following the exact outline of the face and hair. The hood itself stays unchanged and is NOT magenta. Nothing else added.")})
q = {'note': '依頼主 2026-12-13：ペルソナ v5 の体の「顔の窓」（顔と見えている髪の場所）のしるし。本番は変えない。', 'dir': '../../../design/style-ac/persona-system/out', 'png': False,
     'maxYen': 120, 'expectYen': 4, 'redo': [], 'ledger': 'design/style-ac/costs.md', 'items': items}
json.dump(q, open('design/style-ac-p5win-queue.json', 'w'), ensure_ascii=False, indent=1); print(len(items))
