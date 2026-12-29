#!/bin/bash
# bundle qa/seatpose.ts once and run it:  qa/seatpose.sh <jupiter|mercury> <animal> <out.json> [n] [tuneJson]    (tools: three + esbuild from RIG_TOOLS, default /tmp/claude-0/a3d-tools)
T=${RIG_TOOLS:-/tmp/claude-0/a3d-tools}; HERE=$(cd "$(dirname "$0")" && pwd); WEB=$HERE/../../../../apps/web; B=${SEATPOSE_BUNDLE:-/tmp/claude-0/seathem-out/seatpose.mjs}
if [ ! -f $B ] || [ $HERE/seatpose.ts -nt $B ] || [ $WEB/lib/rider/ridePose.ts -nt $B ]; then mkdir -p $(dirname $B); NODE_PATH=$T/node_modules $T/node_modules/.bin/esbuild $HERE/seatpose.ts --bundle --platform=node --format=esm --target=es2022 --outfile=$B --alias:@=$WEB --log-level=warning --banner:js="import{createRequire as __cr}from'module';const require=__cr(import.meta.url);"; fi
RIG_FITS=$HERE/../fits.json NODE_PATH=$T/node_modules node $B "$@"
# also bundle the seated skin (lib/rider/seatedSkin.ts) for qa/seatflip.mjs / seatsheet.mjs
SK=${SEATSKIN_BUNDLE:-/tmp/claude-0/seathem-out/seatskin.mjs}; if [ ! -f $SK ] || [ $WEB/lib/rider/seatedSkin.ts -nt $SK ]; then NODE_PATH=$T/node_modules $T/node_modules/.bin/esbuild $WEB/lib/rider/seatedSkin.ts --bundle --platform=node --format=esm --target=es2022 --outfile=$SK --log-level=warning --banner:js="import{createRequire as __cr}from'module';const require=__cr(import.meta.url);"; fi
