'use client';

import { halfBirthDue, halfOpenFor, isActiveMember, JOURNEY_DONE, isCosmosAfter } from '@obolo/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StoryPlayer, type StoryProgress } from '@/components/onboarding/StoryPlayer';
import { knownSealsOn, solvedSealsOn, stampsOn } from '@/components/onboarding/StoryExtras';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { batiLineVoiceOf } from '@/lib/onboarding/batiLine';
import { HALF_STORIES } from '@/lib/onboarding/half';
import { realLessonApi } from '@/lib/onboarding/lessonApi';
import { madeFrom } from '@/lib/onboarding/made';

const key = (uid: string) => `obolo.half.s001.${uid}`;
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
 * H1 (半月編 HALF-S001, M-R493): the first time an Obolo Order comes into the Moon temple on a day after the one he joined,
 * 「冬と夏のたまご」 plays once over the Moon — {bati2} is born (shared halfBirthDue; the server keeps the birth, GET
 * /me/half `born`). Left in the middle: it resumes where it was (on this phone).
 */
export function HalfBirthStory() {
  const { me, setMe } = useAuth();
  const [born, setBorn] = useState<boolean | null>(null);
  const [gone, setGone] = useState(false);
  // client 2026-12-11: the 半月編 is hidden for the members until it is finished (testers see it)
  const ordered = !!me && isActiveMember(me) && halfOpenFor(me, process.env.NEXT_PUBLIC_HALF_OPEN);
  useEffect(() => {
    if (!ordered) return;
    let live = true;
    getApi()
      .half()
      .then((h) => live && setBorn(h.born))
      .catch(() => live && setBorn(true)); // unknown: never in the way
    return () => {
      live = false;
    };
  }, [ordered]);
  const due = !!me && born === false && halfBirthDue({ ordered, orderedAt: me.orderedAt, born: false });
  const k = me ? key(me.id) : '';
  const initial = useMemo<StoryProgress>(() => (k ? load(k) : null) ?? { i: 0, name: me?.displayName ?? '', answers: {} }, [k, me?.displayName]);
  const onProgress = useCallback((p: StoryProgress) => k && save(k, p), [k]);
  const steps = HALF_STORIES['HALF-S001'];
  if (!me || !due || gone || !steps || isCosmosAfter(me.story)) return null;
  return (
    <div className="fixed inset-0 z-50" data-testid="half-birth">
      <StoryPlayer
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
        onPause={() => setGone(true)}
        onEnd={() => {
          save(k, null);
          void getApi()
            .me()
            .then((u) => setMe(u))
            .catch(() => undefined)
            .finally(() => setTimeout(() => setGone(true), 1200));
        }}
      />
    </div>
  );
}
