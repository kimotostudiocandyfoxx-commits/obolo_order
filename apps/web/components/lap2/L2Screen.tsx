'use client';

import { useState } from 'react';
import type { L2What } from '@/lib/onboarding/lap2';

/**
 * A script panel ({ t: 'l2', what }) that has no maker of its own: shows what the script describes and returns what
 * was decided. M-R408 (client 2026-12-04): the second journey and everything after it were cut, with their screens;
 * only the panel the first journey still uses is left.
 */
type Option = { label: string; answers?: Record<string, string>; then?: Panel };
type Panel = { title?: string; image?: string; caption?: string; body?: string[]; options: Option[] };

const OK = (label = 'つぎへ', answers?: Record<string, string>): Option => ({ label, answers });

const PANELS: Record<Exclude<L2What, `m-${string}`>, Panel> = {
  // KIMORIN⭐︎'s three-line story (after.ts, outer.ts)
  'kimorin-life': { caption: '『天才の一生』', body: ['KIMORIN⭐︎は、生まれた。', '天才だった。', '今も、天才である。'], options: [OK()] },
};

export function L2Screen({ what, fill, onDone }: { what: L2What; fill: (s: string) => string; onDone: (answers: Record<string, string>) => void }) {
  const [panel, setPanel] = useState<Panel>((PANELS as Partial<Record<L2What, Panel>>)[what] ?? { options: [OK()] });
  const [got, setGot] = useState<Record<string, string>>({});
  const pick = (o: Option) => {
    const a = { ...got, ...o.answers };
    if (o.then) {
      setGot(a);
      setPanel(o.then);
    } else onDone(a);
  };
  return (
    <div className="absolute inset-0 z-[12] flex items-end justify-center bg-black/55 px-4 pb-[calc(20px+env(safe-area-inset-bottom))]">
      <div key={JSON.stringify(panel.options.map((o) => o.label))} className="w-full max-w-md animate-[fadeUp_0.5s_ease-out] rounded-3xl border border-amber-100/25 bg-[#0d0b18]/95 p-5 text-amber-50 shadow-[0_0_40px_rgba(255,200,120,0.18)]">
        {panel.title && <p className="text-center text-[15px] font-bold tracking-wider">{fill(panel.title)}</p>}
        {panel.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={panel.image} alt="" className="mt-3 aspect-video w-full rounded-xl object-cover" />
        )}
        {panel.caption && <p className="mt-3 text-center text-[14px] leading-relaxed">{fill(panel.caption)}</p>}
        {panel.body?.map((b, k) => (
          <p key={k} className="mt-2 text-[13px] leading-relaxed text-amber-50/80">
            {fill(b)}
          </p>
        ))}
        <div className="mt-4 flex flex-col gap-2">
          {panel.options.map((o) => (
            <button key={o.label} onClick={() => pick(o)} className="rounded-full border border-amber-200/50 bg-amber-200/10 py-3 text-[14px] tracking-wider active:scale-[0.98]">
              {fill(o.label)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
