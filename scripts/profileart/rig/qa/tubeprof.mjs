process.env.NO_MAIN='1'; const { loadModel } = await import('./cpurender.mjs'); import { polyFrame } from '../armhole.mjs'; import { jointsOf } from '../skeleton.mjs';
const [an='rabbit']=process.argv.slice(2); process.env.NOCUT=''; process.env.FIT_OVR='{"tube":false}'; const M=await loadModel(an,'build'); // grp of cut model... use grp==1 tris from cut mesh
const {J,tips}=jointsOf(M.fit); const poly=['upperArmL','foreArmL','handL'].map(k=>J[k]).concat([tips.handL]); const pf=polyFrame(poly);
const P=M.m.position,I=M.m.index; const bins={}; for(let t=0;t<I.length/3;t++){ if(M.grp[t]!==1) continue; for(let k=0;k<3;k++){const i=I[t*3+k]; const r=pf.proj([P[i*3],P[i*3+1],P[i*3+2]]); const b=Math.round(r.s/0.04); (bins[b]??=[]).push(r.d);} }
for(const b of Object.keys(bins).sort((a,b)=>a-b)){const a=bins[b].sort((x,y)=>x-y); console.log((b*0.04).toFixed(2), 'n',a.length,'med',a[a.length>>1].toFixed(3),'p90',a[Math.floor(a.length*0.9)].toFixed(3),'max',a[a.length-1].toFixed(3));}
console.log(JSON.stringify(M.fit.arm), M.fit.x0);
