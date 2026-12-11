'use client';

import { bati2Line, HALF_MAGIC_JA, HALF_WAIT_MS, HALF_MAGIC_PLANET, HALF_READY_LINE, halfClockFace, halfSceneOfStep } from '@obolo/shared';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { clockText, SigilGlyph, waitProgress } from '@/components/onboarding/SigilClock';
import { useHalf } from '@/lib/half/useHalf';

const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
/** the planet each 中級 magic is learned on (the card's small line) */
const PLANET_JA: Record<string, string> = { saturn: '土星', jupiter: '木星', mercury: '水星', mars: '火星', venus: '金星', pluto: '冥王星', neptune: '海王星', uranus: '天王星' };

/** pages where the clock stays out of the way (the review pages, a story playing on its own page) */
const QUIET = /^\/(kakunin|tameshi|half)/;
/** the Moon's own pages: the clock floats big over the temple's water bowl there (HALF-CLOCK: 「月の神殿の水盤に、大きな時計」) */
const MOON = /^\/(moon|$)/;

/** now on the server's clock, once a second (stopped while the tab is hidden) */
function useServerNow(skew: number): number {
  const [now, setNow] = useState(() => Date.now() + skew);
  useEffect(() => {
    const tick = () => !document.hidden && setNow(Date.now() + skew);
    tick();
    const t = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [skew]);
  return now;
}

/**
 * 半月編 HALF-CLOCK (story P06 note 2, H6): between the 中級 magics, 88 minutes on the server's clock (users.half_next_at;
 * no mana skip — M-R493). While it runs: big over the Moon temple's water bowl, small in a corner everywhere else
 * (「ホームのすみにも、小さく残り時間」). At 0: {bati2}'s 「次の魔法、覚えられるよ。」 comes in on a glowing card (the
 * notice when the app is open; the server sends the same as a push when it is closed — api half-notify) — the card
 * opens the next magic's scene. It need not start at once: the card waits there until it is opened.
 */
export function HalfClock() {
  const { half, skew } = useHalf();
  const path = usePathname() ?? '/';
  const router = useRouter();
  const now = useServerNow(skew);
  const face = halfClockFace(half, now);
  // the card comes in with a swell the moment the wait turns (and quietly when it was ready already)
  const was = useRef(face.mode);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (was.current === 'wait' && face.mode === 'ready') setFresh(true);
    was.current = face.mode;
  }, [face.mode]);
  if (!half || face.mode === 'none' || QUIET.test(path)) return null;
  if (face.mode === 'wait') {
    // client 2026-12-11: the same quiet 魔方陣 seal as the waits between chapters (components/onboarding/SigilClock) — a
    // moon that fills over the 88 minutes, small at the top right under the talk's top row; never over a talk
    return (
      <div
        className="pointer-events-none fixed right-[10px] z-[40] flex flex-col items-center"
        style={{ top: `calc(env(safe-area-inset-top) + ${MOON.test(path) ? 176 : 58}px)`, fontFamily: SERIF }}
        data-testid="half-clock"
        data-big="0"
        aria-label={`次の魔法まで ${clockText(face.left)}`}
        aria-live="off"
      >
        <SigilGlyph progress={waitProgress(now + face.left, HALF_WAIT_MS, now)} size={40} />
        <span className="mt-0.5 whitespace-nowrap tabular-nums text-[9.5px] tracking-[0.12em] text-[#f1e3b8]" style={{ textShadow: '0 0 6px rgba(0,0,0,.9)' }}>
          {clockText(face.left)}
        </span>
      </div>
    );
  }
  // ready: the glowing card ({bati2}'s line, the next magic) — opens its scene (a scene left in the middle: there)
  const scene = half.resume ?? halfSceneOfStep(face.next!);
  const magic = face.magic!;
  return (
    <button
      type="button"
      onClick={() => router.push(`/half?scene=${scene}`)}
      className={`fixed right-3 z-[40] max-w-[min(78vw,300px)] rounded-2xl px-4 py-3 text-left ${fresh ? 'half-card-in' : ''}`}
      // audit C: up under the top row — the bottom right is the talk's dock (keyboard + {bati}) and the corner {bati}
      style={{ top: `calc(env(safe-area-inset-top) + ${MOON.test(path) ? 176 : 96}px)`, background: 'linear-gradient(160deg, rgba(24,30,72,.92), rgba(12,14,40,.94))', boxShadow: '0 0 0 1px rgba(205,218,255,.55), 0 0 22px rgba(170,190,255,.5)', fontFamily: SERIF }}
      data-testid="half-ready-card"
    >
      <span aria-hidden className="half-card-glow pointer-events-none absolute inset-0 rounded-2xl" />
      <span className="relative float-right -mr-1 -mt-1 ml-2"><SigilGlyph progress={1} ready size={34} /></span>
      <span className="relative block text-[13px] leading-snug text-white">{bati2Line(HALF_READY_LINE, half.egg)}</span>
      <span className="relative mt-1 block text-[11px] tracking-[0.18em] text-[#c9d3ff]">
        中級の{HALF_MAGIC_JA[magic]}魔法｜{PLANET_JA[HALF_MAGIC_PLANET[magic]] ?? ''}
      </span>
      <style>{'.half-card-glow{box-shadow:inset 0 0 18px rgba(200,215,255,.35);animation:halfCardGlow 2.6s ease-in-out infinite}@keyframes halfCardGlow{0%,100%{opacity:.4}50%{opacity:1}}.half-card-in{animation:halfCardIn .9s cubic-bezier(.2,1.1,.3,1) both}@keyframes halfCardIn{from{opacity:0;transform:translateY(18px) scale(.94)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){.half-card-glow,.half-card-in{animation:none}}'}</style>
    </button>
  );
}
