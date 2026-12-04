'use client';

import { useMemo, useState } from 'react';
import { VoiceField } from '@/components/onboarding/StoryExtras';
import { moviePlans, planFor, type MovieMaterial, type MoviePlan, type MovieStoryChoice } from '@/lib/onboarding/movieStory';

const btn = 'w-full rounded-full border border-amber-200/60 bg-amber-200/15 py-2.5 text-[14px] font-bold tracking-wider text-amber-50 active:scale-[0.98] disabled:opacity-40';
const small = 'rounded-full border border-white/25 bg-white/5 px-4 py-2 text-[13px] tracking-wider text-white/85 active:scale-[0.98]';

/** a plan as a card: はじまり (pictures, lines) → 曲 → おわり */
function PlanCard({ p, n, picked, onPick }: { p: MoviePlan; n: number; picked?: boolean; onPick?: () => void }) {
  const part = (name: string, x: MoviePlan['start']) => (
    <div className="space-y-0.5">
      <p className="text-[10px] tracking-[0.25em] text-amber-200/70">{name}</p>
      <ol className="space-y-0.5 text-[11px] text-white/70">
        {x.pictures.map((t, k) => (
          <li key={k}>🖼 {t}</li>
        ))}
      </ol>
      {x.lines.map((t, k) => (
        <p key={k} className="text-[12px] text-amber-50">
          {t}
        </p>
      ))}
    </div>
  );
  return (
    <button onClick={onPick} disabled={!onPick} className={`w-full space-y-1.5 rounded-2xl border-2 p-3 text-left ${picked ? 'border-amber-300 bg-amber-200/10' : 'border-white/10 bg-white/5'}`}>
      <p className="text-[13px] font-bold text-amber-100">
        案{n}　{p.title}
      </p>
      {part('はじまり（10秒）', p.start)}
      <p className="text-center text-[11px] tracking-[0.3em] text-white/50">♪ 曲 ♪</p>
      {part('おわり（10秒）', p.end)}
      {p.edit && <p className="text-[11px] text-sky-200/80">直したい所：{p.edit}</p>}
    </button>
  );
}

/**
 * M-R407 (D07-S004): {bati}'s 2–3 story plans for the movie — 〔案1〕〔案2〕〔案3〕〔おまかせ〕〔物語なしで作る〕
 * (`onChoose`: f_d07_story and the plan kept); with `edit`, the chosen plan and the usual mic to change it a little
 * (`onEdited`: the words said, or nothing for 〔このまま〕).
 */
export function MovieStoryStep({ material, edit, kept, onChoose, onEdited }: { material: MovieMaterial; edit?: boolean; kept?: MoviePlan | null; onChoose: (choice: MovieStoryChoice, plan: MoviePlan | null) => void; onEdited: (plan: MoviePlan, words: string | null) => void }) {
  const plans = useMemo(() => moviePlans(material), [material]);
  const [said, setSaid] = useState('');
  if (edit && kept) {
    return (
      <Sheet>
        <PlanCard p={kept} n={Number(kept.id.slice(-1)) || 1} picked />
        <VoiceField value={said} onChange={setSaid} placeholder="おわりは、夕焼けにして" maxLength={140} steady />
        <div className="flex gap-2">
          <button onClick={() => onEdited(kept, null)} className={small}>
            このまま
          </button>
          <button onClick={() => onEdited({ ...kept, edit: said.trim().slice(0, 140) }, said.trim())} disabled={!said.trim()} className={btn}>
            これで直す
          </button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet>
      <div className="max-h-[46svh] space-y-2 overflow-y-auto pb-1">
        {plans.map((p, k) => (
          <PlanCard key={p.id} p={p} n={k + 1} onPick={() => onChoose(p.id, p)} />
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <button onClick={() => onChoose('auto', planFor('auto', plans))} className={small}>
          おまかせ
        </button>
        <button onClick={() => onChoose('none', null)} className={small}>
          物語なしで作る
        </button>
      </div>
    </Sheet>
  );
}

function Sheet({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-x-0 bottom-0 z-[30] flex justify-center" data-testid="movie-story">
      <div className="w-full max-w-md space-y-2 rounded-t-3xl border-t border-amber-200/30 bg-[#0b1230]/95 p-4 pb-[calc(16px+env(safe-area-inset-bottom))] text-amber-50 shadow-[0_-12px_40px_rgba(0,0,0,0.5)]">{children}</div>
    </div>
  );
}
