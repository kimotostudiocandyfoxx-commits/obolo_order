#!/bin/bash
# bash scripts/head3d/accept/grid.sh <id> <head.glb> '<fit json for the id>' <outDir> : 8 colours x 2 styles of the 3D figure body vs the 2D recolour of the same figure + region colour differences
set -e; ID=$1; GLB=$2; FIT=$3; OUT=$4; rm -rf $OUT/r; mkdir -p $OUT/r
V=""; for c in sakura coral tamago wakaba mint sky fuji ruri; do V="$V$c:whitish,$c:full,"; done
FITS="{\"$ID\":$FIT}" BODY=fig VARIANTS="${V%,}" flock /tmp/claude-0/heavy.lock node scripts/head3d/accept/run.mjs $OUT/r $ID=$GLB 2>&1 | grep -i "ERROR:\|pageerror" | head -3 || true
for d in 1 2; do FITS="{\"$ID\":$FIT}" BODY=fig DBG=$d MC=sky flock /tmp/claude-0/heavy.lock node scripts/head3d/accept/run.mjs $OUT/r $ID=$GLB >/dev/null 2>&1; mv $OUT/r/$ID.dbg$d.sky.whitish.png $OUT/r/$ID.dbg$d.png; done
FITS="{\"$ID\":$FIT}" BODY=fig flock /tmp/claude-0/heavy.lock node scripts/head3d/accept/run.mjs $OUT/r $ID=$GLB >/dev/null 2>&1
node scripts/head3d/accept/recolour.mjs ${FIGSRC:-apps/web/public/lab/face-figure/$ID.D.webp} $OUT/r $ID $OUT
