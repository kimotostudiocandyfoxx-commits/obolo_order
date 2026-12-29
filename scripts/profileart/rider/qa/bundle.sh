#!/bin/bash
# usage: bundle.sh <outdir>
T=/tmp/claude-0/a3d-tools; WEB=/tmp/claude-0/seathem-wt/apps/web; O=$1; mkdir -p $O
cd /tmp/claude-0/seathem-wt
NODE_PATH=$T/node_modules:/tmp/claude-0/fit-wt/node_modules $T/node_modules/.bin/esbuild scripts/profileart/rider/harness.ts --bundle --format=esm --target=es2022 --outfile=$O/bundle.js --alias:@=$WEB --alias:@obolo/shared=/tmp/claude-0/seathem-wt/packages/shared/src/index.ts --alias:zod=/tmp/claude-0/fit-wt/node_modules/.pnpm/zod@4.6.5/node_modules/zod --alias:three=/tmp/claude-0/fit-wt/apps/web/node_modules/three --alias:react=/tmp/claude-0/fit-wt/apps/web/node_modules/react --alias:react-dom=/tmp/claude-0/fit-wt/apps/web/node_modules/react-dom --jsx=automatic --resolve-extensions=.ts,.tsx,.js,.json --log-level=warning --define:process.env.NODE_ENV=\"production\" 2>&1 | tail -15
echo '<!doctype html><meta charset=utf-8><body><script type=module src=bundle.js></script>' > $O/page.html
