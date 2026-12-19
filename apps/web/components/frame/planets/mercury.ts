import type { FrameTheme } from '../themes';
import { creamPlate } from './shared';

/** mercury's winged frame theme (one file per planet: components/frame/themes.ts gathers them). Art: the painted vinyl record with a pink
 * label ring round the picture hole, and the soft white wing with a faint pastel tip; the cream name plate shared by every planet (R-LOOK-09); no true black: a deep warm plum vinyl (R-LOOK-01) (the record drawn in code 12/19: grooves, track gaps, flat sheen, a pink label ring round the jacket hole, a spindle dot) */
/** the record's vinyl rim (owner 12/19: the jacket nearly vanished): 50 % of the first thickness (owner 12/19), the label and the picture hole
 * bigger to match; the jacket fills the label circle edge to edge (cover: a square jacket's side = the circle's diameter, only its
 * corners fall outside; a whole square inside the circle left cream slivers, owner 12/19); lab ?vinylrim=100|70|60|50 to compare (public/frame/mercury/rim/frame-<n>.webp, drawn in code: grooves, track gaps, sheen) */
const RIMS = { 100: 0.2286, 70: 0.2934, 60: 0.315, 50: 0.3366 } as const;
const rimK = (() => {
  const q = typeof window === 'undefined' ? null : Number(new URLSearchParams(window.location.search).get('vinylrim'));
  return q && q in RIMS ? (q as keyof typeof RIMS) : 50;
})();
const RIM = { hole: RIMS[rimK], frame: rimK === 50 ? '/frame/mercury/frame.webp' : `/frame/mercury/rim/frame-${rimK}.webp` };

export const mercury: FrameTheme = { id: 'mercury', font: { title: { family: 'JupiterTitle', weight: 700 }, word: { family: 'JupiterWord' } }, label: 'レコード盤 (水星)', ring: { kind: 'vinyl', palette: ['#8a6478', '#5e4153', '#4a3242', '#6e4e62'], edge: '#3e2a36', width: 16 }, wing: { tint: ['#dfe6f5', '#ffffff'], edge: '#c5cfe6' }, plate: creamPlate, hole: RIM.hole, fit: 'cover', art: { frame: RIM.frame, wing: '/frame/mercury/wing.webp', wingRoot: [0.95, 0.74], wingAspect: 381 / 584, wingAng: 6 } };
