'use client';

import { useEffect, useState } from 'react';
import { tokensFor, type ScreenTokens } from './screenClass';

/** the current screen class + tokens (follows resize / rotation). ?screen=WxH overrides for a lab page (a quick look at a class without resizing the window). */
export function useScreenClass(): ScreenTokens {
  const read = () => {
    const o = new URLSearchParams(window.location.search).get('screen')?.match(/^(\d{3,4})x(\d{3,4})$/);
    return o ? tokensFor(Number(o[1]), Number(o[2])) : tokensFor(window.innerWidth, window.innerHeight);
  };
  const [t, setT] = useState<ScreenTokens>(() => tokensFor(390, 844));
  useEffect(() => {
    const r = () => setT(read());
    r();
    window.addEventListener('resize', r);
    window.addEventListener('orientationchange', r);
    return () => { window.removeEventListener('resize', r); window.removeEventListener('orientationchange', r); };
  }, []);
  return t;
}
