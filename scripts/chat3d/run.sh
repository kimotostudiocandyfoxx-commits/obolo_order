#!/bin/bash
# Builds the chat-3D spike harness (esbuild bundles of the real lab component and the offline tools) and serves it.
#   scripts/chat3d/run.sh [outdir]   ->  $O/{lab.html,states.html,calib.html}; serve with: (cd $O && python3 -m http.server 8961)
# env: C3D_TOOLS (dir with node_modules: esbuild, three, react, react-dom; default /tmp/claude-0/a3d-tools), C3D_WT (repo root, default: this checkout)
T=${C3D_TOOLS:-/tmp/claude-0/a3d-tools}; W=${C3D_WT:-$(cd "$(dirname "$0")/../.." && pwd)}; O=${1:-/tmp/claude-0/chat3d-out/h}; mkdir -p $O
b() { NODE_PATH=$T/node_modules $T/node_modules/.bin/esbuild $W/$1 --bundle --format=esm --target=es2022 --outfile=$O/$2 --alias:@=$W/apps/web --jsx=automatic --resolve-extensions=.ts,.tsx,.js,.json --log-level=warning --define:process.env.NODE_ENV=\"production\" --loader:.json=json; }
b scripts/chat3d/lab-entry.tsx lab.js; b scripts/chat3d/states-entry.ts states.js; b scripts/chat3d/calib-entry.ts calib.js
echo '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="margin:0"><div id=root></div><script type=module src=lab.js></script>' > $O/lab.html
echo '<!doctype html><meta charset=utf-8><body><script type=module src=states.js></script>' > $O/states.html
echo '<!doctype html><meta charset=utf-8><body><script type=module src=calib.js></script>' > $O/calib.html
for d in animal3d human3d chat3d; do [ -e $O/$d ] || ln -s $W/apps/web/public/$d $O/$d; done
echo "built into $O; serve: (cd $O && python3 -m http.server 8961)"
