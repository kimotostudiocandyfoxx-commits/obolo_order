#!/bin/bash
# Offline harness for My Hall of My Balloon of Uranus (no Next build): bundle the lab with esbuild, link the assets.
#   build.sh <outdir>     env: TOOLS (a dir with node_modules/{esbuild,three,react,react-dom}), WT (worktree root)
#   then: python3 -m http.server -d <outdir>  and open  lab.html?manual=1&animal=dog   (assets: /saturn /animal3d /lab ... = every public dir)
O=${1:?outdir}; T=${TOOLS:-/tmp/claude-0/a3d-tools}; W=${WT:-$(git rev-parse --show-toplevel)}; mkdir -p "$O"
NODE_PATH=$T/node_modules $T/node_modules/.bin/esbuild $W/scripts/uranusplay/${ENTRY:-entry.tsx} --bundle --format=esm --target=es2022 --outfile=$O/${OUTJS:-lab.js} --alias:@=$W/apps/web --alias:react=$T/node_modules/react --alias:react-dom=$T/node_modules/react-dom --alias:three=$T/node_modules/three --define:process.env.NEXT_PUBLIC_CORE_URL=\"\" --define:process.env.NEXT_PUBLIC_NEW_WORLD=\"\" --define:process.env.NEXT_PUBLIC_NEW_WORLD_AREAS=\"\" --define:process.env.NEXT_PUBLIC_SATURN_ENABLED=\"\" --define:process.env.NODE_ENV=\"development\" --alias:zod=$W/scripts/uranusplay/zod-stub.mjs --alias:@obolo/shared=$W/packages/shared/src/index.ts --jsx=automatic --log-level=warning
echo '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><body style="margin:0"><div id=root></div><script>window.process={env:{}}</script><script type=module src=lab.js></script>' > $O/lab.html
PUB=${PUB:-$W/apps/web/public}; for d in $PUB/*; do n=$(basename $d); [ -e $O/$n ] || ln -s $d $O/$n; done
