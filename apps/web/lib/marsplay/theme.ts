import type { Card } from './layout';

/**
 * What the picked goal painting (marsR1-R4) decides, in one place: sky, ground, paving, colours, extra dressing and the ornaments of My Theatre. The scene reads only this; the layout, the theatres, the ride and the flows stay. `tent` = the base look of marsG1 / marsG2.
 */
export type MarsTheme = {
  id: string;
  /** panorama (x repeats, mirrored): the picture starts at elevation lo, its lower 86 % end at mid, its top at hi (degrees; the riding camera sees the sky only between about -27 and -10), `turns` pictures round the sky, `yaw` turns it */ sky: { url: string; lo: number; mid: number; hi: number; turns: number; yaw: number }; /** behind everything */ back: string;
  sand: string; sandTint: readonly [number, number, number]; /** a paving tile for the paths, null = trampled pale sand */ paving: string | null; pathTint: readonly [number, number, number]; /** the ground toward the edge of the planet */ limb: readonly [number, number, number]; shade: readonly [number, number, number];
  rope: string; /** more painted cut-outs (same atlas) */ dressing: readonly Card[];
  /** extra models on or beside My Theatre (made by scripts/marsplay/models.mjs): `h` = world size of the model's longest side */ ornaments: readonly { model: string; x: number; y: number; z: number; h: number; yaw?: number }[];
};
export const TENT: MarsTheme = {
  id: 'tent', sky: { url: '/mars/sky.webp', lo: -29, mid: -9, hi: 30, turns: 10, yaw: 0.16 }, back: '#f6c9c4', sand: '/mars/sand.webp', sandTint: [1.0, 0.85, 0.82], paving: null, pathTint: [1.03, 0.9, 0.8], limb: [0.9, 0.56, 0.62], shade: [0.72, 0.5, 0.58], rope: '#a5765f', dressing: [], ornaments: [],
};
export const THEMES: Record<string, MarsTheme> = { tent: TENT };
