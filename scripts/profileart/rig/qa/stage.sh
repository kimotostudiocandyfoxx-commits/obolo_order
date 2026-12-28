#!/bin/bash
# stage the QA server root:  qa/stage.sh <skinned-glb-dir> <outdir>   (out/animal3d = skinned glbs + the original masks / stats / looks / pngs)
S=$1; O=$2; D=$(cd "$(dirname "$0")/../../../../apps/web/public/animal3d" && pwd); mkdir -p $O/animal3d; for f in $D/*; do b=$(basename $f); [ "${b##*.}" = glb ] || ln -sf $f $O/animal3d/$b; done; for f in $S/*.glb; do ln -sf $f $O/animal3d/$(basename $f); done
