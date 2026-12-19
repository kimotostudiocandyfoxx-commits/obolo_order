import { paintJupiter } from '@/components/meadow/look';
import { PLANETS, isPlanetId } from '@/lib/planet/planets';
import type { WarpDest } from '@/lib/planet/warp';

/**
 * The planet carousel's icons: small flat painted discs, drawn once per (planet, size, dim) into a canvas and kept as a data URL (a few KB each;
 * nine of them). Jupiter = the sky disc's own painter (components/meadow/look.ts paintJupiter); the others = soft stripes in the planet's
 * palette (lib/planet/planets.ts `paint`), Saturn with its ring, the Moon silver with a few craters. No glow, no outline black (R-LOOK-01/02).
 * Dimmed (not open yet): the same disc washed into the paper colour, so it reads as a quiet silhouette.
 */
const cache = new Map<string, string>();

const MOON = { bands: ['#eef0f4', '#dfe3ea', '#e9ecf1', '#d6dae2', '#eceef3'], craters: '#c9ced8' };

/** draw the disc of `id` on a 256 x 256 canvas space */
export function paintDisc(g: CanvasRenderingContext2D, id: WarpDest) {
  if (id === 'jupiter') return paintJupiter(g);
  const moon = id === 'moon';
  const p = moon ? null : isPlanetId(id) ? PLANETS[id].paint : null;
  const bands = moon ? MOON.bands : p?.bands ?? ['#eee'];
  const R = p?.ring ? 92 : 120;
  if (p?.ring) {
    // the far half of the ring (behind the ball)
    g.save();
    g.translate(128, 128);
    g.rotate(-0.32);
    g.strokeStyle = p.ring;
    g.lineWidth = 14;
    g.beginPath();
    g.ellipse(0, 0, 124, 30, 0, Math.PI, Math.PI * 2);
    g.stroke();
    g.restore();
  }
  g.save();
  g.beginPath();
  g.arc(128, 128, R, 0, Math.PI * 2);
  g.clip();
  const h = (R * 2) / bands.length;
  bands.forEach((b, i) => {
    g.fillStyle = b;
    // gently wavy stripes (painted, not ruled)
    g.beginPath();
    const y0 = 128 - R + i * h - 2;
    g.moveTo(0, y0);
    for (let x = 0; x <= 256; x += 16) g.lineTo(x, y0 + Math.sin(x * 0.045 + i * 1.7) * 3);
    g.lineTo(256, y0 + h + 6);
    g.lineTo(0, y0 + h + 6);
    g.fill();
  });
  if (moon) {
    g.fillStyle = MOON.craters;
    for (const [x, y, r] of [[92, 96, 18], [158, 84, 11], [146, 160, 22], [84, 168, 10], [190, 128, 8]]) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  } else if (p?.spot) {
    g.fillStyle = p.spot;
    g.beginPath();
    g.ellipse(128 + R * 0.28, 128 + R * 0.35, R * 0.17, R * 0.1, 0, 0, Math.PI * 2);
    g.fill();
  }
  const gr = g.createRadialGradient(100, 90, 30, 128, 128, R + 20);
  gr.addColorStop(0, 'rgba(255,255,255,0.15)');
  gr.addColorStop(1, 'rgba(120,110,170,0.32)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  g.restore();
  if (p?.ring) {
    // the near half of the ring (in front of the ball)
    g.save();
    g.translate(128, 128);
    g.rotate(-0.32);
    g.strokeStyle = p.ring;
    g.lineWidth = 14;
    g.beginPath();
    g.ellipse(0, 0, 124, 30, 0, 0, Math.PI);
    g.stroke();
    g.restore();
  }
}

/** a data URL of the disc (px = canvas size), dim = washed into the paper colour */
export function discIcon(id: WarpDest, px: number, dim = false): string {
  const key = `${id}:${px}:${dim ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  g.scale(px / 256, px / 256);
  paintDisc(g, id);
  if (dim) {
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(240,232,214,0.72)';
    g.fillRect(0, 0, 256, 256);
  }
  const url = c.toDataURL('image/png');
  cache.set(key, url);
  return url;
}

/** the disc as a canvas (the sky's texture when a planet other than Jupiter hangs in a sky) */
export function discCanvas(id: WarpDest, px = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  g.scale(px / 256, px / 256);
  paintDisc(g, id);
  return c;
}
