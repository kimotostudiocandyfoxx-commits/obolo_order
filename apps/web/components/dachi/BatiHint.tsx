'use client';

import { useEffect, useState } from 'react';

const KEY = 'obolo.hint.askBati';

/**
 * Client 2026-12-08 (バティにたのむ): the talks keep only ← back, {bati} and the composer — once, a small note beside
 * {bati}: 「なにかしたいときは、バティにたのんでね」. A tap (or 6 s) and it is gone for good on this device.
 */
export function BatiHint() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(KEY)) return;
      localStorage.setItem(KEY, '1');
    } catch {
      return;
    }
    setOn(true);
    const t = setTimeout(() => setOn(false), 6000);
    return () => clearTimeout(t);
  }, []);
  if (!on) return null;
  return (
    <button
      onClick={() => setOn(false)}
      className="fixed z-[61] max-w-[15rem] animate-[fadeUp_0.5s_ease-out] rounded-2xl border border-[rgba(240,215,150,.4)] bg-[rgba(14,18,52,.86)] px-3.5 py-2.5 text-left text-[13px] font-bold leading-snug text-[#fff3d6] shadow-[0_6px_24px_rgba(0,0,0,.45),inset_0_0_18px_rgba(240,215,150,.12)] backdrop-blur-md"
      style={{ right: 'calc(env(safe-area-inset-right) + 86px)', bottom: 'calc(env(safe-area-inset-bottom) + 196px)' }} /* above the one big mic (2026-12-09) */
      data-testid="bati-hint"
    >
      なにかしたいときは、バティにたのんでね
    </button>
  );
}
