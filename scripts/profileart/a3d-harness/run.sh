#!/bin/bash
# bundle the harness: scripts/profileart/a3d-harness/run.sh  -> /tmp/claude-0/a3d-out/harness/{bundle.js,page.html}
T=/tmp/claude-0/a3d-tools; W=${A3D_WT:-/tmp/claude-0/a3d-wt}; O=/tmp/claude-0/a3d-out/harness; mkdir -p $O
NODE_PATH=$T/node_modules $T/node_modules/.bin/esbuild $W/scripts/profileart/a3d-harness/entry.ts --bundle --format=esm --target=es2022 --outfile=$O/bundle.js --alias:@=$W/apps/web --resolve-extensions=.ts,.tsx,.js,.json --log-level=warning --loader:.json=json 2>&1 | tail -5
echo '<!doctype html><meta charset=utf-8><body><script type=module src=bundle.js></script>' > $O/page.html
# the real lab component (loader + UI) as a second page: lab.html?animal=dog&color=ruri&look=soft ; assets from ./animal3d (symlink to the data dir)
NODE_PATH=$T/node_modules $T/node_modules/.bin/esbuild $W/scripts/profileart/a3d-harness/lab-entry.tsx --bundle --format=esm --target=es2022 --outfile=$O/lab.js --alias:@=$W/apps/web --jsx=automatic --resolve-extensions=.ts,.tsx,.js,.json --log-level=warning --define:process.env.NODE_ENV=\"production\" 2>&1 | tail -5
echo '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="margin:0"><div id=root></div><script type=module src=lab.js></script>' > $O/lab.html
[ -e $O/animal3d ] || ln -s data $O/animal3d
