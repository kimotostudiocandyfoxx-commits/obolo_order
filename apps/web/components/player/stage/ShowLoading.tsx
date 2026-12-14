'use client';

import { InkSpinner, useUiTokens } from '@/components/brushui';
import { AC_STAGES } from '@/lib/acHome/stages';
import { InkLine } from '@/components/planetTemplate/InkGlyphs';
import { LoadProgress } from './LoadProgress';
import { useShowPlanet } from './showPlanet';

/**
 * A show's / ride's wait while it loads (stage 1 of the polish, client 2026-12-14, C4: every one was a black screen with a
 * small spinner and thin white words). Never black: the planet's own painting, soft and dimmed behind; the kit's turning
 * rune circle in the planet's light; what is being made ready on a stroke of night ink; the painted progress bar.
 */
export function ShowLoading({ text, testId = 'show-load', z = 6, bar = true }: { text: string; testId?: string; z?: number; bar?: boolean }) {
  const tk = useUiTokens();
  const planet = useShowPlanet() ?? tk.planet;
  const art = (AC_STAGES as Record<string, { src: string } | undefined>)[planet]?.src ?? null;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ zIndex: z, gap: 'calc(14px * var(--bu, 1))', background: tk.ink }} data-testid={testId} role="status" aria-label={text}>
      {art && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={art} alt="" aria-hidden draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ filter: 'blur(14px) saturate(1.1)', opacity: 0.55, transform: 'scale(1.08)' }} />
      )}
      <span aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 50%, transparent 20%, ${tk.ink} 95%)`, opacity: 0.7 }} />
      {/* below the middle: the mode's title (ModeTitle) paints across the middle as the show opens */}
      <div className="relative flex flex-col items-center" style={{ gap: 'calc(12px * var(--bu, 1))', marginTop: '34vh' }}>
        <InkSpinner size={64} />
        <InkLine>{text}</InkLine>
        {bar && <LoadProgress colour="" />}
      </div>
    </div>
  );
}
