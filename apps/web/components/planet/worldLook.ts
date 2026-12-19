import * as THREE from 'three';
import { jupiterTex } from '@/components/meadow/look';
import { planetTexOr } from '@/components/sky/skyPaint';
import { currentPlanet } from '@/lib/planet/current';
import { canvasTex } from '@/components/meadow/look';
import { iconStyle, paintDisc, waterIconUrl } from '@/components/planet/warp/discPaint';

/**
 * PlanetKit, the three.js side of a planet's world look (lib/planet/planets.ts WorldLook). Jupiter: exactly the painted look as before
 * (no tint, its own disc). Placeholder planets: Jupiter's art with the planet's tints until their own art lands (all-planets plan P4/P5).
 */

/**
 * the planet disc painted in the sky of the meadow, the sky and Showtime: the planet named by the current planet's world.skyDisc, in its
 * member colour (the same painter as the warp icons)
 */
export function planetDiscTex(opts: { styleable?: boolean } = {}): THREE.Texture {
  const id = currentPlanet().world.skyDisc.planet;
  // the stylised member-colour planet (components/planet/warp/discPaint.ts, owner 12/19); ?skypaint=old = Jupiter's earlier banded disc
  const old = id === 'jupiter' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('skypaint') === 'old';
  const own = old
    ? jupiterTex
    : iconStyle() === 'water'
      ? () => {
          // the watercolour sprite (the warp icons' art) drawn into the disc's own canvas once it loads: the same texture, no new draw;
          // if it cannot load, the procedural disc is painted instead
          const t = canvasTex(256, 256, () => {});
          const c = t.image as HTMLCanvasElement;
          const img = new Image();
          img.onload = () => { const g = c.getContext('2d')!; g.clearRect(0, 0, 256, 256); g.drawImage(img, 0, 0, 256, 256); t.needsUpdate = true; };
          img.onerror = () => { paintDisc(c.getContext('2d')!, id, 'clean'); t.needsUpdate = true; };
          img.src = waterIconUrl(id, 256);
          return t;
        }
      : () => canvasTex(256, 256, (g) => paintDisc(g, id));
  return opts.styleable ? planetTexOr(own) : own();
}
/** the disc material's colour: white (as painted) or the planet's tint */
export const discColour = (): THREE.Color => new THREE.Color(currentPlanet().world.discTint ?? '#ffffff');
/** multiply the planet's ground tint into a material's colour (no-op for Jupiter) */
export function tintGround(m: THREE.Material & { color: THREE.Color }): void {
  const t = currentPlanet().world.groundTint;
  if (t) m.color.multiply(new THREE.Color(t));
}
/** the painted ground tile set's folder (placeholder planets borrow Jupiter's) */
export const groundTexDir = (): string => currentPlanet().world.groundTexDir;
