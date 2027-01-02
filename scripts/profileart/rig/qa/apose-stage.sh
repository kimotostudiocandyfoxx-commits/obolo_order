#!/bin/bash
# Real Stage3d stills OLD (top) vs NEW (bottom), iPhone 390x844 dsf 3:   qa/apose-stage.sh <animal> <workdir> <outdir>   (uses <workdir>/next/<animal>.* as public/animal3d-next; the animal must be in ANIMAL3D_NEXT of lib/avatar/load.ts)
# poses: stand, T, salute 1.4 / 1.9 / 2.3 ; recolour: 8 colours, 5 robes, 3 looks.   env: M3D_TOOLS, PORT (default 8976)
set -e
A=${1:?animal}; W=${2:?}; O=${3:?}; H=$(cd "$(dirname "$0")" && pwd); R=$H/..; REPO=$(cd $R/../../.. && pwd); PORT=${PORT:-8976}; S=$W/stage; rm -rf $S; mkdir -p $S/root $O
D=$REPO/apps/web/public/animal3d; ln -sfn $D $S/root/animal3d; ln -sfn $REPO/apps/web/public/chat3d $S/root/chat3d; mkdir -p $S/root/animal3d-next; for f in $REPO/apps/web/public/animal3d-next/* $W/next/*; do ln -sf $f $S/root/animal3d-next/$(basename $f); done # the shipped next files of ALL animals (the 'me' avatar of the scenes is another animal) + this animal's working files on top
RIG_ZOD=$H/zod-stub.mjs $R/build-harness.sh $R/harness/stage.tsx $S/harness >/dev/null
node $R/serve.mjs $PORT $S/root $S/harness >/dev/null 2>&1 & SP=$!
trap "kill $SP" EXIT; sleep 1
node $H/stagecmp.mjs $S/poses.json $A poses; node $H/stagecmp.mjs $S/recol.json $A recolour
for k in poses recol; do for f in off on; do q="&animalnext=0"; [ $f = on ] && q="&animalnext=1"; STAGE_QS="$q" node $H/stageshots.mjs $S/$k-$f $S/$k.json 390 844 3 $PORT 2>&1 | grep -v "Failed to load" | tail -0; done; done
node $H/stagecmp-sheet.mjs $O/$A-stage-poses.jpg $S/poses-off $S/poses-on poses 5 5 330
node -e "
const sharp=require('/tmp/claude-0/m3d-tools/node_modules/sharp');const fs=require('fs');
(async()=>{const names=fs.readdirSync('$S/recol-on').filter(f=>f.endsWith('.png')).sort();const cw=230,ch=320;const comp=[];let i=0;
for(const n of names){const col=i%5,row=Math.floor(i/5);for(const [k,d] of [['old','recol-off'],['new','recol-on']]){const b=await sharp('$S/'+d+'/'+n).extract({left:0,top:760,width:800,height:1110}).resize(cw,ch).toBuffer();
const lab=Buffer.from('<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"'+cw+'\" height=\"18\"><text x=\"4\" y=\"13\" font-size=\"11\" fill=\"#fff\" font-family=\"sans-serif\">'+k+' '+n.replace('-00.png','')+'</text></svg>');
comp.push({input:b,left:col*cw*2+(k==='new'?cw:0),top:row*ch});comp.push({input:lab,left:col*cw*2+(k==='new'?cw:0),top:row*ch});}i++}
await sharp({create:{width:cw*10,height:ch*Math.ceil(names.length/5),channels:3,background:'#2b2142'}}).composite(comp).jpeg({quality:86}).toFile('$O/$A-recolour-old-vs-new.jpg')})()"
