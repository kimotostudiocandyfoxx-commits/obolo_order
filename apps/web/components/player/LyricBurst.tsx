'use client';

import { useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import type { CypherEngine, CypherState } from '@/lib/player/cypher/engine';
import { splitWords } from '@/lib/player/cypher/plan';
import { lyricTokens, titleTokens } from '@/lib/player/cypher/stage';
import { MAGIC_ROUND, tint } from './controls';
import { BRUSH_FACE, luminance, mix } from '@/lib/brushui/tokens';

/**
 * The cypher's words that pop in on the beat — shared by the cypher ring and the record race's cut-in (client
 * 2026-12-07). Which pieces are in is pure CSS from a `--said` variable the caller's frame loop writes on a parent.
 */

/** what is being rapped now: the post's words shared out over the take's phrases by how long each sounds */
export function captionFor(e: CypherEngine, s: CypherState, words: string): { text: string; said: number } {
  if (s.active < 0) return { text: '', said: 0 };
  const voiced = e.voicedOf(s.active);
  if (!voiced?.length) return { text: captionOf(words, s.phrase, s.phrases || 1), said: s.said };
  return { text: splitWords(words, voiced)[s.phraseIdx] ?? '', said: s.said };
}

/** the part of a post being rapped now: the words cut into as many pieces as the voice has phrases */
export function captionOf(words: string, phrase: number, phrases: number): string {
  const w = words.trim();
  if (!w || phrases <= 1) return w;
  // cut at the natural breaks first (。！？、 and spaces), then share them out over the phrases by length
  const bits = w.split(/(?<=[。！？!?、,\s])/).filter((x) => x.trim());
  if (bits.length < phrases) {
    const per = Math.ceil(w.length / phrases);
    return w.slice(phrase * per, (phrase + 1) * per) || w.slice(-per);
  }
  const total = w.length;
  const out: string[] = Array.from({ length: phrases }, () => '');
  let acc = 0;
  for (const b of bits) {
    const k = Math.min(phrases - 1, Math.floor((acc / total) * phrases));
    out[k] += b;
    acc += b.length;
  }
  return (out[Math.min(phrase, phrases - 1)] || w).trim();
}


/**
 * The words being rapped now, popping in one piece at a time as they are heard (client 2026-12-07 pick 2): big rounded
 * type with a dark outline, each piece scaling/tilting into place; the big pieces in the singer's own colour. Which
 * pieces are in is pure CSS from the `--said` variable the frame loop writes on the parent (no React update per frame).
 */
export function LyricBurst({ text, colour, accent, title = false, lines = 3, brush = false }: { text: string; colour: string; accent: string; /** a work's title: broken only at its own breaks (titleTokens) */ title?: boolean; /** it must fit in this many lines (the size steps down until it does) */ lines?: number; /** client 2026-12-14 (Saturn's cypher): the brush face with a night-ink edge, no glow */ brush?: boolean }) {
  const toks = useMemo(() => (title ? titleTokens(text) : lyricTokens(text)), [text, title]);
  const box = useRef<HTMLDivElement | null>(null);
  // audit (R54): words ran off the right edge / broke mid-word on phones — whole words wrap, and the size steps down
  // until the piece fits in three lines inside the box (measured once per piece, never per frame)
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let fit = 1;
    el.style.setProperty('--fit', '1');
    const floor = title ? 0.4 : 0.5;
    for (let k = 0; k < 12; k++) {
      const fs = parseFloat(getComputedStyle(el).fontSize) || 30;
      const tooWide = Array.from(el.children).some((c) => (c as HTMLElement).offsetWidth > el.clientWidth + 2);
      if (!tooWide && el.scrollHeight <= fs * 1.12 * (lines + 0.2)) break;
      fit = Math.max(floor, fit - 0.08);
      el.style.setProperty('--fit', String(fit));
      if (fit <= floor) break;
    }
  }, [toks, lines, title]);
  if (!toks.length) return null;
  // brush (Saturn's cypher): a dark singer colour (MONBAN's deep violet) would vanish on the night stage — lifted
  // towards the paper white until it reads (never a glow)
  const big = brush && /^#[0-9a-f]{6}$/i.test(accent) && luminance(accent) < 0.28 ? mix(accent, '#fff8ee', 0.55) : accent;
  return (
    <>
    {/* audit 2: hoisted into <head> once (a <style> mounted with every phrase restyled the whole page) */}
    <style href="lyric-burst" precedence="default">
      {LYRIC_CSS}
    </style>
    <div ref={box} className={brush ? 'cyLyric cyBrush' : 'cyLyric'} style={{ ['--n' as string]: String(toks.length), fontFamily: brush ? BRUSH_FACE : MAGIC_ROUND } as CSSProperties} data-testid="cypher-caption" data-pieces={toks.length}>
      {toks.map((t, i) => (
        <span
          key={i}
          className={t.big ? 'cyTok cyBig' : 'cyTok'}
          style={{ ['--i' as string]: String(i), ['--r' as string]: String(t.rot), color: t.big ? big : '#fff8ee', textShadow: brush ? '0 3px 0 rgba(20,8,32,.6)' : `0 0 18px ${tint(t.big ? accent : colour, 0.75)}, 0 4px 0 rgba(10,4,20,.55)` } as CSSProperties}
        >
          {t.text}
        </span>
      ))}
    </div>
    </>
  );
}


const LYRIC_CSS = `
@keyframes cyFade { from { opacity: 0; } to { opacity: 1; } }
.cyLyric { display: flex; flex-wrap: wrap; justify-content: center; align-items: baseline; line-height: 1.12; font-weight: 900; font-size: calc(clamp(26px, 7.2vw, 54px) * var(--fit, 1)); letter-spacing: .02em; max-width: 88vw; margin: 0 auto; animation: cyFade .18s ease-out both; }
/* client 2026-12-07 (R54, iPad): the glow was cut off in a straight line — the box clipped it (overflow hidden) and each
   word sat on its own compositing layer (will-change), whose bounds Safari cuts the text-shadow to. No clipping box, no
   per-word layer, and padding inside each word (taken back by a negative margin) so the glow always has room. */
.cyTok {
  display: inline-block; margin: -.32em -.08em; padding: .32em .18em; white-space: nowrap; -webkit-text-stroke: .1em rgba(10,4,20,.82); paint-order: stroke fill;
  --p: clamp(0, calc((var(--said, 0) * var(--n, 1) - var(--i, 0)) * 2.4 + .3), 1);
  opacity: var(--p);
  transform: translateY(calc((1 - var(--p)) * .42em)) rotate(calc(var(--r, 0) * var(--p) * 1deg)) scale(calc(.82 + var(--p) * .18 + (1 - var(--p)) * var(--p) * .9));
}
.cyBig { font-size: 1.24em; }
.cyBrush { font-weight: 400; }
.cyBrush .cyTok { -webkit-text-stroke: .14em rgba(20,8,32,.9); }
@media (prefers-reduced-motion: reduce) { .cyTok { transform: none; } }
`;
