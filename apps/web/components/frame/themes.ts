import { jupiter } from './planets/jupiter';
import { mercury } from './planets/mercury';
import { mars } from './planets/mars';
import { uranus } from './planets/uranus';
import { saturn } from './planets/saturn';
import { pluto } from './planets/pluto';
import { neptune } from './planets/neptune';
import { venus } from './planets/venus';

/**
 * Frame themes: a planet's version of 'content in a round container with small wings on both sides' (client 2026-12-18: the winged frame is a template for every
 * planet). A theme is data: the ring's kind and palette (or generated art), the wing look (white feathers by default, tintable), the name plate style, and the
 * picture hole's radius (fraction of the ring diameter D). Adding a planet = adding an entry here (+ art in public/frame/<id>/ when it has some):
 *   wood     — the polished carved wooden ring of the concept art (Jupiter)
 *   disc     — a flat painted disc ring with a decoration: 'vinyl' grooves, 'film' sprocket holes, 'sign' enamel dots, 'saturn' voice-disc rim, 'book' page edge, 'shell' ridges
 * `art` lets a theme point at generated cut-out art (frame / wing); null = drawn by WingedContainer.
 */
export type RingKind = 'wood' | 'vinyl' | 'film' | 'sign' | 'record' | 'book' | 'shell' | 'dial';
export type FrameTheme = {
  id: string;
  label: string;
  ring: { kind: RingKind; /** ring gradient stops (light → dark → mid) and the edge colour */ palette: [string, string, string, string]; edge: string; width: number };
  wing: { /** inner / outer tone of the feathers */ tint: [string, string]; edge: string };
  plate: { bg: [string, string]; border: string; ink: string };
  hole: number;
  /** the planet's typefaces (OFL subsets in public/fonts/<planet>): `title` = frame plates + author names (css family stack + weight + the font file), `word` = the uchiwa fans' words (canvas family + file). Missing = the default rounded stack */
  font?: { title: { family: string; weight: number; url?: string }; word: { family: string; url?: string } };
  /** generated cut-out art (null = drawn). wingRoot = where the wing's root sits in the wing picture (0-1), wingAspect = its width / height, wingAng = rest tilt (deg) */
  art: { frame: string | null; wing: string | null; wingRoot?: [number, number]; wingAspect?: number; wingAng?: number };
  /** how the work's picture sits in the hole: 'cover' (fills the circle, the corners cropped: default) or 'contain' (the whole picture inside
   * the circle, the label colour round it: Mercury's record jackets, owner 12/19) */
  fit?: 'cover' | 'contain';
  /** the colour round a 'contain' picture (the record label) */
  holeBg?: string;
};


export const DEFAULT_TITLE_FONT = "'Zen Maru Gothic','Hiragino Maru Gothic ProN',sans-serif";
export const THEMES: Record<string, FrameTheme> = {
  jupiter,
  mercury,
  mars,
  uranus,
  saturn,
  pluto,
  neptune,
  venus,
};
export const DEFAULT_THEME = 'jupiter';
export const themeOf = (t?: string | FrameTheme | null): FrameTheme => (typeof t === 'object' && t ? t : THEMES[t ?? DEFAULT_THEME] ?? THEMES[DEFAULT_THEME]);
