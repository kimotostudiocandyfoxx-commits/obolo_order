import type { FrameTheme } from '../themes';
import { creamPlate } from './shared';

/** mercury's winged frame theme (one file per planet: components/frame/themes.ts gathers them). Art: the painted vinyl record with a pink
 * label ring round the picture hole, and the soft white wing with a faint pastel tip; the cream name plate shared by every planet (R-LOOK-09); no true black: a deep warm plum vinyl (R-LOOK-01) (the record drawn in code 12/19: grooves, track gaps, flat sheen, a pink label ring round the jacket hole, a spindle dot) */
export const mercury: FrameTheme = { id: 'mercury', font: { title: { family: 'JupiterTitle', weight: 700 }, word: { family: 'JupiterWord' } }, label: 'レコード盤 (水星)', ring: { kind: 'vinyl', palette: ['#8a6478', '#5e4153', '#4a3242', '#6e4e62'], edge: '#3e2a36', width: 16 }, wing: { tint: ['#dfe6f5', '#ffffff'], edge: '#c5cfe6' }, plate: creamPlate, hole: 0.46, art: { frame: '/frame/mercury/frame.webp', wing: '/frame/mercury/wing.webp', wingRoot: [0.95, 0.74], wingAspect: 381 / 584, wingAng: 6 } };
