import * as THREE from 'three';
import { canvasTex } from '@/components/meadow/look';

/**
 * Painted clouds and planets for the sky (and the soar), in a few paint styles the client chooses from (canvases made once, no shader
 * cost). Every card is feathered to transparent well inside its canvas, so no cloud ever shows a straight cut.
 *   ?skycloud= a gouache puffs (lilac shade, soft painted rim) | b ink wash (layered translucent washes, bleeding edges)
 *               | c flat toon with a soft lilac outline | d storybook dabs (stippled brush dabs)
 *   ?skyplanet= a gouache banding with a soft rim | b storybook flat with an outline | c soft gradient with dabbed texture
 */
export type CloudStyle = 'a' | 'b' | 'c' | 'd';
export type PlanetStyle = 'a' | 'b' | 'c';
const QS = () => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams());
export const CLOUD_STYLE: CloudStyle = (() => { const v = QS().get('skycloud'); return v === 'a' || v === 'b' || v === 'c' || v === 'd' ? v : 'a'; })();
export const PLANET_STYLE: PlanetStyle | null = (() => { const v = QS().get('skyplanet'); return v === 'a' || v === 'b' || v === 'c' ? v : null; })();

function rnd(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
/** x, y, radius and (optional) the lump's own seed: copies of a lump across a tile seam paint identically (no seam) */
export type Lump = [number, number, number, number?];
const SHADE = '#cfc9ee', SHADE2 = '#b9b2e2', LIT = '#fdfbf7', WARM = '#ffe9dc', LINE = '#9d92c8';

/** paint a cluster of lumps in a style (the cluster's own canvas space) */
export function paintLumps(g: CanvasRenderingContext2D, L: Lump[], style: CloudStyle, r: () => number) {
  const disc = (x: number, y: number, s: number, fill: string | CanvasGradient, a = 1) => {
    g.globalAlpha = a;
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x, y, s, 0, Math.PI * 2);
    g.fill();
  };
  if (style === 'a') {
    // gouache: a lilac shade body, the lit body shifted up, a warm glint and a soft painted rim on the top edge
    for (const [x, y, s] of L) disc(x, y + s * 0.16, s, SHADE);
    for (const [x, y, s] of L) disc(x - s * 0.06, y - s * 0.1, s * 0.86, LIT);
    // dry-brush texture inside the lit body: short curved strokes following the lump, lilac in the low half
    g.lineCap = 'round';
    for (const l of L) {
      const [x, y, s] = l, lr = l[3] != null ? rnd(l[3] + 101) : r;
      for (let k = 0; k < 6; k++) {
        const a0 = Math.PI * (0.95 + lr() * 0.9), rr = s * (0.35 + lr() * 0.45);
        g.globalAlpha = 0.22;
        g.strokeStyle = Math.sin(a0) > 0.2 ? SHADE2 : '#ffffff';
        g.lineWidth = Math.max(1.5, s * (0.05 + lr() * 0.05));
        g.beginPath();
        g.arc(x - s * 0.06, y - s * 0.1, rr, a0, a0 + 0.6 + lr() * 0.5);
        g.stroke();
      }
    }
    for (const l of L) { const [x, y, s] = l, lr = l[3] != null ? rnd(l[3]) : r; if (lr() < 0.4) disc(x - s * 0.3, y - s * 0.38, s * 0.3, WARM, 0.35); }
    g.globalAlpha = 0.5;
    g.strokeStyle = '#ffffff';
    g.lineCap = 'round';
    for (const [x, y, s] of L) {
      g.lineWidth = Math.max(1.5, s * 0.08);
      g.beginPath();
      g.arc(x - s * 0.06, y - s * 0.1, s * 0.8, Math.PI * 1.1, Math.PI * 1.75);
      g.stroke();
    }
  } else if (style === 'b') {
    // ink wash: many translucent soft washes, lilac pooling low, white blooming on top; the edge bleeds
    for (let pass = 0; pass < 3; pass++)
      for (const [x, y, s] of L) {
        const gr = g.createRadialGradient(x, y + s * 0.25, s * 0.1, x, y + s * 0.2, s * (1.15 - pass * 0.1));
        gr.addColorStop(0, 'rgba(185,176,226,0.55)');
        gr.addColorStop(0.7, 'rgba(200,192,236,0.3)');
        gr.addColorStop(1, 'rgba(210,204,240,0)');
        disc(x, y + s * 0.2, s * (1.15 - pass * 0.1), gr, 0.6);
      }
    for (let pass = 0; pass < 3; pass++)
      for (const [x, y, s] of L) {
        const gr = g.createRadialGradient(x - s * 0.1, y - s * 0.2, 0, x - s * 0.1, y - s * 0.15, s * 0.95);
        gr.addColorStop(0, 'rgba(255,255,255,0.95)');
        gr.addColorStop(0.6, 'rgba(253,250,246,0.7)');
        gr.addColorStop(1, 'rgba(253,250,246,0)');
        disc(x - s * 0.1, y - s * 0.15, s * 0.95, gr, 0.75);
      }
  } else if (style === 'c') {
    // flat toon: the silhouette in a soft lilac line, two flat tones
    for (const [x, y, s] of L) disc(x, y + s * 0.12, s + Math.max(4, s * 0.07), '#8a7fc0');
    for (const [x, y, s] of L) disc(x, y + s * 0.12, s, SHADE);
    for (const [x, y, s] of L) disc(x - s * 0.05, y - s * 0.12, s * 0.84, LIT);
  } else {
    // storybook dabs: a soft shade body, then many small oval brush dabs, lit on top, lilac below
    for (const [x, y, s] of L) disc(x, y + s * 0.15, s * 0.98, SHADE, 0.85);
    for (const l of L) {
      const [x, y, s] = l, lr = l[3] != null ? rnd(l[3] + 202) : r;
      for (let k = 0; k < Math.max(10, s * 0.9); k++) {
        const a = lr() * Math.PI * 2, d = Math.sqrt(lr()) * s * 0.92;
        const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
        const up = (y - py) / s; // higher on the lump = lighter
        g.globalAlpha = 0.55 + lr() * 0.4;
        g.fillStyle = up > -0.1 ? (lr() < 0.8 ? LIT : WARM) : lr() < 0.5 ? SHADE2 : SHADE;
        g.beginPath();
        g.ellipse(px, py, s * (0.12 + lr() * 0.08), s * (0.07 + lr() * 0.05), -0.4 + lr() * 0.3, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  g.globalAlpha = 1;
}

/** feather the whole card to transparent toward its border (an elliptical soft mask): no straight cut anywhere */
function feather(g: CanvasRenderingContext2D, w: number, h: number, inner = 0.62) {
  g.globalCompositeOperation = 'destination-in';
  g.save();
  g.translate(w / 2, h / 2);
  g.scale(w / 2, h / 2);
  const gr = g.createRadialGradient(0, 0, inner, 0, 0, 1);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
  g.globalCompositeOperation = 'source-over';
}

/** a standing cloud card (horizon band, mid-air clouds, soar clouds): a wide cluster, rounded on top, fading out low */
export function cloudCard(style: CloudStyle = CLOUD_STYLE, seed = 53, w = 512, h = 256) {
  return canvasTex(w, h, (g) => {
    const r = rnd(seed);
    const L: Lump[] = [];
    for (let i = 0; i < 14; i++) {
      const t = (i + 0.5) / 14, s = h * (0.13 + r() * 0.12) * (0.6 + 0.4 * Math.sin(t * Math.PI));
      L.push([w * (0.16 + t * 0.68), h * (0.6 - Math.sin(t * Math.PI) * 0.2 + (r() - 0.5) * 0.08), s]);
    }
    paintLumps(g, L, style, r);
    feather(g, w, h, 0.55);
  });
}
/** a low cloud bank seen from above (lies flat on the sea): a round cluster, feathered all round */
export function bankCard(style: CloudStyle = CLOUD_STYLE, seed = 41) {
  return canvasTex(512, 320, (g) => {
    const r = rnd(seed);
    const L: Lump[] = [];
    for (let i = 0; i < 22; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      L.push([256 + Math.cos(a) * d * 150, 160 + Math.sin(a) * d * 80, 30 + r() * 36 * (1.2 - d * 0.6)]);
    }
    paintLumps(g, L, style, r);
    feather(g, 512, 320, 0.6);
  });
}
/** the cloud sea tile (repeats seamlessly: lumps wrap round the tile edges) */
export function seaTile(style: CloudStyle = CLOUD_STYLE) {
  return canvasTex(512, 512, (g) => {
    g.fillStyle = style === 'c' ? '#e2dcf4' : '#e6e2f5';
    g.fillRect(0, 0, 512, 512);
    const r = rnd(29);
    const L: Lump[] = [];
    for (let i = 0; i < 30; i++) L.push([r() * 512, r() * 512, 36 + r() * 56, 1000 + i]);
    // each lump with its copies across the tile's edges (the same seed, so both sides paint the same strokes: no seam line)
    const wrapped: Lump[] = [];
    for (const [x, y, s, sd] of L) for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) if (x + ox > -s * 1.6 && x + ox < 512 + s * 1.6 && y + oy > -s * 1.6 && y + oy < 512 + s * 1.6) wrapped.push([x + ox, y + oy, s, sd]);
    // the sea is calmer than a card: a softer version of the style
    g.globalAlpha = 1;
    paintLumps(g, wrapped, style, r);
  }, true, true);
}

/** a painted planet disc (Jupiter's bands) in a style */
export function planetTex(style: PlanetStyle) {
  return canvasTex(256, 256, (g) => {
    const r = rnd(7);
    const R = 112;
    g.save();
    g.translate(128, 128);
    if (style === 'b') {
      g.fillStyle = '#8d77b0';
      g.beginPath();
      g.arc(0, 0, R + 5, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    g.arc(0, 0, R, 0, Math.PI * 2);
    g.clip();
    const bands = ['#f6e6d2', '#efcfae', '#f7e8d6', '#e9c09e', '#f4e1ca', '#e2b494', '#f3e2cd', '#ecc7a6', '#f7eadb'];
    if (style === 'a') {
      // gouache banding: wavy bands painted in strokes, a soft lilac shadow side and a warm rim light
      bands.forEach((b, i) => {
        g.fillStyle = b;
        g.beginPath();
        const y0 = -R + i * ((2 * R) / bands.length);
        g.moveTo(-R, y0);
        for (let x = -R; x <= R; x += 8) g.lineTo(x, y0 + Math.sin(x * 0.05 + i) * 3);
        g.lineTo(R, y0 + 40);
        g.lineTo(-R, y0 + 40);
        g.fill();
      });
      for (let i = 0; i < 90; i++) {
        g.globalAlpha = 0.18;
        g.strokeStyle = r() < 0.5 ? '#fff7ea' : '#d9a989';
        g.lineWidth = 2 + r() * 3;
        const y = -R + r() * 2 * R, x = -R + r() * 2 * R;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 14, y + (r() - 0.5) * 4, x + 26 + r() * 20, y + (r() - 0.5) * 3);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = '#d58b6a';
      g.beginPath();
      g.ellipse(32, 42, 20, 11, 0.1, 0, Math.PI * 2);
      g.fill();
      const sh = g.createRadialGradient(-40, -40, 30, 0, 0, R * 1.05);
      sh.addColorStop(0, 'rgba(255,250,240,0.18)');
      sh.addColorStop(0.75, 'rgba(160,140,200,0.05)');
      sh.addColorStop(1, 'rgba(140,120,190,0.45)');
      g.fillStyle = sh;
      g.fillRect(-R, -R, 2 * R, 2 * R);
    } else if (style === 'b') {
      // storybook flat: a few clean flat bands, a flat shade crescent, an outline (drawn above)
      ['#f7e9d8', '#eccaa8', '#f7e9d8', '#e3b796', '#f4e0c8', '#eccaa8'].forEach((b, i, a) => {
        g.fillStyle = b;
        g.fillRect(-R, -R + (i * 2 * R) / a.length, 2 * R, (2 * R) / a.length + 1);
      });
      g.fillStyle = '#d9876a';
      g.beginPath();
      g.ellipse(30, 36, 18, 10, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(141,119,176,0.28)';
      g.beginPath();
      g.arc(26, 20, R, 0, Math.PI * 2);
      g.arc(0, 0, R, 0, Math.PI * 2, true);
      g.fill('evenodd');
    } else {
      // soft gradient with dabs: a smooth warm-to-lilac sphere, faint bands, many tiny paint dabs
      const sp = g.createRadialGradient(-38, -42, 10, 0, 0, R);
      sp.addColorStop(0, '#fff3e4');
      sp.addColorStop(0.6, '#f0d3b8');
      sp.addColorStop(1, '#c9a6c8');
      g.fillStyle = sp;
      g.fillRect(-R, -R, 2 * R, 2 * R);
      for (let i = 0; i < 7; i++) {
        g.globalAlpha = 0.22;
        g.fillStyle = i % 2 ? '#e0ab8b' : '#fff6ea';
        g.fillRect(-R, -R + i * 32 + 6, 2 * R, 12);
      }
      for (let i = 0; i < 260; i++) {
        g.globalAlpha = 0.25 + r() * 0.3;
        g.fillStyle = ['#fff6ea', '#eec7a6', '#d9a3a0', '#f8e3cc'][i % 4];
        g.beginPath();
        g.ellipse(-R + r() * 2 * R, -R + r() * 2 * R, 2 + r() * 3, 1.2 + r() * 2, r() * 3, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    g.restore();
    if (style === 'b') {
      g.strokeStyle = '#8d77b0';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(128, 128, R + 1, 0, Math.PI * 2);
      g.stroke();
    }
  });
}
export const planetTexOr = (fallback: () => THREE.Texture) => (PLANET_STYLE ? planetTex(PLANET_STYLE) : fallback());
