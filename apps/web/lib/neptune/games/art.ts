/**
 * The painted sprites of the games. `hero` = the member's own animal (the avatar thumbnail renderer, lib/avatar/thumb.ts). The atlases are cut from the painted sheets (public/neptune/games/*.webp + a .json of name -> [x, y, w, h]); while an atlas has not loaded
 * (or does not exist) `draw` returns false and the game draws its own simple shape, so every game always works.
 */
type Src = CanvasImageSource & { width: number; height: number };
export class Art {
  hero: Src | null = null; private atlases: { img: Src; rects: Record<string, [number, number, number, number]> }[] = [];
  add(img: Src, rects: Record<string, [number, number, number, number]>): void { this.atlases.push({ img, rects }); }
  has(name: string): boolean { return this.atlases.some((a) => name in a.rects); }
  /** draws sprite `name` centred at (cx, cy), `w` wide (height keeps the sprite's own ratio unless `h` is given); `rot` in radians; returns false if there is no such sprite */
  draw(g: CanvasRenderingContext2D, name: string, cx: number, cy: number, w: number, h?: number, rot = 0, flip = false): boolean {
    for (const a of this.atlases) { const r = a.rects[name]; if (!r) continue; const hh = h ?? (w * r[3]) / r[2]; g.save(); g.translate(cx, cy); if (rot) g.rotate(rot); if (flip) g.scale(-1, 1); g.drawImage(a.img, r[0], r[1], r[2], r[3], -w / 2, -hh / 2, w, hh); g.restore(); return true; }
    return false;
  }
  drawHero(g: CanvasRenderingContext2D, cx: number, cy: number, size: number, rot = 0, sx = 1, sy = 1): boolean {
    const h = this.hero; if (!h) return false; g.save(); g.translate(cx, cy); if (rot) g.rotate(rot); g.scale(sx, sy); g.drawImage(h, -size / 2, -size / 2, size, size); g.restore(); return true;
  }
}
/** loads an atlas (image + json) from a url stem, e.g. '/neptune/games/a' -> a.webp + a.json; resolves quietly when it is not there */
export async function loadAtlas(art: Art, stem: string): Promise<void> {
  try {
    const [j, img] = await Promise.all([fetch(`${stem}.json`).then((r) => (r.ok ? (r.json() as Promise<Record<string, [number, number, number, number]>>) : null)), new Promise<HTMLImageElement | null>((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = `${stem}.webp`; })]);
    if (j && img) art.add(img, j);
  } catch { /* no atlas: vector fallbacks */ }
}
