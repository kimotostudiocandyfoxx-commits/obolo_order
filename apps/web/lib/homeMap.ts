import { HOME_MAP_ORDER, PLANETS, type HomeMapPlace } from '@obolo/shared';

/**
 * The home map's layout (components/SolarSystem.tsx). Earth in the centre; the nine places of `HOME_MAP_ORDER` on one
 * ring, the Moon at 12 o'clock, then clockwise every 40° (client decision 2026-11-29: Pluto on the map, after Neptune;
 * before: eight places every 45°). Everything is in % of a square stage, so it fits any portrait phone; the stage is
 * `min(100vw − 24px, 100svh − 210px, 620px)` wide — 336px on a 360×740 phone, 366px on a 390×844 one.
 */
export const MAP_ORBIT_R = 38; // % of stage
export const MAP_EARTH = 29; // % of stage
export const MAP_BASE = 18.5; // % of stage for size = 1
/** the smallest tap area of a place (px): the Moon and Pluto spheres are smaller than this on a 360px phone */
export const MAP_MIN_TAP_PX = 44;

/** Pluto's size on the map (relative to Earth = 1): the smallest place, a little under the Moon and Mercury (0.62) */
export const PLUTO_MAP_SIZE = 0.56;

export interface MapPlace {
  id: HomeMapPlace;
  route: string;
  /** centre, % of stage */
  x: number;
  y: number;
  /** sphere diameter, % of stage */
  sizePct: number;
  /** the float animation's delay (s), so the planets do not bob together */
  delay: number;
  /** degrees clockwise from 12 o'clock */
  angle: number;
}

export function mapSize(id: HomeMapPlace): number {
  return id === 'pluto' ? PLUTO_MAP_SIZE : PLANETS[id].size;
}

export function mapRoute(id: HomeMapPlace): string {
  return id === 'pluto' ? '/pluto' : PLANETS[id].route;
}

/** the places on the ring, in `HOME_MAP_ORDER` */
export function homeMapPlaces(order: readonly HomeMapPlace[] = HOME_MAP_ORDER): MapPlace[] {
  const step = 360 / order.length;
  return order.map((id, i) => {
    const angle = i * step;
    const a = ((angle - 90) * Math.PI) / 180;
    return {
      id,
      route: mapRoute(id),
      x: 50 + MAP_ORBIT_R * Math.cos(a),
      y: 50 + MAP_ORBIT_R * Math.sin(a),
      sizePct: MAP_BASE * mapSize(id),
      delay: i * 0.6,
      angle,
    };
  });
}
