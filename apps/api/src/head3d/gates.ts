import sharp from 'sharp';

/** the free local gate of a cut-out head picture (e2e test: caught 0 of 15 fronts the critic passed; cheap insurance) */
export type AlphaGate = { ok: boolean; why: string; share: number; aspect: number; bottom: number };

/** one piece (>= 97 % of the alpha), a head-like box (height/width 0.75-1.9), no shoulders (narrow bottom row; not for a covering) */
export async function alphaGate(png: Buffer, covered: boolean): Promise<AlphaGate> {
  const { data, info } = await sharp(png).ensureAlpha().resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const A = new Uint8Array(W * H);
  let n = 0;
  for (let i = 0; i < W * H; i++) if (data[i * 4 + 3] > 128) (A[i] = 1), n++;
  if (n < 2000) return { ok: false, why: 'nothing left after the cut', share: 0, aspect: 0, bottom: 0 };
  const seen = new Uint8Array(W * H);
  let best = 0;
  for (let s = 0; s < W * H; s++) {
    if (!A[s] || seen[s]) continue;
    let c = 0;
    const st = [s];
    seen[s] = 1;
    while (st.length) {
      const p = st.pop()!;
      c++;
      const x = p % W;
      const y = (p / W) | 0;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (q >= 0 && A[q] && !seen[q]) (seen[q] = 1), st.push(q);
    }
    best = Math.max(best, c);
  }
  let y0 = H;
  let y1 = 0;
  let x0 = W;
  let x1 = 0;
  const rowW = new Array<number>(H).fill(0);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (A[y * W + x]) {
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        rowW[y]++;
      }
  const share = best / n;
  const aspect = (y1 - y0 + 1) / (x1 - x0 + 1);
  const bottom = rowW[Math.max(y0, y1 - Math.round((y1 - y0) * 0.04))] / Math.max(...rowW);
  const fails: string[] = [];
  if (share < 0.97) fails.push(`pieces (largest ${(share * 100).toFixed(1)} %)`);
  if (aspect < 0.75 || aspect > 1.9) fails.push(`aspect ${aspect.toFixed(2)}`);
  if (!covered && bottom > 0.75) fails.push('no shoulders or clothes: the picture ends at the short neck');
  return { ok: !fails.length, why: fails.join('; '), share: +share.toFixed(3), aspect: +aspect.toFixed(2), bottom: +bottom.toFixed(2) };
}

/** the 4 clean views Tripo takes (same height, feet/neck on one line, white; right = the left mirrored) */
export async function cleanViews(front: Buffer, left: Buffer, back: Buffer): Promise<[Buffer, Buffer, Buffer, Buffer]> {
  const size = 1024;
  const base = Math.round(size * 0.93);
  let shrink = 1;
  for (const b of [front, left, back]) {
    const m = await sharp(b).ensureAlpha().trim({ threshold: 10 }).toBuffer({ resolveWithObject: true });
    shrink = Math.min(shrink, (size * 0.94) / ((m.info.width * size * 0.86) / m.info.height));
  }
  const one = async (b: Buffer, flop = false) => {
    let img = sharp(b).ensureAlpha();
    if (flop) img = img.flop();
    const tr = await img.trim({ threshold: 10 }).png().toBuffer({ resolveWithObject: true });
    const k = ((size * 0.86) / tr.info.height) * shrink;
    const w = Math.max(1, Math.round(tr.info.width * k));
    const h = Math.max(1, Math.round(tr.info.height * k));
    const fit = await sharp(tr.data).resize(w, h).png().toBuffer();
    return sharp({ create: { width: size, height: size, channels: 3, background: '#ffffff' } })
      .composite([{ input: fit, left: Math.round((size - w) / 2), top: base - h }])
      .jpeg({ quality: 94 })
      .toBuffer();
  };
  return [await one(front), await one(left), await one(back), await one(left, true)];
}

/** pictures side by side on white (the critic sees one picture: LlmProvider.perceive takes one) */
export async function sideBySide(pics: Buffer[], cell = 512): Promise<Buffer> {
  const parts = await Promise.all(pics.map((p) => sharp(p).flatten({ background: '#ffffff' }).resize(cell, cell, { fit: 'contain', background: '#ffffff' }).png().toBuffer()));
  return sharp({ create: { width: cell * pics.length, height: cell, channels: 3, background: '#ffffff' } })
    .composite(parts.map((input, i) => ({ input, left: i * cell, top: 0 })))
    .jpeg({ quality: 88 })
    .toBuffer();
}

/** the first JSON object in a model's answer, or null */
export function jsonOf(text: string): Record<string, unknown> | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Fix (b) 2026-12-19 (scripts/head3d/declothe.mjs): GPT paints a flat pure-black top under long braids / locs (e07: 6 of 6
 * draws, an edit request too). On the cut-out picture, the pure-black pixels (max channel < 12) below 62 % of the figure's
 * height that connect to its bottom become transparent. Braids, beards and dark hair keep their painted highlights, so they
 * stay (checked on 15 heads: only e07 and e09's tops changed). Free and local.
 */
export async function declothe(png: Buffer, chinFrac = 0.62): Promise<{ png: Buffer; removed: number }> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const px = Buffer.from(data);
  let y0 = H;
  let y1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 128) (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  const yc = Math.round(y0 + (y1 - y0) * chinFrac);
  const dark = (i: number) => px[i * 4 + 3] > 128 && Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) < 12;
  const seen = new Uint8Array(W * H);
  const st: number[] = [];
  for (let x = 0; x < W; x++) for (let y = y1; y > y1 - 4 && y >= 0; y--) if (dark(y * W + x)) (seen[y * W + x] = 1), st.push(y * W + x);
  let n = 0;
  while (st.length) {
    const i = st.pop()!;
    n++;
    px[i * 4 + 3] = 0;
    const x = i % W;
    const y = (i / W) | 0;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > yc ? i - W : -1, y < H - 1 ? i + W : -1]) if (j >= 0 && !seen[j] && dark(j)) (seen[j] = 1), st.push(j);
  }
  if (!n) return { png, removed: 0 };
  return { png: await sharp(px, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer(), removed: n / (W * H) };
}

// ---- skin tone kept from the painted head (deep-skin check 2026-12-19; same as scripts/head3d/skinmatch.mjs) ----
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const fl = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const fli = (t: number) => (t > 0.206893 ? t ** 3 : (t - 16 / 116) / 7.787);
export type Lab = [number, number, number];
export function toLab(r: number, g: number, b: number): Lab {
  const R = lin(r / 255), G = lin(g / 255), B = lin(b / 255);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  return [116 * fl(Y) - 16, 500 * (fl(X) - fl(Y)), 200 * (fl(Y) - fl(Z))];
}
export function fromLab(L: number, a: number, b: number): [number, number, number] {
  const y = (L + 16) / 116, X = fli(a / 500 + y) * 0.95047, Y = fli(y), Z = fli(y - b / 200) * 1.08883;
  const v = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
  return v.map((c) => Math.max(0, Math.min(255, Math.round(gam(Math.max(0, c)) * 255)))) as [number, number, number];
}

/**
 * The chibi step drifted the deepest skins lighter and more orange (d01 / d04: painted → chibi L* +3.5-5.4, hue +7-8°).
 * The chibi's own skin (from) is moved to the painted head's (to) on the pixels close to it (full within ΔE 12, none past
 * ΔE 30: hair, eyes, lips, beard and headwear stay); the move is capped (|ΔL*| 12, |Δa*| / |Δb*| 15). Free and local.
 */
export async function matchSkin(png: Buffer, from: Lab, to: Lab): Promise<{ png: Buffer; moved: number }> {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]].map((v, k) => Math.max(-(k ? 15 : 12), Math.min(k ? 15 : 12, v)));
  if (Math.hypot(d[0], d[1], d[2]) < 3) return { png, moved: 0 };
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = Buffer.from(data);
  let moved = 0;
  for (let i = 0; i < info.width * info.height; i++) {
    if (px[i * 4 + 3] < 32) continue;
    const lab = toLab(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
    const w = Math.max(0, Math.min(1, 1 - (Math.hypot(lab[0] - from[0], lab[1] - from[1], lab[2] - from[2]) - 12) / 18));
    if (!w) continue;
    const rgb = fromLab(lab[0] + w * d[0], lab[1] + w * d[1], lab[2] + w * d[2]);
    px[i * 4] = rgb[0];
    px[i * 4 + 1] = rgb[1];
    px[i * 4 + 2] = rgb[2];
    moved++;
  }
  return { png: await sharp(px, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer(), moved: moved / (info.width * info.height) };
}
