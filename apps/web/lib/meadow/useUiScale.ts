'use client';

import { useEffect, useState } from 'react';
import { uiScaleOf } from './cardPlace';

/** the UI scale for the current window (1 on a phone, up to 1.8 on an iPad); follows resizes and rotation */
export function useUiScale(): number {
  const [k, setK] = useState(1);
  useEffect(() => {
    const r = () => setK(uiScaleOf({ w: window.innerWidth, h: window.innerHeight }));
    r();
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);
  return k;
}
