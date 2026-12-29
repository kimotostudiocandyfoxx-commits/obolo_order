#!/bin/bash
# bundle a harness entry:  scripts/profileart/rig/build-harness.sh <entry.ts|tsx> <outdir> ; tools (three, esbuild) from RIG_TOOLS (default /tmp/claude-0/a3d-tools)
T=${RIG_TOOLS:-/tmp/claude-0/a3d-tools}; HERE=$(cd "$(dirname "$0")" && pwd); WEB=$HERE/../../../apps/web; O=$2; mkdir -p $O
NODE_PATH=$T/node_modules $T/node_modules/.bin/esbuild "$1" --bundle --format=esm --target=es2022 --outfile=$O/bundle.js --alias:@=$WEB --alias:zod=${RIG_ZOD:-/tmp/claude-0/fit-wt/packages/shared/node_modules/zod} --alias:@obolo/shared=$WEB/../../packages/shared/src/index.ts --alias:react=$WEB/node_modules/react --alias:react-dom=$WEB/node_modules/react-dom --jsx=automatic --resolve-extensions=.ts,.tsx,.js,.json --log-level=warning --define:process.env.NODE_ENV=\"production\" 2>&1 | tail -8
echo '<!doctype html><meta charset=utf-8><body><script type=module src=bundle.js></script>' > $O/page.html
