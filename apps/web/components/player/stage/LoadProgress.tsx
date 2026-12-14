'use client';

import { useEffect, useRef, useState } from 'react';
import { loadCount } from '@/lib/player/loadCount';
import { InkProgress } from '@/components/brushui';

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
  // stage 1 of the polish (client 2026-12-14): the kit's painted bar (a dry scrape the planet's light paints across)
  void colour;
  return (
    <div style={{ width: 'calc(180px * var(--bu, 1))' }} data-testid="show-load-bar">
      <InkProgress value={0.06 + p * 0.94} h={18} />
    </div>
  );
}
