#!/bin/bash
# bundle qa/posegen.ts once and run it:  qa/posegen.sh <kind> <animal> <out.json> [n] [t0] [t1]    (tools: three + esbuild from RIG_TOOLS, default /tmp/claude-0/a3d-tools)
T=${RIG_TOOLS:-/tmp/claude-0/a3d-tools}; HERE=$(cd "$(dirname "$0")" && pwd); WEB=$HERE/../../../../apps/web; B=${POSEGEN_BUNDLE:-/tmp/claude-0/sleeve-pg/posegen.mjs}
if [ ! -f $B ] || [ $HERE/posegen.ts -nt $B ]; then mkdir -p $(dirname $B); NODE_PATH=$T/node_modules $T/node_modules/.bin/esbuild $HERE/posegen.ts --bundle --platform=node --format=esm --target=es2022 --outfile=$B --alias:@=$WEB --alias:zod=$HERE/zod-stub.mjs --alias:@obolo/shared=$WEB/../../packages/shared/src/index.ts --log-level=warning --banner:js="import{createRequire as __cr}from'module';const require=__cr(import.meta.url);"; fi
RIG_FITS=$HERE/../fits.json NODE_PATH=$T/node_modules node $B "$@"
