// Soft family hair colours for the animal hair / wig accessories: each colour = 3 stops (shadow / base / light) in sRGB 0..1, the shadow is a darker + warmer version of the hue, never black (same rule as the human 3D soft palette, styleMatch.ts).
const h = (s: string): [number, number, number] => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
export type HairTriple = { shade: [number, number, number]; base: [number, number, number]; light: [number, number, number]; tie: [number, number, number] };
const mk = (shade: string, base: string, light: string, tie = '#f08a9a'): HairTriple => ({ shade: h(shade), base: h(base), light: h(light), tie: h(tie) });
/** natural-ish soft colours first (the common choices), then the cute colours */
export const HAIR_COLOURS: Record<string, HairTriple> = {
  cocoa: mk('#5a3b32', '#7a5444', '#9a7260', '#f08a9a'),
  chestnut: mk('#7b4c38', '#a06a4c', '#c18d68', '#f4a3b4'),
  honey: mk('#b87c42', '#dcaa60', '#f2cf8e', '#f08a9a'),
  milk: mk('#cdb596', '#efe1c8', '#fff7e6', '#f4a3b4'),
  ink: mk('#352f45', '#4f4863', '#706985', '#f4a3b4'),
  sakura: mk('#d3768e', '#f3a4b6', '#ffcad4', '#ffffff'),
  coral: mk('#be4f40', '#e87a62', '#f8a088', '#fff1c8'),
  lilac: mk('#8a70b6', '#b9a0dc', '#d9c8f0', '#ffffff'),
  sky: mk('#5d90bb', '#8fc2e6', '#b8def5', '#ffffff'),
  mint: mk('#5ea688', '#8fd3b4', '#bdebd3', '#ffffff'),
  peach: mk('#d98a62', '#f6b48c', '#ffd5b4', '#ffffff'),
  wine: mk('#7e3552', '#a8546f', '#cc7d93', '#f6c1cf'),
  silver: mk('#8f98ab', '#c4cad8', '#e9edf5', '#f4a3b4'),
  lemon: mk('#c9a63a', '#f0d56c', '#fff0a8', '#f08a9a'),
  teal: mk('#3f8a8f', '#6fb8b8', '#a2dcd6', '#fff1c8'),
  plum: mk('#6a4a8e', '#8d6bb3', '#b79ad6', '#ffd6e0'),
};
export const HAIR_COLOUR_IDS = Object.keys(HAIR_COLOURS);
