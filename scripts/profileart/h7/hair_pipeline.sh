#!/bin/bash
# Sheet hair pipeline for ONE style (PROFILE-HUMAN-3D.md "Round 7, mass production"): 3-view hair sheet -> masks -> visual hull -> simplify (<= 3000 tris) -> atlas -> gates -> asset + index.
#   scripts/profileart/h7/hair_pipeline.sh <job-id>        (sheet = $H7_SHEETS/h3d-hs-<job-id>.webp, made by the dispatch-only lab workflow, TASK h3d, job hs-<job-id>)
# env: H7_SHEETS (default design/concepts/moon/profile-art), H7_BALD (default $H7_SHEETS/h3d-humansheet.webp), H7_WORK (scratch dir), H7_OUT (default apps/web/public/human3d/hair), H7_TRIS (2200: round 8, the runtime adds back cap + temples + locks, <= 3000 in total), H3D_TOOLS (node_modules/meshoptimizer)
# needs python3 + numpy + scipy + pillow, node. Exit 1 when a HARD gate fails (the asset is then NOT added to index.json: re-roll the sheet, see the plan in the doc).
set -e; id=$1; [ -n "$id" ] || { echo "usage: $0 <job-id>"; exit 2; }
D=$(cd "$(dirname "$0")" && pwd); R=$(cd "$D/../../.." && pwd)
SH=${H7_SHEETS:-$R/design/concepts/moon/profile-art}; export H7_BALD=${H7_BALD:-$SH/h3d-humansheet.webp}; W=${H7_WORK:-/tmp/h7-work}; OUT=${H7_OUT:-$R/apps/web/public/human3d/hair}; T=${H7_TRIS:-2200}; mkdir -p "$W" "$OUT"
sheet=$SH/h3d-hs-$id.webp; [ -f "$sheet" ] || { echo "missing sheet $sheet"; exit 2; }
python3 $D/hair_masks.py "$sheet" "$W/m-$id" "$H7_BALD"
python3 $D/hair_atlas.py "$sheet" "$W/m-$id" "$W/atlas-$id.png"
python3 $D/hair_hull.py "$W/m-$id" "$W/hull-$id.json" 0.008
node $D/hair_simplify.mjs "$W/hull-$id.json" "$W/hullS-$id.json" $T
python3 - <<PY
import json
a=json.load(open('$W/hullS-$id.json')); h=json.load(open('$W/hull-$id.json')); a['id']='hs-$id'; a['crownQ']=h.get('crownQ',1.12); json.dump(a,open('$W/asset-$id.json','w'))
PY
set +e; python3 $D/hair_gates.py "$id" "$sheet" "$W/m-$id" "$W/hull-$id.json" "$W/asset-$id.json" "$W/atlas-$id.png" "$H7_BALD" > "$W/gates-$id.json"; rc=$?; set -e
python3 -c "import json;j=json.load(open('$W/gates-$id.json'));print('$id','PASS' if j['pass'] else 'FAIL',j['failed']);[print('  ',k,'ok' if v['ok'] else ('NO' if v['hard'] else 'warn'),v['info']) for k,v in j['gates'].items()]"
if [ $rc -eq 0 ]; then cp "$W/asset-$id.json" "$OUT/hs-$id.json"; cp "$W/atlas-$id.png" "$OUT/hs-$id.png"
  python3 - <<PY
import json,os
st=[s for s in json.load(open('$D/hair_styles.json'))['styles'] if s['id']=='$id'][0]; style=st.get('style',st['id']); f='$OUT/index.json'; idx=json.load(open(f)) if os.path.exists(f) else {}; idx[style]='hs-$id'; json.dump(idx,open(f,'w'))
print('index.json:',style,'->','hs-$id')
PY
fi
exit $rc
