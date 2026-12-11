'use client';

import { PLANETS, type PlanetId } from '@obolo/shared';
import type { ReactNode } from 'react';
import { useI18n } from '@/lib/i18n/client';
import { FloatingBack } from './FloatingBack';

/** Common frame for every planet page: no top bar (client 2026-12-11) — a floating back on the older pages, and a sample-data ribbon for mock planets. */
export function PlanetShell({
  id,
  children,
  wide = false,
  bare = false,
  backdrop,
  live = false,
}: {
  id: PlanetId;
  /** the new common home (real data, client 2026-11-29): no sample-data ribbon, whatever the planet was before */
  live?: boolean;
  children: ReactNode;
  wide?: boolean;
  /** bare = full-bleed content (Mercury feed) */
  bare?: boolean;
  /** a painted background (Art workshop, public/art/<name>.jpg) behind the whole page */
  backdrop?: string;
}) {
  const { m } = useI18n();
  const meta = PLANETS[id];
  return (
    <div className="relative min-h-svh">
      {backdrop && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/art/${backdrop}.jpg`} alt="" aria-hidden className="pointer-events-none fixed inset-0 z-0 h-full w-full select-none object-cover opacity-90" />
      )}
      {/* client 2026-12-11: no top bar — picture only, like being inside a film. A home (live) has no back either; the
          older planet pages keep one small floating back to the solar system. Mana: where it is spent, settings, {bati};
          the language: settings. */}
      {!live && <FloatingBack href="/" className={id === 'venus' ? 'landscape:hidden' : ''} />}
      {meta.demo === 'mock' && !live && (
        <div className="mx-auto mt-2 w-fit rounded-full bg-fuchsia-300/15 px-3 py-1 text-[11px] text-fuchsia-200">
          {m.common.sampleData} · {m.common.sampleDataHint}
        </div>
      )}
      <div className="relative z-10">{bare ? children : <main className={`mx-auto px-4 pb-24 pt-[calc(env(safe-area-inset-top)+64px)] ${wide ? 'max-w-3xl' : 'max-w-xl'}`}>{children}</main>}</div>
    </div>
  );
}
