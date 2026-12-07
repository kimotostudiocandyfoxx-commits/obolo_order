'use client';

import { useEffect, useRef, useState } from 'react';
import { loadCount } from '@/lib/player/loadCount';

/**
 * audit 2: a thin bar under a show's loading spinner — the share of the pictures asked for since the screen came up that
 * are in (it never goes back, and sits at a small start so it reads as "going" at once). Shown only after 0.6 s, so a
 * fast load never flashes it.
 */
export function LoadProgress({ colour }: { colour: string }) {
  const base = useRef(loadCount());
  const [p, setP] = useState(0);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const show = window.setTimeout(() => setShown(true), 600);
    const id = window.setInterval(() => {
      const c = loadCount();
      const asked = c.asked - base.current.asked;
      const done = c.done - base.current.done;
      if (asked > 0) setP((q) => Math.max(q, Math.min(0.96, done / asked)));
    }, 200);
    return () => {
      window.clearTimeout(show);
      window.clearInterval(id);
    };
  }, []);
  if (!shown) return null;
  return (
    <div className="h-1.5 w-40 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)} data-testid="show-load-bar">
      <i className="block h-full rounded-full transition-[width] duration-300" style={{ width: `${Math.round(6 + p * 94)}%`, background: colour }} />
    </div>
  );
}
