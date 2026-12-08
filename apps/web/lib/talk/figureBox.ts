'use client';

import { useEffect, useState } from 'react';

/**
 * Where a standing picture's figure is: the top of its opaque pixels (the head), the middle of that top row, the opaque
 * box, and — client 2026-12-08 (cut-ins as a BUST-UP, gag parts on the face, arms at the shoulders) — the neck: the
 * narrowest row under the head before the shoulders widen. Measured once per picture on a small canvas and kept.
 * Fractions of the picture; `aspect` = width / height.
 */
export type Head = {
  top: number;
  cx: number;
  aspect: number;
  l: number;
  r: number;
  b: number;
  /** the neck's row (the head is top…neck) */
  neck: number;
  /** the head's width at its widest (a fraction of the picture's width) and its middle there */
  headW: number;
  headCx: number;
  /** the shoulders' row and their width (where arm swaps attach) */
  shoulder: number;
  shoulderL: number;
  shoulderR: number;
};

/**
 * The head and shoulders from each row's opaque span (pure, for the tests): the head widens then narrows to the neck; the
 * neck is the narrowest row between the head's widest and 45% down the figure, where a row is at most 85% of the head's
 * width; the shoulders are the first row under the neck at least 1.5× the neck. With no clear neck (a ball-shaped
 * figure), the head is the top 30% of the figure.
 */
export function headFromRows(rows: ({ lo: number; hi: number } | null)[], w: number): Omit<Head, 'aspect'> | null {
  const h = rows.length;
  const firstY = rows.findIndex((r) => !!r);
  if (firstY < 0) return null;
  let l = w;
  let r = -1;
  let b = firstY;
  rows.forEach((s, y) => {
    if (!s) return;
    l = Math.min(l, s.lo);
    r = Math.max(r, s.hi);
    b = y;
  });
  const span = (y: number) => (rows[y] ? rows[y]!.hi - rows[y]!.lo + 1 : 0);
  const figH = b - firstY + 1;
  const limit = firstY + Math.round(figH * 0.45);
  // the head's widest row in its top part
  let wide = firstY;
  // (it ends where a row narrows under 85% of it: the neck — the shoulders below are wider still and are not the head)
  for (let y = firstY; y <= firstY + Math.round(figH * 0.3) && y < h; y++) {
    if (!rows[y]) continue;
    if (span(y) < span(wide) * 0.85) break;
    if (span(y) > span(wide)) wide = y;
  }
  let neck = -1;
  for (let y = wide + 1; y <= limit && y < h; y++) {
    if (!rows[y]) continue;
    if (span(y) <= span(wide) * 0.85 && (neck < 0 || span(y) < span(neck))) neck = y;
    // the shoulders have begun: stop looking
    if (neck >= 0 && span(y) > span(neck) * 1.6) break;
  }
  if (neck < 0) neck = firstY + Math.round(figH * 0.3);
  let shoulder = neck;
  for (let y = neck; y < Math.min(h, neck + Math.round(figH * 0.2)); y++) {
    shoulder = y;
    if (span(y) >= Math.max(span(neck) * 1.5, span(wide) * 1.2)) break;
  }
  const at = (y: number) => rows[y] ?? { lo: l, hi: r };
  return {
    top: firstY / h,
    cx: (rows[firstY]!.lo + rows[firstY]!.hi + 1) / 2 / w,
    l: l / w,
    r: (r + 1) / w,
    b: (b + 1) / h,
    neck: neck / h,
    headW: span(wide) / w,
    headCx: (at(wide).lo + at(wide).hi + 1) / 2 / w,
    shoulder: shoulder / h,
    shoulderL: at(shoulder).lo / w,
    shoulderR: (at(shoulder).hi + 1) / w,
  };
}

const HEADS = new Map<string, Head | Promise<Head | null>>();
export function headOf(src: string): Promise<Head | null> {
  const got = HEADS.get(src);
  if (got) return Promise.resolve(got);
  const p = new Promise<Head | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = 64;
        const h = Math.max(1, Math.round((64 * img.naturalHeight) / Math.max(1, img.naturalWidth)));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true });
        if (!g) return resolve(null);
        g.drawImage(img, 0, 0, w, h);
        const d = g.getImageData(0, 0, w, h).data;
        const rows: ({ lo: number; hi: number } | null)[] = [];
        for (let y = 0; y < h; y++) {
          let lo = -1;
          let hi = -1;
          for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) (lo < 0 && (lo = x), (hi = x));
          rows.push(lo < 0 ? null : { lo, hi });
        }
        const found = headFromRows(rows, w);
        if (!found) return resolve(null);
        const head = { ...found, aspect: img.naturalWidth / Math.max(1, img.naturalHeight) };
        HEADS.set(src, head);
        resolve(head);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
  HEADS.set(src, p as Promise<Head | null>);
  return p;
}

export function useHeads(srcs: string[]) {
  const [heads, setHeads] = useState<Record<string, Head>>({});
  const key = srcs.join('|');
  useEffect(() => {
    let live = true;
    for (const src of new Set(srcs))
      void headOf(src).then((h) => {
        if (live && h) setHeads((was) => (was[src] ? was : { ...was, [src]: h }));
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return heads;
}

export function useHead(src: string | null | undefined): Head | null {
  const all = useHeads(src ? [src] : []);
  return src ? (all[src] ?? null) : null;
}

/**
 * A bust-up crop of a figure (client 2026-12-08: chest up, the face big): from a little above the head to about 1.6
 * heads under the neck. Unknown figure: the centred upper 42%.
 */
export function bustCrop(h: Head | null): { top: number; bottom: number; cx: number } {
  if (!h) return { top: 0.02, bottom: 0.44, cx: 0.5 };
  const headH = Math.max(0.04, h.neck - h.top);
  return { top: Math.max(0, h.top - headH * 0.18), bottom: Math.min(1, h.neck + headH * 1.6), cx: h.headCx };
}
