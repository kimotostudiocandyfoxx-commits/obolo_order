'use client';

import { useCallback, useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { TAP } from './ui';

/**
 * A snap carousel: ONE big round item in the centre, its neighbours smaller and dimmer, swipe / scroll sideways to choose (the centred item is the choice).
 * Arrows (44 px) for a mouse / switch users; tapping a neighbour centres it. The scale of each item follows its distance from the centre (written straight to the DOM in a
 * rAF, no React render per frame). `onIndex` fires once the scroll settles on a new item.
 */
export function Carousel({ count, index, onIndex, size, gap = 14, render, label, ink = '#fff6de', style, big = false }: { /** big items (mirrors): a gentler pile, the neighbours peek from behind the centre (use a NEGATIVE gap) */ big?: boolean; count: number; index: number; onIndex: (i: number) => void; size: number; gap?: number; render: (i: number, active: boolean) => ReactNode; label: string; ink?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const item = size + gap;
  const settle = useRef<number | undefined>(undefined);
  const fromUser = useRef(false);
  const last = useRef(index);
  last.current = index;

  const paint = useCallback(() => {
    const el = ref.current; if (!el) return;
    const pos = el.scrollLeft / item;
    for (let i = 0; i < el.children.length; i++) {
      // a dense strip: the centre item is the biggest, the neighbours step down gently (never below 0.8 so they stay tappable)
      const c = el.children[i] as HTMLElement, dist = Math.min(4, Math.abs(i - pos));
      const sc = big ? Math.max(0.5, 1 - Math.min(dist, 1.6) * 0.36) : dist < 1 ? 1.28 - dist * 0.2 : Math.max(0.8, 1.08 - (dist - 1) * 0.1);
      c.style.transform = `scale(${sc.toFixed(3)})`;
      c.style.opacity = big ? String(Math.max(0.55, 1 - dist * 0.3).toFixed(2)) : String(Math.max(0.62, 1 - dist * 0.12).toFixed(2));
      c.style.zIndex = String(10 - Math.round(dist * 3));
    }
  }, [item]);

  const to = useCallback((i: number, smooth: boolean) => {
    const el = ref.current; if (!el) return;
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: Math.max(0, Math.min(count - 1, i)) * item, behavior: smooth && !reduce ? 'smooth' : 'auto' });
  }, [count, item]);

  // follow the value from outside (first paint, arrows, state changes); a scroll the user made is not fought
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (!fromUser.current && Math.round(el.scrollLeft / item) !== index) to(index, el.scrollLeft !== 0);
    paint();
  }, [index, item, to, paint]);

  const onScroll = () => {
    paint();
    const el = ref.current; if (!el) return;
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const i = Math.max(0, Math.min(count - 1, Math.round(el.scrollLeft / item)));
      fromUser.current = false;
      if (i !== last.current) onIndex(i);
    }, 110);
  };
  useEffect(() => () => window.clearTimeout(settle.current), []);

  const arrow = (dir: -1 | 1) => (
    <button type="button" aria-label={dir < 0 ? 'まえへ' : 'つぎへ'} disabled={index + dir < 0 || index + dir > count - 1} onClick={() => { fromUser.current = false; onIndex(index + dir); to(index + dir, true); }} data-arrow={dir < 0 ? 'prev' : 'next'}
      style={{ position: 'absolute', top: '50%', [dir < 0 ? 'left' : 'right']: 0, transform: 'translateY(-50%)', width: TAP, height: TAP, border: 0, background: 'none', padding: 0, cursor: 'pointer', opacity: index + dir < 0 || index + dir > count - 1 ? 0.25 : 0.9, zIndex: 2 }}>
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden style={{ display: 'block', margin: 'auto' }}><path d={dir < 0 ? 'M16 4 7 13l9 9' : 'M10 4l9 9-9 9'} fill="none" stroke={ink} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );
  return (
    <div role="group" aria-roledescription="carousel" aria-label={label} style={{ position: 'relative', width: '100%', ...style }} data-carousel={label}>
      <div ref={ref} onScroll={onScroll} onTouchStart={() => { fromUser.current = true; }} onMouseDown={() => { fromUser.current = true; }} className="pf-car"
        style={{ display: 'flex', overflowX: 'auto', overflowY: 'hidden', scrollSnapType: 'x mandatory', padding: `${big ? size * 0.03 : size * 0.34}px calc(50% - ${size / 2}px)`, boxSizing: 'border-box', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', overscrollBehaviorX: 'contain' }}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} data-item={i} data-active={i === index ? '1' : '0'} aria-current={i === index} onClick={() => { if (i !== index) { fromUser.current = false; onIndex(i); to(i, true); } }}
            style={{ flex: 'none', width: size, height: size, marginRight: i === count - 1 ? 0 : gap, scrollSnapAlign: 'center', scrollSnapStop: 'always', willChange: 'transform', cursor: 'pointer', transformOrigin: '50% 50%' }}>
            {render(i, i === index)}
          </div>
        ))}
      </div>
      {arrow(-1)}{arrow(1)}
    </div>
  );
}
