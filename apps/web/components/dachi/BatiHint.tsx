'use client';

import { useEffect, useState } from 'react';

const KEY = 'obolo.hint.askBati';
const QUIET_KEY = 'obolo.hint.fxQuiet';
/** the strong moments seen before the quiet hint (client 2026-12-09) */
export const FX_QUIET_AFTER = 4;
/** PROVISIONAL wording (the story chat confirms) */
export const FX_QUIET_WORDS = 'にぎやかすぎたら、ひかえめにもできるよ';

/** counts one strong moment (a lyric line, a つよめ effect); true once the hint is due (and never again after it) */
export function countStrongMoment(): boolean {
  try {
    const v = localStorage.getItem(QUIET_KEY);
    if (v === 'done') return false;
    const n = (Number(v) || 0) + 1;
    localStorage.setItem(QUIET_KEY, n >= FX_QUIET_AFTER ? 'done' : String(n));
    return n >= FX_QUIET_AFTER;
  } catch {
    return false;
  }
}

/**
 * Client 2026-12-09: つよめ / つよめ are everyone's defaults now — after the first few strong moments, once, {bati}
 * says it can be quieter; a tap opens the talk's settings (ChatSettingsSheet). Gone after 8 s or a tap.
 */
export function FxQuietHint({ onOpen, onDone }: { onOpen: () => void; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 8000);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <button
      onClick={() => (onDone(), onOpen())}
      className="fixed z-[61] max-w-[15rem] animate-[fadeUp_0.5s_ease-out] rounded-2xl border border-[rgba(240,215,150,.4)] bg-[rgba(14,18,52,.86)] px-3.5 py-2.5 text-left text-[13px] font-bold leading-snug text-[#fff3d6] shadow-[0_6px_24px_rgba(0,0,0,.45),inset_0_0_18px_rgba(240,215,150,.12)] backdrop-blur-md"
      style={{ right: 'calc(env(safe-area-inset-right) + 86px)', bottom: 'calc(env(safe-area-inset-bottom) + 196px)' }}
      data-testid="fx-quiet-hint"
    >
      {FX_QUIET_WORDS}
      <span className="mt-1 block text-[11.5px] font-normal text-amber-100/80">タップで、せってい</span>
    </button>
  );
}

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
