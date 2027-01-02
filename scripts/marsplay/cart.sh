#!/bin/bash
# Build the cart harness:  cart.sh <outdir>   env TOOLS = a dir with node_modules/{esbuild,three,zod?}
O=${1:?outdir}; T=${TOOLS:-/tmp/claude-0/a3d-tools}; W=$(cd "$(dirname "$0")/../.." && pwd); mkdir -p "$O"
NODE_PATH=$T/node_modules $T/node_modules/.bin/esbuild $W/scripts/marsplay/cart.ts --bundle --format=esm --target=es2022 --outfile=$O/cart.js --alias:@=$W/apps/web --alias:three=$T/node_modules/three --define:process.env.NEXT_PUBLIC_CORE_URL=\"\" --define:process.env.NEXT_PUBLIC_NEW_WORLD=\"\" --define:process.env.NEXT_PUBLIC_NEW_WORLD_AREAS=\"\" --define:process.env.NODE_ENV=\"development\" --alias:zod=$W/scripts/plutoplay/zod-stub.mjs --alias:@obolo/shared=$W/packages/shared/src/index.ts --jsx=automatic --log-level=error || exit 1
echo '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="margin:0;overflow:hidden"><script type=module src=cart.js></script>' > $O/cart.html
for d in $W/apps/web/public/*; do n=$(basename $d); [ -e $O/$n ] || ln -s $d $O/$n; done
