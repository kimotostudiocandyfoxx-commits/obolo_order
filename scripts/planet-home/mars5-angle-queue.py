"""
Client 2026-12-06 (mars5): a quick test of the stronger low (worm's-eye) camera for the Mars riders — 3 pictures
(the fox and rabbit sample looks, never a member photo, and KIMORIN). Same words as mars4-queue.py RIDER.
Run: python3 scripts/planet-home/mars5-angle-queue.py, then Actions 「UI art」 with queue=design/mars5-angle-art-queue.json.
"""
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('mars4', ROOT / 'scripts/planet-home/mars4-queue.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

DIR = 'design/cast/mars5'
items = [
    m.it('angle-fox-sky', m.rider('sky'), 1024, 1536, refs=['design/cast/gpt-test/src/look-fox-standee.jpg'], cut=True),
    m.it('angle-rabbit-pink', m.rider('pink'), 1024, 1536, refs=['design/cast/gpt-test/src/look-rabbit-standee.jpg'], cut=True),
    m.it('angle-kimorin', m.rider('yellow', True), 1024, 1536, refs=['apps/web/public/onboarding/kimorin-sun.webp'], cut=True),
]
q = {
    'note': 'mars5：乗る人を下から見上げる角度の試し（3枚）。',
    'dir': f'../../../{DIR}', 'png': False, 'always': '', 'quality': 'medium', 'redo': [], 'ledger': f'{DIR}/costs.md',
    'items': items,
}
(ROOT / 'design/mars5-angle-art-queue.json').write_text(json.dumps(q, ensure_ascii=False, indent=1) + '\n')
print(len(items), 'items')
