/**
 * The 3D -> 2D hand-over of Bati (pure maths): the flat picture is first drawn so its OPAQUE body (not its image box, which has transparent margins around the
 * wings) sits exactly where the 3D Bati is on screen (head top / boots / centre), then glides to its layout slot. Same idea as lib/moonchat/layout.ts alignedFigure.
 */
export type OpaqueBox = { top: number; bottom: number; left: number; right: number };
/** fractions (0..1) of the image's height / width where the opaque pixels start and end */
export const FULL_BOX: OpaqueBox = { top: 0, bottom: 1, left: 0, right: 1 };
export type Rect = { left: number; top: number; width: number; height: number };

/** the opaque bounding box of RGBA pixels (alpha > `min`), as fractions; the full box when nothing is opaque */
export function opaqueBoxOf(data: ArrayLike<number>, w: number, h: number, min = 40): OpaqueBox {
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > min) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0 || y1 < y0) return FULL_BOX;
  return { top: y0 / h, bottom: (y1 + 1) / h, left: x0 / w, right: (x1 + 1) / w };
}

/**
 * The CSS transform (translate then scale, about `origin` = the transform-origin point in client px) that puts the picture's opaque head top on
 * `target.top`, its boots on `target.bottom` and the body's horizontal centre on `target.cx`.
 */
export function alignTransform(target: { cx: number; top: number; bottom: number }, origin: { x: number; y: number }, img: Rect, op: OpaqueBox = FULL_BOX): { k: number; dx: number; dy: number } {
  const yTop = img.top + img.height * op.top, yBot = img.top + img.height * op.bottom;
  const xc = img.left + img.width * ((op.left + op.right) / 2);
  const k = Math.max(0.05, (target.bottom - target.top) / Math.max(1, yBot - yTop));
  // a point p goes to origin + k (p - origin) + d
  return { k, dx: target.cx - (origin.x + k * (xc - origin.x)), dy: target.bottom - (origin.y + k * (yBot - origin.y)) };
}
/** where a point goes under that transform (for tests / checks) */
export const applyAlign = (p: { x: number; y: number }, origin: { x: number; y: number }, t: { k: number; dx: number; dy: number }) => ({ x: origin.x + t.k * (p.x - origin.x) + t.dx, y: origin.y + t.k * (p.y - origin.y) + t.dy });

const cache = new Map<string, Promise<OpaqueBox>>();
/** measure a picture's opaque box once (a small canvas), cached by url; the full box where it cannot be measured */
export function measureOpaque(url: string): Promise<OpaqueBox> {
  let p = cache.get(url);
  if (!p) {
    p = new Promise<OpaqueBox>((res) => {
      if (typeof document === 'undefined') { res(FULL_BOX); return; }
      const im = new Image();
      im.onload = () => {
        try {
          const W = 96, H = Math.max(1, Math.round((im.naturalHeight / Math.max(1, im.naturalWidth)) * W));
          const c = document.createElement('canvas'); c.width = W; c.height = H;
          const g = c.getContext('2d', { willReadFrequently: true });
          if (!g) { res(FULL_BOX); return; }
          g.drawImage(im, 0, 0, W, H);
          res(opaqueBoxOf(g.getImageData(0, 0, W, H).data, W, H));
        } catch { res(FULL_BOX); }
      };
      im.onerror = () => res(FULL_BOX);
      im.src = url;
    });
    cache.set(url, p);
  }
  return p;
}
