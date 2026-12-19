import type { FrameTheme } from '../themes';
import { creamPlate, whiteWing } from './shared';

/** jupiter's winged frame theme (one file per planet: components/frame/themes.ts gathers them) */
export const jupiter: FrameTheme = { id: 'jupiter', font: { title: { family: 'JupiterTitle', weight: 700, url: '/fonts/jupiter/title.woff2' }, word: { family: 'JupiterWord', url: '/fonts/jupiter/uchiwa-word.woff2' } }, label: 'もくの額縁 (木星)', ring: { kind: 'wood', palette: ['#f3c983', '#d49a4a', '#9a5f2a', '#c98b42'], edge: '#6b3d14', width: 15 }, wing: whiteWing, plate: creamPlate, hole: 0.375, art: { frame: '/frame/jupiter/frame.webp', wing: '/frame/jupiter/wing.webp', wingRoot: [0.95, 0.81], wingAspect: 382 / 584, wingAng: 6 } };
