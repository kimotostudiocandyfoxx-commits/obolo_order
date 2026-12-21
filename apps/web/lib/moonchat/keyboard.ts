'use client';
import { useEffect, useState } from 'react';
import { keyboardReserve } from '@/lib/bati/talkLab';

/** px the docked on-screen keyboard covers at the bottom (0 when closed). Floating / split keyboards do not resize the viewport: not detected here (the Bati lab handles them with its focus rule). */
export function useKeyboardInset(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const on = () => setN(keyboardReserve({ innerH: window.innerHeight, vv: { height: vv.height, offsetTop: vv.offsetTop }, focused: false }));
    on();
    vv.addEventListener('resize', on);
    vv.addEventListener('scroll', on);
    return () => { vv.removeEventListener('resize', on); vv.removeEventListener('scroll', on); };
  }, []);
  return n;
}
