/** a tiny seeded random (the same one the dome's paint code uses; paint.ts re-exports it) */
export function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/**
 * The look of the Bluena shelf, shared by BOTH presentations: the seated 3D dome browser (components/moon3d/DomeBrowser.ts, drawn on canvas) and the compact
 * DOM sheet (components/bluena/BluenaShelf.tsx, drawn in SVG / CSS). One place for the colours, the brushed ring recipe, the badges, the folder label rules
 * and the planet icons, so the two never drift apart. Flat, no glow. Reference size: the dome paints a thumbnail with radius REF_R in a 192 px atlas cell;
 * the sheet scales every number by (its radius / REF_R).
 */
export const REF_R = 72;
export const SHELF_FONT = '"Hiragino Maru Gothic ProN","Zen Maru Gothic","Yu Gothic","Noto Sans JP",sans-serif';
export const shelfHash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

export const SHELF_COLORS = {
  /** the cream of rings, badges, seams and the label tab */
  cream: '#f6ecd2',
  /** the folder label tab fill and its ink */
  tab: 'rgba(248,239,216,0.96)', tabInk: '#5b4630', tabLine: 'rgba(122,94,68,0.55)', iconLine: '#7a5e44',
  /** the badge ink (music note, stack lines, move arrows) and its outline */
  badgeInk: '#5a4a7a', badgeLine: 'rgba(120,98,70,0.7)',
  /** the soft dark backing behind a thumbnail */
  backing: 'rgba(14,16,50,0.66)', night: '#0e1032',
  /** the empty folder slot ring */
  emptyRing: 'rgba(246,236,210,0.8)',
  /** a thumbnail without its picture yet */
  placeholders: ['#e8b9a7', '#b9d4e8', '#d6c7ec', '#c8e3c2', '#f3dfa6', '#e8c0d8'],
  /** the swirl round a just-made bundle */
  swirl: 'rgba(190,184,250,0.95)',
} as const;
export const placeholderOf = (id: string) => SHELF_COLORS.placeholders[shelfHash(id) % SHELF_COLORS.placeholders.length];

/** the small kind icon of a folder label (a planet disc, the own-works star, the user-folder tab) */
export const PLANET_BASE: Record<string, string> = { jupiter: '#e9bd8a', mercury: '#b6c0d8', mars: '#dd7a5c', venus: '#f0d58c', saturn: '#e6cf9a', own: '#f6e6a0', folder: '#cfc6f0' };
export const planetBase = (planet: string) => PLANET_BASE[planet] ?? '#cfc8e6';

/** the label text of a folder: the folder's own title (smart folders keep theirs; user titles are already cut to 12 characters by the model) */
export const labelText = (title: string) => title.trim() || 'フォルダ';

/**
 * The dry-brush ring: three passes (two cream, one thin silver inside), each a run of arcs with small gaps and a wobbling radius (no glow).
 * Pure: the same seed gives the same strokes. Numbers are in reference pixels (REF_R = 72): the radius is REF_R + `off`, the line width is `w`.
 * A bundle (`wide`) gets a 1.35x outer pass.
 */
export type RingStroke = { a0: number; a1: number; off: number; w: number; color: string };
export const RING_PASS = [
  { color: 'rgba(250,243,224,0.95)', w: 6.5, off: 1.5, gap: false },
  { color: 'rgba(246,236,210,0.62)', w: 3, off: 4, gap: true },
  { color: 'rgba(205,214,240,0.8)', w: 2, off: -5, gap: true },
] as const;
export function ringStrokes(seed: number, wide: boolean): RingStroke[] {
  const rr = rng(seed), TAU = 6.2832, out: RingStroke[] = [];
  for (let pass = 0; pass < 3; pass++) {
    const P = RING_PASS[pass];
    let a = rr() * 6.28; const end = a + TAU;
    while (a < end - 0.05) {
      const len = 0.5 + rr() * 0.9;
      const gap = P.gap ? 0.03 + rr() * 0.1 : 0;
      out.push({ a0: a, a1: Math.min(end, a + len), off: P.off + (rr() - 0.5) * 1.6, w: P.w * (wide && pass === 0 ? 1.35 : 1), color: P.color });
      a += len + gap;
    }
  }
  return out;
}
/** the ring seed of an item (a bundle and an item with the same id would match; ids are unique) */
export const ringSeed = (id: string) => shelfHash(id) ^ 0x9e3779b9;

/** the badge sits on the ring at this angle (lower right); its radius is this share of the cell */
export const BADGE = { angle: 0.8, cellShare: 0.085, cell: 192 } as const;
/** the compact sheet: sizes and the share of the screen it may take */
export const SHEET = { thumbPad: 84, thumbPhone: 68, gap: 14, maxPad: 0.55, maxPhone: 0.7 } as const;
/** a screen whose short side is under 600 px is a phone */
export const isPhoneBox = (w: number, h: number) => Math.min(w, h) < 600;
/** the share of the container's height the sheet may take: <= 55% on an iPad (either orientation), <= 70% on a phone */
export const sheetFraction = (w: number, h: number) => (isPhoneBox(w, h) ? SHEET.maxPhone : SHEET.maxPad);
export const thumbSize = (w: number, h: number) => (isPhoneBox(w, h) ? SHEET.thumbPhone : SHEET.thumbPad);

/** the tiny marks on a thumbnail (reference units like BADGE): the planet disc on top, the 'mine' star at the bottom; both small, flat */
export const MARKS = { planetAngle: -1.5708, mineAngle: 1.5708, r: 11, star: '#c9892f' } as const;
