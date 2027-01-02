// ring.mjs <art.jpg> <render.png> <measure.json> : circle-fit the gold rim of each lens in both images, print centre / radius differences (px and % of head width)
import {createRequire} from 'module'; const sharp=createRequire('/tmp/claude-0/m3d-tools/')('sharp'); import fs from 'fs';
const [a,b,mj]=process.argv.slice(2); const M=JSON.parse(fs.readFileSync(mj)); const {lens,HW}=M.px;
const load=async p=>{const {data,info}=await sharp(p).removeAlpha().raw().toBuffer({resolveWithObject:true});return {d:data,W:info.width}};
const gold=(r,g,bb)=>r>150&&g>95&&g<215&&bb<175&&r-bb>55&&r>g+8;
function fit(im,l){const pts=[];const R=l.r;for(let y=Math.floor(l.cy-R*1.5);y<l.cy+R*1.5;y++)for(let x=Math.floor(l.cx-R*1.5);x<l.cx+R*1.5;x++){const d=Math.hypot(x-l.cx,y-l.cy);if(d<R*0.92||d>R*1.3)continue;const i=(y*im.W+x)*3;if(gold(im.d[i],im.d[i+1],im.d[i+2]))pts.push([x,y])}
 // algebraic circle fit
 let n=pts.length;if(n<50)return null;let sx=0,sy=0;for(const p of pts){sx+=p[0];sy+=p[1]}sx/=n;sy/=n;let suu=0,svv=0,suv=0,suuu=0,svvv=0,suvv=0,svuu=0;for(const p of pts){const u=p[0]-sx,v=p[1]-sy;suu+=u*u;svv+=v*v;suv+=u*v;suuu+=u*u*u;svvv+=v*v*v;suvv+=u*v*v;svuu+=v*u*u}
 const det=suu*svv-suv*suv;const uc=(0.5*(suuu+suvv)*svv-0.5*(svvv+svuu)*suv)/det,vc=(0.5*(svvv+svuu)*suu-0.5*(suuu+suvv)*suv)/det;const r=Math.sqrt(uc*uc+vc*vc+(suu+svv)/n);return {cx:sx+uc,cy:sy+vc,r,n}}
const A=await load(a),B=await load(b);const out=[];for(const l of lens){const fa=fit(A,l),fb=fit(B,l);if(!fa||!fb){out.push('nofit');continue}out.push({dx:+(fb.cx-fa.cx).toFixed(1),dy:+(fb.cy-fa.cy).toFixed(1),dr:+(fb.r-fa.r).toFixed(1),pct_hw:+(Math.hypot(fb.cx-fa.cx,fb.cy-fa.cy)/HW*100).toFixed(2),artR:+fa.r.toFixed(1),artC:[+fa.cx.toFixed(1),+fa.cy.toFixed(1)]})}console.log(JSON.stringify(out));
