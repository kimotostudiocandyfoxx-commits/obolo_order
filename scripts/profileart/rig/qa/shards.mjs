process.env.NO_MAIN='1'; const { loadModel } = await import('./cpurender.mjs'); import { regionLabels } from '../mesh.mjs';
const an=process.argv[2]??'rabbit'; const M=await loadModel(an,'build'); const P=M.m.position,I=M.m.index; const labs=await regionLabels(an,M.m.uv);
let n=0; const out=[]; for(let t=0;t<I.length/3;t++){ if(M.grp[t]!==0) continue; const v=[I[t*3],I[t*3+1],I[t*3+2]]; const c=[0,1,2].map(k=>(P[v[0]*3+k]+P[v[1]*3+k]+P[v[2]*3+k])/3); if(Math.abs(c[0]-M.fit.x0)<0.16||c[1]>0.7||c[1]<0.3) continue; out.push([c.map(x=>x.toFixed(3)).join(','), v.map(i=>labs[i]).join('')]); }
console.log(out.length); console.log(out.slice(0,40).map(x=>x.join(' ')).join('\n'));
