// per-triangle STRETCH of a posed model vs its bind pose (T / A body sleeve check): worst edge length ratio per triangle (> 1 stretched, < 1 squashed), worst list with location, heat-map stills.
//   node qa/stretch.mjs <outdir> [animal=wolfA]      env: RIG_SRC RIG_MASKS M3D_TOOLS FIT_OVR (as cpurender);  poses: salute 1.4 / 1.9 / 2.3 (stagesweep maths) at the iPhone 390x844 dsf 3
process.env.NO_MAIN = '1';
const { loadModel, skinPose, raster } = await import('./cpurender.mjs'); const { sharp: gs, weld } = await import('../mesh.mjs'); const sharp = gs(); const { mkdirSync } = await import('node:fs');
const [out, an = 'wolfA'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const M = await loadModel(an, 'build'); const P = M.m.position, I = M.m.index, n = P.length / 3; const { onPoly } = await import('../weights.mjs'); const { jointsOf } = await import('../skeleton.mjs');
const { J, tips } = jointsOf({ ...M.fit, arm: M.fit.bind?.arm ?? M.fit.arm }); const poly = [J.upperArmL, J.foreArmL, J.handL, tips.handL];
const sal = (a) => ({ upperArmL: [-a, 0, 0.2], foreArmL: [-Math.min(1.2, a * 0.5), 0, 0], upperArmR: [-a * 0.5, 0, -0.1] });
const { pos: rest } = skinPose(M, {}); // the identity pose = the standing layout of a bind body; the bind positions are the mesh positions P. Stretch is measured POSED vs STANDING (rest), i.e. what the clip adds on top of the standing look
const e = (A, a, b) => Math.hypot(A[a * 3] - A[b * 3], A[a * 3 + 1] - A[b * 3 + 1], A[a * 3 + 2] - A[b * 3 + 2]);
let summary = '';
// standing pose vs the BIND (source) mesh: what lowering the arm from the A / T source costs (stretch > 1.5x / squash < 0.6x of the edges)
{ let st = 0, sq = 0, worst = 1, low = 1; for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const u = I[t + k], v = I[t + (k + 1) % 3]; const l0 = e(P, u, v); if (l0 < 1e-4) continue; const r = e(rest, u, v) / l0; if (r > 1.5) st++; if (r < 0.6) sq++; worst = Math.max(worst, r); low = Math.min(low, r); } summary += `standing vs bind: edges stretched > 1.5x: ${st}, squashed < 0.6x: ${sq} (of ${I.length}); worst ${worst.toFixed(2)}x, most squashed ${low.toFixed(2)}x\n`; }
const W = 390 * 3, H = 844 * 3; const tiles = [];
for (const a of [1.4, 1.9, 2.3]) {
  const { pos } = skinPose(M, sal(a)); const vs = new Float32Array(n); const tri = [];
  for (let t = 0; t < I.length; t += 3) { let worst = 1; for (let k = 0; k < 3; k++) { const u = I[t + k], v = I[t + (k + 1) % 3]; const l0 = e(rest, u, v); if (l0 < 1e-4) continue; const r = e(pos, u, v) / l0; if (r > worst) worst = r; } for (let k = 0; k < 3; k++) vs[I[t + k]] = Math.max(vs[I[t + k]], worst); tri.push([worst, t]); }
  tri.sort((x, y) => y[0] - x[0]); const cnt = (th) => tri.filter((x) => x[0] > th).length; summary += `salute ${a}: triangles stretched > 2x: ${cnt(2)}, > 3x: ${cnt(3)}, > 5x: ${cnt(5)} (of ${tri.length})\n`;
  const loc = (t) => { const c = [0, 1, 2].map((q) => (P[I[t] * 3 + q] + P[I[t + 1] * 3 + q] + P[I[t + 2] * 3 + q]) / 3); const r = onPoly(poly, c); const side = c[0] > 0 ? 'L' : 'R'; const zone = r.s > 0.235 ? 'cuff/paw' : r.s < 0.06 ? 'shoulder root' : c[1] < r.q[1] - 0.02 ? 'sleeve underside / armpit strip' : 'sleeve top'; return `${side} y${c[1].toFixed(2)} x${c[0].toFixed(2)} d_axis ${r.d.toFixed(3)} s ${r.s.toFixed(2)} ${zone}`; };
  summary += tri.slice(0, 8).map((x) => `   ${x[0].toFixed(1)}x  ${loc(x[1])}`).join('\n') + '\n';
  M.vcol = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const s = Math.min(1, Math.max(0, (vs[i] - 1) / 2)); M.vcol[i * 3] = 235 - 0 * s; M.vcol[i * 3 + 1] = 235 * (1 - s); M.vcol[i * 3 + 2] = 235 * (1 - s); }
  const { buf, w, h } = raster(M, pos, 'v:20/6/3.1/0.55', W, H, 1); tiles.push(await sharp(Buffer.from(buf), { raw: { width: w, height: h, channels: 3 } }).extract({ left: 0, top: Math.round(H * 0.1), width: W, height: Math.round(H * 0.62) }).resize(390).png().toBuffer()); M.vcol = null;
}
const th = (await sharp(tiles[0]).metadata()).height; await sharp({ create: { width: 390 * 3, height: th, channels: 3, background: '#fff' } }).composite(tiles.map((b, i) => ({ input: b, left: i * 390, top: 0 }))).jpeg({ quality: 88 }).toFile(`${out}/stretch-${an}.jpg`);
import('node:fs').then((f) => f.writeFileSync(`${out}/stretch-${an}.txt`, summary)); console.log(summary);
