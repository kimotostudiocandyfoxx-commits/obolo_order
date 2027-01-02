import { READER } from './config';

/** split a text work into pages of about `charsPerPage`, breaking at a newline or a Japanese full stop when one is near (never inside a line's first 60 %) */
export function paginate(text: string, per: number = READER.charsPerPage): string[] {
  const src = text.replace(/\r\n?/g, '\n').trim(); if (!src) return [];
  const pages: string[] = []; let i = 0;
  while (i < src.length && pages.length < READER.maxPages) {
    let end = Math.min(src.length, i + per);
    if (end < src.length) { const win = src.slice(i + Math.floor(per * 0.6), end); const cut = Math.max(win.lastIndexOf('\n'), win.lastIndexOf('。'), win.lastIndexOf('！'), win.lastIndexOf('？')); if (cut >= 0) end = i + Math.floor(per * 0.6) + cut + 1; }
    pages.push(src.slice(i, end).trim()); i = end;
  }
  return pages;
}
/** pages that fit a sheet of `cols` full-width characters by `lines` lines: every character can be read, nothing is cut at the lower edge. A page ends after a full stop or a line break when one is in its last third; a stop or a closing bracket may hang at a line's end */
export function paginateFit(text: string, cols: number, lines: number): string[] {
  const src = text.replace(/\r\n?/g, '\n').trim(), pages: string[] = []; let i = 0;
  while (i < src.length) {
    let row = 0, col = 0, j = i, good = -1; const width = (c: string) => (c.charCodeAt(0) < 0x250 ? 0.6 : 1);
    for (; j < src.length; j++) { const c = src[j]; if (c === '\n') { row++; col = 0; if (row >= lines) { j++; break; } if (row > lines * 0.66) good = j + 1; continue; } if (col + width(c) > cols && !/[。、！？」』）]/.test(c)) { row++; col = 0; if (row >= lines) break; } col += width(c); if (/[。！？]/.test(c) && row >= lines * 0.66) good = /[」』）]/.test(src[j + 1] ?? '') ? j + 2 : j + 1; }
    const end = j >= src.length ? src.length : good > i ? good : j; pages.push(src.slice(i, end).trim()); i = end; while (src[i] === '\n') i++;
  }
  return pages.filter((p) => p);
}
/** the taste on a tap card: the first lines of the text (at most READER.tasteLines, each at most 22 characters) */
export function tasteOf(text: string | null): string[] {
  if (!text) return []; const lines: string[] = [];
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) { let s = raw.trim(); while (s && lines.length < READER.tasteLines) { lines.push(s.slice(0, 22)); s = s.slice(22).trim(); } if (lines.length >= READER.tasteLines) break; }
  return lines;
}
/** text limit check (design section 7 / core book rules): false = too long */
export const withinLimits = (text: string, pages: number): boolean => text.length <= READER.maxChars && pages <= READER.maxPages;
/** resume page per reader and work (localStorage in the lab; the core later): pure helpers over a tiny KV */
export type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };
const key = (id: string) => `pluto.page.${id}`;
export const loadPage = (kv: KV, id: string, pages: number): number => { const n = Number(kv.getItem(key(id))); return Number.isFinite(n) ? Math.max(0, Math.min(Math.max(0, pages - 1), Math.floor(n))) : 0; };
export const savePage = (kv: KV, id: string, page: number): void => kv.setItem(key(id), String(Math.max(0, Math.floor(page))));
/** a swipe is a page turn when it is mostly horizontal and long enough; left swipe = next (reading direction of horizontal text) */
export function swipeTurn(dx: number, dy: number, minPx = 40): -1 | 0 | 1 { if (Math.abs(dx) < minPx || Math.abs(dx) < Math.abs(dy) * 1.4) return 0; return dx < 0 ? 1 : -1; }
