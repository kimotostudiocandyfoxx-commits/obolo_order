import { findGlasses, type CleanGlasses, type GlassesHint } from './glasses';
import { Head3dError, type DerivedTiers, type Head3dDeriver } from './types';

/**
 * The REAL tier derivation (design/spec/user-head-pipeline.md §3), a TypeScript port of scripts/head3d/derive.mjs: ONE Tripo master -> R (14k tris,
 * 2048 texture) / M (3.5k, 1024) by UV-preserving edge collapse, and S as a SHRINK-WRAP (a 720-triangle UV sphere pulled onto the master, its own
 * 256x128 texture re-sampled from it). CPU only, no GL, ~10 s. Floats are kept until the last step (a quantised GLB exploded when scaled).
 *
 * The libraries are NOT dependencies of the core yet (owner decision pending: @gltf-transform/core, @gltf-transform/extensions,
 * @gltf-transform/functions, meshoptimizer; sharp is already there). They are loaded lazily, so the core starts and tests run without them;
 * `loadDeriveLibs()` answers null when they are missing and the real deriver then refuses to start. `HEAD3D_LIBS_DIR` (a folder that has them in
 * node_modules) is for the lab and the dispatch workflow.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface DeriveLibs {
  core: any;
  ext: any;
  fn: any;
  mo: any;
  sharp: any;
}
export async function loadDeriveLibs(dir = process.env.HEAD3D_LIBS_DIR): Promise<DeriveLibs | null> {
  try {
    let req: (n: string) => any;
    if (dir) {
      const { createRequire } = await import('node:module');
      const r = createRequire(`${dir.replace(/\/$/, '')}/x.js`);
      req = (n) => r(n);
    } else {
      req = (n) => (require as unknown as (n: string) => any)(n);
    }
    const libs = { core: req('@gltf-transform/core'), ext: req('@gltf-transform/extensions'), fn: req('@gltf-transform/functions'), mo: req('meshoptimizer'), sharp: req('sharp') };
    return libs;
  } catch {
    return null;
  }
}

export interface DeriveOptions {
  r?: number;
  m?: number;
  s?: number;
}

export class GltfTransformDeriver implements Head3dDeriver {
  readonly name = 'gltf-transform';
  private constructor(private readonly L: DeriveLibs, private readonly o: Required<DeriveOptions>) {}
  static async create(o: DeriveOptions = {}, libs?: DeriveLibs | null): Promise<GltfTransformDeriver> {
    const L = libs === undefined ? await loadDeriveLibs() : libs;
    if (!L) throw new Error('HEAD3D_GENERATOR=runware needs @gltf-transform/core, @gltf-transform/extensions, @gltf-transform/functions and meshoptimizer (see HEAD3D-3B.md)');
    await Promise.all([L.mo.MeshoptSimplifier.ready, L.mo.MeshoptEncoder.ready, L.mo.MeshoptDecoder.ready]);
    return new GltfTransformDeriver(L, { r: 14000, m: 3500, s: 720, ...o });
  }

  private io() {
    const { core, ext, mo } = this.L;
    return new core.NodeIO().registerExtensions(ext.ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': mo.MeshoptDecoder, 'meshopt.encoder': mo.MeshoptEncoder });
  }
  private tri = (doc: any): number => doc.getRoot().listMeshes().reduce((n: number, m: any) => n + m.listPrimitives().reduce((k: number, p: any) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);

  private async fresh(raw: Buffer, io: any): Promise<any> {
    const { fn } = this.L;
    const doc = await io.readBinary(new Uint8Array(raw));
    await doc.transform(fn.dequantize(), fn.dedup(), fn.flatten(), fn.join(), fn.weld({ tolerance: 0.00001 }));
    return doc;
  }

  private async write(doc: any, io: any, tex: number, q: number): Promise<Buffer> {
    const { fn, mo, sharp } = this.L;
    await doc.transform(fn.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: q }), fn.prune());
    for (const m of doc.getRoot().listMaterials()) {
      m.setMetallicFactor(0);
      m.setRoughnessFactor(1);
    }
    await doc.transform(fn.quantize({ quantizePosition: 14, quantizeTexcoord: 12, quantizeNormal: 10 }), fn.meshopt({ encoder: mo.MeshoptEncoder, level: 'high' }));
    return Buffer.from(await io.writeBinary(doc));
  }

  private async decimated(raw: Buffer, io: any, tris: number, tex: number, q: number, error: number): Promise<{ glb: Buffer; tris: number }> {
    const { fn, mo } = this.L;
    let doc = await this.fresh(raw, io);
    const cur = this.tri(doc);
    if (cur > tris) {
      for (let k = 0, ratio = tris / cur; k < 4; k++, ratio *= 0.8) {
        if (k) doc = await this.fresh(raw, io);
        await doc.transform(fn.simplify({ simplifier: mo.MeshoptSimplifier, ratio, error, lockBorder: false }));
        if (this.tri(doc) <= tris * 1.1) break;
      }
    }
    const n = Math.round(this.tri(doc));
    return { glb: await this.write(doc, io, tex, q), tris: n };
  }

  /** the head's chin in head units (unit height, neck at 0, front along +z after the web's -90 degree yaw): the lowest point of the front-centre strip */
  private chinOf(doc: any): number {
    const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
    const P = prim.getAttribute('POSITION');
    const n = P.getCount(), v = [0, 0, 0];
    const xs = new Float32Array(n), ys = new Float32Array(n), zs = new Float32Array(n);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) {
      P.getElement(i, v);
      xs[i] = v[0]; ys[i] = v[1]; zs[i] = v[2];
      x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); z0 = Math.min(z0, v[2]); z1 = Math.max(z1, v[2]);
    }
    const h = y1 - y0 || 1, xc = (x0 + x1) / 2, zc = (z0 + z1) / 2;
    let zMax = -1e9;
    const zp = new Float32Array(n), xp = new Float32Array(n), yp = new Float32Array(n);
    for (let i = 0; i < n; i++) { zp[i] = (xs[i] - xc) / h; xp[i] = -(zs[i] - zc) / h; yp[i] = (ys[i] - y0) / h; zMax = Math.max(zMax, zp[i]); }
    let m = 1e9;
    for (let i = 0; i < n; i++) if (Math.abs(xp[i]) < 0.1 && zp[i] > zMax - 0.15) m = Math.min(m, yp[i]);
    return m > 1e8 ? 0.12 : m;
  }

  /** the S tier: shrink-wrap (see scripts/head3d/derive.mjs wrapTier) */
  private async wrap(raw: Buffer, io: any, tris: number): Promise<{ glb: Buffer; tris: number }> {
    const { core, fn, mo, sharp } = this.L;
    const doc = await this.fresh(raw, io);
    const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
    const P = Float32Array.from(prim.getAttribute('POSITION').getArray());
    const node0 = doc.getRoot().listNodes().find((n: any) => n.getMesh());
    if (node0) {
      const M = node0.getWorldMatrix();
      for (let i = 0; i < P.length; i += 3) {
        const x = P[i], y = P[i + 1], z = P[i + 2];
        P[i] = M[0] * x + M[4] * y + M[8] * z + M[12];
        P[i + 1] = M[1] * x + M[5] * y + M[9] * z + M[13];
        P[i + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
      }
    }
    const UV = Float32Array.from(prim.getAttribute('TEXCOORD_0').getArray());
    const I = Uint32Array.from(prim.getIndices().getArray());
    const img = prim.getMaterial().getBaseColorTexture().getImage();
    const { data: tex, info } = await sharp(Buffer.from(img)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const TW = info.width, TH = info.height;
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i + k]); mx[k] = Math.max(mx[k], P[i + k]); }
    const C = [0, 1, 2].map((k) => (mn[k] + mx[k]) / 2);
    const R0 = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
    const nT = I.length / 3;
    const T = new Float32Array(nT * 9);
    for (let f = 0; f < nT; f++) {
      const a = I[f * 3] * 3, b = I[f * 3 + 1] * 3, c = I[f * 3 + 2] * 3;
      for (let k = 0; k < 3; k++) { T[f * 9 + k] = P[a + k]; T[f * 9 + 3 + k] = P[b + k] - P[a + k]; T[f * 9 + 6 + k] = P[c + k] - P[a + k]; }
    }
    const cast = (d: number[]) => {
      const o = [C[0] + d[0] * R0, C[1] + d[1] * R0, C[2] + d[2] * R0], dir = [-d[0], -d[1], -d[2]];
      let best = 1e9, bf = -1, bu = 0, bv = 0;
      for (let f = 0; f < nT; f++) {
        const q = f * 9;
        const e1x = T[q + 3], e1y = T[q + 4], e1z = T[q + 5], e2x = T[q + 6], e2y = T[q + 7], e2z = T[q + 8];
        const px = dir[1] * e2z - dir[2] * e2y, py = dir[2] * e2x - dir[0] * e2z, pz = dir[0] * e2y - dir[1] * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-12 && det < 1e-12) continue;
        const inv = 1 / det, tx = o[0] - T[q], ty = o[1] - T[q + 1], tz = o[2] - T[q + 2];
        const u = (tx * px + ty * py + tz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const v = (dir[0] * qx + dir[1] * qy + dir[2] * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const dist = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (dist > 0 && dist < best) { best = dist; bf = f; bu = u; bv = v; }
      }
      if (bf < 0) return null;
      const ia = I[bf * 3], ib = I[bf * 3 + 1], ic = I[bf * 3 + 2], w = 1 - bu - bv;
      return { p: [o[0] + dir[0] * best, o[1] + dir[1] * best, o[2] + dir[2] * best], uv: [UV[ia * 2] * w + UV[ib * 2] * bu + UV[ic * 2] * bv, UV[ia * 2 + 1] * w + UV[ib * 2 + 1] * bu + UV[ic * 2 + 1] * bv] };
    };
    const dirOf = (lon: number, lat: number) => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
    const nLon = 24, nLat = Math.max(4, Math.round(tris / (2 * nLon)) + 1);
    const pos: number[] = [], uvs: number[] = [], idx: number[] = [];
    for (let j = 0; j <= nLat; j++) {
      const lat = -Math.PI / 2 + (Math.PI * j) / nLat;
      for (let i = 0; i <= nLon; i++) {
        const lon = (2 * Math.PI * i) / nLon - Math.PI;
        const d = dirOf(lon, lat), h = cast(d);
        pos.push(...(h ? h.p : [C[0] + d[0] * 0.05 * R0, C[1] + d[1] * 0.05 * R0, C[2] + d[2] * 0.05 * R0]));
        uvs.push(i / nLon, 1 - j / nLat);
      }
    }
    // the wrap misses thin long hair (braids, ponytails): a zero-area triangle at the raw box corners keeps the S tier's bounding box = the master's, so the web's
    // unit-height normalisation (and with it the member's fit) is the same for R, M and S (stage 3B round 4: S of long-hair heads was +7.5 % too big)
    const nv = pos.length / 3;
    pos.push(mn[0], mn[1], mn[2], mx[0], mx[1], mx[2]); uvs.push(0, 0, 0, 0);
    idx.push(nv, nv + 1, nv + 1);
    for (let j = 0; j < nLat; j++)
      for (let i = 0; i < nLon; i++) {
        const a = j * (nLon + 1) + i, b = a + 1, c = a + nLon + 1, d = c + 1;
        if (j > 0) idx.push(a, b, d);
        if (j < nLat - 1) idx.push(a, d, c);
      }
    const W = 256, H = 128, out = Buffer.alloc(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const h = cast(dirOf((2 * Math.PI * (x + 0.5)) / W - Math.PI, Math.PI / 2 - (Math.PI * (y + 0.5)) / H));
        if (!h) continue;
        const tx = Math.min(TW - 1, Math.max(0, Math.floor(h.uv[0] * TW))), ty = Math.min(TH - 1, Math.max(0, Math.floor(h.uv[1] * TH)));
        const s0 = (ty * TW + tx) * 4, o = (y * W + x) * 4;
        out[o] = tex[s0]; out[o + 1] = tex[s0 + 1]; out[o + 2] = tex[s0 + 2]; out[o + 3] = 255;
      }
    for (let x = 0; x < W; x++) for (let y = H - 2; y >= 0; y--) if (!out[(y * W + x) * 4 + 3]) { const a = (y * W + x) * 4, b = ((y + 1) * W + x) * 4; if (out[b + 3]) out.copy(out, a, b, b + 4); }
    for (let x = 0; x < W; x++) for (let y = 1; y < H; y++) if (!out[(y * W + x) * 4 + 3]) { const a = (y * W + x) * 4, b = ((y - 1) * W + x) * 4; if (out[b + 3]) out.copy(out, a, b, b + 4); }
    const webp = await sharp(out, { raw: { width: W, height: H, channels: 4 } }).removeAlpha().webp({ quality: 80 }).toBuffer();
    const d2 = new core.Document();
    const buf = d2.createBuffer();
    const tx2 = d2.createTexture('s').setImage(webp).setMimeType('image/webp');
    const mat = d2.createMaterial('s').setBaseColorTexture(tx2).setMetallicFactor(0).setRoughnessFactor(1);
    const pr = d2.createPrimitive()
      .setAttribute('POSITION', d2.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buf))
      .setAttribute('TEXCOORD_0', d2.createAccessor().setType('VEC2').setArray(new Float32Array(uvs)).setBuffer(buf))
      .setIndices(d2.createAccessor().setType('SCALAR').setArray(new Uint16Array(idx)).setBuffer(buf))
      .setMaterial(mat);
    d2.createScene().addChild(d2.createNode('head').setMesh(d2.createMesh('head').addPrimitive(pr)));
    await d2.transform(fn.quantize({ quantizePosition: 14, quantizeTexcoord: 12 }), fn.meshopt({ encoder: mo.MeshoptEncoder, level: 'high' }));
    return { glb: Buffer.from(await io.writeBinary(d2)), tris: idx.length / 3 };
  }

  /** the baked sunglasses found in the master mesh (glasses.ts): null when they cannot be found (the baked ones then stay) */
  async findGlasses(rawGlb: Buffer, hint?: GlassesHint | null): Promise<CleanGlasses | null> {
    const io = this.io();
    try {
      const doc = await this.fresh(rawGlb, io);
      const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
      const P = prim.getAttribute('POSITION'), UV = prim.getAttribute('TEXCOORD_0'), I = prim.getIndices(), n = P.getCount(), v = [0, 0, 0];
      const xs = new Float32Array(n), ys = new Float32Array(n), zs = new Float32Array(n), uv = new Float32Array(n * 2);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
      const raw: number[] = [];
      for (let i = 0; i < n; i++) { P.getElement(i, v); raw.push(v[0], v[1], v[2]); x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); z0 = Math.min(z0, v[2]); z1 = Math.max(z1, v[2]); UV.getElement(i, v); uv[i * 2] = v[0]; uv[i * 2 + 1] = v[1]; }
      const h = y1 - y0 || 1, xc = (x0 + x1) / 2, zc = (z0 + z1) / 2;
      for (let i = 0; i < n; i++) { zs[i] = (raw[i * 3] - xc) / h; xs[i] = -(raw[i * 3 + 2] - zc) / h; ys[i] = (raw[i * 3 + 1] - y0) / h; } // the same frame as chinOf: the raw front is +x, the web turns it to +z
      const img = prim.getMaterial().getBaseColorTexture().getImage();
      const { data, info } = await this.L.sharp(Buffer.from(img)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      return findGlasses({ xs, ys, zs, uv, index: I.getArray(), tex: { data, width: info.width, height: info.height } }, hint);
    } catch {
      return null;
    }
  }

  async derive(rawGlb: Buffer): Promise<DerivedTiers> {
    const io = this.io();
    try {
      const chinDoc = await this.fresh(rawGlb, io);
      const chin = this.chinOf(chinDoc);
      const r = await this.decimated(rawGlb, io, this.o.r, 2048, 85, 0.01);
      const m = await this.decimated(rawGlb, io, this.o.m, 1024, 82, 0.05);
      const s = await this.wrap(rawGlb, io, this.o.s);
      return { r: r.glb, m: m.glb, s: s.glb, chin, tris: { r: r.tris, m: m.tris, s: s.tris } };
    } catch (e) {
      if (e instanceof Head3dError) throw e;
      throw new Head3dError('internal', `derive failed: ${(e as Error).name}`, false);
    }
  }
}
