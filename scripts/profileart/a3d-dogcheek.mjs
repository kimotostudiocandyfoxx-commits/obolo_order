// Dog cheek clean-up (owner: a white mark on the dog's cheek, PROFILE-3D.md section 7i): in the "normal" and "bold" looks the cheek fur patch (a3d-looks.mjs "fixes") is a flat, much too white blob with a hard edge,
// a grey-blue smear and ragged remains of the 2D swirl, sitting on a cream-to-orange cheek. The patch pixels (everything of the overlay that is not the pink swirl sprite) are re-painted with the smooth colour of the albedo
// around the patch (gaussian-weighted mean of the nearby fur-coloured texels that are outside the patch) and the patch alpha is feathered; the pink swirl sprite, the bold swirl layer (B) and everything else are untouched.
// Second part (all looks, the soft look shows it): the albedo of the blush region has small cream flecks (white scratches) in the pink; texels inside the blush mask (+ 4 texels) that are far less pink than the pink around them (r - g < 24 where the pooled neighbours have r - g >= 32) get the pooled colour. The albedo of <dir>/dog.glb is re-encoded (JPEG q94) in place with gltf-transform (skin and extras are kept).
//   node scripts/profileart/a3d-dogcheek.mjs <dir with dog.glb + dog.maskC.png + dog.look-*.A.png> [--dry]     (deterministic, idempotent: a second run changes nothing visible)
import { createRequire } from 'node:module'; import { readGlb } from './rig/glb.mjs';
const sharp = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('sharp'); const D = process.argv[2]; const N = 1024;
const A = await sharp(readGlb(`${D}/dog.glb`).image).removeAlpha().raw().toBuffer();
for (const look of process.argv.includes('--albedo-only') ? [] : ['normal', 'bold']) {
  const f = `${D}/dog.look-${look}.A.png`; const raw = await sharp(f).removeAlpha().raw().toBuffer(); const col = (i, c) => raw[i * 3 + c], al = new Float32Array(N * N); for (let i = 0; i < N * N; i++) al[i] = raw[(N * N + i) * 3] / 255;
  const sprite = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) if (al[i] > 0.12) { const r = col(i, 0), g = col(i, 1), b = col(i, 2); if (r > 190 && r - g > 14 && b > g + 4) sprite[i] = 1; }
  const spr2 = new Uint8Array(sprite); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; if (sprite[i - 1] || sprite[i + 1] || sprite[i - N] || sprite[i + N]) spr2[i] = 1; }
  const P = new Uint8Array(N * N); let nP = 0; for (let i = 0; i < N * N; i++) if (al[i] > 0.02 && !spr2[i]) { P[i] = 1; nP++; }
  // "known" fur texels: outside the patch / sprite, skin / fur coloured (not the green source robe, not dark), in the window of the patch
  const known = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) if (!P[i] && !spr2[i] && al[i] < 0.02) { const r = A[i * 3], g = A[i * 3 + 1], b = A[i * 3 + 2]; if (r - g >= 14 && r - b > 25 && r > 150) known[i] = 1; }
  const Q = new Uint8Array(P); for (let it = 0; it < 3; it++) { const q2 = new Uint8Array(Q); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; if (!spr2[i] && (Q[i - 1] || Q[i + 1] || Q[i - N] || Q[i + N])) q2[i] = 1; } Q.set(q2); }
  const R = 14, S = 6; const noFill = new Uint8Array(N * N); const newCol = new Float32Array(N * N * 3); let done = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; if (!Q[i]) continue; let w = 0, a0 = 0, a1 = 0, a2 = 0; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const j = yy * N + xx; if (!known[j]) continue; const ww = Math.exp(-(dx * dx + dy * dy) / (2 * S * S)); w += ww; a0 += ww * A[j * 3]; a1 += ww * A[j * 3 + 1]; a2 += ww * A[j * 3 + 2]; }
    if (w < 1e-3) { newCol[i * 3] = A[i * 3]; newCol[i * 3 + 1] = A[i * 3 + 1]; newCol[i * 3 + 2] = A[i * 3 + 2]; noFill[i] = 1; continue; } newCol[i * 3] = a0 / w; newCol[i * 3 + 1] = a1 / w; newCol[i * 3 + 2] = a2 / w; done++; }
  // feathered alpha of the patch (box blur radius 2 on the patch alpha, sprite texels keep their alpha)
  const na = new Float32Array(al); for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++) { const i = y * N + x; if (spr2[i]) continue; let s = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = i + dy * N + dx; s += spr2[j] ? 0 : al[j]; } na[i] = Math.min(1, (s / 25) * 1.6); }
  const out = Buffer.from(raw); for (let i = 0; i < N * N; i++) { if (spr2[i]) continue; if (Q[i]) for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(newCol[i * 3 + c]); const g = noFill[i] ? 0 : Math.round(na[i] * 255); out[(N * N + i) * 3] = out[(N * N + i) * 3 + 1] = out[(N * N + i) * 3 + 2] = g; }
  console.log('dog', look, 'patch texels', nP, 're-painted', done, 'sprite texels', spr2.reduce((a, b) => a + b, 0));
  if (!process.argv.includes('--dry')) await sharp(out, { raw: { width: N, height: 2 * N, channels: 3 } }).png({ compressionLevel: 9 }).toFile(f + '.tmp.png').then(async () => { const { renameSync } = await import('node:fs'); renameSync(f + '.tmp.png', f); });
}
// ---- part 2: blush flecks in the albedo
{
  const mc = await sharp(`${D}/dog.maskC.png`).removeAlpha().resize(N, N, { kernel: 'nearest' }).raw().toBuffer(); const core = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) if (mc[i * 3] > 128) core[i] = 1;
  const zone = new Uint8Array(core); for (let it = 0; it < 4; it++) { const z2 = new Uint8Array(zone); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; if (zone[i - 1] || zone[i + 1] || zone[i - N] || zone[i + N]) z2[i] = 1; } zone.set(z2); }
  const out = Buffer.from(A); let nf = 0; const R = 7;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; if (!zone[i]) continue; if (A[i * 3] - A[i * 3 + 1] >= 24) continue; let w = 0, c0 = 0, c1 = 0, c2 = 0, tot = 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const j = yy * N + xx; tot++; if (A[j * 3] - A[j * 3 + 1] >= 32 && A[j * 3] - A[j * 3 + 2] > 40) { const ww = Math.exp(-(dx * dx + dy * dy) / 40); w += ww; c0 += ww * A[j * 3]; c1 += ww * A[j * 3 + 1]; c2 += ww * A[j * 3 + 2]; } }
    if (w < 0.25 * tot * 0.2) continue; out[i * 3] = c0 / w; out[i * 3 + 1] = c1 / w; out[i * 3 + 2] = c2 / w; nf++; }
  console.log('dog blush flecks repainted', nf, 'texels');
  if (!process.argv.includes('--dry') && nf) {
    const jpg = await sharp(out, { raw: { width: N, height: N, channels: 3 } }).jpeg({ quality: 94, progressive: true }).toBuffer();
    const { NodeIO } = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('@gltf-transform/core'); const { ALL_EXTENSIONS } = createRequire(`${process.env.M3D_TOOLS || '/tmp/claude-0/m3d-tools'}/`)('@gltf-transform/extensions');
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(`${D}/dog.glb`); doc.getRoot().listMaterials()[0].getBaseColorTexture().setImage(new Uint8Array(jpg)).setMimeType('image/jpeg'); await io.write(`${D}/dog.glb`, doc);
  }
}
