'use client';

import { isActiveMember, JOURNEY_DONE, isCosmosAfter } from '@obolo/shared';
import { useCallback, useMemo, useState } from 'react';
import { StoryPlayer, type StoryProgress } from '@/components/onboarding/StoryPlayer';
import { knownSealsOn, solvedSealsOn, stampsOn } from '@/components/onboarding/StoryExtras';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { batiLineVoiceOf } from '@/lib/onboarding/batiLine';
import { FIRST_VISITS, firstVisitDue, firstVisitKey, type FirstVisitPlanet } from '@/lib/onboarding/firstVisit';
import { realLessonApi } from '@/lib/onboarding/lessonApi';
import { madeFrom } from '@/lib/onboarding/made';

const key = (uid: string, planet: FirstVisitPlanet) => `obolo.firstvisit.${uid}.${planet}`;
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

/** the step answers that go to the server with the visit (its flags and short names; nothing long) */
const SENT = /^(f_m_|story_title|game_title)/;

/**
 * M-R460 (story 2026-12-10): the first time an Obolo Order comes to Pluto, Neptune or Uranus himself, that planet's own
 * scenes play once over its home (lib/onboarding/firstVisit.ts) — then the home is his. Not for the first trip (the
 * fast-forward of day 8 passed them) and not a second time (`sys.f_m_<planet>_firstvisit_seen`). Left in the middle: it
 * resumes where it was (on this phone).
 */
export function FirstVisitStory({ planet }: { planet: FirstVisitPlanet }) {
  const { me, setMe } = useAuth();
  const [gone, setGone] = useState(false);
  const due = !!me && firstVisitDue(planet, { ordered: isActiveMember(me), story: me.story });
  const k = me ? key(me.id, planet) : '';
  const initial = useMemo<StoryProgress>(() => (k ? load(k) : null) ?? { i: 0, name: me?.displayName ?? '', answers: {} }, [k, me?.displayName]);
  const onProgress = useCallback((p: StoryProgress) => k && save(k, p), [k]);
  // 〔コスモス後〕: no story at all (client 2026-12-13)
  if (!me || !due || gone || isCosmosAfter(me.story)) return null;
  return (
    <div className="fixed inset-0 z-50" data-testid="first-visit">
      <StoryPlayer
        steps={FIRST_VISITS[planet]}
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
        onEnd={(answers) => {
          save(k, null);
          const made = Object.fromEntries(Object.entries(answers).filter(([q, v]) => SENT.test(q) && v.length <= 200));
          void getApi()
            .saveSysStory({ ...made, [firstVisitKey(planet)]: 'true' })
            .then((u) => setMe(u))
            .catch(() => undefined)
            .finally(() => setTimeout(() => setGone(true), 1200));
        }}
      />
    </div>
  );
}
