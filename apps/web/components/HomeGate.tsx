'use client';

import { isActiveMember, JOURNEY_DONE, JOURNEY_WAIT_MS, journeyStraightOn, journeyWaitSkippable, LAP2_DONE, lap2Done } from '@obolo/shared';
import Link from 'next/link';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { MoonHome } from '@/components/atelier/MoonHome';
import { Lap2Story } from '@/components/lap2/Lap2Story';
import { EntryScreen } from '@/components/onboarding/EntryScreen';
import { JourneyDayScreen } from '@/components/onboarding/JourneyDayScreen';
import { StoryDay } from '@/components/onboarding/StoryDay';
import { quietWaitDay } from '@/components/onboarding/NewPlanetClock';
import { TomorrowScreen } from '@/components/onboarding/TomorrowScreen';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n/client';
import { loadDay1 } from '@/lib/onboarding/progress';
import { STORIES } from '@/lib/onboarding/stories';
import { noSkipWaitWords, WAIT_SKIP_LABEL, WAIT_SKIPPED_TEXT } from '@/lib/onboarding/waitWords';

const SERIF = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

/**
 * Everything in front of the solar system (client decision 2026-10-04):
 *   guest            → email entry (invited → Day 1, member → continue)
 *   day 1–10, playing → that day's story (Day 1 = /invite story; 8–10 the outer planets, M-R341)
 *   day finished      → "〇〇、また明日。" 24 h countdown (or 明日まで待てない); a straight-on day (journeyStraightOn) moves on at once
 *   day 11            → the Eclipse day: story with the ¥88/month payment inside, then "また明日" too
 *   day 12 (done), ORDER of the eight-day journey → its days after joining (once per visit, until they are done;
 *                        components/lap2 — lap2Done is "all" for everyone else) → the solar system
 */
export function HomeGate({ children }: { children: ReactNode }) {
  const { status, me, setMe } = useAuth();

  if (status === 'loading') return <div className="fixed inset-0 bg-black" />;
  if (status === 'guest' || !me) return <EntryScreen />;

  const day = me.journeyDay;
  if (day >= JOURNEY_DONE) {
    if (isActiveMember(me) && lap2Done(me.story) < LAP2_DONE) return <Lap2Gate>{children}</Lap2Gate>;
    return <>{children}</>;
  }
  // M-R366 (client 2026-11-30): day 3 ends on the Moon home — {bati}'s chat and the great hall of the ダチ, free to talk and
  // to add ダチ — with the day's countdown at the top right (NewPlanetClock, root layout); at 0 day 4 opens
  // client 2026-12-11: every wait from day 2 on is the quiet one — the member stays on the Moon home (chats, {bati}, the
  // planets) and the time runs in the small seal at the top right (NewPlanetClock); day 1 keeps its own screen
  if (quietWaitDay(day, me.journeyCompletedAt))
    return (
      <Suspense fallback={<div className="fixed inset-0 bg-black" />}>
        <MoonHome />
      </Suspense>
    );
  // M-R461: the fast-forward's 10th night goes on to the Earth temple the same night — no countdown even if the move on
  // was cut short (a reload between finishing the day and moving on): black, and on
  if (me.journeyCompletedAt && journeyStraightOn(day)) return <StraightOn key={`${day}-${me.journeyCompletedAt}`} />;
  if (me.journeyCompletedAt) {
    const batiName = me.bati?.name || 'バティ';
    const noSkip = noSkipWaitWords(day, batiName);
    return (
      <TomorrowScreen
        key={`${day}-${me.journeyCompletedAt}`}
        name={me.displayName}
        completedAt={me.journeyCompletedAt}
        skipLabel={STORIES[day]?.skipLabel ?? WAIT_SKIP_LABEL}
        skippedText={STORIES[day]?.skippedText ?? WAIT_SKIPPED_TEXT}
        doneText={STORIES[day]?.doneText}
        untilText={STORIES[day]?.untilText}
        art={STORIES[day]?.waitArt}
        music={STORIES[day]?.skipMusic}
        // client 2026-11-28: the skip after every day but into days 4 and 8 (the server keeps the same rule); those two
        // waits show their own words and 〔{bati}と話す〕〔ダチのホームへ〕
        canSkip={journeyWaitSkippable(day)}
        noSkip={noSkip && { ...noSkip, bati: batiName }}
        // the wait is the time to talk with Bati (client 2026-11-22): its room is the Moon (P-BATI-ROOM)
        // M-R362: not after day 2 (its countdown has the skip button only)
        bati={me.bati?.imageUrl && STORIES[day]?.waitBati !== false ? { name: me.bati.name || 'バティ', image: me.bati.faces?.smile ?? me.bati.imageUrl } : undefined}
        note={STORIES[day]?.waitNote?.replaceAll('{bati}', batiName)}
        onUnlocked={async (skipped) => {
          const elapsed = Date.now() >= Date.parse(me.journeyCompletedAt!) + JOURNEY_WAIT_MS;
          // tried again on a bad line; never left on the opened door (story chat 2026-10-29)
          for (let k = 0; k < 4; k++) {
            try {
              setMe(await getApi().advanceJourney(skipped || !elapsed));
              return;
            } catch {
              await new Promise((r) => setTimeout(r, 1500 * (k + 1)));
            }
          }
          window.location.reload();
        }}
      />
    );
  }
  if (day === 1) return <ResumeStory />;
  const story = STORIES[day];
  if (story) return <StoryDay key={day} day={day} story={story} />;
  return <JourneyDayScreen key={day} day={day} />;
}

/** the second journey opens with the app (L2-EARTH 「次に宇宙を開くと」); left for today, the map stays until the next visit */
export const LAP2_LATER = 'obolo.lap2.later';
export const LAP2_OPEN = 'obolo:lap2';
function Lap2Gate({ children }: { children: ReactNode }) {
  const [later, setLater] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      setLater(sessionStorage.getItem(LAP2_LATER) === '1');
    } catch {
      setLater(false);
    }
    // 〔旅の続き〕 on the map opens it again
    const open = () => setLater(false);
    window.addEventListener(LAP2_OPEN, open);
    return () => window.removeEventListener(LAP2_OPEN, open);
  }, []);
  if (later === null) return <div className="fixed inset-0 bg-black" />;
  if (later) return <>{children}</>;
  return (
    <Lap2Story
      onLeave={() => {
        try {
          sessionStorage.setItem(LAP2_LATER, '1');
        } catch {
          /* ignore */
        }
        setLater(true);
      }}
    />
  );
}

function ResumeStory() {
  const { m } = useI18n();
  const [code, setCode] = useState('resume');
  useEffect(() => setCode(loadDay1()?.code ?? 'resume'), []);
  return (
    <main className="pt-safe pb-safe relative flex min-h-svh flex-col items-center justify-center gap-5 overflow-hidden bg-black px-8 text-center" style={{ fontFamily: SERIF }}>
      {/* client 2026-12-02: the eclipse behind 「物語の続きがあります」; the words sit below its ring */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/onboarding/resume-eclipse.jpg" alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
      <span aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgba(0,0,0,0.55)_75%)]" />
      <span className="relative mt-[38svh] text-xs tracking-[0.6em] text-amber-200/70">DAY 1</span>
      <p className="relative text-xl tracking-wider text-amber-50">{m.gate.resumeTitle}</p>
      <Link href={`/invite/${code}`} className="relative mt-2 rounded-full border bg-black/30 backdrop-blur-[2px] border-amber-200/60 px-8 py-3 tracking-widest text-amber-100">
        {m.gate.resume}
      </Link>
    </main>
  );
}

/** a day that goes straight on (journeyStraightOn): moves on at once, on black (tried again on a bad line) */
function StraightOn() {
  const { setMe } = useAuth();
  useEffect(() => {
    let live = true;
    void (async () => {
      for (let k = 0; k < 4 && live; k++) {
        try {
          const u = await getApi().advanceJourney(true);
          if (live) setMe(u);
          return;
        } catch {
          await new Promise((r) => setTimeout(r, 1500 * (k + 1)));
        }
      }
      if (live) window.location.reload();
    })();
    return () => {
      live = false;
    };
  }, [setMe]);
  return <div className="fixed inset-0 bg-black" />;
}
