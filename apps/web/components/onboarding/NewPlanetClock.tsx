'use client';

import { JOURNEY_WAIT_MS } from '@obolo/shared';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

/** 24:00:00 — hours, minutes, seconds left (never below 0) */
export function clockText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

/** the time left to `target`, ticking each second */
function useLeft(target: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return target - now;
}

/**
 * M-R366 (D04-S007): 「新しい惑星まで　24:00:00」 — text only, unlike days 1–2's countdown: it surfaces out of a blur in
 * the middle of the screen (`corner` false), then glides to the top right and shrinks (`corner` true), where it keeps
 * counting. The same words and place in the story (StoryPlayer's 'countdown' step) and on the Moon home afterwards.
 */
export function NewPlanetCountdown({ target, text, corner }: { target: number; text: string; corner: boolean }) {
  const left = useLeft(target);
  return (
    <div
      className={`clock-glide pointer-events-none fixed z-[260] text-right ${corner ? '' : 'clock-surface'}`}
      style={{
        top: corner ? 'calc(env(safe-area-inset-top) + 58px)' : '42%',
        right: corner ? 12 : '50%',
        transform: corner ? 'none' : 'translate(50%, -50%)',
        fontFamily: SERIF,
      }}
      data-testid="new-planet-clock"
      data-corner={corner ? '1' : '0'}
      aria-live="off"
    >
      <p className="clock-breath whitespace-nowrap text-[#e9edff]" style={{ fontSize: corner ? 10 : 15, letterSpacing: '0.32em', textAlign: corner ? 'right' : 'center' }}>
        {text}
      </p>
      <p className="clock-breath whitespace-nowrap tabular-nums text-white" style={{ fontSize: corner ? 15 : 40, letterSpacing: corner ? '0.12em' : '0.16em', textAlign: corner ? 'right' : 'center', lineHeight: 1.15 }}>
        {clockText(left)}
      </p>
    </div>
  );
}

/** the words of day 3's countdown (D04-S007) */
export const NEW_PLANET_TEXT = '新しい惑星まで';

/**
 * After day 3 (M-R366): its 24 hours run at the top right wherever the member is (the Moon home: {bati}'s chat, the
 * great hall of the ダチ) — mounted once in the root layout. At 0 the journey moves on (POST /me/journey/advance, no skip:
 * day 3 → 4 is always waited out, NO_SKIP_INTO_DAYS) and day 4 opens at the start (D05-S001: 「よし、、、それでは、新しい
 * 惑星に、行くぞ。」). Opened after the 24 hours, it moves on at once.
 */
export function NewPlanetClock() {
  const { me, setMe } = useAuth();
  const router = useRouter();
  const path = usePathname() ?? '/';
  const on = !!me && me.journeyDay === 3 && !!me.journeyCompletedAt && !path.startsWith('/kakunin') && !path.startsWith('/tameshi');
  const target = on ? Date.parse(me!.journeyCompletedAt!) + JOURNEY_WAIT_MS : 0;
  const [due, setDue] = useState(false);
  useEffect(() => {
    if (!on) return;
    const check = () => Date.now() >= target && setDue(true);
    check();
    const id = setInterval(check, 1000);
    return () => clearInterval(id);
  }, [on, target]);
  const going = useRef(false);
  useEffect(() => {
    if (!due || going.current) return;
    going.current = true;
    void (async () => {
      for (let k = 0; k < 5; k++) {
        try {
          setMe(await getApi().advanceJourney(false));
          router.push('/');
          return;
        } catch {
          // a fast phone clock: the server's grace is a couple of minutes — try again a little later
          await new Promise((r) => setTimeout(r, 4000 * (k + 1)));
        }
      }
      going.current = false;
    })();
  }, [due, setMe, router]);
  if (!on) return null;
  return <NewPlanetCountdown target={target} text={NEW_PLANET_TEXT} corner />;
}
