import { FONT_SLICES } from './fontSlices.generated';
import { DEFAULT_TITLE_FONT, themeOf, type FrameTheme } from './themes';

/**
 * Self-hosted typefaces as unicode-range SLICES (owner 2026-12-19: kanji outside our old subset fell back to another face, so a title mixed two typefaces).
 * Both OFL faces are served complete: one slice for kana / Latin / symbols and ~34 slices of 192 kanji each (the whole JIS X 0208 set, levels 1 + 2), all
 * under the SAME family name, so any kanji a user types comes from the same face and the browser downloads only the slices a text needs (like Google Fonts).
 *   JupiterTitle = Kaisei Decol Bold (frame titles, author names; weight 700)      JupiterWord = Yusei Magic (uchiwa / sail words)
 * Licences: public/fonts/slices/*-OFL.txt. The system rounded stack stays only as the LAST resort (a glyph outside JIS, or the file failing to load).
 * Canvas / WebGL text must `await ensureGlyphs(family, text)` (document.fonts.load for the exact characters) before rasterizing, and repaint when it resolves.
 */
const FACES: { family: string; slices: string; weight: string }[] = [
  { family: 'JupiterTitle', slices: 'kaisei', weight: '700' },
  { family: 'JupiterWord', slices: 'yusei', weight: '100 900' },
  { family: 'JupiterZenMaru', slices: 'zenmaru', weight: '700' },
  { family: 'JupiterYujiBoku', slices: 'yujiboku', weight: '400' },
  { family: 'JupiterMochiy', slices: 'mochiy', weight: '400' },
  { family: 'JupiterKurenaido', slices: 'kurenaido', weight: '400' },
];
export const FRAME_FONT_CSS = FACES.flatMap((f) => FONT_SLICES[f.slices].map((s) => `@font-face{font-family:'${f.family}';src:url(/fonts/slices/${s.file}) format('woff2');font-weight:${f.weight};font-style:normal;unicode-range:${s.range};font-display:swap}`)).join('');

let injected = false;
/** puts the @font-face rules into the page once (DOM text gets them from FRAME_CSS too; canvases / WebGL need them without any DOM frame) */
export function ensureFontCss() {
  if (injected || typeof document === 'undefined') return;
  injected = true;
  const st = document.createElement('style');
  st.setAttribute('data-font-slices', '1');
  st.textContent = FRAME_FONT_CSS;
  document.head.appendChild(st);
}

/** css `font` family stack for a theme's frame titles / author names */
export const titleFamily = (theme?: string | FrameTheme | null) => {
  const f = themeOf(theme).font?.title;
  return f ? `'${f.family}',${DEFAULT_TITLE_FONT}` : DEFAULT_TITLE_FONT;
};
export const titleWeight = (theme?: string | FrameTheme | null) => themeOf(theme).font?.title.weight ?? 800;

const ROUNDED = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';
/** canvas side: waits until the slices the exact characters need are loaded (resolves anyway after 4 s, or if the font fails: the fallback then draws) */
export async function ensureGlyphs(family: string, weight: number | string, text: string): Promise<boolean> {
  if (typeof document === 'undefined' || !document.fonts) return false;
  ensureFontCss();
  try {
    const spec = `${weight} 40px "${family}"`;
    const done = await Promise.race([document.fonts.load(spec, text || 'あ').then((l) => l.length > 0), new Promise<boolean>((r) => setTimeout(() => r(false), 4000))]);
    return done;
  } catch {
    return false;
  }
}

/** canvas side (the uchiwa words, with the theme's word face): resolves to the family stack once the glyphs of `text` are loaded */
export async function loadWordFont(theme: string | FrameTheme = 'jupiter', text = '', fallback = ROUNDED): Promise<string> {
  const w = themeOf(theme).font?.word;
  if (!w || typeof document === 'undefined') return fallback;
  await ensureGlyphs(w.family, 800, text);
  return `"${w.family}", ${fallback}`;
}

/** canvas side (WebGL plates and signs, the theme's title face): resolves once the glyphs of `text` are loaded; callers repaint after it */
export async function loadTitleFont(theme: string | FrameTheme = 'jupiter', text = ''): Promise<void> {
  const f = themeOf(theme).font?.title;
  if (f) await ensureGlyphs(f.family, f.weight, text);
}
if (typeof document !== 'undefined') ensureFontCss(); // any module that uses the faces gets the @font-face slices
