'use client';

import { useEffect, useRef, useState } from 'react';
import { useKeyNav } from '@/lib/input/parity';
import { warpHostOn } from '@/lib/planet/warp';

/** what the focus ring needs of a scene (any planet may give it; lib/planet/plaza). Ids may be numbers (Jupiter) or strings: they come back as they are in the events */
export type FocusId = number | string;
export type FocusView = { frames(): { id: FocusId; x: number; y: number; d: number }[]; doors?(): { uid: FocusId; kind: string; x: number; y: number; w: number; h: number; dist: number }[]; skyDisc?(): { x: number; y: number; d: number } | null };

/**
 * Keyboard / TV-remote focus for the meadow (input parity): Tab or ] / [ (or the arrows, when nothing else steers) moves a round FOCUS RING between the friends'
 * winged frames, Enter or Space opens the focused one (the same event a tap sends: 'meadow:frameTap'). The ring only shows once the keyboard was used.
 * Switched off while a tap card is open (the card has its own keys).
 * The oshi trees' DOORS are in the ring too (owner 12/19: entry only by the door): Enter on a focused door sends 'meadow:doorTap', and Enter with
 * nothing focused while the hero stands near a door (DOOR_NEAR world units) goes in through that door.
 * The planet in the sky (or its HUD token while it is hidden) is in the ring too: Enter on it opens the planet carousel.
 */
const DOOR_NEAR = 6;
type Target = { key: string; x: number; y: number; d: number; id?: FocusId; door?: { uid: FocusId; kind: string } };
/** the planet carousel's way in (planet-warp.md): the HUD planet token when the sky planet is hidden, else the sky planet itself */
const skyTarget = (v: FocusView | null): Target[] => {
  if (!warpHostOn()) return [];
  const tok = document.querySelector('[data-sky-planet-token]')?.getBoundingClientRect();
  if (tok) return [{ key: 'sky', x: tok.x + tok.width / 2, y: tok.y + tok.height / 2, d: tok.width }];
  const s = v?.skyDisc?.();
  return s ? [{ key: 'sky', x: s.x, y: s.y, d: Math.max(56, s.d) }] : [];
};
const targets = (v: FocusView | null): Target[] => [
  ...skyTarget(v),
  ...(v?.frames() ?? []).map((f) => ({ key: 'f' + f.id, id: f.id, x: f.x, y: f.y, d: f.d })),
  ...(v?.doors?.() ?? []).filter((o) => o.x > 0 && o.x < innerWidth && o.y > 0 && o.y < innerHeight).map((o) => ({ key: 'd' + o.uid, x: o.x, y: o.y, d: Math.max(48, Math.max(o.w, o.h) * 1.05), door: { uid: o.uid, kind: o.kind } })),
];
export function MeadowFocus({ view }: { view: React.RefObject<FocusView | null> }) {
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const idRef = useRef<string | null>(null), workRef = useRef<FocusId>(0); // the focused thing, and its own id when it is a work
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const o = () => setOpen(true), c = () => setOpen(false);
    window.addEventListener('meadow:cardopen', o);
    window.addEventListener('meadow:cardclose', c);
    return () => { window.removeEventListener('meadow:cardopen', o); window.removeEventListener('meadow:cardclose', c); };
  }, []);
  const cycle = (k: 1 | -1) => {
    const fr = targets(view.current).sort((a, b) => a.x - b.x);
    if (!fr.length) return;
    const i = fr.findIndex((f) => f.key === idRef.current);
    const t = fr[(i + k + fr.length * 2) % fr.length];
    idRef.current = t.key; if (t.id !== undefined) workRef.current = t.id;
    setOn(true);
  };
  useKeyNav({
    onNext: () => cycle(1),
    onPrev: () => cycle(-1),
    onEnter: () => {
      const k = idRef.current;
      const door = (uid: FocusId, kind: string) => window.dispatchEvent(new CustomEvent('meadow:doorTap', { detail: { uid, kind } }));
      if (on && k === 'sky') return void window.dispatchEvent(new CustomEvent('planet:skyTap'));
      if (on && k?.startsWith('f')) return void window.dispatchEvent(new CustomEvent('meadow:frameTap', { detail: { id: workRef.current } }));
      if (on && k?.startsWith('d')) { const d = targets(view.current).find((t) => t.key === k)?.door; if (d) return door(d.uid, d.kind); }
      // nothing focused: the nearest door within reach of the hero
      const near = (view.current?.doors?.() ?? []).filter((o) => o.dist < DOOR_NEAR).sort((a, b) => a.dist - b.dist)[0];
      if (near) window.dispatchEvent(new CustomEvent('meadow:doorTap', { detail: { uid: near.uid, kind: near.kind, near: true } }));
    },
  }, !open);
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = ring.current, f = targets(view.current).find((x) => x.key === idRef.current);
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
