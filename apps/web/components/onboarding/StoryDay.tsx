'use client';

import { kimorinStarOf } from '@/lib/story/kimorinStar';
import { batiLineVoiceOf } from '@/lib/onboarding/batiLine';
import { D02_SKIPPED_KEY, JOURNEY_PAYMENT, MAKE_COST, type MvPoseSet } from '@obolo/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StoryVars } from '@/lib/onboarding/script';
import { StoryPlayer, type StoryProgress } from '@/components/onboarding/StoryPlayer';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { realLessonApi } from '@/lib/onboarding/lessonApi';
import { joinFlags } from '@/lib/onboarding/joinFlags';
import { madeFrom } from '@/lib/onboarding/made';
import { clearDay, loadDay, resumePlace, saveDay, withPlace } from '@/lib/onboarding/progress';
import { useSpaceClock } from '@/lib/onboarding/spaceClock';
import type { DayStory } from '@/lib/onboarding/stories';
import { clearLookDraft } from './LookMaker';
import { knownSealsOn, solvedSealsOn, stampsOn, TimeUpWords } from './StoryExtras';

const SERIF = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

// the day's space time (SYS-S001 / M-R353): lib/onboarding/spaceClock.ts — the planets' home screens run the same clock

/** A scripted journey day (2+): story → (HomeGate shows the "また明日" countdown). */
export function StoryDay({ day, story }: { day: number; story: DayStory }) {
  const { me, setMe } = useAuth();
  const [saved, setSaved] = useState<StoryProgress | null | undefined>(undefined);
  // the clock runs only between 'clock' steps (from the first rocket of the day; not in the temples)
  const [clockOn, setClockOn] = useState(false);
  const space = useSpaceClock(me?.id, day >= 3, clockOn);
  // M-R352 (D04-S007): the inviter walks across the Moon plaza in their own space look
  const [inviterLook, setInviterLook] = useState<string | undefined>(undefined);
  // M-R398: the inviter's own pose cut-outs, drawn in the Saturn MV of day 3
  const [inviterMvPoses, setInviterMvPoses] = useState<MvPoseSet | undefined>(undefined);
  const [inviterBack, setInviterBack] = useState<string | undefined>(undefined);
  // client 2026-12-03: where the hands are in the MV's cut-outs (the pompoms of 「土星が大好き」)
  const [inviterMvHands, setInviterMvHands] = useState<StoryVars['inviterMvHands']>(undefined);
  const [myMvHands, setMyMvHands] = useState<StoryVars['mvHands']>(undefined);
  useEffect(() => {
    // M-R386: the inviter joins on day 2 and stands in the morning of day 3
    if ((day !== 2 && day !== 3) || !me?.invitedByName) return;
    let live = true;
    void getApi()
      .inviter()
      .then((r) => {
        if (!live) return;
        setInviterLook(r?.look ?? undefined);
        setInviterMvPoses(r?.mvPoses ?? undefined);
        setInviterBack(r?.back ?? undefined);
        setInviterMvHands(r?.mvHands ?? undefined);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [day, me?.invitedByName]);

  useEffect(() => {
    if (!me) return;
    // client 2026-12-03: a save made in another version of the day's script resumes at its scene (or the day's start)
    setSaved(resumePlace(loadDay(day, me.id), story.steps, day));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, me]);

  // client 2026-12-03: on day 3 (the Saturn MV), the hands of the cut-outs made before hands were looked for — found
  // once, then read back (yours and your inviter's); a member without cut-outs: nothing is asked
  const handsAsked = useRef(false);
  useEffect(() => {
    if (day !== 3 || !me || handsAsked.current) return;
    setMyMvHands(me.mvHands ?? undefined);
    const mine = !!me.mvPoses && !me.mvHands?.smile;
    const theirs = !!me.invitedByName;
    if (!mine && !theirs) return;
    handsAsked.current = true;
    let live = true;
    void getApi()
      .mvHands()
      .then(async (n) => {
        if (!live) return;
        if (n.me) {
          const u = await getApi().me().catch(() => null);
          if (live && u?.mvHands) setMyMvHands(u.mvHands);
        }
        if (n.inviter) {
          const r = await getApi().inviter().catch(() => null);
          if (live && r?.mvHands) setInviterMvHands(r.mvHands);
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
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

  const onProgress = useCallback((p: StoryProgress) => me && saveDay(day, me.id, withPlace(p, story.steps)), [day, me, story.steps]);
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
        // M-R354: the inviter's note is read on day 2 (the letter with the mana gem)
        inviterMessage: me.invitedByMessage ?? undefined,
        // M-R352: the inviter's space look on the Moon plaza (day 3)
        inviterLook,
        // M-R398: the Saturn MV's cut-outs (made in the background once the look was confirmed on day 2)
        mvPoses: me.mvPoses ?? undefined,
        inviterMvPoses,
        inviterBack,
        mvHands: myMvHands,
        inviterMvHands,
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
        lookBack: me.lookBack ?? undefined,
        talkLook: me.talk ?? null,
        batiTalk: me.bati?.talk ?? null,
        // M-R360: f_d02_skipped (the wait after day 2 skipped or waited out, kept by the server) for day 3's greeting
        story: { ...me.story, ...joinFlags(me.story), f_d02_skipped: me.story?.[D02_SKIPPED_KEY] ?? '', ...(me.invitedByName ? {} : { f_inviter: 'none' }) },
        made: madeFrom(me.story),
      }}
      lessonApi={realLessonApi}
      // client 2026-11-29 (M-R362): the eclipse start screen on days 1 and 2 only
      plainStart={day >= 3}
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
          // client 2026-12-01 (the food gacha): the four forms of the food — the tapped one becomes {bati}, and the first
          // {bati}'s birth takes its mana from the gem then (never the stand-in's); its expressions are drawn meanwhile
          // (a minute or so; the plain picture stands in until then)
          if (u.bati?.forms?.length && !u.bati.imageUrl)
            return {
              forms: u.bati.forms,
              pick: async (id: string) => {
                const m = await getApi().batiPick(id);
                setMe(m);
                if (m.bati?.imageUrl && !m.bati.faces) void getApi().batiFaces().then(setMe).catch(() => undefined);
                const mana = day === 2 ? await getApi().manaPrices().then((p) => p.batiBirth).catch(() => MAKE_COST.batiBirth) : 0;
                return { url: m.bati?.imageUrl ?? '', mana };
              },
            };
          if (u.bati?.imageUrl && !u.bati.faces) void getApi().batiFaces().then(setMe).catch(() => undefined);
          // if nothing could be painted, the drawn stand-in keeps the story going (no mana taken)
          return { url: u.bati?.imageUrl ?? '', mana: 0 };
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
