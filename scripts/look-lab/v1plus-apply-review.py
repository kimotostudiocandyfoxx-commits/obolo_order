#!/usr/bin/env python3
"""The v1plus curation (client 2026-12-09): copy the verdicts of design/cast/look-v1plus/review.json into the catalog
(packages/shared/src/lookGachaV1plus.ts — the `keep` argument of each d(...) line), so the kept 8 per planet and lean are
what a pull paints. Designs not in review.json are left as they are.

  python3 scripts/look-lab/v1plus-apply-review.py
"""
import json
import re

P = "packages/shared/src/lookGachaV1plus.ts"
# the other seven planets (2026-12-09) are listed in their own file, same d(...) lines
FILES = [P, "packages/shared/src/lookGachaV1plusMore.ts"]
review = json.load(open("design/cast/look-v1plus/review.json"))
n = 0


def fix(m):
    global n
    planet, lean, slug = m.group(2), m.group(3), m.group(4)
    did = f"{planet}-p-{'m' if lean == 'cool' else 'f'}-{slug}"
    if did not in review:
        return m.group(0)
    n += 1
    return m.group(1) + ("true" if review[did]["keep"] else "false")


for f in FILES:
    src = open(f).read()
    src = re.sub(r"(d\('(\w+)', '(cool|cute)', '(\w+)', '[^']*', '[^']*', )(true|false)", fix, src)
    open(f, "w").write(src)
print(f"{n} verdicts applied")
