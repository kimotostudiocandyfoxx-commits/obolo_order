#!/bin/bash
# After the paid runs: raw Tripo T / A wolf -> rigged test glb -> OLD vs NEW contact sheets.   qa/tpose-run.sh <workdir> <wolfT|wolfA> [shoulderX=0.165] [weights=build]      env: M3D_TOOLS (sharp, gltf-transform, meshoptimizer)
# needs in the worktree: design/concepts/moon/profile-art/spent-a3d-model-<id>tripo.json (the ledger file the a3d run left), a fits.json entry <id> (mkfits.mjs makes wolfT / wolfA), the standing wolf in apps/web/public/animal3d.
# Steps: unpack -> a3d-process (yaw -90, 11k tris, height 1, feet y 0, centred, +z) -> armfit (bind arm joints from the mesh -> rig/bindfits.json) -> mkfits -> masks by colour from the standing wolf -> build (skinned glb) -> poses (walk / idle / ride) -> tpose-compare sheets.
# CHECK by eye before trusting the sheets: (1) <workdir>/src/<id>.glb faces +z (else change --yaw), (2) armfit line ~90 deg (T) / ~40 (A), (3) x0 / feet / ear / tail joints of the new body (fits.json <id> is the wolf's: qa/overlay.mjs).
set -e
W=${1:?workdir}; ID=${2:?wolfT|wolfA}; SX=${3:-0.165}; WM=${4:-build}; H=$(cd "$(dirname "$0")" && pwd); R=$H/..; P=$R/..; RAW=${ID}tripo
mkdir -p $W/raw $W/src $W/out $W/media
node $P/a3d-unpack.mjs $W/raw
node $P/a3d-process.mjs $W/raw/$RAW.raw.glb $W/src/$ID.glb --yaw -90 --tris 11000
node $R/armfit.mjs $W/src/$ID.glb $ID $SX
node $R/mkfits.mjs
node $P/a3d-masks-xfer.mjs wolf $W/src/$ID.glb $W/src $ID
RIG_SRC=$W/src RIG_MASKS=$W/src node $R/build.mjs $W/out $ID
$H/posegen.sh walk wolf $W/media/pg-walk.json 6; $H/posegen.sh idle wolf $W/media/pg-idle.json 3; $H/seatpose.sh jupiter wolf $W/media/pg-seat.json 4
node $H/tpose-compare.mjs $W/media/sheets --old wolf --new $ID --src $W/src --masks $W/src --poses $W/media --weights $WM
