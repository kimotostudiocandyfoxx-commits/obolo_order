'use client';
import { useEffect, useState } from 'react';

/**
 * The part of the layout viewport the on-screen keyboard leaves visible: `top` = how far the browser scrolled the visual viewport down (iOS scrolls the focused field into view: the top of a
 * fixed layer is then off screen), `bottom` = px the docked keyboard covers at the bottom (0 when closed). The chat sits in that window so the composer is just above the keyboard and the stage
 * re-fits into what is left. Floating / split keyboards do not resize the viewport: not detected here (the Bati lab handles them with its focus rule).
 */
export type KbInset = { top: number; bottom: number };
export function visibleWindow(innerH: number, vv: { height: number; offsetTop: number } | null): KbInset {
  if (!vv) return { top: 0, bottom: 0 };
  const covered = Math.max(0, innerH - (vv.height + vv.offsetTop));
  const shrunk = innerH - vv.height > 80; // the keyboard (not a browser bar) took the room
  if (!shrunk) return { top: 0, bottom: 0 };
  return { top: Math.max(0, Math.round(vv.offsetTop)), bottom: Math.round(covered) };
}
export function useKeyboardInset(): KbInset {
  const [n, setN] = useState<KbInset>({ top: 0, bottom: 0 });
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const on = () => setN((o) => { const v = visibleWindow(window.innerHeight, { height: vv.height, offsetTop: vv.offsetTop }); return o.top === v.top && o.bottom === v.bottom ? o : v; });
    on();
    vv.addEventListener('resize', on);
    vv.addEventListener('scroll', on);
    return () => { vv.removeEventListener('resize', on); vv.removeEventListener('scroll', on); };
  }, []);
  return n;
}
