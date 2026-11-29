'use client';

import type { ReactNode } from 'react';

/**
 * 〔自分の姿を器の水に映す〕 (client 2026-11-29): one button in the colours of the Moon temple — pale moonlight silver on
 * the lapis of the water bowl, a thin gold rim and a slow glow — instead of the plain gold pill. The phone's own picker
 * (photo library, take a photo, files…) opens from it, so there is no separate camera button.
 */
export function MoonButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="relative w-full overflow-hidden rounded-full border border-amber-100/70 py-4 text-[17px] font-bold tracking-[0.18em] text-[#f4f1ff] shadow-[0_0_18px_rgba(170,190,255,0.45),inset_0_1px_0_rgba(255,255,255,0.55)] disabled:opacity-40 motion-safe:animate-[moonGlow_3.2s_ease-in-out_infinite]"
      style={{
        background:
          'radial-gradient(120% 140% at 50% -20%, rgba(255,255,255,0.55) 0%, rgba(196,206,255,0.32) 35%, rgba(58,74,150,0.85) 75%, rgba(22,28,72,0.95) 100%)',
        textShadow: '0 0 8px rgba(190,205,255,0.9), 0 1px 2px rgba(10,14,40,0.8)',
      }}
    >
      <span aria-hidden className="pointer-events-none absolute -left-3 top-1/2 h-10 w-10 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_65%_40%,transparent_42%,rgba(255,244,214,0.85)_44%,rgba(255,244,214,0)_70%)] opacity-80" />
      {children}
      <style>{`@keyframes moonGlow{0%,100%{box-shadow:0 0 14px rgba(170,190,255,.35),inset 0 1px 0 rgba(255,255,255,.55)}50%{box-shadow:0 0 26px rgba(190,205,255,.7),inset 0 1px 0 rgba(255,255,255,.65)}}`}</style>
    </button>
  );
}
