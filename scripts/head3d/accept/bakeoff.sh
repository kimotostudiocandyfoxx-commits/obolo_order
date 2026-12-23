#!/bin/bash
# bash scripts/head3d/accept/bakeoff.sh <out> <id=head.glb> : A (shader), B-same (baked, same masks), B-colour (baked, colour-range masks) for sky / sakura x whitish / full, plaza camera
set -e; OUT=$1; ID=${2%%=*}; GLB=${2#*=}; W=apps/web/public/lab/head3d/body; mkdir -p $OUT; cp $W/body-fig.glb $OUT/orig.glb
FIT=$(python3 -c "import json;print(json.dumps({'$ID':json.load(open('/tmp/claude-0/cmp/N4/fits.json'))['$ID']}))")
V="sky:whitish,sky:full,sakura:whitish,sakura:full"
render(){ VIEW=${VIEW:-plaza} FITS="$FIT" BODY=fig VARIANTS="$1" flock /tmp/claude-0/heavy.lock node scripts/head3d/accept/run.mjs $OUT/$2 $ID=$GLB >/dev/null 2>&1; }
mkdir -p $OUT/A $OUT/Bs $OUT/Bc
render "$V" A
for m in same colour; do d=$([ $m = same ] && echo Bs || echo Bc); for cs in ${V//,/ }; do c=${cs%%:*}; s=${cs##*:}; cp /tmp/claude-0/bake/$m/body-$c-$s.glb $W/body-fig.glb; FITS="$FIT" BODY=fig VIEW=plaza flock /tmp/claude-0/heavy.lock node scripts/head3d/accept/run.mjs $OUT/$d $ID=$GLB >/dev/null 2>&1; mv $OUT/$d/$ID.png $OUT/$d/$ID.$c.$s.png; done; done
cp $OUT/orig.glb $W/body-fig.glb
