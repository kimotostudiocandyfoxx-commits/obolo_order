'use client';

import { useEffect, useState } from 'react';

/**
 * M-R399 (client 2026-12-03): each person's colour for the glass bubbles in a dachi chat — taken from their persona
 * picture (no one has a set persona colour yet): the hue that most of its coloured pixels share, brightened and
 * evened out so a thin glowing line in it reads on the night backgrounds. A picture that cannot be read (not loaded,
 * no CORS, nearly grey) falls back to a hue fixed by the person's id, so it never changes from one visit to the next.
 */

const cache = new Map<string, string>();

/** h 0..360, s and l 0..1 → #rrggbb */
export function hsl(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** the colour for a hue: light and fairly vivid, the same brightness for everyone (the words stay white) */
export const glassLine = (hue: number) => hsl(hue, 0.78, 0.72);

/** a hue from an id, the same every time */
export const hueOfId = (id: string) => [...id].reduce((x, c) => (x * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;

/**
 * the main hue of RGBA pixels: a 36-bin hue histogram, each pixel weighted by how coloured it is (see-through, near
 * white, near black and grey pixels count for little or nothing); null when the picture has almost no colour
 */
export function mainHue(px: Uint8ClampedArray): number | null {
  const bins = new Array<number>(36).fill(0);
  const sums = new Array<number>(36).fill(0);
  let total = 0;
  let solid = 0;
  for (let i = 0; i + 3 < px.length; i += 4) {
    if (px[i + 3] < 160) continue;
    solid++;
    const r = px[i] / 255;
    const g = px[i + 1] / 255;
    const b = px[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    const l = (max + min) / 2;
    if (d < 0.08 || l < 0.1 || l > 0.94) continue;
    const s = d / (1 - Math.abs(2 * l - 1));
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    const w = s * d;
    const k = Math.floor(h / 10) % 36;
    bins[k] += w;
    sums[k] += h * w;
    total += w;
  }
  // almost no colour (a black-and-white look): no hue of its own
  if (total < 3 || total < solid * 0.03) return null;
  // the heaviest bin with its neighbours (a colour spread over a bin edge still wins)
  let best = 0;
  let bestW = -1;
  for (let k = 0; k < 36; k++) {
    const w = bins[(k + 35) % 36] * 0.5 + bins[k] + bins[(k + 1) % 36] * 0.5;
    if (w > bestW) {
      bestW = w;
      best = k;
    }
  }
  return bins[best] > 0 ? sums[best] / bins[best] : best * 10 + 5;
}

function readHue(src: string): Promise<number | null> {
  return new Promise((ok) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const n = 48;
        const cv = document.createElement('canvas');
        cv.width = n;
        cv.height = n;
        const ctx = cv.getContext('2d', { willReadFrequently: true });
        if (!ctx) return ok(null);
        ctx.drawImage(img, 0, 0, n, n);
        ok(mainHue(ctx.getImageData(0, 0, n, n).data));
      } catch {
        ok(null);
      }
    };
    img.onerror = () => ok(null);
    img.src = src;
  });
}

/** the glass line colour for a persona picture (the id's hue until the picture is read, or when it cannot be) */
export function usePersonaColor(src: string | null | undefined, id: string): string {
  const fallback = glassLine(hueOfId(id));
  const [color, setColor] = useState(() => (src && cache.get(src)) || fallback);
  useEffect(() => {
    if (!src) return setColor(fallback);
    const known = cache.get(src);
    if (known) return setColor(known);
    let live = true;
    void readHue(src).then((h) => {
      const c = h == null ? fallback : glassLine(h);
      cache.set(src, c);
      if (live) setColor(c);
    });
    return () => {
      live = false;
    };
  }, [src, fallback]);
  return color;
}
