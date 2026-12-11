'use client';

import { bati2Line, HALF_MAGIC_JA, HALF_MAGIC_PLANET, HALF_READY_LINE, HALF_WAIT_MS, halfClockFace, halfSceneOfStep, type HalfMagic } from '@obolo/shared';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { clockText } from '@/components/onboarding/NewPlanetClock';
import { CastClock, type CastEntry } from '@/components/atelier/CastClock';
import type { AtelierKind } from '@/lib/atelier/unlock';

/** the 中級 magic → the magic room's kind (its clock takes that kind's talisman light and mark) */
const KIND_OF: Record<HalfMagic, AtelierKind> = { voice: 'voice', art: 'art', song: 'song', movie: 'video', radio: 'radio', book: 'novel', game: 'game', craft: 'goods' };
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
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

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
    const big = MOON.test(path);
    if (big && half.nextAt) {
      // client 2026-12-11 (「最新の作ったやつに」): on the Moon the wait is the magic room's own arcane clock (the water bowl's
      // clock — components/atelier/CastClock: rings filling, glowing numerals, the next magic's talisman light), not a new one
      const at = Date.parse(half.nextAt);
      const entry: CastEntry = {
        id: `half-${face.next}`,
        kind: KIND_OF[face.magic!],
        jobId: '',
        long: true,
        job: { etaAt: new Date(at - skew).toISOString(), startedAt: new Date(at - skew - HALF_WAIT_MS).toISOString(), createdAt: new Date(at - skew - HALF_WAIT_MS).toISOString(), late: false, status: 'running' },
      };
      return (
        <div className="pointer-events-none fixed inset-x-0 top-[12%] z-[40] h-0" data-testid="half-clock" data-big="1" aria-live="off" style={{ fontFamily: SERIF }}>
          <p className="absolute inset-x-0 -top-6 text-center text-[12px] tracking-[0.3em] text-[#e7ecff] [text-shadow:0_1px_4px_rgba(0,0,0,.7)]">次の魔法まで</p>
          <div className="absolute left-1/2 top-[86px]">
            <CastClock list={[entry]} ending={null} reduced={reducedMotion()} hidden={false} cx={0} cy={0} size={150} label="次の魔法まで" />
          </div>
        </div>
      );
    }
    return (
      <div
        className={`pointer-events-none fixed z-[40] text-right ${big ? 'left-1/2 top-[18%] -translate-x-1/2 text-center' : 'right-3'}`}
        style={{ top: big ? undefined : 'calc(env(safe-area-inset-top) + 58px)', fontFamily: SERIF }}
        data-testid="half-clock"
        data-big={big ? '1' : '0'}
        aria-live="off"
      >
        {big && <span aria-hidden className="half-clock-ring pointer-events-none absolute left-1/2 top-1/2 -z-10 h-[150px] w-[150px] -translate-x-1/2 -translate-y-1/2 rounded-full" />}
        <p className="whitespace-nowrap text-[#e7ecff]" style={{ fontSize: big ? 12 : 10, letterSpacing: '0.3em' }}>
          次の魔法まで
        </p>
        <p className="whitespace-nowrap tabular-nums text-white" style={{ fontSize: big ? 30 : 15, letterSpacing: '0.14em', lineHeight: 1.2, textShadow: '0 0 12px rgba(200,215,255,.75)' }}>
          {clockText(face.left)}
        </p>
        <style>{'.half-clock-ring{background:radial-gradient(closest-side,rgba(190,205,255,.0) 62%,rgba(205,218,255,.35) 66%,rgba(205,218,255,0) 70%),radial-gradient(closest-side,rgba(120,140,220,.28),transparent);animation:halfRing 8s linear infinite}@keyframes halfRing{to{transform:translate(-50%,-50%) rotate(360deg)}}@media (prefers-reduced-motion: reduce){.half-clock-ring{animation:none}}'}</style>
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
      className={`fixed bottom-[calc(env(safe-area-inset-bottom)+96px)] right-3 z-[40] max-w-[min(78vw,300px)] rounded-2xl px-4 py-3 text-left ${fresh ? 'half-card-in' : ''}`}
      style={{ background: 'linear-gradient(160deg, rgba(24,30,72,.92), rgba(12,14,40,.94))', boxShadow: '0 0 0 1px rgba(205,218,255,.55), 0 0 22px rgba(170,190,255,.5)', fontFamily: SERIF }}
      data-testid="half-ready-card"
    >
      <span aria-hidden className="half-card-glow pointer-events-none absolute inset-0 rounded-2xl" />
      <span className="relative block text-[13px] leading-snug text-white">{bati2Line(HALF_READY_LINE, half.egg)}</span>
      <span className="relative mt-1 block text-[11px] tracking-[0.18em] text-[#c9d3ff]">
        中級の{HALF_MAGIC_JA[magic]}魔法｜{PLANET_JA[HALF_MAGIC_PLANET[magic]] ?? ''}
      </span>
      <style>{'.half-card-glow{box-shadow:inset 0 0 18px rgba(200,215,255,.35);animation:halfCardGlow 2.6s ease-in-out infinite}@keyframes halfCardGlow{0%,100%{opacity:.4}50%{opacity:1}}.half-card-in{animation:halfCardIn .9s cubic-bezier(.2,1.1,.3,1) both}@keyframes halfCardIn{from{opacity:0;transform:translateY(18px) scale(.94)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){.half-card-glow,.half-card-in{animation:none}}'}</style>
    </button>
  );
}
