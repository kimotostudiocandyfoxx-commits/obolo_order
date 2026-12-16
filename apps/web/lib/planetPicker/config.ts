import type { AcPlace } from '@/lib/acHome/stages';

/**
 * The sky planet picker (client 2026-12-16): the nine places in the ring's order (the order of the sky, the Moon first),
 * their painted globes (public/planet-picker/<id>.webp: each in its own home's touch and palette, one light —
 * design/style-ac/picker), and where each HOME's painted sky body is (the thing one taps to open the picker).
 */
export const PICKER_PLANETS = ['moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const;
export type PickerPlanet = (typeof PICKER_PLANETS)[number];

export const PICKER_JA: Record<PickerPlanet, string> = { moon: '月', mercury: '水星', venus: '金星', mars: '火星', jupiter: '木星', saturn: '土星', uranus: '天王星', neptune: '海王星', pluto: '冥王星' };
/** what the planet is for (one short word under its name) */
export const PICKER_WHAT: Record<PickerPlanet, string> = { moon: 'つくる星', mercury: '歌の島', venus: 'ラジオの星', mars: '映画の星', jupiter: '絵の森', saturn: '音楽の星', uranus: 'おしゃれの星', neptune: 'ゲームの海', pluto: '物語の星' };
/** the ink of the planet's trail and its name band (painted tones, no glow) */
export const PICKER_INK: Record<PickerPlanet, string> = { moon: '#cfdcf5', mercury: '#6fd6c4', venus: '#f3c27a', mars: '#e0584f', jupiter: '#9cc46a', saturn: '#f0a8c8', uranus: '#8fd3e8', neptune: '#4fb3d9', pluto: '#b9a5e8' };

/**
 * each painting fills its square with its RINGS; so that every GLOBE reads the same size in the ring, a ringed planet's
 * picture is drawn this much larger (its rings reach past the slot: nothing clips them)
 */
export const GLOBE_SCALE: Record<PickerPlanet, number> = { moon: 1, mercury: 1, venus: 1.06, mars: 1.16, jupiter: 1, saturn: 1.36, uranus: 1.2, neptune: 1, pluto: 1 };

export const planetPicture = (p: PickerPlanet) => `/planet-picker/${p}.webp`;
export const planetHref = (p: PickerPlanet) => `/${p}`;

/**
 * The body painted in each home's sky, on the painting (fractions of its width / height; r = radius as a fraction of
 * the WIDTH): the Moon's home shows the Earth, Mercury's a full moon, Venus's the low sun, Neptune's the great bubble,
 * the others a planet. The tap area is this disc (never smaller than 44 px across on the screen).
 */
export const SKY_SPOT: Record<AcPlace, { cx: number; cy: number; r: number }> = {
  moon: { cx: 0.67, cy: 0.145, r: 0.13 },
  mercury: { cx: 0.69, cy: 0.14, r: 0.08 },
  venus: { cx: 0.45, cy: 0.15, r: 0.07 },
  mars: { cx: 0.3, cy: 0.21, r: 0.2 },
  jupiter: { cx: 0.8, cy: 0.31, r: 0.17 },
  saturn: { cx: 0.25, cy: 0.16, r: 0.2 },
  uranus: { cx: 0.75, cy: 0.16, r: 0.19 },
  neptune: { cx: 0.48, cy: 0.19, r: 0.11 },
  pluto: { cx: 0.72, cy: 0.17, r: 0.055 },
};

/**
 * Client 2026-12-16 (design/spec/home-layout.md): three homes' paintings have no planet to tap in the part of the sky a
 * phone shows (Venus: only the low sun; Neptune: the great bubble is empty; Pluto: its star is off the screen at the right).
 * A picker globe is drawn there instead (the picker's own painting — no new art): `planet` is the globe, `r` its radius
 * (fractions of the painting's width, drawn at SKY_SPOT). Still art to come: a globe painted for each of these skies.
 */
export const SKY_SPRITE: Partial<Record<AcPlace, { planet: PickerPlanet; r: number }>> = {
  venus: { planet: 'jupiter', r: 0.07 },
  neptune: { planet: 'uranus', r: 0.075 },
  pluto: { planet: 'neptune', r: 0.055 },
};

/** a line that gives a reason to go (the lab's demo numbers; the app will read them from the planets' feeds) */
export interface PickerNews {
  friends?: number;
  works?: number;
}
export function reasonOf(p: PickerPlanet, n: PickerNews | undefined, here: boolean): string {
  if (here) return 'いま、ここにいるよ';
  if (n?.friends) return `友だちが${n.friends}人いるよ`;
  if (n?.works) return `新しい作品が${n.works}つ`;
  return p === 'moon' ? 'つくりに帰ろう' : 'のぞいてみよう';
}
export const DEMO_NEWS: Partial<Record<PickerPlanet, PickerNews>> = { mercury: { works: 2 }, venus: { friends: 1 }, mars: { works: 5 }, jupiter: { friends: 3 }, saturn: { friends: 2 }, uranus: { works: 4 }, neptune: { friends: 1, works: 3 }, pluto: { works: 1 } };

/** which planets a member may warp to: 〔コスモス後〕 (or no story) = all; else the ones the story has opened */
export function openPlanets(opened: readonly string[] | 'all'): Set<PickerPlanet> {
  return new Set(opened === 'all' ? PICKER_PLANETS : PICKER_PLANETS.filter((p) => p === 'moon' || opened.includes(p)));
}

export const PICKER_COACH_KEY = 'obolo.skyPicker.seen';
