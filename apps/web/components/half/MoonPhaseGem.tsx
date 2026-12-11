'use client';

import type { MoonPhase } from '@obolo/shared';
import { useEffect, useState } from 'react';

/** the three gems of the approved art (half-gem-moon-phases-1, M-R499): new → half → full, cut one by one */
export const MOON_GEM_ART: Record<MoonPhase, string> = { new: '/half/gem-new.webp', half: '/half/gem-half.webp', full: '/half/gem-full.webp' };
export const MOON_PHASE_JA: Record<MoonPhase, string> = { new: 'ニュームーン', half: 'ハーフムーン', full: 'フルムーン' };

/**
 * 半月編 (story P06 note 1, H6): the moon inside the member's mana gem — its shape is the rank (新月 → 半月 → 満月).
 * `from` → `phase`: the moon slowly fills (HALF-S010: 「マナジェムの中の月が、ゆっくり満ちて、半分になる」) — the gem of
 * `from` fades into the gem of `phase` with a swell of light. Reduced motion: the new gem at once.
 */
export function MoonPhaseGem({ phase, from, size = 56, label = false }: { phase: MoonPhase; from?: MoonPhase; size?: number; label?: boolean }) {
  const [shown, setShown] = useState<MoonPhase>(from ?? phase);
  useEffect(() => {
    if (!from || from === phase) return setShown(phase);
    setShown(from);
    const t = setTimeout(() => setShown(phase), 700);
    return () => clearTimeout(t);
  }, [from, phase]);
  const w = size;
  const h = Math.round(size * 1.26);
  return (
    <span className="inline-flex flex-col items-center gap-1" data-testid="moon-gem" data-phase={shown}>
      <span className="relative block overflow-hidden rounded-[48%/42%]" style={{ width: w, height: h, boxShadow: '0 0 0 1px rgba(255,220,150,.35), 0 0 18px rgba(255,205,120,.35)' }}>
        {(['new', 'half', 'full'] as const).map((p) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={p} src={MOON_GEM_ART[p]} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover transition-opacity duration-[1600ms] ease-out motion-reduce:transition-none" style={{ opacity: shown === p ? 1 : 0 }} />
        ))}
        {from && from !== phase && <span aria-hidden className="moon-gem-swell pointer-events-none absolute inset-0" />}
      </span>
      {label && (
        <span className="whitespace-nowrap text-[11px] tracking-[0.2em] text-[#f3e3b8]" style={{ fontFamily: '"Shippori Mincho", "Hiragino Mincho ProN", serif' }}>
          {MOON_PHASE_JA[shown]}
        </span>
      )}
      <style>{'.moon-gem-swell{background:radial-gradient(closest-side,rgba(255,240,200,.9),transparent);opacity:0;animation:moonGemSwell 2.2s ease-out .5s both}@keyframes moonGemSwell{0%{opacity:0;transform:scale(.6)}45%{opacity:.85}100%{opacity:0;transform:scale(1.4)}}@media (prefers-reduced-motion: reduce){.moon-gem-swell{animation:none}}'}</style>
    </span>
  );
}
