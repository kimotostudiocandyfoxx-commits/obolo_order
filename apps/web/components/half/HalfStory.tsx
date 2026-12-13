'use client';

import { JOURNEY_DONE, type HalfScene, halfOpenFor, isCosmosAfter } from '@obolo/shared';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { StoryPlayer, type StoryProgress } from '@/components/onboarding/StoryPlayer';
import { knownSealsOn, solvedSealsOn, stampsOn } from '@/components/onboarding/StoryExtras';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { halfChanged, useHalf } from '@/lib/half/useHalf';
import { batiLineVoiceOf } from '@/lib/onboarding/batiLine';
import { HALF_STORIES } from '@/lib/onboarding/half';
import { realLessonApi } from '@/lib/onboarding/lessonApi';
import { madeFrom } from '@/lib/onboarding/made';

const key = (uid: string, scene: HalfScene) => `obolo.half.${uid}.${scene}`;
function load(k: string): StoryProgress | null {
  try {
    return JSON.parse(localStorage.getItem(k) ?? 'null') as StoryProgress | null;
  } catch {
    return null;
  }
}
function save(k: string, p: StoryProgress | null) {
  try {
    if (p) localStorage.setItem(k, JSON.stringify(p));
    else localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}

/**
 * 半月編 (H6): a HALF scene played on its own page (/half?scene=…) — opened from the clock's glowing card. A scene left in
 * the middle resumes here (on this phone; the server keeps which scene: POST /me/half/resume). After the first magic
 * (HALF-S002) the clock's first words play once (HALF-CLOCK). The magics' own scenes mark themselves learned (H1〜H5);
 * a scene not built yet says so and goes back.
 */
export function HalfStory({ scene }: { scene: HalfScene }) {
  const { me, setMe } = useAuth();
  const { half } = useHalf();
  const router = useRouter();
  const [playing, setPlaying] = useState<HalfScene>(scene);
  const k = me ? key(me.id, playing) : '';
  const initial = useMemo<StoryProgress>(() => (k ? load(k) : null) ?? { i: 0, name: me?.displayName ?? '', answers: {} }, [k, me?.displayName]);
  const onProgress = useCallback((p: StoryProgress) => k && save(k, p), [k]);
  const steps = HALF_STORIES[playing];
  if (!me) return null;
  // client 2026-12-11: hidden for the members until the 半月編 is finished
  const open = halfOpenFor(me, process.env.NEXT_PUBLIC_HALF_OPEN);
  // 〔コスモス後〕 (client 2026-12-13): no story at all — the page only offers the way back
  if (!steps || !open || isCosmosAfter(me.story))
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 px-6 text-center text-[#e7ecff]" data-testid="half-not-yet">
        <p className="text-sm tracking-[0.2em]">この魔法は、まだ準備中です</p>
        <button type="button" className="rounded-full border border-white/30 px-5 py-2 text-sm" onClick={() => router.push('/')}>
          もどる
        </button>
      </div>
    );
  return (
    <div className="fixed inset-0 z-50" data-testid="half-story" data-scene={playing}>
      <StoryPlayer
        key={playing}
        steps={steps}
        vars={{
          name: me.displayName,
          inviter: me.invitedByName ?? '',
          neo: me.displayName,
          bati: me.bati?.name ?? undefined,
          batiImage: me.bati?.imageUrl ?? undefined,
          batiFaces: me.bati?.faces,
          batiFood: me.bati?.food,
          batiSpeech: batiLineVoiceOf(me.bati),
          batiCard: me.bati?.card,
          bati2Tone: half?.egg ?? undefined,
          look: me.avatarUrl ?? undefined,
          lookChibi: me.lookChibi ?? undefined,
          lookStandee: me.lookStandee ?? undefined,
          story: me.story,
          made: madeFrom(me.story),
        }}
        lessonApi={realLessonApi}
        seals={{ known: knownSealsOn(JOURNEY_DONE), solved: solvedSealsOn(JOURNEY_DONE, true) }}
        stamps={stampsOn(JOURNEY_DONE)}
        initial={initial}
        onProgress={onProgress}
        onName={async () => undefined}
        ordered
        onPause={() => {
          void getApi().halfResume(playing).catch(() => undefined);
          router.push('/');
        }}
        onEnd={(answers) => {
          save(k, null);
          void getApi().halfResume(null).catch(() => undefined);
          halfChanged();
          // HALF-S010 keeps f_half_done with the member's story (the rank itself is the server's)
          const done = Object.fromEntries(Object.entries(answers).filter(([q, v]) => q.startsWith('f_half') && v.length <= 20));
          if (Object.keys(done).length)
            void getApi()
              .saveSysStory(done)
              .then((u) => setMe(u))
              .catch(() => undefined);
          // the clock's first words, once: right after the first magic (voice)
          if (playing === 'HALF-S002' && HALF_STORIES['HALF-CLOCK']) return setPlaying('HALF-CLOCK');
          // H5: the eighth (craft) goes straight on to ハーフムーン — no 88 minutes (P06 HALF-S009)
          if (playing === 'HALF-S009' && answers.f_half_craft === 'made' && HALF_STORIES['HALF-S010']) return setPlaying('HALF-S010');
          setTimeout(() => router.push('/'), 800);
        }}
      />
    </div>
  );
}
