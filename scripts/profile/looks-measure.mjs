// Measure per-animal anchors for the looks overlay: the two sunglasses lenses (centre, radius) from the base art, blush centroids from the region map.
//   M3D_TOOLS=<dir with sharp> node scripts/profile/looks-measure.mjs   -> prints JSON (apps/web/lib/profile/looksAnchors.json is this output + hand-tuned accent fields kept in looks-anchor-tune.json)
import { ANIMALS, loadAnimal } from './io.mjs';
import { rgbToOklab } from './recolour-core.mjs';

export async function measure(animal) {
  const a = await loadAnimal(animal);
  for (const th of [0.27, 0.32, 0.37, 0.22]) { try { return await measureAt(animal, a, th); } catch (e) { if (th === 0.22) throw e; } }
}
async function measureAt(animal, a, th) {
  const { w, h, rgba, labels } = a;
  const dark = new Uint8Array(w * h);
  for (let y = 150; y < 620; y++) for (let x = 100; x < 940; x++) { const p = y * w + x; const L = rgbToOklab(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2])[0]; if (L < th) dark[p] = 1; }
  const seen = new Uint8Array(w * h); const comps = [];
  for (let p = 0; p < w * h; p++) {
    if (!dark[p] || seen[p]) continue; const st = [p]; seen[p] = 1; let n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, sx = 0, sy = 0;
    while (st.length) { const q = st.pop(); const x = q % w, y = (q / w) | 0; n++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const d of [1, -1, w, -w]) { const r = q + d; if (r >= 0 && r < w * h && dark[r] && !seen[r]) { seen[r] = 1; st.push(r); } } }
    if (n > 1500) comps.push({ n, x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, r: ((x1 - x0) + (y1 - y0)) / 4, fill: n / (Math.PI * ((x1 - x0) / 2) * ((y1 - y0) / 2)) });
  }
  const lens = comps.filter((c) => c.fill > 0.5 && Math.abs(c.x1 - c.x0 - (c.y1 - c.y0)) < 0.25 * (c.x1 - c.x0)).sort((p, q) => q.n - p.n).slice(0, 2).sort((p, q) => p.cx - q.cx);
  if (lens.length !== 2) throw new Error(`${animal}: found ${lens.length} lenses (${comps.map((c) => `${c.n}@${c.cx | 0},${c.cy | 0}`)})`);
  const blush = [0, 1].map((side) => { let n = 0, sx = 0, sy = 0; const mid = (lens[0].cx + lens[1].cx) / 2;
    for (let y = 300; y < 700; y++) for (let x = 100; x < 940; x++) { const p = y * w + x; if (labels[p] !== 7) continue; if ((x < mid ? 0 : 1) !== side) continue; n++; sx += x; sy += y; }
    return n > 200 ? { cx: sx / n, cy: sy / n, r: Math.sqrt(n / Math.PI) } : null; });
  const r = (lens[0].r + lens[1].r) / 2;
  return { animal, w, h, lensL: { cx: +lens[0].cx.toFixed(1), cy: +lens[0].cy.toFixed(1) }, lensR: { cx: +lens[1].cx.toFixed(1), cy: +lens[1].cy.toFixed(1) }, r: +r.toFixed(1), blush };
}
if (import.meta.url === `file://${process.argv[1]}`) { const out = []; for (const an of ANIMALS) out.push(await measure(an)); console.log(JSON.stringify(out, null, 1)); }
