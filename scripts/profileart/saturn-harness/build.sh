#!/bin/bash
# Offline harness for the Saturn assets (not shipped): bundle a harness entry with esbuild, serve the dir, shoot it with playwright.
#   build.sh <entry.ts|tsx> <out.js>      env: TOOLS (a dir with node_modules/{esbuild,three,react,react-dom}), WT (the worktree root, for the @ alias)
#   serve dir:  <out dir>/lab.html = '<div id=root></div><script type=module src=lab.js>' and symlinks  saturn -> apps/web/public/saturn, animal3d -> apps/web/public/animal3d
#   then:  node shots.mjs 390 844 3 600 "http://127.0.0.1:PORT/lab.html?m=trike&rider=dog&views=front,q34,side,back&cols=1" out.jpg
T=${TOOLS:-/tmp/claude-0/a3d-tools}; W=${WT:-$(git rev-parse --show-toplevel)}
NODE_PATH=$T/node_modules $T/node_modules/.bin/esbuild "$1" --bundle --format=esm --target=es2022 --outfile="$2" --alias:@=$W/apps/web --jsx=automatic --resolve-extensions=.ts,.tsx,.js,.json --log-level=warning --define:process.env.NODE_ENV=\"production\"
