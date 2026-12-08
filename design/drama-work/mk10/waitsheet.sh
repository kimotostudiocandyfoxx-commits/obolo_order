#!/bin/bash
# usage: waitsheet.sh out.jpg name1 name2 ...
S=/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad
cd /home/user/obolo_order; sleep 10
R=$(gh api "repos/kimotostudiocandyfoxx-commits/obolo_order/actions/workflows/mv-art.yml/runs?branch=claude/hopeful-pascal-udqkh2&per_page=1" --jq '.workflow_runs[0].id')
for i in $(seq 1 50); do s=$(gh api repos/kimotostudiocandyfoxx-commits/obolo_order/actions/runs/$R --jq '.status+" "+(.conclusion//"")'); [[ $s == completed* ]] && break; sleep 20; done
echo $s; git fetch -q origin claude/hopeful-pascal-udqkh2 && git merge -q --ff-only FETCH_HEAD
out=$1; shift
python3 - "$out" "$@" <<'PY'
import sys
from PIL import Image, ImageDraw
D='/home/user/obolo_order/design/mv-art/out/mikiemv/d/'
out, fs = sys.argv[1], sys.argv[2:]; n=len(fs); cols=min(5,n); rows=(n+cols-1)//cols
c=Image.new('RGB',(cols*400,rows*420),'white'); d=ImageDraw.Draw(c)
for i,f in enumerate(fs):
    x,y=(i%cols)*400,(i//cols)*420; c.paste(Image.open(D+f+'.jpg').resize((396,396)),(x,y)); d.text((x+4,y+400),f,fill='black')
c.save(out,quality=85)
PY
