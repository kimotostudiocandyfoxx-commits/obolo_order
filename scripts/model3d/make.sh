#!/usr/bin/env bash
# One command from a generated model to a game-ready one (after run.mjs has made out/lite/<asset>-B-tripo.glb and crop.py the views):
#   scripts/model3d/make.sh <asset> <planet> <kind> <tris> [source-suffix=B-tripo] [out-name=<asset>] [finalize flags...]
# steps: shrink to the triangle budget -> re-project the painted views onto the UVs (bake.py) -> WebP + meshopt + manifest (finalize.mjs)
set -euo pipefail
asset=$1 planet=$2 kind=$3 tris=$4 suf=${5:-B-tripo} name=${6:-$1}
shift $(( $# > 6 ? 6 : $# ))
here=$(cd "$(dirname "$0")" && pwd); root=$(cd "$here/../.." && pwd)
D=$root/design/style-ac/model3d; W=${M3D_WORK:-/tmp/claude-0/m3d/w}; V=${M3D_VIEWS:-/tmp/claude-0/m3d}/$asset
mkdir -p "$W"
[ -d "$V" ] || { mkdir -p "$V"; python3 "$here/crop.py" "$D/out/ta-$asset.png" "$V" --size 1024 >/dev/null; }
node "$here/optimize.mjs" "$D/out/lite/$asset-$suf.glb" "$W/$name-raw.glb" --tris "$tris" --tex 1024 --fmt jpeg --raw --error 0.5 >/dev/null
if [ "${M3D_NOBAKE:-0}" = 1 ]; then PYTHONPATH=${PYLIB:-/tmp/claude-0/pylib} python3 -W ignore "$here/bake.py" "$W/$name-raw.glb" "$V" "$W/$name-bake.glb" --nobake $([[ $suf == A-* ]] && echo --noorient) | tail -1; else   # M3D_NOBAKE=1: keep the tool's own texture (methods A and B)
  PYTHONPATH=${PYLIB:-/tmp/claude-0/pylib} python3 -W ignore "$here/bake.py" "$W/$name-raw.glb" "$V" "$W/$name-bake.glb" --tex 1024 --sharp 1.2 --sat ${M3D_SAT:-1.04} --contrast ${M3D_CONTRAST:-1.05} | tail -1
fi
node "$here/finalize.mjs" "$W/$name-bake.glb" "$planet" "$name" "$kind" "$@"
