#!/bin/bash
# bash scripts/head3d/accept/all7.sh <outDir> [noStub] : the 5 test heads + the 2 long-hair heads on the figure body, frontal 2D figures, per-head fit; numbers (incl. neck gap) + 2D | 3D | overlay sheet
set -e; OUT=$1; O=design/style-ac/planetmini/e2e-fig/out; F=$O/frontal/frontal; mkdir -p $OUT/fig
IDS=e02,e05,e10,e03,e07,e07L,e10L,e04
CHIN=${CH:-'{"e07L":0.489,"e10L":0.334,"e04":0.2515}'}
FITS=$(GLASSES=${GLASSES:-0} IDS=$IDS FRONTS="{\"e04\":\"$O/e04/core/front.webp\",\"e07L\":\"$O/e07-long/front.webp\",\"e10L\":\"$O/e10-long/front.webp\"}" CHINS="$CHIN" apps/core/node_modules/.bin/tsx scripts/head3d/accept/fits.mts $F full)
echo "$FITS" > $OUT/fits.json
for i in e02 e05 e10 e03 e07; do cp $F/$i.webp $OUT/fig/$i.D.webp; done; cp $F/e07.webp $OUT/fig/e07L.D.webp; cp $F/e10.webp $OUT/fig/e10L.D.webp; cp $F/e04.webp $OUT/fig/e04.D.webp
FITS="$FITS" BODY=fig flock /tmp/claude-0/heavy.lock node scripts/head3d/accept/run.mjs $OUT e02=$O/e02/tiers/m.glb e05=$O/e05/tiers/m.glb e10=$O/e10/core/m.glb e03=$O/e03/core/m.glb e07=$O/e07/core/m.glb e07L=$O/e07-long/tiers/m.glb e10L=$O/e10-long/tiers/m.glb e04=$O/e04/core/m.glb >/dev/null 2>&1
node scripts/head3d/accept/measure.mjs $OUT $OUT/fig e02 e05 e10 e03 e07 e07L e10L e04 2>&1 | tail -1 > $OUT/numbers.json
python3 - <<PY
import json
for r in json.load(open('$OUT/numbers.json')): print(r['id'],'iou',r['iou'],'gY',r['dyPct'],'side',r['dxPct'],'size',r['headSizeErrPct'],'roll',r['rollErrDeg'],'neck2D',r['neckGap2D'],'neck3D',r['neckGap3D'])
PY
FIGDIR=$OUT/fig python3 scripts/head3d/accept/sheet.py $OUT $OUT/sheet.jpg e02 e05 e10 e03 e07 e07L e10L e04
