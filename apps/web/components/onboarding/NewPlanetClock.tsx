'use client';

import { JOURNEY_DONE, JOURNEY_WAIT_MS, journeyStraightOn, journeyWaitSkippable } from '@obolo/shared';
import { usePathname, useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { STORIES } from '@/lib/onboarding/stories';
import { WAIT_SKIP_LABEL } from '@/lib/onboarding/waitWords';
import { clockText, SigilClock, SigilGlyph, useLeft, waitProgress } from './SigilClock';

export { clockText } from './SigilClock';

const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

/** when the story's own countdown step last surfaced in the middle (so the gate does not play the farewell twice) */
const INTRO_AT = 'obolo.waitIntroAt';
function markIntro() {
  try {
    localStorage.setItem(INTRO_AT, String(Date.now()));
  } catch {
    /* ignore */
  }
}
function introShownSince(t: number): boolean {
  try {
    return Number(localStorage.getItem(INTRO_AT) ?? 0) >= t - 60_000;
  } catch {
    return true;
  }
}

/**
 * The story's countdown step (D04-S007, M-R366): the day's wait surfaces in the middle, then glides to the top right.
 * client 2026-12-11: no longer a big number — the quiet 魔方陣 seal (SigilClock) with the time under it; in the corner it
 * is the same seal the gate keeps there afterwards (NewPlanetClock).
 */
export function NewPlanetCountdown({ target, text, corner }: { target: number; text: string; corner: boolean }) {
  const left = useLeft(target);
  const once = useRef(false);
  if (!corner && !once.current) {
    once.current = true;
    markIntro();
  }
  return (
    <div
      className="pointer-events-none fixed z-[260] flex flex-col items-center"
      style={{
        top: corner ? 'calc(env(safe-area-inset-top) + 58px)' : '44%',
        right: corner ? 10 : '50%',
        transform: corner ? 'none' : 'translate(50%, -50%) scale(2.4)',
        fontFamily: SERIF,
        transition: 'top 1.4s cubic-bezier(.6,0,.2,1), right 1.4s cubic-bezier(.6,0,.2,1), transform 1.4s cubic-bezier(.6,0,.2,1)',
      }}
      data-testid="new-planet-clock"
      data-corner={corner ? '1' : '0'}
      aria-live="off"
    >
      <SigilGlyph progress={waitProgress(target, JOURNEY_WAIT_MS, Date.now())} size={40} />
      <span className="mt-0.5 whitespace-nowrap tabular-nums text-[9.5px] tracking-[0.12em] text-[#f1e3b8]" style={{ textShadow: '0 0 6px rgba(0,0,0,.9)' }}>
        {clockText(left)}
      </span>
      {!corner && (
        <span className="mt-1 whitespace-nowrap text-[5px] tracking-[0.3em] text-[#e9edff]" style={{ textShadow: '0 0 4px rgba(0,0,0,.9)' }}>
          {text}
        </span>
      )}
    </div>
  );
}

/** the words of the countdown to a new planet (D04-S007) */
export const NEW_PLANET_TEXT = '新しい惑星まで';

/** the words under the seal for the wait after `day` */
export function waitLabel(day: number): string {
  return STORIES[day]?.untilText ?? (day <= 6 ? NEW_PLANET_TEXT : 'つぎの扉が ひらくまで');
}

/** the days whose wait is the quiet seal (from day 2, when {bati} and the Moon home exist; day 1 keeps its own screen) */
export function quietWaitDay(day: number, completedAt: string | null | undefined): boolean {
  return !!completedAt && day >= 2 && day < JOURNEY_DONE && !journeyStraightOn(day);
}

/**
 * The wait between chapters (client 2026-12-11, replacing the full-screen countdowns of M-R366 / M-R383): the member is
 * on the Moon home — talking with {bati} and the ダチ, free to visit the planets — and the time runs in a small seal at
 * the top right, wherever they are (mounted once in the root layout). A tap opens the temple's water bowl with the time
 * and 〔明日まで待てない〕 where the wait may be skipped. At 0 the seal glows — the next chapter waits for the member's
 * tap (no jump out of a talk).
 */
export function NewPlanetClock() {
  const { me, setMe } = useAuth();
  const router = useRouter();
  const path = usePathname() ?? '/';
  const day = me?.journeyDay ?? 0;
  const on = !!me && quietWaitDay(day, me.journeyCompletedAt) && !path.startsWith('/kakunin') && !path.startsWith('/tameshi');
  const completed = on ? Date.parse(me!.journeyCompletedAt!) : 0;
  const target = completed + JOURNEY_WAIT_MS;
  // the farewell, once: when the day's own story did not already surface the seal in the middle
  const [intro] = useState(() => {
    if (!on || Date.now() - completed > 10 * 60_000 || introShownSince(completed)) return undefined;
    const done = STORIES[day]?.doneText;
    return { lines: [`${me!.displayName}、また明日。`, ...(done ? [done] : [])] };
  });
  const going = useRef(false);
  const advance = (skip: boolean) => {
    if (going.current) return;
    going.current = true;
    void (async () => {
      for (let k = 0; k < 5; k++) {
        try {
          setMe(await getApi().advanceJourney(skip));
          router.push('/');
          return;
        } catch {
          // a fast phone clock: the server's grace is a couple of minutes — try again a little later
          await new Promise((r) => setTimeout(r, 4000 * (k + 1)));
        }
      }
      going.current = false;
    })();
  };
  if (!on) return null;
  return (
    <SigilClock
      key={me!.journeyCompletedAt!}
      target={target}
      total={JOURNEY_WAIT_MS}
      label={waitLabel(day)}
      skipLabel={journeyWaitSkippable(day) ? (STORIES[day]?.skipLabel ?? WAIT_SKIP_LABEL) : undefined}
      onSkip={() => advance(true)}
      onGo={() => advance(false)}
      intro={intro ? (markIntro(), intro) : undefined}
      testId="journey-clock"
    />
  );
}
