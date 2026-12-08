'use client';

import Link from 'next/link';
import { MAGIC_ROUND, MAGIC_SERIF, tint } from '../controls';
import { lookOf } from './showPlanet';
import { emptyOf } from '@/lib/player/emptyState';

/**
 * Client 2026-12-08 (クオリティの提案「作品が0個の新しい人の画面」): instead of a plain 「まだ〇〇がないみたい」 line, a gentle
 * painted empty display of the planet, 「ここにあなたの作品が飾られるよ」, and a button straight to the Moon atelier for that
 * planet's kind of work. `compact`: a smaller card (inside a picker).
 */
export function EmptyState({ planet, compact = false, testId = 'empty-state' }: { planet: string; compact?: boolean; testId?: string }) {
  const e = emptyOf(planet);
  const look = lookOf(planet);
  const glow = look?.accent ?? '#ffd36b';
  return (
    <div className="pointer-events-auto flex flex-col items-center gap-2 text-center" style={{ maxWidth: compact ? 260 : 340 }} data-testid={testId} data-planet={planet}>
      <div className="relative w-full overflow-hidden rounded-2xl" style={{ aspectRatio: '3 / 4', maxHeight: compact ? '30vh' : '46vh', boxShadow: `0 0 0 2px ${tint(glow, 0.7)}, 0 0 28px ${tint(glow, 0.45)}`, background: `radial-gradient(circle at 50% 40%, ${tint(glow, 0.35)}, #0b0a1c 75%)` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={e.src} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" onError={(ev) => ((ev.currentTarget as HTMLImageElement).style.display = 'none')} />
        <span className="absolute inset-x-[10%] top-[42%] -translate-y-1/2 leading-snug text-white" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, fontSize: compact ? 14 : 16, textShadow: `0 0 10px ${glow}, 0 2px 4px rgba(0,0,0,.85)` }}>
          ここにあなたの{e.noun}が
          <br />
          飾られるよ
        </span>
      </div>
      <Link href={e.href} className="inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-black" style={{ background: glow, color: '#14102a', fontFamily: MAGIC_ROUND, boxShadow: `0 0 18px ${tint(glow, 0.55)}` }} data-testid={`${testId}-make`}>
        月のアトリエで{e.verb}
      </Link>
    </div>
  );
}
