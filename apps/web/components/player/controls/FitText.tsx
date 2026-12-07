'use client';

import { useLayoutEffect, useRef, type CSSProperties } from 'react';

/**
 * Client 2026-12-06: names never break mid-word (えびす / け, MIKIE⭐︎DRIL / L) — one line, the letters shrink until the
 * name fits its box (down to `min` px), and only past that an ellipsis. `max`: the starting size (px).
 */
export function FitText({ text, max, min, className = '', style, testId }: { text: string; max: number; min: number; className?: string; style?: CSSProperties; testId?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let size = max;
      el.style.fontSize = `${size}px`;
      // measure the words themselves (scrollWidth rounds: 54.4px of letters reads as a fit in a 54px box and shows
      // 「MIKIE⭐︎DR…」), then shrink in half-pixel steps — a name is short, a few steps at most
      const inner = el.firstElementChild as HTMLElement | null;
      const width = () => (inner ? inner.getBoundingClientRect().width : el.scrollWidth);
      const room = el.clientWidth - 1;
      const w0 = width();
      if (w0 <= room || room <= 0) return;
      // audit 2: the letters' width goes with their size — one measured guess, then at most a few half-pixel steps
      // (stepping down from the top one half pixel at a time forced a layout per step: a long title as the runway's
      // model stopped was ~30 of them, the hitch you could see)
      size = Math.max(min, Math.floor(((max * room) / w0) * 2) / 2);
      el.style.fontSize = `${size}px`;
      for (let k = 0; k < 4 && size > min && width() > room; k++) {
        size = Math.max(min, size - 0.5);
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(el.parentElement ?? el);
    // the web font arriving after the first paint makes the letters wider: fit again then
    let live = true;
    document.fonts?.ready.then(() => live && fit()).catch(() => undefined);
    return () => {
      live = false;
      ro?.disconnect();
    };
  }, [text, max, min]);
  return (
    <span
      ref={ref}
      className={className}
      style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', wordBreak: 'keep-all', minWidth: 0, maxWidth: '100%', fontSize: max, ...style }}
      data-testid={testId}
    >
      <span style={{ display: 'inline' }}>{text}</span>
    </span>
  );
}
