import { DEFAULT_TITLE_FONT, THEMES, themeOf, type FrameTheme } from './themes';

/** @font-face rules for every theme that bundles a title face (kana, Latin and the kanji the app uses; characters outside the subset fall back to the rounded stack) */
export const FRAME_FONT_CSS = Object.values(THEMES)
  .filter((t) => t.font)
  .map((t) => `@font-face{font-family:'${t.font!.title.family}';src:url(${t.font!.title.url}) format('woff2');font-weight:${t.font!.title.weight};font-style:normal;font-display:swap}`)
  .join('');

/** css `font` family stack for a theme's frame titles / author names */
export const titleFamily = (theme?: string | FrameTheme | null) => {
  const f = themeOf(theme).font?.title;
  return f ? `'${f.family}',${DEFAULT_TITLE_FONT}` : DEFAULT_TITLE_FONT;
};
export const titleWeight = (theme?: string | FrameTheme | null) => themeOf(theme).font?.title.weight ?? 800;

/** canvas side (the uchiwa words): load the theme's word face once; resolves to the family stack to draw with */
const wordLoads = new Map<string, Promise<string>>();
export function loadWordFont(theme: string | FrameTheme = 'jupiter', fallback = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif'): Promise<string> {
  const w = themeOf(theme).font?.word;
  if (!w || typeof document === 'undefined') return Promise.resolve(fallback);
  let p = wordLoads.get(w.family);
  if (!p) {
    p = new FontFace(w.family, `url(${w.url})`, { weight: '1 1000' })
      .load()
      .then((f) => (document.fonts.add(f), `"${w.family}", ${fallback}`))
      .catch(() => (wordLoads.delete(w.family), fallback)); // a failed load is not remembered: the next call tries again
    wordLoads.set(w.family, p);
  }
  return p;
}

/** canvas side (WebGL plates): load the theme's title face once (the DOM gets it from FRAME_CSS); resolves when usable or failed (the fallback stack draws then) */
const titleLoads = new Map<string, Promise<void>>();
export function loadTitleFont(theme: string | FrameTheme = 'jupiter'): Promise<void> {
  const f = themeOf(theme).font?.title;
  if (!f || typeof document === 'undefined') return Promise.resolve();
  let p = titleLoads.get(f.family);
  if (!p) {
    p = new FontFace(f.family, `url(${f.url})`, { weight: String(f.weight) })
      .load()
      .then((ff) => void document.fonts.add(ff))
      .catch(() => void titleLoads.delete(f.family));
    titleLoads.set(f.family, p);
  }
  return p;
}
