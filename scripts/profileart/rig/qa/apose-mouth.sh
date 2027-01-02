#!/bin/bash
# mouth states (closed / half open / wide open) + the 3 looks, head closeups OLD (flag off) vs NEW (flag on) on the real stage:   qa/apose-mouth.sh <animal> <workdir> <outdir>   (needs <workdir>/stage from apose-stage.sh: roots + harness)
set -e
A=${1:?}; W=${2:?}; O=${3:?}; H=$(cd "$(dirname "$0")" && pwd); R=$H/..; PORT=${PORT:-8988}; S=$W/stage
node $R/serve.mjs $PORT $S/root $S/harness >/dev/null 2>&1 & SP=$!; trap "kill $SP" EXIT; sleep 1
node $H/stagecmp.mjs $S/mouth.json $A mouth; node $H/stagecmp.mjs $S/looks.json $A looks
for f in off on; do q="&animalnext=0"; [ $f = on ] && q="&animalnext=1"; STAGE_QS="$q" node $H/stageshots.mjs $S/mouth-$f $S/mouth.json 390 844 3 $PORT 2>&1 | grep -v "Failed to load" | tail -0; STAGE_QS="$q" node $H/stageshots.mjs $S/looks-$f $S/looks.json 390 844 3 $PORT 2>&1 | grep -v "Failed to load" | tail -0; done
node -e "
const sharp=require('/tmp/claude-0/m3d-tools/node_modules/sharp');
(async()=>{const comp=[];const W=360,Hh=270;const tiles=[['mouth-%d','mouth'],];let x=0,y=0;
for(const [k,d] of [['old','mouth-off'],['new','mouth-on']]){for(let i=0;i<3;i++){comp.push({input:await sharp('$S/'+d+'/mouth-0'+i+'.png').extract({left:20,top:900,width:560,height:420}).resize(W,Hh).toBuffer(),left:i*W,top:(k==='new'?Hh:0)})}}
for(const [k,d] of [['old','looks-off'],['new','looks-on']]){let i=0;for(const n of ['looks-bold','looks-soft','looks-normal']){comp.push({input:await sharp('$S/'+d+'/'+n+'-00.png').extract({left:20,top:900,width:560,height:420}).resize(W,Hh).toBuffer(),left:(3+i++)*W,top:(k==='new'?Hh:0)})}}
await sharp({create:{width:W*6,height:Hh*2,channels:3,background:'#2b2142'}}).composite(comp).jpeg({quality:88}).toFile('$O/$A-head-mouth-looks.jpg')})()"
