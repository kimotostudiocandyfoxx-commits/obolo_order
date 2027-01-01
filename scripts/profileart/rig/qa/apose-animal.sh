#!/bin/bash
# One animal, A-pose source body, end to end (after its Tripo landed):   qa/apose-animal.sh <animal> <workdir> [armX=0.2] [armY=0.36]
# unpack -> process (yaw -90) -> armfit -> mkfits -> masks + looks by transfer from the standing animal -> build -> CPU OLD/NEW sheets + stretch metric -> files for public/animal3d-next/<animal>.*  (real-stage stills: qa/apose-stage.sh)
# CHECK before trusting: <workdir>/src/<animal>A.glb faces +z; the stretch list (no triangle > 3x at salutes); sheets.      env: M3D_TOOLS
set -e
A=${1:?animal}; W=${2:?workdir}; AX=${3:-0.2}; AY=${4:-0.36}; ID=${A}A; H=$(cd "$(dirname "$0")" && pwd); R=$H/..; P=$R/..
mkdir -p $W/raw $W/src $W/out $W/media $W/next
node $P/a3d-unpack.mjs $W/raw >/dev/null
node $P/a3d-process.mjs $W/raw/${ID}tripo.raw.glb $W/src/$ID.glb --yaw -90 --tris 11000
ARMFIT_X=$AX ARMFIT_Y=$AY node $R/armfit.mjs $W/src/$ID.glb $ID 0.165
node $R/mkfits.mjs
node $P/a3d-masks-xfer.mjs $A $W/src/$ID.glb $W/src $ID
node $P/a3d-looks-xfer.mjs $A $W/src/$ID.glb $W/src $ID
RIG_SRC=$W/src RIG_MASKS=$W/src node $R/build.mjs $W/out $ID
$H/posegen.sh walk $A $W/media/pg-walk.json 6; $H/posegen.sh idle $A $W/media/pg-idle.json 3; $H/seatpose.sh jupiter $A $W/media/pg-seat.json 4
node $H/tpose-compare.mjs $W/media/sheets --old $A --new $ID --src $W/src --masks $W/src --poses $W/media --weights build
RIG_SRC=$W/src RIG_MASKS=$W/src node $H/stretch.mjs $W/media/stretch $ID
cp $W/out/$ID.glb $W/next/$A.glb; for f in maskA.png maskB.png maskC.png stats.json looks.json look-bold.A.png look-bold.B.png look-normal.A.png look-soft.A.png look-soft.B.png; do [ -f $W/src/$ID.$f ] && cp $W/src/$ID.$f $W/next/$A.$f; done
sed -i "s/\"animal\": \"$ID\"/\"animal\": \"$A\"/" $W/next/$A.stats.json $W/next/$A.looks.json
echo "next files in $W/next"
