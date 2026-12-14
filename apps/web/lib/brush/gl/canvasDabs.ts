/**
 * The same dab layers drawn with canvas2D, the way BrushLayer draws its particles (one setTransform + drawImage of a
 * tinted sprite per dab). Used where WebGL2 is missing (with fewer dabs) and as the benchmark's canvas side.
 * The tint follows each dab's own colour only (no palette cycle): a canvas cannot re-tint a sprite every frame cheaply.
 */
import type { BrushAtlas } from '@/lib/brush/atlas';
import { DEFAULT_LOOK, dabState, type DabLayer, type DabLook } from './dabs';

const hex = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0');

export class CanvasDabs {
  private g: CanvasRenderingContext2D;
  private layers: { def: DabLayer; tints: (HTMLCanvasElement | null)[]; look: DabLook }[] = [];
  private fit = { s: 1, ox: 0, oy: 0, dpr: 1, w: 1, h: 1 };
  lod = 1;

  constructor(readonly canvas: HTMLCanvasElement, private atlas: BrushAtlas) {
    const g = canvas.getContext('2d');
    if (!g) throw new Error('canvas2d unavailable');
    this.g = g;
  }

  setLayers(defs: readonly DabLayer[], looks: Record<string, DabLook> = {}) {
    this.layers = defs.map((def) => ({
      def,
      look: looks[def.id] ?? DEFAULT_LOOK,
      tints: def.dabs.map((d) => this.atlas.tint(d.frame, `#${hex(d.colour[0])}${hex(d.colour[1])}${hex(d.colour[2])}`)),
    }));
  }

  resize(cssW: number, cssH: number, dpr: number, fit: { s: number; ox: number; oy: number }) {
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.fit = { ...fit, dpr, w: cssW, h: cssH };
  }

  render(t: number) {
    const { g } = this;
    const { s, ox, oy, dpr } = this.fit;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.imageSmoothingEnabled = true;
    let drawn = 0;
    for (const l of this.layers) {
      g.globalCompositeOperation = l.def.blend === 'add' ? 'lighter' : 'source-over';
      const n = Math.ceil(l.def.dabs.length * Math.max(l.def.minLod ?? 0, this.lod));
      for (let i = 0; i < n; i++) {
        const d = l.def.dabs[i];
        const img = l.tints[i];
        if (!img) continue;
        const st = dabState(d, t, l.look);
        if (st.alpha < 0.004) continue;
        const w = d.w;
        const h = d.h ?? (d.w * img.height) / img.width;
        const k = s * dpr;
        const c = Math.cos(st.rot) * k;
        const sn = Math.sin(st.rot) * k;
        g.setTransform(c, sn, -sn, c, (st.x * s + ox) * dpr, (st.y * s + oy) * dpr);
        g.globalAlpha = st.alpha;
        g.drawImage(img, -w / 2, -h / 2, w, h);
        drawn++;
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.setTransform(1, 0, 0, 1, 0, 0);
    return drawn;
  }
}
