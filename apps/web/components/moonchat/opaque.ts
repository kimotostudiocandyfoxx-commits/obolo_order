'use client';

import { useEffect, useState } from 'react';

/** where a picture's opaque pixels end (fractions of its height), so the figure's FEET — not the bottom of a transparent margin — stand on the floor line */
const cache = new Map<string, number>();
export const FEET_DEFAULT = 0.98;
export function useFeetFrac(url: string): number {
  const [f, setF] = useState(cache.get(url) ?? FEET_DEFAULT);
  useEffect(() => {
    const hit = cache.get(url);
    if (hit !== undefined) { setF(hit); return; }
    if (!url) return;
    let dead = false;
    const im = new Image();
    im.onload = () => {
      try {
        const W = 64;
        const H = Math.max(1, Math.round((im.naturalHeight / im.naturalWidth) * W));
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const g = cv.getContext('2d', { willReadFrequently: true });
        if (!g) return;
        g.drawImage(im, 0, 0, W, H);
        const d = g.getImageData(0, 0, W, H).data;
        let y1 = -1;
        for (let y = H - 1; y >= 0 && y1 < 0; y--) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 40) { y1 = y; break; }
        if (y1 < 0) return;
        const r = (y1 + 1) / H;
        cache.set(url, r);
        if (!dead) setF(r);
      } catch { /* the default stays */ }
    };
    im.src = url;
    return () => { dead = true; };
  }, [url]);
  return f;
}
