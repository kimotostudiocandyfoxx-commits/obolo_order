import type { FrameTheme } from '../themes';

/** mercury's winged frame theme (one file per planet: components/frame/themes.ts gathers them). Art: the painted vinyl record with a pink
 * label ring round the picture hole, and the soft white wing with a faint pastel tip (design/style-ac/planetmini/b81) */
export const mercury: FrameTheme = { id: 'mercury', font: { title: { family: 'JupiterTitle', weight: 700, url: '/fonts/jupiter/title.woff2' }, word: { family: 'MercuryWord', url: '/fonts/mercury/sail-word.woff2' } }, label: 'レコード盤 (水星)', ring: { kind: 'vinyl', palette: ['#4a4f63', '#23263a', '#12131f', '#33374d'], edge: '#0b0b14', width: 16 }, wing: { tint: ['#dfe6f5', '#ffffff'], edge: '#c5cfe6' }, plate: { bg: ['#f5f7fc', '#dfe5f2'], border: '#aab4cf', ink: '#23263a' }, hole: 0.449, art: { frame: '/frame/mercury/frame.webp', wing: '/frame/mercury/wing.webp', wingRoot: [0.95, 0.74], wingAspect: 381 / 584, wingAng: 6 } };
