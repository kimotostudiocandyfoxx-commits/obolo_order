'use client';

import { kimorinStarOf } from '@/lib/story/kimorinStar';
import { batiLineVoiceOf } from '@/lib/onboarding/batiLine';
import { JOURNEY_PAYMENT, MAKE_COST } from '@obolo/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StoryPlayer, type StoryProgress } from '@/components/onboarding/StoryPlayer';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { realLessonApi } from '@/lib/onboarding/lessonApi';
import { joinFlags } from '@/lib/onboarding/joinFlags';
import { madeFrom } from '@/lib/onboarding/made';
import { clearDay, loadDay, saveDay } from '@/lib/onboarding/progress';
import type { DayStory } from '@/lib/onboarding/stories';
import { clearLookDraft } from './LookMaker';
import { knownSealsOn, solvedSealsOn, stampsOn, TimeUpWords } from './StoryExtras';

const SERIF = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

/**
 * The day's space time (SYS-S001, story 2026-10-14): Bluena works 88 minutes a day; after that MONBAN
 * calls you back to Earth and the day's story continues tomorrow from the same scene.
 * M-R22: counted from the day's first rocket departure (a 'clock' step in the script), not in the temples
 * of Earth and the Moon; nothing is shown. M-R349: on days 3–10 that rocket leaves the Moon in the morning, and the
 * count stops while {neo} is in the Moon workshop (lib/onboarding/workshop.ts) — it goes on once back on the planet. PLACEHOLDER (P-SPACE-88): only while the story screen is open and
 * visible, per calendar day on this device. The day after a cut-off goes on from the scene that was cut.
 */
const SPACE_MINUTES = 88;
const today = () => new Date().toLocaleDateString('sv-SE');
function useSpaceClock(userId: string | undefined, on: boolean, running: boolean) {
  const key = `obolo.space.${userId}`;
  const read = useCallback((): { date: string; ms: number; over: boolean } => {
    try {
      const v = JSON.parse(localStorage.getItem(key) ?? 'null') as { date: string; ms: number; over: boolean } | null;
      return v && v.date === today() ? v : { date: today(), ms: 0, over: false };
    } catch {
      return { date: today(), ms: 0, over: false };
    }
  }, [key]);
  const write = useCallback(
    (v: { date: string; ms: number; over: boolean }) => {
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {
        /* ignore */
      }
    },
    [key],
  );
  const [state, setState] = useState({ timeUp: false, over: false });
  const runningRef = useRef(running);
  runningRef.current = running;
  useEffect(() => {
    if (!on || !userId) return;
    const v = read();
    setState({ timeUp: v.ms >= SPACE_MINUTES * 60_000, over: v.over });
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const step = Math.min(now - last, 10_000);
      last = now;
      if (document.visibilityState !== 'visible' || !runningRef.current) return;
      const cur = read();
      const next = { ...cur, ms: cur.ms + step };
      write(next);
      if (next.ms >= SPACE_MINUTES * 60_000) setState((s) => ({ ...s, timeUp: true }));
      if (!next.over) setState((s) => (s.over ? { ...s, over: false } : s));
    }, 5_000);
    return () => clearInterval(id);
  }, [on, userId, read, write]);
  const finish = useCallback(() => {
    write({ ...read(), over: true });
    setState({ timeUp: true, over: true });
  }, [read, write]);
  return { ...state, finish };
}

/** A scripted journey day (2+): story → (HomeGate shows the "また明日" countdown). */
export function StoryDay({ day, story }: { day: number; story: DayStory }) {
  const { me, setMe } = useAuth();
  const [saved, setSaved] = useState<StoryProgress | null | undefined>(undefined);
  // the clock runs only between 'clock' steps (from the first rocket of the day; not in the temples)
  const [clockOn, setClockOn] = useState(false);
  const space = useSpaceClock(me?.id, day >= 3, clockOn);

  useEffect(() => {
    if (!me) return;
    setSaved(loadDay(day, me.id));
  }, [day, me]);

  // a Bati hatched before the expressions existed gets them now (once)
  const facesAsked = useRef(false);
  useEffect(() => {
    if (!me?.bati?.imageUrl || me.bati.faces || facesAsked.current) return;
    facesAsked.current = true;
    void getApi().batiFaces().then(setMe).catch(() => undefined);
  }, [me, setMe]);
  // a look chosen before the chibi NEO existed gets it now (once; the butterfly on day 4 wears it)
  const chibiAsked = useRef(false);
  useEffect(() => {
    if (!me?.avatarUrl || me.lookChibi || chibiAsked.current) return;
    chibiAsked.current = true;
    void getApi().lookChibi().then(setMe).catch(() => undefined);
  }, [me, setMe]);

  const onProgress = useCallback((p: StoryProgress) => me && saveDay(day, me.id, p), [day, me]);
  const onEnd = useCallback(
    (answers: Record<string, string>) => {
      if (!me) return;
      setTimeout(async () => {
        // tried a few times; the day's progress is forgotten only once the server has it (else a reload goes on from the end)
        for (let k = 0; k < 4; k++) {
          try {
            const done = await getApi().completeJourneyDay(day, answers);
            clearDay(day, me.id);
            clearLookDraft();
            // the Eclipse day ends as an ORDER: no 24-hour wait after it
            setMe(day === JOURNEY_PAYMENT ? await getApi().advanceJourney(true).catch(() => done) : done);
            return;
          } catch {
            await new Promise((r) => setTimeout(r, 2000 * (k + 1)));
          }
        }
      }, 1500);
    },
    [day, me, setMe],
  );

  if (!me || saved === undefined) return <div className="fixed inset-0 bg-black" />;
  if (space.over) return <SpaceOver />;
  return (
    <StoryPlayer
      steps={story.steps}
      vars={{
        name: me.displayName,
        // M-R343: nobody invited (an operator invitation) → no stand-in: the inviter's parts of the story are skipped (f_inviter)
        inviter: me.invitedByName ?? '',
        // {neo} is the display name, the name told on day 1 (M-R350: no NEO name is asked on the Moon any more)
        neo: me.displayName,
        // M-R351: 「KIMORIN⭐︎」 from day 6's caption (MIKIE⭐︎DRILL names him), 「KIMORIN」 before
        kimorinStar: kimorinStarOf(day, me.story),
        kimorinRobe: day >= 3,
        mediaOk: !!me.mediaOk,
        bati: me.bati?.name ?? undefined,
        batiImage: me.bati?.imageUrl ?? undefined,
        batiFaces: me.bati?.faces,
        batiFood: me.bati?.food,
        // M-R215–M-R217: {bati}'s lines in its own manner, and its card
        batiSpeech: batiLineVoiceOf(me.bati),
        batiCard: me.bati?.card,
        look: me.avatarUrl ?? undefined,
        lookChibi: me.lookChibi ?? undefined,
        lookStandee: me.lookStandee ?? undefined,
        talkLook: me.talk ?? null,
        batiTalk: me.bati?.talk ?? null,
        story: { ...me.story, ...joinFlags(me.story), ...(me.invitedByName ? {} : { f_inviter: 'none' }) },
        made: madeFrom(me.story),
      }}
      lessonApi={realLessonApi}
      // day 1 answers by voice too (client 2026-11-22: the name and 「宇宙へ行ってみるか？」 with the mic button)
      textOnly={false}
      // the riddle book: 1・7・8 from day 1; 2 (「DJ」) solved on day 3, Saturn
      seals={{ known: knownSealsOn(day), solved: solvedSealsOn(day, !!me?.orderedAt) }}
      stamps={stampsOn(day)}
      onClock={setClockOn}
      // SYS-S001 ②⑤: never in the temples or the Moon workshop (the clock is off there) — at the next calm moment once out
      timeUp={space.timeUp && clockOn}
      onTimeUp={space.finish}
      initial={saved}
      onProgress={onProgress}
      onName={async (n, reading) => {
        setMe(await getApi().updateMe({ displayName: n, nameReading: reading ?? null }));
      }}
      onNeoName={async (n) => {
        setMe(await getApi().updateMe({ displayName: n }));
      }}
      onNeo={async (id) => {
        setMe(await getApi().updateMe({ neoForm: id }));
      }}
      lookApi={{
        candidates: (a) => getApi().lookCandidates(a),
        refine: (id, instruction) => getApi().refineLook(id, instruction),
        choose: async (id) => {
          const u = await getApi().chooseLook(id);
          setMe(u);
          // the standing figure without a background (M-R149) is drawn meanwhile
          // then the small chibi NEO (the butterfly, the owl, the captain…; M-R155/M-R161)
          void getApi()
            .lookStandee()
            .then(setMe)
            .catch(() => undefined)
            .then(() => getApi().lookChibi())
            .then((m) => m && setMe(m))
            .catch(() => undefined);
          return u.avatarUrl ?? '';
        },
        chooseForm: async (id) => {
          setMe(await getApi().updateMe({ neoForm: id }));
        },
      }}
      onEgg={async (food, egg) => {
        const u = await getApi().batiEgg(food, egg);
        setMe(u);
        // M-R334: the food's name the server kept (「ゼロ時零分カレーだよ。」 → カレー)
        return u.bati?.food ?? food;
      }}
      onLookFixed={(who) => {
        // the decided look is worn on the account now: read it again, and have its pictures made (like a chosen look)
        void getApi()
          .me()
          .then((u) => {
            if (!u) return;
            setMe(u);
            if (who === 'bati') {
              if (u.bati?.imageUrl && !u.bati.faces) void getApi().batiFaces().then(setMe).catch(() => undefined);
              return;
            }
            void getApi()
              .lookStandee()
              .then(setMe)
              .catch(() => undefined)
              .then(() => getApi().lookChibi())
              .then((m) => m && setMe(m))
              .catch(() => undefined);
          })
          .catch(() => undefined);
      }}
      onHatch={async () => {
        try {
          // at most 75 s inside the light (story chat 2026-10-29: it stopped there); a late Bati still lands on the account
          const hatching = getApi().batiHatch();
          const u = await Promise.race([hatching, new Promise<null>((r) => setTimeout(() => r(null), 75_000))]);
          if (!u) {
            void hatching.then(setMe).catch(() => undefined);
            return '';
          }
          setMe(u);
          // Bati's expressions are drawn meanwhile (a minute or so; the plain picture stands in until then)
          if (u.bati?.imageUrl && !u.bati.faces) void getApi().batiFaces().then(setMe).catch(() => undefined);
          // if generation failed, a drawn Bati keeps the story going. Client 2026-11-27: the first {bati}'s birth picture
          // takes its mana from the gem (shown small) — not the stand-in's
          const charged = day === 2 && !!u.bati?.imageUrl && !u.bati.stand;
          const mana = charged ? await getApi().manaPrices().then((p) => p.batiBirth).catch(() => MAKE_COST.batiBirth) : 0;
          return { url: u.bati?.imageUrl ?? '', mana };
        } catch {
          return '';
        }
      }}
      onBatiName={async (n) => {
        setMe(await getApi().batiName(n));
      }}
      ordered={!!me.orderedAt}
      orderApi={{
        checkout: () => getApi().orderCheckout(),
        confirm: async (sessionId) => {
          setMe(await getApi().confirmOrder(sessionId));
        },
        demo: async () => {
          setMe(await getApi().becomeOrder());
        },
      }}
      onEnd={onEnd}
    />
  );
}

/** SYS-S001 afterwards: today's space time is over; tomorrow the story continues from the same scene. */
function SpaceOver() {
  return (
    <main className="pt-safe pb-safe flex min-h-svh flex-col items-center justify-center gap-3 bg-black px-8 text-center" style={{ fontFamily: SERIF }}>
      <span className="mb-4 h-3 w-3 rounded-full bg-sky-100 shadow-[0_0_40px_12px_rgba(140,200,255,0.45)]" />
      <TimeUpWords />
    </main>
  );
}
