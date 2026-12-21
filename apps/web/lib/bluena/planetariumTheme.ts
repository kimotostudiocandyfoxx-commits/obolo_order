import type { CSSProperties } from 'react';

/**
 * The PLANETARIUM design system (owner 2026-12-21): the seated dome is "an ultra-luxury planetarium-style cinema", a different world from the rest of the app. Tokens only (pure, tested):
 * a near-black / indigo palette, warm ivory text, champagne accents used sparingly as single hairlines, muted brass for the secondary; no white rings, no bright blue, no cream pills,
 * no rounded / hand-lettered faces. Three typographic directions (`?dometype=1|2|3`, default 1). Used by the 3D label textures, the overlay, the planet strip and title, the bundle column.
 */
export const PL = {
  ink0: '#05050f', ink1: '#0b0b1e', panel: '#0e0e22',
  /** primary text: warm ivory; secondary: a muted ivory; quiet: a soft lavender grey (Japanese names, counts) */
  ivory: '#efe6d2', ivory2: '#cdc4ae', quiet: '#a49db8',
  /** the accents: champagne for hairlines and small marks, brass for secondary marks */
  champagne: '#d8bf8a', brass: '#9a8355',
  hair: 1, ease: 'cubic-bezier(.4,0,.2,1)', ms: 450,
} as const;

export type TypeDir = 1 | 2 | 3;
export type TypeSet = { id: TypeDir; name: string; /** titles, row names, caps: wide tracking */ title: string; /** small English text and numbers */ body: string; /** Japanese */ ja: string; href: string; titleWeight: number; jaWeight: number; tracking: number };
export const TYPES: Record<TypeDir, TypeSet> = {
  1: { id: 1, name: 'Classic cinema', title: "'Cinzel','Cormorant SC','Trajan Pro','Times New Roman',serif", body: "'Cormorant Garamond','Garamond','Times New Roman',serif", ja: "'Shippori Mincho','Hiragino Mincho ProN','Yu Mincho',serif", titleWeight: 500, jaWeight: 400, tracking: 0.36,
    href: 'https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600&family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&family=Shippori+Mincho:wght@400;500&display=swap' },
  2: { id: 2, name: 'Modern luxury', title: "'Cormorant Garamond','Garamond','Times New Roman',serif", body: "'Jost','Helvetica Neue','Arial',sans-serif", ja: "'Zen Old Mincho','Hiragino Mincho ProN','Yu Mincho',serif", titleWeight: 400, jaWeight: 400, tracking: 0.42,
    href: 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300;400;500&family=Jost:wght@300;400&family=Zen+Old+Mincho:wght@400;500&display=swap' },
  3: { id: 3, name: 'Atelier', title: "'Playfair Display SC','Playfair Display','Times New Roman',serif", body: "'Playfair Display','Times New Roman',serif", ja: "'Noto Serif JP','Hiragino Mincho ProN','Yu Mincho',serif", titleWeight: 400, jaWeight: 300, tracking: 0.3,
    href: 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;1,400&family=Playfair+Display+SC:wght@400&family=Noto+Serif+JP:wght@300;400&display=swap' },
};
export const typeFrom = (q: string | null | undefined): TypeDir => (q === '2' ? 2 : q === '3' ? 3 : 1);

/** the English names of the two fixed rows (tiny tracked caps) with their Japanese names under them; user rows show only their own title */
export const ROW_NAMES: Record<string, { en: string; ja: string }> = { made: { en: 'MADE', ja: '作ったもの' }, collected: { en: 'COLLECTED', ja: 'あつめたもの' } };
export const rowName = (id: string, title: string): { en: string; ja: string } => ROW_NAMES[id] ?? { en: '', ja: title };

// ---- contrast (WCAG): every text colour against the darkest and the lightest backdrop it sits on ----
const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
export const luminance = (hex: string) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
export const contrast = (a: string, b: string) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** the text colours and the backdrop they are read on (the scrim keeps the picture under the text no lighter than SCRIM_MAX) */
export const SCRIM_MAX = '#1a1830';
export const TEXT_PAIRS: [string, string][] = [[PL.ivory, PL.ink1], [PL.ivory, SCRIM_MAX], [PL.ivory2, PL.ink1], [PL.quiet, PL.ink1], [PL.quiet, PL.panel], [PL.champagne, PL.ink1], [PL.champagne, PL.panel], [PL.ivory, PL.panel]];

// ---- styles of the DOM parts of the seated space ----
/** a thin text button: uppercase tracked English + a tiny Japanese, a hairline underline (primary) or a hairline border */
export const plText = (t: TypeSet, extra: CSSProperties = {}): CSSProperties => ({ minHeight: 44, padding: '0 14px', border: 'none', background: 'transparent', color: PL.ivory, fontFamily: t.title, fontWeight: t.titleWeight, fontSize: 13, letterSpacing: `${t.tracking * 0.6}em`, textTransform: 'uppercase', borderBottom: `${PL.hair}px solid ${PL.champagne}`, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8, touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent', ...extra });
export const plBox = (t: TypeSet, extra: CSSProperties = {}): CSSProperties => { const { borderBottom: _b, ...base } = plText(t); void _b; return { ...base, border: `${PL.hair}px solid ${PL.champagne}`, background: 'rgba(8,8,24,0.72)', padding: '0 16px', ...extra }; };
/** a dark matte panel with a hairline border (sheets, toasts, rename) */
export const plPanel = (extra: CSSProperties = {}): CSSProperties => ({ background: PL.panel, border: `${PL.hair}px solid ${PL.brass}`, color: PL.ivory, padding: 20, ...extra });

/** loads the chosen direction's web fonts once (font-display: swap via the Google css), then calls back when the faces are usable (canvas textures repaint) */
export function loadDomeFonts(t: TypeSet, done?: () => void): void {
  if (typeof document === 'undefined') return;
  if (!document.querySelector(`link[data-dome-type="${t.id}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = t.href; l.setAttribute('data-dome-type', String(t.id)); document.head.appendChild(l); }
  if (!done || !document.fonts?.load) return;
  void Promise.all([document.fonts.load(`${t.titleWeight} 20px ${t.title}`, 'MADE COLLECTED'), document.fonts.load(`${t.jaWeight} 14px ${t.ja}`, '作ったもの')]).then(done).catch(() => undefined);
}
/** the entrance of the seated space ('house lights down'): the delay (ms) of each part, title first, then the strip, then the rows, 60 ms apart; reduced effects = none */
export const ENTRANCE = { scrimMs: 800, parts: ['title', 'strip', 'rows'] as const, stagger: 60, base: 500 };
export const entranceDelay = (part: (typeof ENTRANCE.parts)[number], reduced: boolean): number => (reduced ? 0 : ENTRANCE.base + ENTRANCE.parts.indexOf(part) * ENTRANCE.stagger);
