import { clearanceOf, fromOklab, KEYS, oklab, type KeyName, type Rgb } from './keying';

/**
 * The one cut-out (client decision M-R370, 2026-11-30) — the production twin of scripts/lib/modelcut.py (same steps,
 * same numbers; matte.test.ts and scripts/lib/test_modelcut.py check the same synthetic pictures).
 *
 * Cutting by colour alone judged a body background wherever the two were close (Saturn's white kororins on white, parts
 * of other figures). So, on every planet, for everything that is cut out (members' figures and kororins, {bati}, the
 * looks' standee / faces / back view, the day-2 pictures, the cast and the prepared assets):
 *  1. it is PAINTED on one flat key colour that appears nowhere in its body, chosen per picture — pickKey: the first of
 *     KEY_PREFER that is far enough from the subject's colours (measured on its reference picture, keying.ts rankKeys,
 *     or guessed from the words it is painted from, keyForWords), else the farthest; named in the prompt;
 *  2. the CUT is the background-removal model's (shape-based, CUTOUT_MODEL runware:109@1). The key colour only helps
 *     where the model is unsure (refineMatte): its soft band is decided by the key; a flat key patch the model kept that
 *     touches the outside or is enclosed goes; a clearly-not-background part the model dropped while it touches the
 *     figure (a hole, a white ear) is given back. Never deleted by colour alone where the model is sure of the figure;
 *  3. the EDGE is cleaned (decontaminate): the background un-mixed out of every soft pixel, the key's hue out of the rim.
 */
export const MATTE = {
  /** the model's alpha from which a pixel is surely the figure / under which surely the background */
  SURE_FG: 230,
  SURE_BG: 25,
  /** the soft band around the model's outline (px), decided with the key's help */
  BAND_PX: 2,
  /** a saturated key: this close (largest channel difference) is the key, this far surely not */
  NEAR_KEY: 60,
  FAR_KEY: 110,
  /** a plain light background (the paintings of before): this close is the paper, this far surely not */
  NEAR_PLAIN: 12,
  FAR_PLAIN: 90,
  /** a key patch is flat: its luminance's standard deviation at most this */
  FLAT_STD: 6,
  /** an enclosed key patch counts from this share of the picture */
  HOLE_MIN: 0.0006,
  /** a part given back is at most this share of the figure */
  RESTORE_MAX: 0.5,
  /** kept islands under this share of the biggest go, unless the model is sure of them */
  SPECK: 0.0004,
  /** the rim decontaminated (px in from the transparent part) */
  RIM_PX: 2,
  /** the rim's key-ness may exceed the body's own nearby by at most this */
  SPILL_SLACK: 8,
  /**
   * client 2026-12-09 (v1plus looks on the Moon chat): a soft 1-px choke after the decontamination — the outermost
   * half-transparent pixels (where the hair's grey / key-tinted fringe sits) keep only this share of their alpha
   */
  CHOKE_KEEP: 0.45,
  /** a floor shadow in a darker shade of the key (dropKeyShade): its key-ness at least this … */
  SHADE_KEYNESS: 20,
  /** … and this share of its brightest channel, in the lowest SHADE_BAND of the figure's height */
  SHADE_SHARE: 0.6,
  SHADE_BAND: 0.25,
} as const;

// --- 1. the key colour of a picture ------------------------------------------------------------------------------------

/** the keys in the order they are preferred when several are far enough (white / pink / orange / yellow → green; green → magenta or red) */
export const KEY_PREFER: KeyName[] = ['green', 'magenta', 'blue', 'cyan', 'red'];
/** a key is far enough from this clearance on (OKLab, the subject's nearest 0.1 %) */
export const KEY_COMFORT = 0.2;
/** a body colour holding the key's own channels this much over the others shares its hue (green: g − max(r, b)) … */
export const KEYISH = 40;
/** … and more than this share of such pixels makes the key not far enough */
export const KEYISH_SHARE = 0.002;

/** a saturated key's own channels and the others (green: hi [1], lo [0, 2]); null for white or grey */
export function keyChannels(K: Rgb): { hi: number[]; lo: number[] } | null {
  const m = Math.max(...K);
  const hi = [0, 1, 2].filter((c) => K[c] >= 0.6 * m);
  const lo = [0, 1, 2].filter((c) => !hi.includes(c));
  return lo.length ? { hi, lo } : null;
}
/** how much of the key's own channels a colour has over the others */
export const keyness = (v: ArrayLike<number>, o: number, ch: { hi: number[]; lo: number[] }) => Math.min(...ch.hi.map((c) => v[o + c])) - Math.max(...ch.lo.map((c) => v[o + c]));

/** a key's clearance from a subject's colours (OKLab triplets `lab`, sRGB triplets `rgb`): 0 when too much of it shares the key's hue */
export function keyishClearance(lab: Float32Array, rgb: ArrayLike<number>, key: KeyName): number {
  const ch = keyChannels(KEYS[key]);
  const n = Math.floor(rgb.length / 3);
  if (ch && n) {
    let k = 0;
    for (let i = 0; i < n; i++) if (keyness(rgb, i * 3, ch) >= KEYISH) k++;
    if (k / n > KEYISH_SHARE) return 0;
  }
  return clearanceOf(lab, KEYS[key]);
}
/** from [{key, clearance}]: the first preferred key that is far enough, else the farthest */
export function pickKey(ranked: { key: KeyName; clearance: number }[]): KeyName {
  for (const k of KEY_PREFER) {
    const r = ranked.find((x) => x.key === k);
    if (r && r.clearance >= KEY_COMFORT) return k;
  }
  return [...ranked].sort((a, b) => b.clearance - a.clearance)[0]?.key ?? 'green';
}

/** colour words of a description → sRGB (keyForWords; the twin of modelcut.py WORD_COLOURS) */
export const WORD_COLOURS: Record<string, Rgb[]> = {
  white: [[250, 250, 250]], cream: [[250, 240, 215]], pink: [[255, 170, 200]], peach: [[255, 200, 170]], orange: [[255, 150, 40]],
  yellow: [[255, 225, 60]], gold: [[225, 180, 60]], beige: [[225, 200, 160]], brown: [[140, 90, 50]], red: [[220, 40, 40]],
  salmon: [[250, 130, 110]], green: [[70, 180, 70]], mint: [[150, 230, 190]], lime: [[170, 230, 60]], olive: [[120, 130, 50]],
  teal: [[30, 150, 150]], cyan: [[40, 220, 230]], sky: [[130, 200, 245]], blue: [[50, 90, 220]], navy: [[30, 40, 110]],
  purple: [[140, 70, 190]], violet: [[150, 90, 220]], lavender: [[190, 170, 235]], magenta: [[230, 40, 200]], grey: [[150, 150, 150]],
  gray: [[150, 150, 150]], black: [[30, 30, 30]], silver: [[200, 200, 210]],
  白: [[250, 250, 250]], ピンク: [[255, 170, 200]], 桃: [[255, 170, 200]], オレンジ: [[255, 150, 40]], 橙: [[255, 150, 40]], 黄: [[255, 225, 60]],
  金: [[225, 180, 60]], 茶: [[140, 90, 50]], 赤: [[220, 40, 40]], 緑: [[70, 180, 70]], 抹茶: [[120, 160, 60]], 水色: [[130, 200, 245]],
  青: [[50, 90, 220]], 紫: [[140, 70, 190]], 黒: [[30, 30, 30]], 灰: [[150, 150, 150]], 銀: [[200, 200, 210]],
};
/** a light skin, a blush, the outlines: always in a character */
export const DEFAULT_BODY: Rgb[] = [
  [250, 235, 220],
  [255, 200, 190],
  [60, 40, 30],
];
/**
 * The key for a picture painted from words only (no reference to measure): the colours its description names, plus
 * `base` (what it always has — the kororin's takoyaki: golden brown, white mayonnaise, green aonori) and a light body
 * and dark outlines; the first preferred key far enough from all of them.
 */
export function keyForWords(text: string, base: Rgb[] = []): KeyName {
  const t = (text ?? '').toLowerCase();
  const cols: Rgb[] = [...DEFAULT_BODY, ...base];
  for (const [w, c] of Object.entries(WORD_COLOURS)) if (t.includes(w)) cols.push(...c);
  const rgb = cols.flat();
  const lab = new Float32Array(cols.length * 3);
  cols.forEach((c, i) => oklab(c[0], c[1], c[2], lab, i * 3));
  const ranked = KEY_PREFER.map((key) => {
    const ch = keyChannels(KEYS[key]);
    if (ch && cols.some((_, i) => keyness(rgb, i * 3, ch) >= KEYISH)) return { key, clearance: 0 };
    const k = oklab(...KEYS[key]);
    let min = Infinity;
    for (let i = 0; i < cols.length; i++) min = Math.min(min, Math.hypot(lab[i * 3] - k[0], lab[i * 3 + 1] - k[1], lab[i * 3 + 2] - k[2]));
    return { key, clearance: min };
  });
  return pickKey(ranked);
}
/** the kororin's own colours (a takoyaki: baked golden brown, brown sauce, white mayonnaise, green aonori) */
export const KORORIN_BASE: Rgb[] = [
  [205, 140, 60],
  [110, 60, 30],
  [250, 248, 235],
  [80, 140, 40],
];

/** the keys whose hue none of `base` shares (a kororin's green aonori rules green out) — all of them when none is left */
export function keysClearOf(base: Rgb[]): KeyName[] {
  const rgb = base.flat();
  const ok = (Object.keys(KEYS) as KeyName[]).filter((k) => {
    const ch = keyChannels(KEYS[k]);
    return !ch || !base.some((_, i) => keyness(rgb, i * 3, ch) >= KEYISH);
  });
  return ok.length ? ok : (Object.keys(KEYS) as KeyName[]);
}

// --- small raster helpers ----------------------------------------------------------------------------------------------

/** 4-connected dilation of a mask, `it` times (scipy binary_dilation's default structure) */
export function dilate(mask: Uint8Array, W: number, H: number, it = 1): Uint8Array {
  let cur = mask;
  for (let k = 0; k < it; k++) {
    const nx = cur.slice();
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (cur[i]) continue;
        if ((x > 0 && cur[i - 1]) || (x < W - 1 && cur[i + 1]) || (y > 0 && cur[i - W]) || (y < H - 1 && cur[i + W])) nx[i] = 1;
      }
    cur = nx;
  }
  return cur;
}
/** 4-connected erosion (outside the picture counts as empty) */
export function erode(mask: Uint8Array, W: number, H: number, it = 1): Uint8Array {
  const inv = new Uint8Array(mask.length);
  for (let i = 0; i < mask.length; i++) inv[i] = mask[i] ? 0 : 1;
  // the border is empty: a 1-px empty frame around it
  const W2 = W + 2;
  const H2 = H + 2;
  const big = new Uint8Array(W2 * H2).fill(1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) big[(y + 1) * W2 + x + 1] = inv[y * W + x];
  const d = dilate(big, W2, H2, it);
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + x] = d[(y + 1) * W2 + x + 1] ? 0 : 1;
  return out;
}
/** 4-connected components: labels (0 = not in the mask) and each one's size */
export function label(mask: Uint8Array, W: number, H: number): { lab: Int32Array; sizes: number[] } {
  const lab = new Int32Array(W * H);
  const sizes: number[] = [0];
  const stack: number[] = [];
  let n = 0;
  for (let s = 0; s < W * H; s++) {
    if (!mask[s] || lab[s]) continue;
    n++;
    let size = 0;
    lab[s] = n;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      size++;
      const x = i % W;
      const go = (j: number) => {
        if (mask[j] && !lab[j]) {
          lab[j] = n;
          stack.push(j);
        }
      };
      if (x > 0) go(i - 1);
      if (x < W - 1) go(i + 1);
      if (i >= W) go(i - W);
      if (i < W * (H - 1)) go(i + W);
    }
    sizes.push(size);
  }
  return { lab, sizes };
}
/** 8-connected (chessboard) distance of every pixel to the nearest pixel NOT in `mask` (0 outside it), capped at `cap` */
export function inwardDistance(mask: Uint8Array, W: number, H: number, cap: number): Uint8Array {
  const d = new Uint8Array(W * H).fill(255);
  // a multi-source BFS: the pixels outside the mask at 0, the mask's pixels on the picture's edge at 1
  const q = new Int32Array(W * H);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < W * H; i++) if (!mask[i]) (d[i] = 0), (q[tail++] = i);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (d[i] === 255 && (x === 0 || y === 0 || x === W - 1 || y === H - 1)) (d[i] = 1), (q[tail++] = i);
    }
  while (head < tail) {
    const i = q[head++];
    if (d[i] >= cap) continue;
    const x = i % W;
    const y = (i / W) | 0;
    // 8-connected (chessboard): a pixel two steps in along a diagonal is two pixels in, as it looks
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if ((!dx && !dy) || xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx;
        if (d[j] !== 255) continue;
        d[j] = d[i] + 1;
        q[tail++] = j;
      }
  }
  return d;
}
/** a separable Gaussian blur of one float channel (edges repeat) */
export function gaussian(v: Float32Array, W: number, H: number, sigma: number): Float32Array {
  const r = Math.max(1, Math.ceil(sigma * 3));
  const k = new Float32Array(2 * r + 1);
  let s = 0;
  for (let i = -r; i <= r; i++) s += k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma));
  for (let i = 0; i < k.length; i++) k[i] /= s;
  const t = new Float32Array(W * H);
  const o = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let a = 0;
      for (let i = -r; i <= r; i++) a += v[y * W + Math.min(W - 1, Math.max(0, x + i))] * k[i + r];
      t[y * W + x] = a;
    }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let a = 0;
      for (let i = -r; i <= r; i++) a += t[Math.min(H - 1, Math.max(0, y + i)) * W + x] * k[i + r];
      o[y * W + x] = a;
    }
  return o;
}

const distOf = (px: ArrayLike<number>, i: number, bg: Rgb) => Math.max(Math.abs(px[i * 4] - bg[0]), Math.abs(px[i * 4 + 1] - bg[1]), Math.abs(px[i * 4 + 2] - bg[2]));
/** a saturated key colour (green, magenta, …), not a plain light paper */
export const isChroma = (bg: Rgb) => Math.max(...bg) - Math.min(...bg) >= 120;

// --- 2. the cut: the model's shape, refined with the key ---------------------------------------------------------------

export interface MatteInfo {
  chroma: boolean;
  bg: Rgb;
  /** pixels the model kept that the key cleared (a gap, a lump of background) */
  cleared: number;
  /** pixels the model dropped that were given back (a hole in the body, a lost part) */
  restored: number;
  /** enclosed key gaps cleared */
  holes: number;
  /** share of the rim still of the background's colour after the cut (0 = clean) */
  fringe: number;
  /** pixels of pale fabric the model left see-through that were made solid again (fixOverUnmix a) */
  overunmix?: number;
}

/**
 * The matte (alpha 0..1) of a painting (`px` RGBA, its colours) from the model's alpha (`m`, one byte a pixel, the same
 * grid), with the key's help; `bg` the background it was painted on (measured on the border).
 */
export function refineMatte(px: Uint8Array, W: number, H: number, m: Uint8Array, bg: Rgb): { alpha: Float32Array; info: Omit<MatteInfo, 'fringe'> } {
  const N = W * H;
  const M = MATTE;
  const chroma = isChroma(bg);
  const nearT = chroma ? M.NEAR_KEY : M.NEAR_PLAIN;
  const farT = chroma ? M.FAR_KEY : M.FAR_PLAIN;
  const d = new Float32Array(N);
  const lum = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    d[i] = distOf(px, i, bg);
    lum[i] = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 3;
  }
  const near = new Uint8Array(N);
  for (let i = 0; i < N; i++) near[i] = d[i] <= nearT ? 1 : 0;
  if (!chroma) {
    // on white: a near-paper pixel with an outline across it is not the paper
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!near[i]) continue;
        const L = (xx: number, yy: number) => lum[Math.min(H - 1, Math.max(0, yy)) * W + Math.min(W - 1, Math.max(0, xx))];
        const gx = L(x + 1, y - 1) + 2 * L(x + 1, y) + L(x + 1, y + 1) - L(x - 1, y - 1) - 2 * L(x - 1, y) - L(x - 1, y + 1);
        const gy = L(x - 1, y + 1) + 2 * L(x, y + 1) + L(x + 1, y + 1) - L(x - 1, y - 1) - 2 * L(x, y - 1) - L(x + 1, y - 1);
        if (Math.hypot(gx, gy) >= 60) near[i] = 0;
      }
  }
  const fg = new Uint8Array(N);
  const sureFg = new Uint8Array(N);
  const sureBg = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    fg[i] = m[i] > 127 ? 1 : 0;
    sureFg[i] = m[i] >= M.SURE_FG ? 1 : 0;
    sureBg[i] = m[i] <= M.SURE_BG ? 1 : 0;
  }
  const inner = erode(fg, W, H, M.BAND_PX);
  const edge = new Uint8Array(N);
  for (let i = 0; i < N; i++) edge[i] = fg[i] && !inner[i] ? 1 : 0;
  const edgeWide = dilate(edge, W, H, M.BAND_PX);
  const band = new Uint8Array(N);
  for (let i = 0; i < N; i++) band[i] = (!sureFg[i] && !sureBg[i]) || edgeWide[i] ? 1 : 0;

  // a. clear: near-key pixels the model is unsure of that the outside reaches through near-key pixels
  const path = new Uint8Array(N);
  for (let i = 0; i < N; i++) path[i] = near[i] || sureBg[i] ? 1 : 0;
  const pl = label(path, W, H);
  const reaches = new Uint8Array(pl.sizes.length);
  for (let i = 0; i < N; i++) {
    const x = i % W;
    const y = (i / W) | 0;
    if (pl.lab[i] && (sureBg[i] || x === 0 || y === 0 || x === W - 1 || y === H - 1)) reaches[pl.lab[i]] = 1;
  }
  const clear = new Uint8Array(N);
  // (on white only where the model itself is unsure: a white body's rim touching the paper is the model's call)
  for (let i = 0; i < N; i++) if ((chroma ? band[i] : !sureFg[i]) && near[i] && reaches[pl.lab[i]]) clear[i] = 1;
  let holes = 0;
  if (chroma) {
    // … and on a saturated key (nothing of the body is that colour): a flat key patch the model kept — touching the
    // outside (a lump of background beside an arm) or enclosed and big enough (the gap between an arm and the body)
    const kp = new Uint8Array(N);
    for (let i = 0; i < N; i++) kp[i] = near[i] && fg[i] ? 1 : 0;
    const kl = label(kp, W, H);
    const n = kl.sizes.length - 1;
    if (n) {
      const s1 = new Float64Array(n + 1);
      const s2 = new Float64Array(n + 1);
      const touch = new Uint8Array(n + 1);
      const out = new Uint8Array(N);
      for (let i = 0; i < N; i++) out[i] = fg[i] ? 0 : 1;
      const outGrown = dilate(out, W, H, 1);
      for (let i = 0; i < N; i++) {
        const k = kl.lab[i];
        if (!k) continue;
        s1[k] += lum[i];
        s2[k] += lum[i] * lum[i];
        if (outGrown[i]) touch[k] = 1;
      }
      const take = new Uint8Array(n + 1);
      for (let k = 1; k <= n; k++) {
        const a = kl.sizes[k];
        const mean = s1[k] / a;
        const std = Math.sqrt(Math.max(0, s2[k] / a - mean * mean));
        if (std <= M.FLAT_STD && (touch[k] || a >= M.HOLE_MIN * N)) {
          take[k] = 1;
          if (!touch[k]) holes++;
        }
      }
      for (let i = 0; i < N; i++) if (take[kl.lab[i]]) clear[i] = 1;
    }
  }
  let cleared = 0;
  for (let i = 0; i < N; i++) if (clear[i] && fg[i]) cleared++;

  // b. give back: clearly-not-background parts the model is sure it dropped that touch its figure and never the
  // picture's border (a hole punched in the body, a white ear on white) — at most RESTORE_MAX of the figure each
  const lost = new Uint8Array(N);
  for (let i = 0; i < N; i++) lost[i] = sureBg[i] && d[i] >= farT ? 1 : 0;
  const ll = label(lost, W, H);
  const restore = new Uint8Array(N);
  let restored = 0;
  if (ll.sizes.length > 1) {
    let body = 0;
    for (let i = 0; i < N; i++) body += fg[i];
    const notBg = new Uint8Array(N);
    for (let i = 0; i < N; i++) notBg[i] = sureBg[i] ? 0 : 1;
    const nearFig = dilate(notBg, W, H, 2);
    const onBorder = new Uint8Array(ll.sizes.length);
    const touching = new Uint8Array(ll.sizes.length);
    for (let i = 0; i < N; i++) {
      const k = ll.lab[i];
      if (!k) continue;
      const x = i % W;
      const y = (i / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) onBorder[k] = 1;
      if (nearFig[i]) touching[k] = 1;
    }
    for (let i = 0; i < N; i++) {
      const k = ll.lab[i];
      if (k && touching[k] && !onBorder[k] && ll.sizes[k] <= M.RESTORE_MAX * Math.max(body, 1)) {
        restore[i] = 1;
        restored++;
      }
    }
  }

  // c. the alpha: the model's, cleared / given back; in the band the key decides how much of it is mixed in
  const a = new Float32Array(N);
  for (let i = 0; i < N; i++) a[i] = restore[i] ? 1 : clear[i] ? 0 : m[i] / 255;
  const shapeSrc = new Uint8Array(N);
  for (let i = 0; i < N; i++) shapeSrc[i] = fg[i] || restore[i] ? 1 : 0;
  const shape = dilate(shapeSrc, W, H, M.BAND_PX);
  const grown = dilate(restore, W, H, M.BAND_PX);
  for (let i = 0; i < N; i++) {
    const ka = Math.min(1, Math.max(0, (d[i] - nearT) / (farT - nearT)));
    // on a key nothing of the body shares: how much key a band pixel holds is its alpha (inside the model's shape only)
    if (chroma) {
      if (band[i] && !clear[i] && shape[i]) a[i] = ka;
    }
    // on white a white body is near the paper: where the model is sure, its alpha stays; at its outline, where it is
    // unsure, the paper's own colour caps it (no white halo beside a thin string); a given-back part's rim fades by colour
    else if (edgeWide[i] && !sureFg[i] && !restore[i]) a[i] = Math.min(a[i], ka);
    else if (grown[i] && !restore[i] && !fg[i]) a[i] = Math.max(a[i], ka);
  }

  // d. specks the model was not sure of go
  const solid = new Uint8Array(N);
  for (let i = 0; i < N; i++) solid[i] = a[i] > 0.04 ? 1 : 0;
  const sl = label(solid, W, H);
  if (sl.sizes.length > 2) {
    const big = Math.max(...sl.sizes);
    const sure = new Uint8Array(sl.sizes.length);
    for (let i = 0; i < N; i++) if (sl.lab[i] && m[i] >= M.SURE_FG) sure[sl.lab[i]] = 1;
    for (let i = 0; i < N; i++) {
      const k = sl.lab[i];
      if (k && sl.sizes[k] < M.SPECK * big && !sure[k]) a[i] = 0;
    }
  }
  return { alpha: a, info: { chroma, bg, cleared, restored, holes } };
}

// --- 3. the edge: no background colour left ----------------------------------------------------------------------------

/**
 * The painting's colours (`px`, changed in place: RGB) with the background un-mixed out of every soft or rim pixel; the
 * key's hue out of the rim (never more key-ness than the body's own colour nearby); a rim pixel still of the key's colour
 * takes the body's nearby colour (or goes, when there is none). `alpha` may be lowered (returned).
 */
export function decontaminate(px: Uint8Array, alpha: Float32Array, W: number, H: number, bg: Rgb): Float32Array {
  const N = W * H;
  const M = MATTE;
  const chroma = isChroma(bg);
  const farT = chroma ? M.FAR_KEY : M.FAR_PLAIN;
  const a = alpha.slice();
  const solidish = new Uint8Array(N);
  for (let i = 0; i < N; i++) solidish[i] = a[i] >= 0.5 ? 1 : 0;
  const din = inwardDistance(solidish, W, H, M.RIM_PX + 2);
  const rim = new Uint8Array(N);
  for (let i = 0; i < N; i++) rim[i] = a[i] > 0 && (a[i] < 0.999 || din[i] <= M.RIM_PX + 1) ? 1 : 0;
  const sure = new Float32Array(N);
  for (let i = 0; i < N; i++) sure[i] = a[i] >= 0.999 && distOf(px, i, bg) >= farT * 0.6 && !rim[i] ? 1 : 0;
  // the body's colour near each rim pixel: a masked blur of the sure pixels (σ 2, then σ 5 where none is that near)
  const ref = new Float32Array(N * 3);
  const got = new Uint8Array(N);
  for (const s of [2, 5]) {
    const w = gaussian(sure, W, H, s);
    const cs = [0, 1, 2].map((c) => {
      const v = new Float32Array(N);
      for (let i = 0; i < N; i++) v[i] = px[i * 4 + c] * sure[i];
      return gaussian(v, W, H, s);
    });
    for (let i = 0; i < N; i++)
      if (!got[i] && w[i] > 1e-3) {
        for (let c = 0; c < 3; c++) ref[i * 3 + c] = cs[c][i] / w[i];
        got[i] = 1;
      }
  }
  const ch = chroma ? keyChannels(bg) : null;
  const nearT = M.NEAR_KEY;
  const col = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    if (!rim[i]) continue;
    // un-mix: I = a·F + (1 − a)·K → F
    for (let c = 0; c < 3; c++) col[c] = px[i * 4 + c];
    if (a[i] < M.SURE_FG / 255 && got[i]) {
      // where the model's soft edge is wider than the paint's own (its alpha over-estimates), the pixel's place on the
      // line from the background to the body's colour nearby is its coverage: it may only LOWER the model's alpha
      let dot = 0;
      let l2 = 0;
      for (let c = 0; c < 3; c++) {
        const f = ref[i * 3 + c] - bg[c];
        dot += (px[i * 4 + c] - bg[c]) * f;
        l2 += f * f;
      }
      if (l2 >= 40 * 40) {
        const est = Math.min(1, Math.max(0, dot / l2));
        if (est < a[i]) a[i] = est < 0.02 ? 0 : est;
      }
    }
    if (a[i] > 0 && a[i] < 0.999) {
      const aa = Math.max(a[i], 0.05);
      for (let c = 0; c < 3; c++) col[c] = Math.min(255, Math.max(0, (px[i * 4 + c] - (1 - a[i]) * bg[c]) / aa));
    }
    if (ch) {
      const allow = (got[i] ? keyness(ref, i * 3, ch) : 0) + M.SPILL_SLACK;
      const k = keyness(col, 0, ch);
      if (k > allow) for (const c of ch.hi) col[c] -= k - allow;
      // still the key's colour: the body's own (or nothing)
      if (Math.max(Math.abs(col[0] - bg[0]), Math.abs(col[1] - bg[1]), Math.abs(col[2] - bg[2])) <= nearT) {
        if (got[i]) for (let c = 0; c < 3; c++) col[c] = ref[i * 3 + c];
        else a[i] = 0;
      }
    }
    for (let c = 0; c < 3; c++) px[i * 4 + c] = Math.round(Math.min(255, Math.max(0, col[c])));
  }
  return a;
}

/** the share of the outer rim (RIM_PX, alpha ≥ 0.5) still of the background's colour — 0 is clean */
export function fringeLeft(px: Uint8Array, alpha: ArrayLike<number>, W: number, H: number, bg: Rgb): number {
  const N = W * H;
  const solid = new Uint8Array(N);
  for (let i = 0; i < N; i++) solid[i] = alpha[i] >= 0.5 ? 1 : 0;
  const din = inwardDistance(solid, W, H, MATTE.RIM_PX);
  const nearT = isChroma(bg) ? MATTE.NEAR_KEY : MATTE.NEAR_PLAIN;
  let rim = 0;
  let bad = 0;
  for (let i = 0; i < N; i++) {
    if (!solid[i] || din[i] > MATTE.RIM_PX) continue;
    rim++;
    if (distOf(px, i, bg) <= nearT) bad++;
  }
  return rim ? bad / rim : 0;
}

/**
 * The whole cut on raw RGBA pixels (changed in place: colours and alpha): the model's alpha `m` refined with the key
 * (refineMatte), the edge decontaminated. `bg`: the background painted on (measured on the border by the caller).
 */
/**
 * client 2026-12-09: a soft 1-px choke — a partly transparent pixel that touches a (nearly) transparent neighbour is the
 * very rim, where a fringe of the key or of the grey un-mix survives the decontamination; it keeps only CHOKE_KEEP of
 * its alpha. Solid pixels and the inside are untouched, so thin solid lines (1-px strands of hair at full alpha) stay.
 */
export function chokeRim(alpha: Float32Array, W: number, H: number, keep: number = MATTE.CHOKE_KEEP): Float32Array {
  const out = alpha.slice();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const v = alpha[i];
      if (v <= 0.02 || v >= 0.98) continue;
      let open = false;
      for (let dy = -1; dy <= 1 && !open; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H || alpha[yy * W + xx] < 0.05) {
            open = true;
            break;
          }
        }
      if (open) out[i] = v * keep;
    }
  return out;
}

/**
 * client 2026-12-09: a floor shadow painted in a darker shade of the key (a dark-green blot at the feet) that the model
 * kept as figure goes — pixels in the lowest SHADE_BAND of the figure whose hue is the key's (key-ness at least
 * SHADE_KEYNESS and SHADE_SHARE of their brightest channel), reached from the transparent part through such pixels.
 * `px`: RGBA (the decontaminated colours). A plain (non-key) background changes nothing.
 */
export function dropKeyShade(px: Uint8Array, alpha: Float32Array, W: number, H: number, bg: Rgb): Float32Array {
  const ch = isChroma(bg) ? keyChannels(bg) : null;
  if (!ch) return alpha;
  let top = -1;
  let bot = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (alpha[y * W + x] > 0.5) {
        if (top < 0) top = y;
        bot = y;
        break;
      }
  if (top < 0) return alpha;
  const y0 = Math.floor(bot - MATTE.SHADE_BAND * (bot - top));
  const cand = new Uint8Array(W * H);
  let any = false;
  for (let y = Math.max(0, y0); y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (alpha[i] <= 0.02) continue;
      const k = keyness(px, i * 4, ch);
      const mx = Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
      if (k >= MATTE.SHADE_KEYNESS && k >= MATTE.SHADE_SHARE * mx) {
        cand[i] = 1;
        any = true;
      }
    }
  if (!any) return alpha;
  const out = alpha.slice();
  const stack: number[] = [];
  const open = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || alpha[y * W + x] < 0.05;
  for (let i = 0; i < W * H; i++) {
    if (!cand[i]) continue;
    const x = i % W;
    const y = (i - x) / W;
    let edge = false;
    for (let dy = -1; dy <= 1 && !edge; dy++) for (let dx = -1; dx <= 1; dx++) if (open(x + dx, y + dy)) { edge = true; break; }
    if (edge) {
      cand[i] = 2;
      stack.push(i);
    }
  }
  while (stack.length) {
    const i = stack.pop()!;
    out[i] = 0;
    const x = i % W;
    const y = (i - x) / W;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx;
        if (cand[j] === 1) {
          cand[j] = 2;
          stack.push(j);
        }
      }
  }
  return out;
}

export function matteCut(px: Uint8Array, W: number, H: number, m: Uint8Array, bg: Rgb): MatteInfo {
  const raw = px.slice();
  const r = refineMatte(px, W, H, m, bg);
  const a = chokeRim(dropKeyShade(px, decontaminate(px, r.alpha, W, H, bg), W, H, bg), W, H);
  for (let i = 0; i < W * H; i++) px[i * 4 + 3] = Math.round(Math.min(1, Math.max(0, a[i])) * 255);
  const fixed = fixOverUnmix(raw, px, W, H, bg);
  const af = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) af[i] = px[i * 4 + 3] / 255;
  return { ...r.info, fringe: fringeLeft(px, af, W, H, bg), overunmix: fixed };
}

// --- 4. the pale fabric the key un-mix pushed to the key's opposite ---------------------------------------------------

/** the key a picture was painted on: the nearest pure key to its border colour, or null for no flat key (modelcut.py picture_key) */
export function keyOfBorder(bg: Rgb): KeyName | null {
  let best: KeyName | null = null;
  let bd = Infinity;
  for (const k of Object.keys(KEYS) as KeyName[]) {
    const K = KEYS[k];
    const d = (K[0] - bg[0]) ** 2 + (K[1] - bg[1]) ** 2 + (K[2] - bg[2]) ** 2;
    if (d < bd) (bd = d), (best = k);
  }
  return bd <= 160 ** 2 ? best : null;
}

/** the exact Euclidean distance of every pixel in `mask` to the nearest pixel NOT in it (0 outside; the picture's edge is not "outside"; scipy distance_transform_edt) */
export function edt(mask: Uint8Array, W: number, H: number): Float32Array {
  const INF = 1e20;
  const f = new Float64Array(Math.max(W, H));
  const d1 = new Float64Array(Math.max(W, H));
  const v = new Int32Array(Math.max(W, H));
  const z = new Float64Array(Math.max(W, H) + 1);
  const g = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) g[i] = mask[i] ? INF : 0;
  // Felzenszwalb & Huttenlocher: the squared distance along each column, then each row
  const pass = (n: number, get: (k: number) => number, set: (k: number, x: number) => void) => {
    for (let q = 0; q < n; q++) f[q] = get(q);
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < n; q++) {
      let sx = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (sx <= z[k]) {
        k--;
        sx = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = sx;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      d1[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
    for (let q = 0; q < n; q++) set(q, d1[q]);
  };
  for (let x = 0; x < W; x++) pass(H, (y) => g[y * W + x], (y, val) => (g[y * W + x] = val));
  for (let y = 0; y < H; y++) pass(W, (x) => g[y * W + x], (x, val) => (g[y * W + x] = val));
  const out = new Float32Array(W * H);
  // no pixel outside the mask at all: every pixel infinitely far (scipy gives the distance to the picture's corner-free inf too)
  for (let i = 0; i < W * H; i++) out[i] = g[i] >= INF / 2 ? Infinity : Math.sqrt(g[i]);
  return out;
}

/**
 * Client 2026-12-01 (the gacha sheets' fix_overunmix, scripts/look-lab/gacha-sheets.py; the twin of modelcut.py
 * fix_overunmix): the model's mask leaves light fabric (a white robe, a pale bunny ear) partly transparent deep inside
 * the figure, and un-mixing the key out of those pixels swings them to the key's opposite (green on a magenta key) — a
 * green, see-through patch. On the cut (`px`, RGBA, changed in place) with the painting (`raw`, RGBA):
 *  a) inside the figure (> 3 px from the outline) a pixel whose painted colour has none of the key in it is the figure:
 *     its own painted colour, solid;
 *  b) in the outline band (≤ 4 px) the cut's colour may not swing further from the key than the body's own colour
 *     nearby (so a green costume on magenta stays green);
 *  c) the outermost pixels un-mixed off-hue (a dark-red ink line on magenta, olive hair strands on green) take the
 *     colour just inside them (3–6 px in) at their own lightness.
 * Returns how many pixels a) made solid again. Nothing happens on a picture without a flat key.
 */
export function fixOverUnmix(raw: Uint8Array, px: Uint8Array, W: number, H: number, bg: Rgb): number {
  const key = keyOfBorder(bg);
  if (!key) return 0;
  const ch = keyChannels(KEYS[key])!;
  const N = W * H;
  const kn = (v: ArrayLike<number>, o: number) => keyness(v, o, ch);
  const out = new Float32Array(N * 4);
  for (let i = 0; i < N * 4; i++) out[i] = px[i];
  const fg = new Uint8Array(N);
  for (let i = 0; i < N; i++) fg[i] = out[i * 4 + 3] > 8 ? 1 : 0;
  let dist = edt(fg, W, H);
  const rk = new Float32Array(N);
  for (let i = 0; i < N; i++) rk[i] = kn(raw, i * 4);
  // a) solid again where the painting itself has no key
  let deep = 0;
  for (let i = 0; i < N; i++) {
    const a = out[i * 4 + 3];
    if (dist[i] > 3 && a > 8 && a < 255 && rk[i] < 12) {
      for (let c = 0; c < 3; c++) out[i * 4 + c] = raw[i * 4 + c];
      out[i * 4 + 3] = 255;
      deep++;
    }
  }
  // b) the body's own key-ness nearby (solid pixels well inside), the floor for the band
  const sure = new Float32Array(N);
  const sk = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    sure[i] = out[i * 4 + 3] >= 254 && dist[i] > 4 ? 1 : 0;
    sk[i] = sure[i] ? rk[i] : 0;
  }
  const wsum = gaussian(sure, W, H, 6);
  const ksum = gaussian(sk, W, H, 6);
  for (let i = 0; i < N; i++) {
    if (!(out[i * 4 + 3] > 8 && dist[i] <= 4)) continue;
    const ref = wsum[i] > 1e-3 ? ksum[i] / Math.max(wsum[i], 1e-3) : 0;
    const floor = Math.min(ref, 0) - 8;
    const k = kn(out, i * 4);
    if (k < floor) for (const c of ch.lo) out[i * 4 + c] -= floor - k;
  }
  for (let i = 0; i < N * 4; i++) out[i] = Math.min(255, Math.max(0, out[i]));
  // c) the outermost pixels un-mixed off-hue take the colour just inside them, at their own lightness
  for (let i = 0; i < N; i++) fg[i] = out[i * 4 + 3] > 8 ? 1 : 0;
  dist = edt(fg, W, H);
  const ring = new Float32Array(N);
  for (let i = 0; i < N; i++) ring[i] = dist[i] > 3 && dist[i] <= 6 && out[i * 4 + 3] >= 254 ? 1 : 0;
  const inner = new Float32Array(N * 3);
  const got = new Uint8Array(N);
  for (const s of [2, 5]) {
    const ws = gaussian(ring, W, H, s);
    const cs = [0, 1, 2].map((c) => {
      const v = new Float32Array(N);
      for (let i = 0; i < N; i++) v[i] = out[i * 4 + c] * ring[i];
      return gaussian(v, W, H, s);
    });
    for (let i = 0; i < N; i++)
      if (ws[i] > 1e-3 && !got[i]) {
        for (let c = 0; c < 3; c++) inner[i * 3 + c] = cs[c][i] / ws[i];
        got[i] = 1;
      }
  }
  const L = [0, 0, 0];
  const R = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    if (!(out[i * 4 + 3] > 8 && dist[i] <= 2.5 && got[i])) continue;
    oklab(out[i * 4], out[i * 4 + 1], out[i * 4 + 2], L);
    oklab(inner[i * 3], inner[i * 3 + 1], inner[i * 3 + 2], R);
    const cp = Math.hypot(L[1], L[2]);
    const cr = Math.hypot(R[1], R[2]);
    const dh = Math.abs((((Math.atan2(L[2], L[1]) - Math.atan2(R[2], R[1]) + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);
    if (!(cp > 0.04 && (dh > 0.6 || cr < 0.03) && cp > cr * 0.6)) continue;
    const sc = Math.min(1, Math.max(0, L[0] / Math.max(R[0], 1e-3)));
    const rgb = fromOklab(L[0], R[1] * sc, R[2] * sc);
    for (let c = 0; c < 3; c++) out[i * 4 + c] = rgb[c];
  }
  for (let i = 0; i < N * 4; i++) px[i] = Math.round(Math.min(255, Math.max(0, out[i])));
  return deep;
}

/** how much of the model's sure figure a cut lost (the check of the cut-outs of before; modelcut.py damage) */
export function damage(alpha: ArrayLike<number>, m: ArrayLike<number>, W: number, H: number): { lost: number; parts: number } {
  const N = W * H;
  const sure = new Uint8Array(N);
  for (let i = 0; i < N; i++) sure[i] = m[i] >= MATTE.SURE_FG ? 1 : 0;
  const core = erode(sure, W, H, 3);
  const lost = new Uint8Array(N);
  let body = 0;
  let n = 0;
  for (let i = 0; i < N; i++) {
    body += sure[i];
    if (core[i] && alpha[i] < 128) (lost[i] = 1), n++;
  }
  return { lost: n / Math.max(1, body), parts: label(lost, W, H).sizes.length - 1 };
}
