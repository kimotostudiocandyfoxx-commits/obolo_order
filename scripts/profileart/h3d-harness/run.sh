#!/bin/bash
# bundle the human 3D harness (and the real lab component): scripts/profileart/h3d-harness/run.sh  -> $O/{page.html,bundle.js,lab.html,lab.js}; assets: $O/human3d -> apps/web/public/human3d
T=${H3D_TOOLS:-/tmp/claude-0/a3d-tools}; W=${H3D_WT:-/tmp/claude-0/h3d-wt}; O=${H3D_OUT:-/tmp/claude-0/h3d-out/harness}; mkdir -p $O
NODE_PATH=$T/node_modules $T/node_modules/.bin/esbuild $W/scripts/profileart/h3d-harness/entry.ts --bundle --format=esm --target=es2022 --outfile=$O/bundle.js --alias:@=$W/apps/web --resolve-extensions=.ts,.tsx,.js,.json --log-level=warning --loader:.json=json 2>&1 | tail -8
echo '<!doctype html><meta charset=utf-8><body><script type=module src=bundle.js></script>' > $O/page.html
NODE_PATH=$T/node_modules $T/node_modules/.bin/esbuild $W/scripts/profileart/h3d-harness/animal-entry.ts --bundle --format=esm --target=es2022 --outfile=$O/animal.js --alias:@=$W/apps/web --resolve-extensions=.ts,.tsx,.js,.json --log-level=warning --loader:.json=json 2>&1 | tail -8
echo "<!doctype html><meta charset=utf-8><body><script type=module src=animal.js></script>" > $O/animal.html
NODE_PATH=$T/node_modules $T/node_modules/.bin/esbuild $W/scripts/profileart/h3d-harness/lab-entry.tsx --bundle --format=esm --target=es2022 --outfile=$O/lab.js --alias:@=$W/apps/web --jsx=automatic --resolve-extensions=.ts,.tsx,.js,.json --log-level=warning --define:process.env.NODE_ENV=\"production\" --loader:.json=json 2>&1 | tail -8
echo '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><body style="margin:0"><div id=root></div><script type=module src=lab.js></script>' > $O/lab.html
[ -e $O/human3d ] || ln -s $W/apps/web/public/human3d $O/human3d; [ -e $O/animal3d ] || ln -s $W/apps/web/public/animal3d $O/animal3d; [ -e $O/profile-default ] || ln -s $W/apps/web/public/profile-default $O/profile-default
