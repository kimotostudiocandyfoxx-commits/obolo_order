'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { MoonLetter } from './MoonLetter';
import { BLUENA_ORB } from '@/lib/bluena/orb';

/**
 * client 2026-12-08: a work handed over in a ダチ talk is a moment, not a row in a list.
 *
 * `send`: Bluena opens with light at your side, the work comes out of it as a sealed moon-letter and flies in an arc over
 * the stage to your ダチ, where it lands with a small burst; the card then sits in the log (~1.5 s, a tap skips it).
 * `receive` (月の便り): a letter from them waits, sealed and glowing; 〔封をとく〕 breaks the seal with light and the work comes
 * out big (`children`: the work card), with 〔ブルーナにしまう〕 (it is starred: Bluena keeps your works and your ★) and
 * 〔とじる〕. Reduced motion: no flight, a fade.
 */
export function HandOverSend({ title, onDone }: { title: string; onDone: () => void }) {
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(onDone, reduced ? 700 : 1600);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <button type="button" onClick={onDone} aria-label={`${title}を送ったよ`} className="pointer-events-auto absolute inset-0 z-[35] cursor-default overflow-hidden" data-testid="handover-send">
      <style>{HANDOVER_CSS}</style>
      {/* Bluena at your side, opening with light */}
      <span className="absolute bottom-[19%] right-[14%] h-24 w-24" style={{ animation: 'ho-orb 1.6s ease-out both' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BLUENA_ORB.open} alt="" className="h-full w-full object-contain drop-shadow-[0_0_24px_rgba(255,230,170,.9)]" />
      </span>
      {/* the letter flying over the stage to them */}
      <span className="absolute bottom-[30%] right-[22%]" style={{ animation: 'ho-fly 1.25s cubic-bezier(.45,.05,.35,1) .25s both' }}>
        <MoonLetter size={54} />
        <span className="absolute inset-0 -z-[1] rounded-full bg-[radial-gradient(circle,rgba(255,236,190,.85),transparent_70%)] blur-md" />
      </span>
      {/* the landing burst at their side */}
      <span className="absolute bottom-[46%] left-[20%] h-28 w-28 rounded-full bg-[radial-gradient(circle,rgba(255,240,200,.95),rgba(170,200,255,.35)_45%,transparent_70%)]" style={{ animation: 'ho-burst .7s ease-out 1.35s both' }} />
      <span className="absolute inset-x-0 top-[22%] text-center text-[15px] font-bold tracking-[0.1em] text-amber-50 [text-shadow:0_1px_10px_rgba(0,0,0,.8)]" style={{ animation: 'ho-word 1.6s ease-out both' }}>
        「{title}」を手わたしたよ
      </span>
    </button>
  );
}

export function HandOverReceive({ from, title, children, onKeep, onClose }: { from: string; title: string; children: ReactNode; onKeep?: () => void; onClose: () => void }) {
  const [open, setOpen] = useState(false);
  const [kept, setKept] = useState(false);
  return (
    <div className="absolute inset-0 z-[36] flex flex-col items-center justify-center bg-[radial-gradient(80%_60%_at_50%_45%,rgba(40,48,110,.82),rgba(5,7,24,.92))] px-5 backdrop-blur-[6px]" data-testid="handover-receive" role="dialog" aria-label="月の便り">
      <style>{HANDOVER_CSS}</style>
      {!open ? (
        <>
          <p className="text-[12px] tracking-[0.5em] text-amber-100/80">月の便り</p>
          <p className="mt-1.5 text-center text-[16px] font-bold text-[#f4f1ff]">{from}から、作品がとどいたよ</p>
          {/* a beam of moonlight, the letter floating down in it */}
          <div className="relative mt-6 flex h-56 w-56 items-center justify-center">
            <span className="absolute inset-x-[30%] -top-24 bottom-6 bg-[linear-gradient(180deg,rgba(220,230,255,0),rgba(220,230,255,.35))] blur-md" />
            <span className="absolute h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(255,236,190,.55),transparent_70%)]" style={{ animation: 'ho-halo 2.4s ease-in-out infinite' }} />
            <span style={{ animation: 'ho-descend 1.2s cubic-bezier(.2,.8,.3,1) both' }}>
              <MoonLetter size={120} bob />
            </span>
          </div>
          <div className="mt-6 flex w-full max-w-xs flex-col gap-2">
            <button onClick={() => setOpen(true)} className="h-12 rounded-full bg-[linear-gradient(180deg,#fff6dc,#e9d7a6)] text-[16px] font-black tracking-[0.12em] text-[#1a1430] shadow-[0_0_22px_rgba(255,220,150,.45)] active:scale-95" data-testid="handover-break">
              封をとく
            </button>
            <button onClick={onClose} className="h-11 rounded-full text-[14px] font-bold text-[#dfe4ff]/80">
              あとで
            </button>
          </div>
        </>
      ) : (
        <>
          <span className="pointer-events-none absolute h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(255,244,214,.95),rgba(170,200,255,.25)_50%,transparent_72%)]" style={{ animation: 'ho-burst .8s ease-out both' }} />
          <p className="relative text-[12px] tracking-[0.4em] text-amber-100/80">{from}から</p>
          <p className="relative mb-3 mt-1 line-clamp-2 text-center text-[17px] font-black text-[#f4f1ff]">{title}</p>
          <div className="relative max-h-[52svh] w-full max-w-sm overflow-y-auto rounded-3xl" style={{ animation: 'ho-reveal .7s cubic-bezier(.2,.8,.3,1) .15s both' }}>
            {children}
          </div>
          <div className="relative mt-4 flex w-full max-w-sm gap-2">
            <button onClick={onClose} className="h-11 flex-1 rounded-full border border-white/25 text-[14px] font-bold text-[#dfe4ff]">
              とじる
            </button>
            {onKeep && (
              <button onClick={() => (onKeep(), setKept(true))} disabled={kept} className="flex h-11 flex-[1.6] items-center justify-center gap-1.5 rounded-full bg-[linear-gradient(180deg,#fff6dc,#e9d7a6)] text-[14.5px] font-black text-[#1a1430] disabled:opacity-70" data-testid="handover-keep">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={BLUENA_ORB.closed} alt="" className="h-6 w-6 object-contain" />
                {kept ? 'ブルーナにしまったよ' : 'ブルーナにしまう'}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const HANDOVER_CSS =
  '@keyframes ho-orb{0%{opacity:0;transform:scale(.4)}20%{opacity:1;transform:scale(1.05)}75%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(.8)}}' +
  '@keyframes ho-fly{0%{opacity:0;transform:translate(0,0) scale(.4) rotate(0)}15%{opacity:1;transform:translate(-10vw,-8vh) scale(1) rotate(-8deg)}60%{transform:translate(-36vw,-22vh) scale(1.1) rotate(6deg)}100%{opacity:0;transform:translate(-54vw,-16vh) scale(.5) rotate(0)}}' +
  '@keyframes ho-burst{0%{opacity:0;transform:scale(.3)}40%{opacity:1}100%{opacity:0;transform:scale(1.6)}}' +
  '@keyframes ho-word{0%{opacity:0;transform:translateY(8px)}20%,80%{opacity:1;transform:none}100%{opacity:0}}' +
  '@keyframes ho-halo{0%,100%{opacity:.6;transform:scale(.95)}50%{opacity:1;transform:scale(1.05)}}' +
  '@keyframes ho-descend{0%{opacity:0;transform:translateY(-60px) scale(.7)}100%{opacity:1;transform:none}}' +
  '@keyframes ho-reveal{0%{opacity:0;transform:translateY(24px) scale(.9)}100%{opacity:1;transform:none}}' +
  '@media (prefers-reduced-motion: reduce){[data-testid^=handover] *{animation-duration:.01s!important;animation-delay:0s!important}}';
