// Ear close-up before/after sheet: 8 colours per row, before row then after row per animal.
//   M3D_TOOLS=<dir with sharp> node scripts/profile/ear-compare.mjs <out.jpg> <git-ref-of-old-palettes> <animal ...>
import { execSync } from 'node:child_process';
const R=new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const { ROOT, loadAnimal, sharp, statsArray, COLOURS } = await import(R+'/scripts/profile/io.mjs');
const { recolourPixels } = await import(R+'/scripts/profile/recolour-core.mjs');
const { mergeTints, readJson } = await import(R+'/scripts/profile/palette-data.mjs');
const [out, ref, ...animals] = process.argv.slice(2); const refG = ref==='none'?'HEAD':ref;
const old=(f)=>JSON.parse(execSync(`git -C ${ROOT} show ${refG}:apps/web/lib/profile/${f}`,{maxBuffer:1<<26}).toString());
const P={before:[old('palettes.json').colours, old('palette-overrides.json').overrides??{}], after:[readJson('apps/web/lib/profile/palettes.json').colours, readJson('apps/web/lib/profile/palette-overrides.json').overrides??{}]};
const both = ref!=='none'; const ONLY=process.env.ONLY; if(!both){}
const TW=240, TH=240, LH=22;
const label=(t,w,h)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="4" y="${h-5}" font-family="sans-serif" font-size="14" font-weight="bold" fill="#3a3a3a">${t}</text></svg>`);
const comps=[]; let row=0;
for(const animal of animals){
  const base=await loadAnimal(animal);
  // ear bbox from label 4
  let x0=1e9,x1=0,y0=1e9,y1=0; for(let p=0;p<base.labels.length;p++) if(base.labels[p]===4){const x=p%base.w,y=(p/base.w)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
  const pad=40; const cx=(x0+x1)/2, cy=(y0+y1)/2, half=Math.min(600,Math.max(x1-x0,y1-y0)/2+pad);
  const box={left:Math.max(0,Math.round(cx-half)),top:Math.max(0,Math.round(cy-half)),width:Math.round(half*2),height:Math.round(half*2)};
  box.width=Math.min(box.width,base.w-box.left); box.height=Math.min(box.height,base.h-box.top);
  for(const k of both?['before','after']:[ONLY||'after']){
    for(let ci=0;ci<8;ci++){
      const c=COLOURS[ci]; const [pal,ov]=P[k]; const tints=mergeTints(pal[c].tints,ov[`${animal}:${c}`]);
      const px=recolourPixels(base.rgba,base.w,base.h,base.labels,statsArray(animal),tints);
      const img=await sharp(Buffer.from(px.buffer,px.byteOffset,px.length),{raw:{width:base.w,height:base.h,channels:4}}).extract(box).resize(TW,TH).png().toBuffer();
      const r=row+(k==='after'&&both?1:0);
      comps.push({input:img,left:ci*TW,top:r*(TH+LH)+LH}); comps.push({input:label(`${animal}-${c} ${k}`,TW,LH),left:ci*TW,top:r*(TH+LH)});
    }
  }
  row+=both?2:1;
}
await sharp({create:{width:8*TW,height:row*(TH+LH),channels:3,background:'#fbfdf3'}}).composite(comps).jpeg({quality:86}).toFile(out);
