/**
 * The seated dome's frame / label tokens (the adopted theme 1; the other four themes, the background painter and the /lab/dome-themes page were removed). Used by DomeBrowser.ts (thumbnail frame + label plaques).
 */
export type DomeStyleId = 1; // the adopted theme (the other four premium themes were removed)

export type LabelShape = 'paper' | 'plaque' | 'scallop' | 'deckle';
export type DomeTheme = {
  id: DomeStyleId; name: string; nameJa: string;
  /** the thumbnail frame: an extra matte hairline ring outside the cream brush ring (null = none), and an inner dark ring */
  ring: { gold: string | null; goldW: number; inner: string | null; innerW: number };
  /** the folder label: its shape and colours (paper, edge, ink, accent = the brass / gold used on it) */
  label: { shape: LabelShape; paper: string; paper2: string; outline: string; accent: string; ink: string };
  /** the floor: the ring where the dome meets the base (colour, tube radius in world units / avatar heights) */
  base: { color: string; r: number; hair: string | null };
  /** the edge darkening: 0 = none (the host draws one flat radial vignette; it breathes slowly, static in reduced effects) */
  vignette: number;
  /** the gold hairline round the pencil / back buttons */
  button: string | null;
  /** a very small drift of the background (degrees of azimuth) */
  drift: number;
};
export const DOME_THEMES: Record<DomeStyleId, DomeTheme> = {
  1: { id: 1, name: 'Deep-space star observatory', nameJa: 'うちゅうの ほしの てんもんだい',
    ring: { gold: '#c9a24a', goldW: 3.2, inner: '#1b1744', innerW: 3 }, label: { shape: 'plaque', paper: '#f3e6c6', paper2: '#e6d2a4', outline: '#8a6a2a', accent: '#c9a24a', ink: '#3a2a12' },
    base: { color: '#b8913a', r: 0.07, hair: '#e3c778' }, vignette: 0.32, button: '#c9a24a', drift: 0.6 },
};
