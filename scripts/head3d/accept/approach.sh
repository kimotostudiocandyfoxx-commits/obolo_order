#!/bin/bash
# bash scripts/head3d/accept/approach.sh <name> <figureDir|old> <fits-mode: full|noroll> <outRoot>  -> renders the 5 heads on the figure body with that fit, measures vs the 2D figures of <figureDir>, sheet
set -e; NAME=$1; FD=$2; MODE=$3; OUT=$4; E=design/style-ac/planetmini/e2e-fig/out
FITS=$(apps/core/node_modules/.bin/tsx scripts/head3d/accept/fits.mts $FD $([ "$MODE" = noroll ] && echo noroll))
mkdir -p $OUT/$NAME/fig; for i in e02 e05 e10 e03 e07; do if [ "$FD" = old ]; then cp apps/web/public/lab/face-figure/$i.D.webp $OUT/$NAME/fig/$i.D.webp; else cp $FD/$i.webp $OUT/$NAME/fig/$i.D.webp; fi; done
FITS="$FITS" BODY=fig flock /tmp/claude-0/heavy.lock node scripts/head3d/accept/run.mjs $OUT/$NAME e02=$E/e02/tiers/m.glb e05=$E/e05/tiers/m.glb e10=$E/e10/core/m.glb e03=$E/e03/core/m.glb e07=$E/e07/core/m.glb >/dev/null 2>&1
node scripts/head3d/accept/measure.mjs $OUT/$NAME $OUT/$NAME/fig e02 e05 e10 e03 e07 2>&1 | tail -1 > $OUT/$NAME/numbers.json
python3 - <<PY
import json
for r in json.load(open('$OUT/$NAME/numbers.json')): print('$NAME', r['id'], 'iou', r['iou'], 'gY', r['dyPct'], 'side', r['dxPct'], 'size', r['headSizeErrPct'], 'roll', r['rollErrDeg'])
PY
sed -i "s#apps/web/public/lab/face-figure/{i}.D.webp#$OUT/$NAME/fig/{i}.D.webp#" scripts/head3d/accept/sheet.py 2>/dev/null || true
