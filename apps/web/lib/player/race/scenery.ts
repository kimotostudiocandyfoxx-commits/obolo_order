/**
 * The record race's scenery sections (client 2026-12-08: 「レースコース背景がずっと同じ…変わるだけでもだいぶ楽しくなる」):
 * the sky and the road's rim colour change every couple of picks, crossfading, so a lap travels through several places on
 * Saturn instead of one picture. The mode's own sky comes first; the rest follow in a fixed order.
 */
export interface Scene {
  id: string;
  /** the sky panorama */
  src: string;
  /** the road's rims and gates in this section */
  rim: string;
}

export const SCENES: Record<string, Scene> = {
  dusk: { id: 'dusk', src: '/planets/saturn/race/sky-a.webp', rim: '#ffb3d9' },
  neon: { id: 'neon', src: '/planets/saturn/race/sky-b.webp', rim: '#7cf5e1' },
  city: { id: 'city', src: '/planets/saturn/race/sky-c.webp', rim: '#5fd8ff' },
  stars: { id: 'stars', src: '/planets/saturn/race/sky-d.webp', rim: '#b98cff' },
  sunrise: { id: 'sunrise', src: '/planets/saturn/race/sky-e.webp', rim: '#ffc94d' },
};

const ORDER = ['neon', 'city', 'sunrise', 'stars', 'dusk'];

/** a mode's first scene: the pastel dusk for アゲアゲ / チル, the neon night for the others (as before) */
export const firstScene = (modeId: string): string => (modeId === 'ageage' || modeId === 'chill' ? 'dusk' : 'neon');

/** the lap's scenes in order, starting from the mode's own */
export function scenesFor(modeId: string): Scene[] {
  const first = firstScene(modeId);
  const rest = ORDER.filter((id) => id !== first);
  return [first, ...rest].map((id) => SCENES[id]);
}

/** picks per section */
export const PICKS_PER_SCENE = 2;

/** which section a lap is in after this many picks (wrapping round on a long lap) */
export const sceneIndex = (picks: number, count: number): number => (count > 0 ? Math.floor(picks / PICKS_PER_SCENE) % count : 0);

/** how long a change of scenery crossfades (s) */
export const SCENE_FADE_S = 1.6;
