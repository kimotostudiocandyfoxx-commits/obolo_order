// rest-pose parity of the sleeve mesh cut: CPU render (cut vs NOCUT) in 5 views, pixels that differ by > 12 / 255 in any channel (should be ~0): node qa/cutparity.mjs [animals]
process.env.NO_MAIN = '1'; const { loadModel, skinPose, raster } = await import('./cpurender.mjs');
const an = (process.argv[2] ?? 'dog,cat,rabbit,wolf,deer,hamster,koala,fox').split(','); let worst = 0; const TH = +(process.env.TH ?? 12);
for (const a of an) { process.env.NOCUT = '1'; const A = await loadModel(a, 'build'); delete process.env.NOCUT; const B = await loadModel(a, 'build'); let diff = 0;
  for (const v of ['front', 'q34', 'side', 'back', 'q34b']) { const ra = raster(A, skinPose(A, {}).pos, v, 390, 844, 1), rb = raster(B, skinPose(B, {}).pos, v, 390, 844, 1); for (let i = 0; i < ra.buf.length; i += 3) if (Math.abs(ra.buf[i] - rb.buf[i]) > TH || Math.abs(ra.buf[i + 1] - rb.buf[i + 1]) > TH || Math.abs(ra.buf[i + 2] - rb.buf[i + 2]) > TH) diff++; }
  console.log(a.padEnd(8), 'differing px (5 views):', diff, ' tris', A.m.index.length / 3, '->', B.m.index.length / 3, ' verts', A.m.position.length / 3, '->', B.m.position.length / 3); worst = Math.max(worst, diff); }
console.log('worst', worst);
