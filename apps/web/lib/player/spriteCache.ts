/**
 * Pre-scaled sprites (client 2026-12-08: 「旅の重くてカタカタする部分」).
 *
 * Drawing a big decoded picture (a 1024 px island, a boat) scaled down into a canvas every frame makes the browser
 * resample all of its pixels every frame; on a phone that was most of a ride's frame. `scaled()` keeps a copy of the
 * picture already at the size it is drawn (in device pixels, in ~20 % steps so a gently pulsing or approaching size seldom rebuilds),
 * and the frame draws that copy nearly 1:1.
 */

type Entry = { c: HTMLCanvasElement; used: number };

const store = new WeakMap<object, Map<string, Entry>>();
const STEP = 1.2;
const MAX_PER_IMAGE = 8;
let clock = 0;
/** at most one new copy per ~frame: an approaching crowd of pictures never makes a burst of copies in one frame */
let builtAt = 0;
const BUILD_GAP_MS = 14;

/** a size snapped up to the next ~20 % step, so nearby sizes share one copy */
export function bucket(px: number): number {
  if (px <= 8) return 8;
  const n = Math.ceil(Math.log(px / 8) / Math.log(STEP));
  return Math.round(8 * STEP ** n);
}

function sourceSize(img: CanvasImageSource): [number, number] {
  const a = img as HTMLImageElement & HTMLCanvasElement & ImageBitmap;
  const w = a.naturalWidth || a.width || 0;
  const h = a.naturalHeight || a.height || 0;
  return [w, h];
}

/**
 * the picture at (about) dw × dh device pixels; the original when it is already that small, not loaded yet, or when
 * no canvas can be made (server)
 */
export function scaled(img: CanvasImageSource | null | undefined, dw: number, dh: number): CanvasImageSource | null {
  if (!img) return null;
  const [sw, sh] = sourceSize(img);
  if (!sw || !sh || typeof document === 'undefined') return img;
  const bw = Math.min(sw, bucket(dw));
  const bh = Math.max(1, Math.round((bw / sw) * sh));
  // drawing at most ~1.5× down needs no copy
  if (bw * 1.5 >= sw && dh * 1.5 >= sh) return img;
  let m = store.get(img as object);
  if (!m) {
    m = new Map();
    store.set(img as object, m);
  }
  const key = `${bw}x${bh}`;
  clock++;
  const hit = m.get(key);
  if (hit) {
    hit.used = clock;
    return hit.c;
  }
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  if (now - builtAt < BUILD_GAP_MS) return img;
  builtAt = now;
  const c = document.createElement('canvas');
  c.width = bw;
  c.height = bh;
  const g = c.getContext('2d');
  if (!g) return img;
  g.imageSmoothingQuality = 'high';
  try {
    g.drawImage(img, 0, 0, bw, bh);
  } catch {
    return img;
  }
  m.set(key, { c, used: clock });
  if (m.size > MAX_PER_IMAGE) {
    let oldK = '';
    let oldU = Infinity;
    for (const [k, e] of m) if (e.used < oldU) ((oldU = e.used), (oldK = k));
    m.delete(oldK);
  }
  return c;
}
