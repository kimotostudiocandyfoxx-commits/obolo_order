"""Pose library (client 2026-12-14): the catalogue (poselib/catalog.json) → the art queue design/style-ac-m43pose-queue.json.
Three poses a sheet on the shared hood body (turn3 as the character reference), front view; the most-used 15 also in 3/4.
  python3 poselib_queue.py [ids...]   → only those sheets (a redo)
"""
import json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
CAT = json.load(open(HERE.parent / 'poselib' / 'catalog.json'))

HEAD = ("Paint {n} poses of the SAME character as the picture (identical face, the same red hooded robe with the cream "
        "diamond trim, blue gem brooch and tassels, black trousers and boots; the hood is plain with NO animal ears), with "
        "EXACTLY the picture's proportions (about 4.3 heads tall, big head in the hood, slim natural limbs) and the same "
        "scale, {view}, left to right, each figure complete and well separated from the others by clear empty space, never "
        "overlapping: ")
TAIL = (" Act it out clearly and boldly like a lively animated film: each pose must read at a glance from its silhouette alone, "
        "exaggerated and full of attitude, the head angle and the hands telling the feeling; keep the hood up with only a "
        "little dark hair visible inside it as in the picture. Every figure has exactly two arms and two legs, both hands empty (no objects, no props, no effects), natural "
        "anatomy. Painterly animated feature-film touch like the picture, warm key light from the upper left, no glow, no "
        "light effects, no text. Transparent background.")
VIEW = {'front': 'each seen from the FRONT like the picture\'s first figure',
        'q3': 'each seen in the THREE-QUARTER view like the picture\'s second figure'}


def sheets():
    out = []
    for view in ('front', 'q3'):
        ps = [p for p in CAT['poses'] if view == 'front' or p.get('q3')]
        for i in range(0, len(ps), 3):
            grp = ps[i:i + 3]
            sid = f'{view}-{i // 3 + 1:02d}'
            body = ' '.join(f'{k + 1}) {p["p"]};' for k, p in enumerate(grp))
            out.append(dict(id=f'poselib/{sid}', model='openai:gpt-image@2.5-sunburst', quality='high', w=1536, h=1024,
                            size=[1536, 1024], background='transparent', refs=['design/style-ac/rig/m43/art/turn3.alpha.png'],
                            prompt=HEAD.format(n=len(grp), view=VIEW[view]) + body + TAIL, poses=[p['id'] for p in grp], view=view))
    return out


if __name__ == '__main__':
    items = sheets()
    only = sys.argv[1:]
    if only:
        items = [x for x in items if x['id'].split('/')[1] in only]
    q = dict(note='依頼主 2026-12-14：メンバーのポーズ集（決めポーズ・ドヤ・神々しい・リアクションなど53種）。共通のフードの体に1枚3ポーズで描く。',
             dir='../../../design/style-ac/rig/m43/art', always='', maxYen=600, expectYen=10, redo=[], ledger='design/style-ac/costs.md',
             items=items)
    json.dump(q, open(ROOT / 'design' / 'style-ac-m43pose-queue.json', 'w'), ensure_ascii=False, indent=1)
    print(len(items), 'sheets:', ' '.join(x['id'] for x in items))
