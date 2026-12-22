// Validate a GLB as a Moon plaza placeable item (design/spec/moon-core/PLACEMENT.md, "Validation rules"): reports triangles, bytes, textures, bounding box and PASS / FAIL against the rules.
// Used for the operators' generated catalog now and for user uploads later (the server runs the same checks). No dependencies: a small GLB reader.
//   node scripts/moonassets/validate-item.mjs model.glb [--unit 1] [--builtin] [--json]
//   --unit   how many glTF units are one avatar height (default 1: the model is authored at the plaza's scale)
//   --builtin  the 1500-triangle limit of the procedural placeholders instead of the 3000 of generated items
// Exit code 0 = pass, 1 = fail, 2 = unreadable. Pure helpers are exported (apps/web/lib/moon3d/validateItem.test.ts tests them and checks LIMITS against lib/moon3d/itemPlacement.ts).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** the same numbers as ITEM_LIMITS in apps/web/lib/moon3d/itemPlacement.ts (a test keeps them equal) */
export const LIMITS = {
  maxTris: 3000, builtinMaxTris: 1500,
  maxBytes: 200 * 1024,
  maxTexture: 512, maxTextures: 1,
  maxHeight: 2.0, minHeight: 0.15, maxFootprintR: 0.5,
  maxMeshes: 1, maxMaterials: 1,
};
/** extensions a plain item may use; everything else (draco, meshopt, quantization, lights, emissive strength, ...) is refused: the upload pipeline wants plain, self-contained data */
const ALLOWED_EXT = new Set(['KHR_materials_unlit', 'KHR_texture_transform']);

const COMP = { 5120: [1, Int8Array], 5121: [1, Uint8Array], 5122: [2, Int16Array], 5123: [2, Uint16Array], 5125: [4, Uint32Array], 5126: [4, Float32Array] };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

/** split a GLB into its JSON and (optional) BIN chunk; throws a readable Error when it is not a GLB 2.0 */
export function parseGlb(buf) {
  if (!(buf instanceof Uint8Array)) throw new Error('not a buffer');
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB (bad magic)');
  if (dv.getUint32(4, true) !== 2) throw new Error('not glTF 2.0');
  const total = dv.getUint32(8, true);
  if (total > buf.byteLength) throw new Error('truncated GLB');
  let off = 12, json = null, bin = null;
  while (off + 8 <= total) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true), start = off + 8;
    if (start + len > total) throw new Error('bad chunk length');
    if (type === 0x4e4f534a && json === null) json = JSON.parse(new TextDecoder().decode(buf.subarray(start, start + len)));
    else if (type === 0x004e4942 && bin === null) bin = buf.subarray(start, start + len);
    off = start + ((len + 3) & ~3);
  }
  if (!json) throw new Error('no JSON chunk');
  return { json, bin };
}

/** the pixel size of an embedded PNG / JPEG / WebP, or null when it cannot be read */
export function imageSize(b) {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) { const dv = new DataView(b.buffer, b.byteOffset, b.byteLength); return { w: dv.getUint32(16), h: dv.getUint32(20), type: 'png' }; }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      const len = (b[i + 2] << 8) | b[i + 3];
      if ((m >= 0xc0 && m <= 0xcf) && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: (b[i + 7] << 8) | b[i + 8], h: (b[i + 5] << 8) | b[i + 6], type: 'jpeg' };
      i += 2 + len;
    }
    return null;
  }
  if (b.length > 30 && String.fromCharCode(...b.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...b.subarray(8, 12)) === 'WEBP') {
    const k = String.fromCharCode(...b.subarray(12, 16));
    if (k === 'VP8X') return { w: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), h: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)), type: 'webp' };
    if (k === 'VP8 ') return { w: (b[26] | (b[27] << 8)) & 0x3fff, h: (b[28] | (b[29] << 8)) & 0x3fff, type: 'webp' };
    if (k === 'VP8L') { const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1, type: 'webp' }; }
  }
  return null;
}

const mulM = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const nodeMatrix = (n) => {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
};
const apply = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];

/** read what the rules need from a parsed GLB: triangles (counting every use of a mesh in the scene), bounds (world, glTF units), meshes, materials, textures, extensions, ... */
export function analyze(glb, fileBytes) {
  const { json: j, bin } = glb;
  const A = j.accessors ?? [], V = j.bufferViews ?? [], issues = [];
  const out = { bytes: fileBytes, tris: 0, meshes: (j.meshes ?? []).length, materials: (j.materials ?? []).length, textures: [], externalUris: 0, skins: (j.skins ?? []).length, animations: (j.animations ?? []).length, nonTriangle: 0, extensionsRequired: j.extensionsRequired ?? [], extensionsUsed: j.extensionsUsed ?? [], emissive: false, cameras: (j.cameras ?? []).length, bbox: null, issues };
  for (const b of j.buffers ?? []) if (b.uri && !String(b.uri).startsWith('data:')) out.externalUris++;
  for (const m of j.materials ?? []) if ((m.emissiveFactor && m.emissiveFactor.some((v) => v > 0)) || m.emissiveTexture) out.emissive = true;
  // images
  (j.images ?? []).forEach((im, i) => {
    let data = null;
    if (im.uri) { if (String(im.uri).startsWith('data:')) { const c = String(im.uri).indexOf(','); data = Uint8Array.from(Buffer.from(String(im.uri).slice(c + 1), 'base64')); } else { out.externalUris++; out.textures.push({ index: i, external: true, w: 0, h: 0, bytes: 0 }); return; } }
    else if (im.bufferView != null && bin) { const v = V[im.bufferView]; data = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); }
    const sz = data ? imageSize(data) : null;
    out.textures.push({ index: i, external: false, w: sz?.w ?? 0, h: sz?.h ?? 0, type: sz?.type ?? null, bytes: data?.length ?? 0 });
  });
  // the scene graph: bounds of every mesh use, triangle count of every mesh use
  const nodes = j.nodes ?? [];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const meshTris = (mesh) => {
    let t = 0;
    for (const p of mesh.primitives ?? []) {
      const mode = p.mode ?? 4;
      if (mode !== 4) { out.nonTriangle++; continue; }
      const pos = A[p.attributes?.POSITION];
      const n = p.indices != null ? A[p.indices]?.count : pos?.count;
      if (n == null || n % 3) issues.push('a primitive has no usable index / position count');
      t += Math.floor((n ?? 0) / 3);
    }
    return t;
  };
  const visit = (ni, parent, depth) => {
    if (depth > 64) { issues.push('node tree too deep'); return; }
    const n = nodes[ni];
    if (!n) { issues.push(`bad node ${ni}`); return; }
    const m = mulM(parent, nodeMatrix(n));
    if (n.mesh != null && j.meshes?.[n.mesh]) {
      const mesh = j.meshes[n.mesh];
      out.tris += meshTris(mesh);
      for (const p of mesh.primitives ?? []) {
        const a = A[p.attributes?.POSITION];
        if (!a?.min || !a?.max) { issues.push('POSITION accessor has no min / max'); continue; }
        for (const x of [a.min[0], a.max[0]]) for (const y of [a.min[1], a.max[1]]) for (const z of [a.min[2], a.max[2]]) { const q = apply(m, [x, y, z]); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } }
      }
    }
    for (const c of n.children ?? []) visit(c, m, depth + 1);
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const scene = j.scenes?.[j.scene ?? 0];
  for (const r of scene?.nodes ?? []) visit(r, I, 0);
  if (Number.isFinite(lo[0])) out.bbox = { min: lo, max: hi };
  return out;
}

/** judge an analysis against the limits; `unit` = glTF units per avatar height. Returns { pass, errors, warnings, report } */
export function judge(a, opt = {}) {
  const unit = opt.unit ?? 1, L = { ...LIMITS, ...(opt.limits ?? {}) };
  const maxTris = opt.builtin ? L.builtinMaxTris : L.maxTris;
  const errors = [], warnings = [...a.issues];
  const need = (ok, msg) => { if (!ok) errors.push(msg); };
  need(a.tris > 0, 'no triangles');
  need(a.tris <= maxTris, `${a.tris} triangles (max ${maxTris})`);
  need(a.bytes <= L.maxBytes, `${a.bytes} bytes (max ${L.maxBytes})`);
  need(a.externalUris === 0, 'external files (all data must be inside the GLB)');
  need(a.extensionsRequired.length === 0, `required extensions: ${a.extensionsRequired.join(', ')} (plain glTF only)`);
  const badExt = a.extensionsUsed.filter((e) => !ALLOWED_EXT.has(e));
  need(badExt.length === 0, `extensions not allowed: ${badExt.join(', ')}`);
  need(a.nonTriangle === 0, 'only triangle meshes (points / lines are not allowed)');
  need(a.meshes <= L.maxMeshes, `${a.meshes} meshes (max ${L.maxMeshes}: one mesh set = one draw)`);
  need(a.materials <= L.maxMaterials, `${a.materials} materials (max ${L.maxMaterials})`);
  need(a.textures.length <= L.maxTextures, `${a.textures.length} textures (max ${L.maxTextures})`);
  for (const t of a.textures) {
    if (t.external) continue;
    need(t.w > 0 && t.h > 0, `texture ${t.index}: cannot read its size (PNG, JPEG or WebP only)`);
    if (t.w > 0) {
      need(t.w <= L.maxTexture && t.h <= L.maxTexture, `texture ${t.index}: ${t.w}x${t.h} (max ${L.maxTexture})`);
      need(Number.isInteger(Math.log2(t.w)) && Number.isInteger(Math.log2(t.h)), `texture ${t.index}: ${t.w}x${t.h} is not a power of two`);
    }
  }
  need(a.skins === 0, 'skins / bones are not allowed (the idle motion is made by the plaza)');
  need(a.animations === 0, 'animations are not allowed (the idle motion is made by the plaza)');
  need(a.cameras === 0, 'cameras are not allowed');
  need(!a.emissive, 'emissive materials are not allowed (no glow in the plaza)');
  let dims = null;
  if (!a.bbox) errors.push('no readable geometry bounds');
  else {
    const { min, max } = a.bbox;
    const size = [0, 1, 2].map((k) => (max[k] - min[k]) / unit);
    const height = size[1], reach = Math.max(Math.abs(min[0]), Math.abs(max[0]), Math.abs(min[2]), Math.abs(max[2])) / unit;
    dims = { size, height, reach, minY: min[1] / unit };
    need(size.every(Number.isFinite), 'bounds are not finite');
    need(height >= L.minHeight, `${height.toFixed(2)} tall (min ${L.minHeight} avatar heights)`);
    need(height <= L.maxHeight, `${height.toFixed(2)} tall (max ${L.maxHeight} avatar heights)`);
    need(reach <= L.maxFootprintR + 0.35, `reaches ${reach.toFixed(2)} from its origin (max ${(L.maxFootprintR + 0.35).toFixed(2)}: the footprint ring is ${L.maxFootprintR})`);
    if (Math.abs(min[1] / unit) > 0.03) warnings.push(`its base is not on y = 0 (${(min[1] / unit).toFixed(2)}): the plaza stands the origin on the floor`);
    if (Math.hypot((min[0] + max[0]) / 2, (min[2] + max[2]) / 2) / unit > 0.15) warnings.push('it is not centred over its origin');
  }
  const tex = a.textures.filter((t) => !t.external && t.w > 0);
  const gpuBytes = tex.reduce((s, t) => s + (t.w * t.h * 4 * 4) / 3, 0);
  return { pass: errors.length === 0, errors, warnings, report: { tris: a.tris, bytes: a.bytes, meshes: a.meshes, materials: a.materials, textures: tex.map((t) => `${t.w}x${t.h}`), textureGpuBytes: Math.round(gpuBytes), bbox: a.bbox, dims, maxTris } };
}

export function validateGlbBytes(buf, opt = {}) {
  return judge(analyze(parseGlb(buf), buf.byteLength), opt);
}

export function formatReport(file, r) {
  const rep = r.report, f = (n) => n.toFixed(3);
  const lines = [`${file}`, `  triangles  ${rep.tris} / ${rep.maxTris}`, `  bytes      ${rep.bytes} / ${LIMITS.maxBytes}`, `  meshes     ${rep.meshes}   materials ${rep.materials}`, `  textures   ${rep.textures.length ? rep.textures.join(', ') : 'none'}  (GPU ~${Math.round(rep.textureGpuBytes / 1024)} KB)`];
  if (rep.bbox) lines.push(`  bbox       min ${rep.bbox.min.map(f).join(' ')}  max ${rep.bbox.max.map(f).join(' ')}`);
  if (rep.dims) lines.push(`  size       ${rep.dims.size.map((v) => v.toFixed(2)).join(' x ')}  (height ${rep.dims.height.toFixed(2)}, reach ${rep.dims.reach.toFixed(2)})`);
  for (const w of r.warnings) lines.push(`  warn       ${w}`);
  for (const e of r.errors) lines.push(`  FAIL       ${e}`);
  lines.push(r.pass ? '  PASS' : '  FAIL');
  return lines.join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2), files = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--unit');
  const unit = args.includes('--unit') ? Number(args[args.indexOf('--unit') + 1]) : 1;
  if (!files.length || !(unit > 0)) { console.error('usage: validate-item.mjs model.glb [--unit 1] [--builtin] [--json]'); process.exit(2); }
  let worst = 0;
  const all = [];
  for (const file of files) {
    try {
      const r = validateGlbBytes(new Uint8Array(readFileSync(file)), { unit, builtin: args.includes('--builtin') });
      all.push({ file, ...r });
      if (!args.includes('--json')) console.log(formatReport(file, r));
      if (!r.pass) worst = Math.max(worst, 1);
    } catch (e) {
      all.push({ file, pass: false, errors: [String(e.message || e)], warnings: [] });
      if (!args.includes('--json')) console.log(`${file}\n  FAIL       ${e.message || e}`);
      worst = 2;
    }
  }
  if (args.includes('--json')) console.log(JSON.stringify(all, null, 1));
  process.exit(worst);
}
