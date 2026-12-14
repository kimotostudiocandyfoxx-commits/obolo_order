'use client';

import { useRouter } from 'next/navigation';
import { InkButton, useUiTokens } from '@/components/brushui';
import { InkLine } from '@/components/planetTemplate/InkGlyphs';
import { emptyOf } from '@/lib/player/emptyState';

/**
 * Client 2026-12-08 (クオリティの提案「作品が0個の新しい人の画面」): instead of a plain 「まだ〇〇がないみたい」 line, a gentle
 * painted empty display of the planet, 「ここにあなたの作品が飾られるよ」, and a button straight to the Moon atelier for that
 * planet's kind of work. `compact`: a smaller card (inside a picker).
 * Stage 1 of the polish (client 2026-12-14, C7): no glowing frame and no thin white words on the bright picture — the
 * painting with a soft vignette of the planet's night ink, the words on a stroke of ink, the kit's button.
 */
export function EmptyState({ planet, compact = false, testId = 'empty-state' }: { planet: string; compact?: boolean; testId?: string }) {
  const e = emptyOf(planet);
  const t = useUiTokens();
  const router = useRouter();
  return (
    <div className="pointer-events-auto flex flex-col items-center text-center" style={{ maxWidth: `calc(${compact ? 260 : 340}px * var(--bu, 1))`, gap: 'calc(10px * var(--bu, 1))' }} data-testid={testId} data-planet={planet}>
      <div className="relative w-full overflow-hidden" style={{ aspectRatio: '3 / 4', maxHeight: compact ? '30vh' : '46vh', borderRadius: 'calc(18px * var(--bu, 1))', background: t.ink }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={e.src} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" onError={(ev) => ((ev.currentTarget as HTMLImageElement).style.display = 'none')} />
        <span aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 45%, transparent 35%, ${t.ink} 100%)`, opacity: 0.75 }} />
        <span className="absolute inset-x-0 top-[42%] flex -translate-y-1/2 justify-center px-[6%]">
          <InkLine big={!compact}>
            ここにあなたの{e.noun}が
            <br />
            飾られるよ
          </InkLine>
        </span>
      </div>
      <InkButton variant="primary" size={compact ? 'sm' : 'md'} strokeKey={`empty-${planet}`} onClick={() => router.push(e.href)} data-testid={`${testId}-make`}>
        月のアトリエで{e.verb}
      </InkButton>
    </div>
  );
}
