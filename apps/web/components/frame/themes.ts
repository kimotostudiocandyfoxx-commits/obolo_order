/**
 * Frame themes: a planet's version of 'content in a round container with small wings on both sides' (client 2026-12-18: the winged frame is a template for every
 * planet). A theme is data: the ring's kind and palette (or generated art), the wing look (white feathers by default, tintable), the name plate style, and the
 * picture hole's radius (fraction of the ring diameter D). Adding a planet = adding an entry here (+ art in public/frame/<id>/ when it has some):
 *   wood     — the polished carved wooden ring of the concept art (Jupiter)
 *   disc     — a flat painted disc ring with a decoration: 'vinyl' grooves, 'film' sprocket holes, 'sign' enamel dots, 'saturn' voice-disc rim, 'book' page edge, 'shell' ridges
 * `art` lets a theme point at generated cut-out art (frame / wing); null = drawn by WingedContainer.
 */
export type RingKind = 'wood' | 'vinyl' | 'film' | 'sign' | 'record' | 'book' | 'shell';
export type FrameTheme = {
  id: string;
  label: string;
  ring: { kind: RingKind; /** ring gradient stops (light → dark → mid) and the edge colour */ palette: [string, string, string, string]; edge: string; width: number };
  wing: { /** inner / outer tone of the feathers */ tint: [string, string]; edge: string };
  plate: { bg: [string, string]; border: string; ink: string };
  hole: number;
  /** the planet's typefaces (OFL subsets in public/fonts/<planet>): `title` = frame plates + author names (css family stack + weight + the font file), `word` = the uchiwa fans' words (canvas family + file). Missing = the default rounded stack */
  font?: { title: { family: string; weight: number; url: string }; word: { family: string; url: string } };
  /** generated cut-out art (null = drawn). wingRoot = where the wing's root sits in the wing picture (0-1), wingAspect = its width / height, wingAng = rest tilt (deg) */
  art: { frame: string | null; wing: string | null; wingRoot?: [number, number]; wingAspect?: number; wingAng?: number };
};

const whiteWing = { tint: ['#e4d9f1', '#ffffff'] as [string, string], edge: '#d6cae5' };
const creamPlate = { bg: ['#fffaf0', '#f3e5c6'] as [string, string], border: '#d7bd92', ink: '#4a3220' };

export const DEFAULT_TITLE_FONT = "'Zen Maru Gothic','Hiragino Maru Gothic ProN',sans-serif";
export const THEMES: Record<string, FrameTheme> = {
  jupiter: { id: 'jupiter', font: { title: { family: 'JupiterTitle', weight: 700, url: '/fonts/jupiter/title.woff2' }, word: { family: 'JupiterWord', url: '/fonts/jupiter/uchiwa-word.woff2' } }, label: 'もくの額縁 (木星)', ring: { kind: 'wood', palette: ['#f3c983', '#d49a4a', '#9a5f2a', '#c98b42'], edge: '#6b3d14', width: 15 }, wing: whiteWing, plate: creamPlate, hole: 0.375, art: { frame: '/frame/jupiter/frame.webp', wing: '/frame/jupiter/wing.webp', wingRoot: [0.95, 0.81], wingAspect: 382 / 584, wingAng: 6 } },
  mercury: { id: 'mercury', label: 'レコード盤 (水星)', ring: { kind: 'vinyl', palette: ['#4a4f63', '#23263a', '#12131f', '#33374d'], edge: '#0b0b14', width: 16 }, wing: { tint: ['#dfe6f5', '#ffffff'], edge: '#c5cfe6' }, plate: { bg: ['#f5f7fc', '#dfe5f2'], border: '#aab4cf', ink: '#23263a' }, hole: 0.43, art: { frame: null, wing: null } },
  mars: { id: 'mars', label: 'フィルムの窓 (火星)', ring: { kind: 'film', palette: ['#6a4a3a', '#3a2620', '#1f1410', '#4a3228'], edge: '#140c08', width: 17 }, wing: { tint: ['#f4dccf', '#ffffff'], edge: '#e2c3b4' }, plate: { bg: ['#fff6ee', '#f1dccb'], border: '#c9a58e', ink: '#3a2620' }, hole: 0.43, art: { frame: null, wing: null } },
  uranus: { id: 'uranus', label: '看板の円 (天王星)', ring: { kind: 'sign', palette: ['#9fd6e6', '#5fb0c9', '#3a86a3', '#7cc3d8'], edge: '#24607a', width: 15 }, wing: { tint: ['#d9eef5', '#ffffff'], edge: '#bcdce8' }, plate: { bg: ['#f7fcff', '#dcedf4'], border: '#9cc6d6', ink: '#24506a' }, hole: 0.435, art: { frame: null, wing: null } },
  saturn: { id: 'saturn', label: 'ボイス盤 (土星)', ring: { kind: 'record', palette: ['#e8c468', '#b98a3a', '#6f4a1a', '#d9a94b'], edge: '#3a2410', width: 14 }, wing: whiteWing, plate: creamPlate, hole: 0.43, art: { frame: null, wing: null } },
  pluto: { id: 'pluto', label: '絵本の円 (冥王星)', ring: { kind: 'book', palette: ['#b88a6a', '#8a5a3e', '#5a3624', '#a2704f'], edge: '#3a2216', width: 16 }, wing: { tint: ['#eadff0', '#ffffff'], edge: '#d4c6df' }, plate: { bg: ['#fff7ea', '#f0dfc0'], border: '#cdb28a', ink: '#4a2e1e' }, hole: 0.43, art: { frame: null, wing: null } },
  neptune: { id: 'neptune', label: '貝がらの円 (海王星)', ring: { kind: 'shell', palette: ['#f7e6ee', '#e3b9cf', '#b98aa8', '#efd0df'], edge: '#8a5c7a', width: 15 }, wing: { tint: ['#e9e2f7', '#ffffff'], edge: '#d3c9ea' }, plate: { bg: ['#fffafc', '#f4e3ec'], border: '#dab5c9', ink: '#5a3a52' }, hole: 0.435, art: { frame: null, wing: null } },
};
export const DEFAULT_THEME = 'jupiter';
export const themeOf = (t?: string | FrameTheme | null): FrameTheme => (typeof t === 'object' && t ? t : THEMES[t ?? DEFAULT_THEME] ?? THEMES[DEFAULT_THEME]);
