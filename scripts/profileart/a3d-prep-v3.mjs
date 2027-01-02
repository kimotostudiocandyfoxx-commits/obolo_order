// prepv3.mjs <in.webp|jpg> <view front|side|back> <out.jpg>  -> aligned (ear tip row 77, boot bottom row 1471, 1024x1536), nose removed (side), silhouette outline softened
import {createRequire} from 'module'; const sharp=createRequire(process.env.SHARP_FROM ?? '/tmp/claude-0/m3d-tools/')('sharp'); import fs from 'fs';
const [inp,view,outp]=process.argv.slice(2); const SOFT=+(process.env.SOFT??0.65);
const {data,info}=await sharp(inp).removeAlpha().raw().toBuffer({resolveWithObject:true}); const W=info.width,H=info.height; const d=Float32Array.from(data);
const lum=i=>0.3*d[i*3]+0.59*d[i*3+1]+0.11*d[i*3+2]; const N=W*H;
// background = near-white connected to the border
const bg=new Uint8Array(N); const st=[]; for(let x=0;x<W;x++){st.push(x,(H-1)*W+x);} for(let y=0;y<H;y++){st.push(y*W,y*W+W-1);} 
while(st.length){const i=st.pop(); if(bg[i]||Math.min(d[i*3],d[i*3+1],d[i*3+2])<236)continue; bg[i]=1; const x=i%W,y=(i/W)|0; if(x>0)st.push(i-1); if(x<W-1)st.push(i+1); if(y>0)st.push(i-W); if(y<H-1)st.push(i+W);}
// distance from background (BFS, 4-neigh, cap 12)
const D=new Int16Array(N).fill(99); let q=[]; for(let i=0;i<N;i++) if(bg[i]){D[i]=0;q.push(i);} for(let k=0;k<12;k++){const nq=[];for(const i of q){const x=i%W,y=(i/W)|0;for(const j of [x>0?i-1:-1,x<W-1?i+1:-1,y>0?i-W:-1,y<H-1?i+W:-1]){if(j>=0&&D[j]===99){D[j]=k+1;nq.push(j)}}}q=nq;}
let nose=0;
if(view==='side'&&process.env.NOSE==='1'){ // the small black nose at the muzzle tip: dark blob (near-black, not brown outline) in the muzzle window -> local cream
  const test=i=>{const r=d[i*3],g=d[i*3+1],b=d[i*3+2];return r+g+b<420&&Math.abs(r-b)<30};
  const seen=new Uint8Array(N); let best=null; for(let y=385;y<430;y++)for(let x=232;x<285;x++){const i=y*W+x; if(seen[i]||!test(i))continue; const s=[i];seen[i]=1;const pts=[];while(s.length){const p=s.pop();pts.push(p);const px=p%W,py=(p/W)|0;for(const j of [px>0?p-1:-1,px<W-1?p+1:-1,py>0?p-W:-1,py<H-1?p+W:-1])if(j>=0&&!seen[j]&&test(j)){seen[j]=1;s.push(j)}} if(!best||pts.length>best.length)best=pts;}
  if(best&&best.length>40){ // grow by 3 px, fill with the cream sampled a little inside
    const m=new Uint8Array(N); for(const p of best)m[p]=1; for(let k=0;k<3;k++){const add=[];for(let i=0;i<N;i++){if(m[i])continue;const x=i%W,y=(i/W)|0; if((x>0&&m[i-1])||(x<W-1&&m[i+1])||(y>0&&m[i-W])||(y<H-1&&m[i+W]))add.push(i)} for(const i of add)if(lum(i)<215)m[i]=1;}
    let cx=0,cy=0;for(const p of best){cx+=p%W;cy+=(p/W)|0}cx=Math.round(cx/best.length);cy=Math.round(cy/best.length); const cream=[0,0,0];let cn=0; for(let y=cy-30;y<cy+30;y++)for(let x=cx+14;x<cx+60;x++){const i=y*W+x; if(!bg[i]&&d[i*3]>225&&d[i*3+2]>190){for(let c=0;c<3;c++)cream[c]+=d[i*3+c];cn++}} for(let c=0;c<3;c++)cream[c]/=cn||1;
    for(let i=0;i<N;i++)if(m[i]){for(let c=0;c<3;c++)d[i*3+c]=cream[c];nose++;} console.error('nose px',nose,'at',cx.toFixed(0),cy.toFixed(0),'cream',cream.map(Math.round).join(','));
  } else console.error('nose NOT found'); }
// interior colour: box average (r=10) over pixels with D>=6
const R=10; const S=new Float64Array((W+1)*(H+1)*4); const ix=(x,y)=>((y*(W+1))+x)*4;
for(let y=0;y<H;y++){let r0=0,r1=0,r2=0,r3=0;for(let x=0;x<W;x++){const i=y*W+x;if(D[i]>=6&&D[i]!==99||D[i]===99&&!bg[i]){r0+=d[i*3];r1+=d[i*3+1];r2+=d[i*3+2];r3+=1}const a=ix(x+1,y+1),b=ix(x+1,y);S[a]=S[b]+r0;S[a+1]=S[b+1]+r1;S[a+2]=S[b+2]+r2;S[a+3]=S[b+3]+r3}}
const box=(x,y)=>{const x0=Math.max(0,x-R),x1=Math.min(W,x+R+1),y0=Math.max(0,y-R),y1=Math.min(H,y+R+1);const o=[0,0,0,0];for(let k=0;k<4;k++)o[k]=S[ix(x1,y1)+k]-S[ix(x0,y1)+k]-S[ix(x1,y0)+k]+S[ix(x0,y0)+k];return o};
const out=Float32Array.from(d); let soft=0;
for(let i=0;i<N;i++){const Di=D[i]; if(Di<1||Di>5)continue; const x=i%W,y=(i/W)|0; const b=box(x,y); if(b[3]<40)continue; const I=[b[0]/b[3],b[1]/b[3],b[2]/b[3]]; const Li=0.3*I[0]+0.59*I[1]+0.11*I[2]; const L=lum(i); if(L>Li-18)continue; const w=SOFT*(Di<=3?1:(5-Di)/2)*Math.min(1,(Li-L-18)/40+0.3); for(let c=0;c<3;c++)out[i*3+c]=d[i*3+c]*(1-w)+I[c]*w; soft++;}
console.error('softened px',soft);
// bbox -> scale to rows 77..1471, centre
let t=H,bt=-1,l=W,r=-1; for(let i=0;i<N;i++){if(bg[i])continue; const x=i%W,y=(i/W)|0; if(Math.min(d[i*3],d[i*3+1],d[i*3+2])>=236)continue; t=Math.min(t,y);bt=Math.max(bt,y);l=Math.min(l,x);r=Math.max(r,x)}
const s=1394/(bt-t); const rowMid=t+0.3*(bt-t); // head / torso centre row for horizontal centring
let cxs; if(view==='side'){let a=W,b=0;for(let y=Math.round(t+0.42*(bt-t));y<t+0.72*(bt-t);y++)for(let x=0;x<W;x++){if(!bg[y*W+x]&&Math.min(d[(y*W+x)*3],d[(y*W+x)*3+1],d[(y*W+x)*3+2])<236){a=Math.min(a,x);b=Math.max(b,x);}} cxs=(a+b)/2;} else {const y=Math.round(t+0.245*(bt-t));let a=W,b=0;for(let x=0;x<W;x++)if(!bg[y*W+x]&&Math.min(d[(y*W+x)*3],d[(y*W+x)*3+1],d[(y*W+x)*3+2])<236){a=Math.min(a,x);b=Math.max(b,x)} cxs=(a+b)/2}
console.error(view,'bbox',t,bt,l,r,'scale',s.toFixed(4),'centre x',cxs.toFixed(1)); void rowMid;
const buf=Buffer.alloc(N*3); for(let i=0;i<N*3;i++)buf[i]=Math.max(0,Math.min(255,Math.round(out[i])));
const sw=Math.round(W*s),sh=Math.round(H*s); const res=await sharp(buf,{raw:{width:W,height:H,channels:3}}).resize(sw,sh,{kernel:'lanczos3'}).png().toBuffer();
const left=Math.round(512-cxs*s), top=Math.round(77-t*s);
const big=await sharp({create:{width:2600,height:2800,channels:3,background:'#fff'}}).composite([{input:res,left:left+800,top:top+600}]).png().toBuffer();
await sharp(big).extract({left:800,top:600,width:1024,height:1536}).jpeg({quality:95}).toFile(outp);
