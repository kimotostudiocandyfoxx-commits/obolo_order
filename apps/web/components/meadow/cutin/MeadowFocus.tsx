'use client';

import { useEffect, useRef, useState } from 'react';
import { useKeyNav } from '@/lib/input/parity';
import type { MeadowView } from '../MeadowCanvas';

/**
 * Keyboard / TV-remote focus for the meadow (input parity): Tab or ] / [ (or the arrows, when nothing else steers) moves a round FOCUS RING between the friends'
 * winged frames, Enter or Space opens the focused one (the same event a tap sends: 'meadow:frameTap'). The ring only shows once the keyboard was used.
 * Switched off while a tap card is open (the card has its own keys).
 */
export function MeadowFocus({ view }: { view: React.MutableRefObject<MeadowView | null> }) {
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const idRef = useRef<number | null>(null);
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const o = () => setOpen(true), c = () => setOpen(false);
    window.addEventListener('meadow:cardopen', o);
    window.addEventListener('meadow:cardclose', c);
    return () => { window.removeEventListener('meadow:cardopen', o); window.removeEventListener('meadow:cardclose', c); };
  }, []);
  const cycle = (k: 1 | -1) => {
    const fr = [...(view.current?.frames() ?? [])].sort((a, b) => a.x - b.x);
    if (!fr.length) return;
    const i = fr.findIndex((f) => f.id === idRef.current);
    idRef.current = fr[(i + k + fr.length * 2) % fr.length].id;
    setOn(true);
  };
  useKeyNav({
    onNext: () => cycle(1),
    onPrev: () => cycle(-1),
    onEnter: () => { if (on && idRef.current != null) window.dispatchEvent(new CustomEvent('meadow:frameTap', { detail: { id: idRef.current } })); },
  }, !open);
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = ring.current, f = view.current?.frames().find((x) => x.id === idRef.current);
      if (!el) return;
      if (!f || open) return void (el.style.opacity = '0');
      const d = f.d * 1.12;
      el.style.opacity = '1';
      el.style.width = el.style.height = `${d}px`;
      el.style.transform = `translate(${f.x - d / 2}px, ${f.y - d / 2}px)`;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on, open, view]);
  if (!on) return null;
  return <div ref={ring} aria-hidden data-focus-ring style={{ position: 'absolute', left: 0, top: 0, borderRadius: '50%', border: '4px solid #fff6de', boxShadow: '0 0 0 3px #6b4a2e, 0 0 0 7px rgba(255,246,222,.6)', pointerEvents: 'none', zIndex: 14, opacity: 0 }} />;
}
