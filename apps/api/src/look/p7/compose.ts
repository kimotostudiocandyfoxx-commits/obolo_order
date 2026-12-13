import sharp from 'sharp';
import type { Face } from '../../media/skin';
import type { P7Asset } from './assets';
import { type FaceId, cosine, yawOf } from './faceid';
import { type Mask, type Plane, close, components, dilate, ellipse, erode, gauss, kuwahara, normal, open, percentile, median, rng, toLab } from './ops';
import { labToRgb, rgbToLab } from '@obolo/shared';

/**
 * Persona v7's composite (client 2026-12-13; design/style-ac/persona-system/concepts7/tools/pipe.py `compose`, ported):
 * the swap painted on the head crop is pasted back onto the UNTOUCHED body — the head always, plus wherever in the hair
 * zone the swap really painted something new (long hair falling forward) — the body's bare skin recoloured to the
 * member's painted face, the head paint-matched to the body's brush (Kuwahara planes + the body's own strokes + grain),
 * then the QA gate: likeness (SFace ≥ the member's line), one clear face, the head's turn, hair leaking past the hood or
 * cut at the zone's edge, the hands' colour against the face, the skin's lightness against the photo.
 */
export const P7_QA = { LIKE_PASS: 0.48, LEAK_MAX: 0.35, CUT_MAX: 0.08, CHROMA_MAX: 9, YAW_MAX: 0.22, TONE_MAX: 14, TONE_SHIFT: -6 } as const;

export type P7Qa = {
  like: number | null;
  line: number;
  leak: number;
  cut: number;
  yaw: number | null;
  bodyYaw: number;
  faceOk: boolean;
  chroma: number | null;
  tone: number | null;
  fails: string[];
  pass: boolean;
};

type Sub = { x0: number; y0: number; w: number; h: number };
const subOf = (m: Uint8Array, W: number, s: Sub): Uint8Array => {
  const o = new Uint8Array(s.w * s.h);
  for (let y = 0; y < s.h; y++) o.set(m.subarray((s.y0 + y) * W + s.x0, (s.y0 + y) * W + s.x0 + s.w), y * s.w);
  return o;
};
const rgbSub = (px: Uint8Array, W: number, s: Sub, ch = 3): Uint8Array => {
  const o = new Uint8Array(s.w * s.h * ch);
  for (let y = 0; y < s.h; y++) o.set(px.subarray(((s.y0 + y) * W + s.x0) * ch, ((s.y0 + y) * W + s.x0 + s.w) * ch), y * s.w * ch);
  return o;
};
const toRgba = (rgb: Uint8Array, alpha?: Uint8Array): Uint8Array => {
  const n = rgb.length / 3;
  const o = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    o[i * 4] = rgb[i * 3];
    o[i * 4 + 1] = rgb[i * 3 + 1];
    o[i * 4 + 2] = rgb[i * 3 + 2];
    o[i * 4 + 3] = alpha ? alpha[i] : 255;
  }
  return o;
};

/** the cheeks (between eyes and mouth corners: no brows, lips, beard) as a mask */
export function cheekMask(w: number, h: number, f: Pick<Face, 'lm'>): Mask {
  const [re, le, , rm, lm] = f.lm;
  const ed = Math.hypot(le[0] - re[0], le[1] - re[1]);
  const r = Math.max(3, ed * 0.16);
  const m = new Uint8Array(w * h);
  for (const [e, mo] of [
    [re, rm],
    [le, lm],
  ] as const) {
    const c = ellipse(w, h, e[0] * 0.5 + mo[0] * 0.5, e[1] * 0.55 + mo[1] * 0.45, r, r);
    for (let i = 0; i < m.length; i++) m[i] |= c[i];
  }
  return m;
}
/** a robust skin colour: the median Lab of the middle 20–80 % in lightness */
export function skinOf(L: Plane, A: Plane, B: Plane, sel: Mask): [number, number, number] | null {
  const idx: number[] = [];
  for (let i = 0; i < sel.length; i++) if (sel[i]) idx.push(i);
  if (idx.length < 20) return null;
  const ls = idx.map((i) => L[i]);
  const lo = percentile(ls, 20);
  const hi = percentile(ls, 80);
  const keep = idx.filter((i) => L[i] >= lo && L[i] <= hi);
  return [median(keep.map((i) => L[i])), median(keep.map((i) => A[i])), median(keep.map((i) => B[i]))];
}

/**
 * The touch match on one region (pipe.py's paint-match on the head; mask9's touch on a painted-in face item): tone pulled
 * toward the ring around it, Kuwahara planes, the ring's own brush high-pass spread over it, grain matched; the eyes,
 * brows and mouth kept crisp (`keep`). In place on an RGB picture; `amount` 0–1.
 */
export function touchMatch(rgb: Uint8Array, W: number, H: number, region: Mask, faceW: number, keepFeatures: Face | null, amount = 1, seed = 7): void {
  let x0 = W;
  let y0 = H;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (region[y * W + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 <= x0 || y1 <= y0) return;
  const mx = Math.round((x1 - x0) * 0.6);
  const s: Sub = { x0: Math.max(0, x0 - mx), y0: Math.max(0, y0 - mx), w: 0, h: 0 };
  s.w = Math.min(W, x1 + mx) - s.x0;
  s.h = Math.min(H, y1 + Math.round(mx * 1.6)) - s.y0;
  const reg = subOf(region, W, s);
  const box = rgbSub(rgb, W, s);
  const n = s.w * s.h;
  const sc = Math.max(1, faceW / 140);
  const ring = dilate(reg, s.w, s.h, 15 * 3);
  const near = dilate(reg, s.w, s.h, 5);
  for (let i = 0; i < n; i++) ring[i] = ring[i] && !near[i] ? 1 : 0;
  const f = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) f[i] = box[i] / 255;
  const g = new Float32Array(n);
  for (let i = 0; i < n; i++) g[i] = 0.299 * f[i * 3] + 0.587 * f[i * 3 + 1] + 0.114 * f[i * 3 + 2];
  // 1. saturation toward the ring's
  const sat = (i: number) => {
    const mxv = Math.max(f[i * 3], f[i * 3 + 1], f[i * 3 + 2]);
    return mxv <= 0 ? 0 : (mxv - Math.min(f[i * 3], f[i * 3 + 1], f[i * 3 + 2])) / mxv;
  };
  let sIn = 0;
  let nIn = 0;
  let sR = 0;
  let nR = 0;
  for (let i = 0; i < n; i++) {
    if (reg[i]) (sIn += sat(i)), nIn++;
    else if (ring[i]) (sR += sat(i)), nR++;
  }
  if (nIn < 50 || nR < 50) return;
  const k = 0.85 + (0.15 * (sR / nR)) / Math.max(1e-3, sIn / nIn);
  const toned = Float32Array.from(f);
  for (let i = 0; i < n; i++) {
    if (!reg[i]) continue;
    const l = g[i];
    for (let c = 0; c < 3; c++) toned[i * 3 + c] = Math.min(1, Math.max(0, l + (f[i * 3 + c] - l) * k));
  }
  // 2. planes
  const r1 = Math.round(2 * sc) | 1;
  const flat = kuwahara(toned, s.w, s.h, r1);
  // 3. the ring's strokes spread over the region (seeded offsets)
  const hp = new Float32Array(n);
  const gb = gauss(g, s.w, s.h, 1.8 * sc);
  for (let i = 0; i < n; i++) hp[i] = ring[i] ? g[i] - gb[i] : 0;
  const tex = new Float32Array(n);
  const acc = new Float32Array(n);
  const R = rng(seed);
  const span = Math.round(faceW * 0.8);
  for (let t = 0; t < 18; t++) {
    const dx = Math.round((R() * 2 - 1) * span);
    const dy = Math.round((R() * 2 - 1) * span);
    for (let y = 0; y < s.h; y++) {
      const sy = Math.min(s.h - 1, Math.max(0, y - dy));
      for (let x = 0; x < s.w; x++) {
        const sx = Math.min(s.w - 1, Math.max(0, x - dx));
        const j = sy * s.w + sx;
        if (!ring[j]) continue;
        tex[y * s.w + x] += hp[j];
        acc[y * s.w + x] += 1;
      }
    }
  }
  // the features kept crisp
  const keep = new Float32Array(n);
  if (keepFeatures) {
    const [re, le, nose, rm, lm] = keepFeatures.lm.map(([x, y]) => [x - s.x0, y - s.y0] as [number, number]);
    const ed = Math.hypot(le[0] - re[0], le[1] - re[1]);
    for (const e of [re, le]) {
      const m = ellipse(s.w, s.h, e[0], e[1] - ed * 0.12, ed * 0.42, ed * 0.36);
      for (let i = 0; i < n; i++) if (m[i]) keep[i] = 1;
    }
    const mc: [number, number] = [(rm[0] + lm[0]) / 2, (rm[1] + lm[1]) / 2];
    const mo = ellipse(s.w, s.h, mc[0], mc[1], Math.hypot(lm[0] - rm[0], lm[1] - rm[1]) * 0.75, ed * 0.22);
    const no = ellipse(s.w, s.h, nose[0], nose[1], ed * 0.2, ed * 0.2);
    for (let i = 0; i < n; i++) keep[i] = Math.max(keep[i], mo[i] ? 1 : 0, no[i] ? 0.7 : 0);
    const kb = gauss(keep, s.w, s.h, ed * 0.12);
    for (let i = 0; i < n; i++) keep[i] = Math.min(1, kb[i] * 1.3);
  }
  // 4. grain: the ring's fine noise
  const g1 = gauss(g, s.w, s.h, 1);
  let vr = 0;
  let cr = 0;
  for (let i = 0; i < n; i++) if (ring[i]) (vr += (g[i] - g1[i]) ** 2), cr++;
  const nRing = Math.sqrt(vr / Math.max(1, cr));
  const G = rng(seed + 1);
  const soft = gauss(Float32Array.from(reg), s.w, s.h, 3 * sc);
  for (let i = 0; i < n; i++) {
    const w = Math.min(1, soft[i] * 1.15) * amount;
    if (w <= 0.001) continue;
    const t = acc[i] > 0.5 ? Math.max(-0.12, Math.min(0.12, tex[i] / acc[i])) : 0;
    const grain = normal(G) * nRing * 0.5;
    const ke = keep[i];
    for (let c = 0; c < 3; c++) {
      const painted = flat[i * 3 + c] * 0.7 + toned[i * 3 + c] * 0.3 + t * 0.45 + grain;
      const v = (painted * (1 - ke) + toned[i * 3 + c] * ke) * w + f[i * 3 + c] * (1 - w);
      box[i * 3 + c] = Math.max(0, Math.min(255, Math.round(v * 255)));
    }
  }
  for (let y = 0; y < s.h; y++) rgb.set(box.subarray(y * s.w * 3, (y + 1) * s.w * 3), ((s.y0 + y) * W + s.x0) * 3);
}

export type P7Composite = { rgba: Buffer; w: number; h: number; qa: P7Qa; score: number };

/**
 * One persona picture: `swap` (the edited head crop) onto the asset's body. `photo`: the member's photo feature and skin
 * lightness; `line`: their likeness line (min(0.48, 85 % of how alike their own painted head is to the photo)).
 */
export async function p7Compose(o: { asset: P7Asset; swap: Buffer; faces: FaceId; photo: { feature: Float32Array; skinL: number | null }; line: number }): Promise<P7Composite> {
  const a = o.asset;
  const { w: W, h: H } = a.meta;
  const [bx0, by0, bx1, by1] = a.meta.box;
  const s: Sub = { x0: bx0, y0: by0, w: bx1 - bx0, h: by1 - by0 };
  const n = s.w * s.h;
  const swRaw = await sharp(o.swap).removeAlpha().resize(s.w, s.h, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
  const sw = new Uint8Array(swRaw.buffer, swRaw.byteOffset, swRaw.length);
  const bodyBox = rgbSub(a.paint, W, s);
  const zone = subOf(a.zone, W, s);
  const base = subOf(a.base, W, s);
  const [Lb, Ab, Bb] = toLab(bodyBox, s.w, s.h, 3);
  const [Ls, As, Bs] = toLab(sw, s.w, s.h, 3);
  // 1. the swap tone-aligned to the body on the untouched ring (only to find what changed)
  const zd = dilate(zone, s.w, s.h, 15);
  const ring = new Uint8Array(n);
  let rn = 0;
  for (let i = 0; i < n; i++) if (!zd[i]) (ring[i] = 1), rn++;
  const al = [Float32Array.from(Ls), Float32Array.from(As), Float32Array.from(Bs)];
  if (rn > 500) {
    const pl = [
      [Ls, Lb],
      [As, Ab],
      [Bs, Bb],
    ] as const;
    pl.forEach(([ps, pb], c) => {
      let ms = 0;
      let mb = 0;
      for (let i = 0; i < n; i++) if (ring[i]) (ms += ps[i]), (mb += pb[i]);
      ms /= rn;
      mb /= rn;
      let vs = 0;
      let vb = 0;
      for (let i = 0; i < n; i++) if (ring[i]) (vs += (ps[i] - ms) ** 2), (vb += (pb[i] - mb) ** 2);
      const k = (Math.sqrt(vb / rn) + 1e-3) / (Math.sqrt(vs / rn) + 1e-3);
      for (let i = 0; i < n; i++) al[c][i] = (ps[i] - ms) * k + mb;
    });
  }
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) d[i] = Math.hypot(al[0][i] - Lb[i], al[1][i] - Ab[i], al[2][i] - Bb[i]);
  // 2. the paste: the head, plus every changed part of the zone that touches it
  let ch: Mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) ch[i] = zone[i] && d[i] > 18 ? 1 : 0;
  ch = close(open(ch, s.w, s.h, 5), s.w, s.h, 15);
  const { labels, sizes } = components(ch, s.w, s.h);
  const seed = dilate(base, s.w, s.h, 9);
  const good = new Uint8Array(sizes.length);
  for (let i = 0; i < n; i++) if (labels[i] && seed[i] && sizes[labels[i]] > 60) good[labels[i]] = 1;
  const keep = new Uint8Array(n);
  for (let i = 0; i < n; i++) keep[i] = (base[i] || (labels[i] && good[labels[i]])) && (zone[i] || base[i]) ? 1 : 0;
  // hair cut at the zone's edge (the crop's own border counts), hair leaking just past the zone
  const edge = dilate(zone, s.w, s.h, 5);
  const ez = erode(zone, s.w, s.h, 5);
  let eAll = 0;
  let eKeep = 0;
  for (let i = 0; i < n; i++)
    if (edge[i] && !ez[i] && !base[i]) {
      eAll++;
      if (keep[i]) eKeep++;
    }
  const cut = eKeep / Math.max(1, eAll);
  const band = dilate(zone, s.w, s.h, 29);
  let bAll = 0;
  let bHit = 0;
  for (let i = 0; i < n; i++)
    if (band[i] && !zone[i]) {
      bAll++;
      if (d[i] > 28) bHit++;
    }
  const leak = bAll ? bHit / bAll : 0;
  const soft = gauss(Float32Array.from(keep), s.w, s.h, 3);
  const out = Uint8Array.from(a.paint);
  for (let y = 0; y < s.h; y++)
    for (let x = 0; x < s.w; x++) {
      const i = y * s.w + x;
      const k = soft[i];
      if (k <= 0.002) continue;
      const o3 = ((s.y0 + y) * W + s.x0 + x) * 3;
      for (let c = 0; c < 3; c++) out[o3 + c] = Math.round(bodyBox[i * 3 + c] * (1 - k) + sw[i * 3 + c] * k);
    }
  // 3. the bare skin (hands, wrists) to the member's painted face
  const boxRgba = toRgba(rgbSub(out, W, s));
  const f0 = await o.faces.detector.face(boxRgba, s.w, s.h);
  let chroma: number | null = null;
  let faceL: number | null = null;
  if (f0) {
    const [Lo, Ao, Bo] = toLab(rgbSub(out, W, s), s.w, s.h, 3);
    const face = skinOf(Lo, Ao, Bo, cheekMask(s.w, s.h, f0));
    if (face) {
      faceL = face[0];
      const t = a.meta.skin;
      const sk = a.skin;
      let sx0 = W;
      let sy0 = H;
      let sx1 = -1;
      let sy1 = -1;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
          if (sk[y * W + x]) {
            if (x < sx0) sx0 = x;
            if (x > sx1) sx1 = x;
            if (y < sy0) sy0 = y;
            if (y > sy1) sy1 = y;
          }
      if (sx1 >= 0) {
        const ss: Sub = { x0: Math.max(0, sx0 - 4), y0: Math.max(0, sy0 - 4), w: 0, h: 0 };
        ss.w = Math.min(W, sx1 + 5) - ss.x0;
        ss.h = Math.min(H, sy1 + 5) - ss.y0;
        const m = subOf(sk, W, ss);
        const wgt = gauss(Float32Array.from(m), ss.w, ss.h, 1.5);
        const scale = Math.max(0.5, face[0] / Math.max(5, t[0]));
        const handL: number[] = [];
        const handA: number[] = [];
        const handB: number[] = [];
        for (let y = 0; y < ss.h; y++)
          for (let x = 0; x < ss.w; x++) {
            const k = wgt[y * ss.w + x];
            if (k <= 0.01) continue;
            const o3 = ((ss.y0 + y) * W + ss.x0 + x) * 3;
            const [L, A2, B2] = rgbToLab(out[o3], out[o3 + 1], out[o3 + 2]);
            const nl = face[0] + (L - t[0]) * scale;
            const na = face[1] + 0.15 * (A2 - t[1]);
            const nb = face[2] + 0.15 * (B2 - t[2]);
            const [r, g, b] = labToRgb(nl, na, nb);
            out[o3] = Math.round(out[o3] * (1 - k) + r * k);
            out[o3 + 1] = Math.round(out[o3 + 1] * (1 - k) + g * k);
            out[o3 + 2] = Math.round(out[o3 + 2] * (1 - k) + b * k);
            if (m[y * ss.w + x]) {
              const v = rgbToLab(out[o3], out[o3 + 1], out[o3 + 2]);
              handL.push(v[0]);
              handA.push(v[1]);
              handB.push(v[2]);
            }
          }
        if (handL.length > 20) chroma = Math.hypot(median(handA) - face[1], median(handB) - face[2]);
      }
    }
  }
  // 4. the paint match on the head (kept lighter when it costs the likeness)
  const like = async (rgb: Uint8Array): Promise<{ like: number | null; face: Face | null }> => {
    const sq: Sub = { x0: s.x0, y0: s.y0, w: s.w, h: Math.min(s.h, s.w) };
    const px = toRgba(rgbSub(rgb, W, sq));
    const f = await o.faces.detector.face(px, sq.w, sq.h);
    if (!f) return { like: null, face: null };
    return { like: cosine(o.photo.feature, await o.faces.feature(px, sq.w, sq.h, 4, f)), face: f };
  };
  const before = await like(out);
  const headFull = new Uint8Array(W * H);
  for (let y = 0; y < s.h; y++) headFull.set(base.subarray(y * s.w, (y + 1) * s.w), (s.y0 + y) * W + s.x0);
  const faceAt = (f: Face | null): Face | null => (f ? { ...f, x: f.x + s.x0, y: f.y + s.y0, lm: f.lm.map(([x, y]) => [x + s.x0, y + s.y0] as [number, number]) } : null);
  const faceW = a.meta.head[2] / 0.64;
  let fin = Uint8Array.from(out);
  touchMatch(fin, W, H, headFull, faceW, faceAt(before.face), 1);
  let after = await like(fin);
  if (after.like !== null && before.like !== null && after.like < o.line && before.like >= o.line) {
    fin = Uint8Array.from(out);
    touchMatch(fin, W, H, headFull, faceW, faceAt(before.face), 0.45);
    after = await like(fin);
  }
  // 5. the QA gate
  const ff = after.face;
  const faceOk = !!ff && ff.score > 0.7 && ff.lm[0][1] < ff.lm[2][1] && ff.lm[1][1] < ff.lm[2][1] && ff.lm[2][1] < Math.max(ff.lm[3][1], ff.lm[4][1]);
  const yw = ff ? yawOf(ff) : null;
  const tone = faceL !== null && o.photo.skinL !== null ? faceL - o.photo.skinL - P7_QA.TONE_SHIFT : null;
  const fails: string[] = [];
  if (after.like === null || after.like < o.line) fails.push('like');
  if (leak > P7_QA.LEAK_MAX) fails.push('leak');
  if (cut > P7_QA.CUT_MAX) fails.push('cut');
  if (!faceOk) fails.push('face');
  if (yw === null || Math.abs(yw - a.meta.yaw) > P7_QA.YAW_MAX) fails.push('pose');
  if (chroma !== null && chroma > P7_QA.CHROMA_MAX) fails.push('skin');
  if (tone !== null && Math.abs(tone) > P7_QA.TONE_MAX) fails.push('tone');
  const qa: P7Qa = { like: after.like, line: o.line, leak, cut, yaw: yw, bodyYaw: a.meta.yaw, faceOk, chroma, tone, fails, pass: !fails.length };
  const rgba = Buffer.from(toRgba(fin, a.alpha));
  return { rgba, w: W, h: H, qa, score: (qa.pass ? 10 : 0) - fails.length + (after.like ?? 0) };
}

/** the skin lightness of a photo's face (the tone check's reference) */
export function photoSkinL(px: Uint8Array, w: number, h: number, f: Face): number | null {
  const s: Sub = { x0: Math.max(0, Math.floor(f.x - f.w * 0.2)), y0: Math.max(0, Math.floor(f.y - f.h * 0.2)), w: 0, h: 0 };
  s.w = Math.min(w, Math.ceil(f.x + f.w * 1.2)) - s.x0;
  s.h = Math.min(h, Math.ceil(f.y + f.h * 1.2)) - s.y0;
  const sub = rgbSub(px, w, s, 4);
  const [L, A, B] = toLab(sub, s.w, s.h, 4);
  const lf = { lm: f.lm.map(([x, y]) => [x - s.x0, y - s.y0] as [number, number]) };
  return skinOf(L, A, B, cheekMask(s.w, s.h, lf))?.[0] ?? null;
}

/** RGBA → a stored picture (WebP, alpha kept) */
export const p7Webp = (rgba: Buffer | Uint8Array, w: number, h: number): Promise<Buffer> =>
  sharp(Buffer.from(rgba.buffer, rgba.byteOffset, rgba.length), { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 88, alphaQuality: 92 }).toBuffer();
