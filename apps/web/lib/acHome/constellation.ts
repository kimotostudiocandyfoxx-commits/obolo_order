/**
 * Jupiter's portrait form (client 2026-12-11): a member's outline as a constellation — no extra picture is made. The
 * outline comes from the persona's own transparent picture: on a few rows, its leftmost and rightmost solid pixel, down
 * the left side and back up the right, the head's top between them.
 */
export type StarLine = { aspect: number; points: [number, number][] };

/** the outline's stars from an alpha mask (w × h, row by row), as fractions of the picture */
export function outlineStars(alpha: ArrayLike<number>, w: number, h: number, rows = 12, solid = 60): [number, number][] {
  const edges: { y: number; l: number; r: number }[] = [];
  let top = -1;
  for (let y = 0; y < h && top < 0; y++) for (let x = 0; x < w; x++) if (alpha[y * w + x] > solid) (top = y), (x = w);
  if (top < 0) return [];
  let headX = w / 2;
  for (let x = 0; x < w; x++) if (alpha[top * w + x] > solid) (headX = x), (x = w);
  for (let i = 0; i < rows; i++) {
    const y = Math.min(h - 1, Math.round(top + ((h - 1 - top) * (i + 1)) / rows));
    let l = -1;
    let r = -1;
    for (let x = 0; x < w; x++)
      if (alpha[y * w + x] > solid) {
        if (l < 0) l = x;
        r = x;
      }
    if (l >= 0) edges.push({ y, l, r });
  }
  const pts: [number, number][] = [[headX / w, top / h]];
  for (const e of edges) pts.push([e.l / w, e.y / h]);
  for (const e of [...edges].reverse()) if (e.r - e.l > 2) pts.push([e.r / w, e.y / h]);
  return pts;
}

const cache = new Map<string, Promise<StarLine>>();

/** a picture's constellation (measured once per picture on a small canvas) */
export function constellationOf(src: string): Promise<StarLine> {
  const hit = cache.get(src);
  if (hit) return hit;
  const p = new Promise<StarLine>((done) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const h = 96;
      const w = Math.max(8, Math.round((img.naturalWidth / Math.max(1, img.naturalHeight)) * h));
      try {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true });
        if (!g) return done({ aspect: w / h, points: [] });
        g.drawImage(img, 0, 0, w, h);
        const d = g.getImageData(0, 0, w, h).data;
        const a = new Uint8Array(w * h);
        for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
        done({ aspect: w / h, points: outlineStars(a, w, h) });
      } catch {
        done({ aspect: w / h, points: [] });
      }
    };
    img.onerror = () => done({ aspect: 0.6, points: [] });
    img.src = src;
  });
  cache.set(src, p);
  return p;
}
