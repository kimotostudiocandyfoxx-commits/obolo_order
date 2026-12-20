'use client';

import { useEffect, useState } from 'react';
import type { ArtBox } from '@/lib/moonchat/layout';

/**
 * where a picture's opaque pixels begin and end (fractions of its height): the FEET — not the bottom of a transparent margin — stand on the floor line, and the hair top is
 * the figure's top (the 3D -> 2D alignment, lib/moonchat/layout.ts alignedFigure). Measured once per picture and cached: `measureArt` lets the caller have it BEFORE mounting.
 */
const cache = new Map<string, ArtBox>();
export const FEET_DEFAULT = 0.98;
export const ART_DEFAULT: ArtBox = { top: 0.02, feet: FEET_DEFAULT };
export const cachedArt = (url: string): ArtBox | undefined => cache.get(url);
export function measureArt(url: string): Promise<ArtBox> {
  const hit = cache.get(url);
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve) => {
    if (!url || typeof Image === 'undefined') return resolve(ART_DEFAULT);
    const im = new Image();
    im.onload = () => {
      try {
        const W = 96;
        const H = Math.max(1, Math.round((im.naturalHeight / im.naturalWidth) * W));
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const g = cv.getContext('2d', { willReadFrequently: true });
        if (!g) return resolve(ART_DEFAULT);
        g.drawImage(im, 0, 0, W, H);
        const d = g.getImageData(0, 0, W, H).data;
        const row = (y: number) => { for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 40) return true; return false; };
        let y0 = -1, y1 = -1;
        for (let y = 0; y < H && y0 < 0; y++) if (row(y)) y0 = y;
        for (let y = H - 1; y >= 0 && y1 < 0; y--) if (row(y)) y1 = y;
        if (y0 < 0 || y1 < 0) return resolve(ART_DEFAULT);
        const r = { top: y0 / H, feet: (y1 + 1) / H };
        cache.set(url, r);
        resolve(r);
      } catch { resolve(ART_DEFAULT); }
    };
    im.onerror = () => resolve(ART_DEFAULT);
    im.src = url;
  });
}
export function useArtBox(url: string): ArtBox {
  const [a, setA] = useState<ArtBox>(cache.get(url) ?? ART_DEFAULT);
  useEffect(() => {
    const hit = cache.get(url);
    if (hit) { setA(hit); return; }
    let dead = false;
    void measureArt(url).then((r) => { if (!dead) setA(r); });
    return () => { dead = true; };
  }, [url]);
  return a;
}
export const useFeetFrac = (url: string): number => useArtBox(url).feet;
