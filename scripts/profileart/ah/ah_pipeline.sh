#!/bin/bash
# Animal hair sheet -> visual hull + atlas.   scripts/profileart/ah/ah_pipeline.sh <animal> <style>   (sheet = $AH_SHEETS/h3d-ah-<animal>-<style>.webp, bald sheet = $AH_SHEETS/h3d-<animal>sheet.webp)
# env: AH_SHEETS, AH_WORK, AH_OUT (default apps/web/public/animal3d-hair), AH_TRIS (default 2200), AH_C/AH_R/AH_HEADY (head fit of the animal, see lib/animal3d-hair/fit.ts), H3D_TOOLS (node_modules with meshoptimizer)
set -e; an=$1; st=$2; id=$an-$st; oid=${3:-$id}; D=$(cd "$(dirname "$0")" && pwd); R=$(cd "$D/../../.." && pwd); H7=$D/../h7
SH=${AH_SHEETS:-$R/design/concepts/moon/profile-art}; export H7_BALD=$SH/h3d-${an}sheet.webp; W=${AH_WORK:-/tmp/ah-work}; OUT=${AH_OUT:-$R/apps/web/public/animal3d-hair}; T=${AH_TRIS:-2200}; mkdir -p "$W" "$OUT"
sheet=$SH/h3d-ah-$id.webp; [ -f "$sheet" ] || { echo "missing $sheet"; exit 2; }
python3 $D/ah_masks.py "$sheet" "$W/m-$oid" "$H7_BALD"
python3 $D/ah_atlas.py "$sheet" "$W/m-$oid" "$W/atlas-$oid.png"
python3 $D/ah_hull.py "$W/m-$oid" "$W/hull-$oid.json" ${AH_VOX:-0.008}
node $H7/hair_simplify.mjs "$W/hull-$oid.json" "$W/hullS-$oid.json" $T
python3 - <<PY
import json
a=json.load(open('$W/hullS-$oid.json')); h=json.load(open('$W/hull-$oid.json')); import numpy as np
P=np.array(a['pos']).reshape(-1,3); T=np.array(a['idx']).reshape(-1,3); par=list(range(len(P)))
def f(i):
    while par[i]!=i: par[i]=par[par[i]]; i=par[i]
    return i
for x,y,z in T: par[f(x)]=f(y); par[f(y)]=f(z)
r=np.array([f(i) for i in range(len(P))])[T[:,0]]; ids,c=np.unique(r,return_counts=True); keep=np.isin(r,ids[c>=float(__import__('os').environ.get('AH_PIECE','0.03'))*c.max()])   # round 2: pieces < 3 % of the biggest (fragments the simplifier leaves) are dropped
T=T[keep]; u=np.unique(T); m=-np.ones(len(P),int); m[u]=np.arange(len(u)); a['pos']=P[u].flatten().tolist(); a['idx']=m[T].flatten().tolist()
a['id']='$oid'; a['ties']=h.get('ties',[]); a['edge']=h.get('edge'); a['crownQ']=h.get('crownQ'); json.dump(a,open('$OUT/$oid.json','w'))
PY
cp "$W/atlas-$oid.png" "$OUT/$oid.png"; echo "$oid done"
