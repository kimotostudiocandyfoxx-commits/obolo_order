'use client';

import { useEffect, useId, useState } from 'react';

const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

/** 24:00:00 — hours, minutes, seconds left (never below 0) */
export function clockText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

/** how far the wait has gone, 0 → 1 (the moon in the sigil fills with it) */
export function waitProgress(target: number, total: number, now: number): number {
  if (!(total > 0)) return 1;
  return Math.min(1, Math.max(0, 1 - (target - now) / total));
}

/** the time left to `target`, ticking each second (held while the tab is hidden) */
export function useLeft(target: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => !document.hidden && setNow(Date.now());
    const id = setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return target - now;
}

/**
 * client 2026-12-11: the waits between chapters are not a screen and not a {bati} act — the member chats, talks to {bati}
 * and visits planets meanwhile — so the time runs "somewhere", quietly: a small 魔方陣 seal in the gold and lapis of the
 * mic (MoonMic), a moon inside that fills as the wait goes (new → full), slowly turning runes. Ready: the moon is full and
 * the seal glows. Transforms / opacity only; reduced motion: still.
 */
export function SigilGlyph({ progress, ready, size = 44 }: { progress: number; ready?: boolean; size?: number }) {
  const id = useId().replace(/:/g, '');
  const p = ready ? 1 : progress;
  const r = 13;
  // the shadow disc slides off the lit one as the wait goes: new moon (covered) → full moon (gone)
  const dx = p * 2.2 * r;
  return (
    <span className={`sigil-glyph relative inline-block ${ready ? 'sigil-ready' : ''}`} style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 64 64" width={size} height={size} className="block overflow-visible">
        <defs>
          <radialGradient id={`lap${id}`} cx="45%" cy="38%" r="70%">
            <stop offset="0" stopColor="#3b4aa8" />
            <stop offset=".6" stopColor="#1a2266" />
            <stop offset="1" stopColor="#0a0f36" />
          </radialGradient>
          <linearGradient id={`gold${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff1c4" />
            <stop offset=".35" stopColor="#e9c46f" />
            <stop offset=".7" stopColor="#a8742a" />
            <stop offset="1" stopColor="#f6dc93" />
          </linearGradient>
          <radialGradient id={`moon${id}`} cx="40%" cy="38%" r="70%">
            <stop offset="0" stopColor="#fffbe8" />
            <stop offset="1" stopColor="#e8d9a8" />
          </radialGradient>
          <clipPath id={`clip${id}`}>
            <circle cx="32" cy="32" r={r} />
          </clipPath>
        </defs>
        <circle cx="32" cy="32" r="29" fill={`url(#lap${id})`} />
        <circle cx="32" cy="32" r="29" fill="none" stroke={`url(#gold${id})`} strokeWidth="2.2" />
        <g className="sigil-runes" style={{ transformOrigin: '32px 32px' }}>
          <circle cx="32" cy="32" r="23.5" fill="none" stroke={`url(#gold${id})`} strokeWidth=".7" strokeDasharray="1.2 3.1" opacity=".9" />
          {Array.from({ length: 8 }, (_, k) => {
            const a = (k / 8) * Math.PI * 2;
            return <path key={k} d={`M${32 + Math.cos(a) * 20} ${32 + Math.sin(a) * 20} L${32 + Math.cos(a + 0.08) * 22.5} ${32 + Math.sin(a + 0.08) * 22.5}`} stroke={`url(#gold${id})`} strokeWidth="1.1" strokeLinecap="round" />;
          })}
        </g>
        <path d="M32 9 L35.5 32 L32 55 L28.5 32 Z M9 32 L32 28.5 L55 32 L32 35.5 Z" fill="none" stroke={`url(#gold${id})`} strokeWidth=".6" opacity=".55" />
        <g clipPath={`url(#clip${id})`}>
          <circle cx="32" cy="32" r={r} fill={`url(#moon${id})`} />
          <circle cx={32 - dx} cy="31" r={r + 0.6} fill="#121a52" opacity=".93" />
        </g>
        <circle cx="32" cy="32" r={r} fill="none" stroke={`url(#gold${id})`} strokeWidth="1" />
      </svg>
      <style>{`.sigil-runes{animation:sigilTurn 90s linear infinite}@keyframes sigilTurn{to{transform:rotate(360deg)}}.sigil-glyph{filter:drop-shadow(0 2px 8px rgba(0,0,0,.55)) drop-shadow(0 0 6px rgba(240,205,130,.25))}.sigil-ready{animation:sigilReady 2.8s ease-in-out infinite}@keyframes sigilReady{0%,100%{filter:drop-shadow(0 0 6px rgba(255,226,150,.45))}50%{filter:drop-shadow(0 0 18px rgba(255,226,150,.95))}}@media (prefers-reduced-motion: reduce){.sigil-runes,.sigil-ready{animation:none}}`}</style>
    </span>
  );
}

/**
 * The quiet wait (client 2026-12-11): a small seal in a corner — never in the way of a talk, a planet or {bati}; a tap
 * opens the temple's water bowl, where the same seal floats on the water with the time left, and the skip / the way on.
 * `intro`: it surfaces once in the middle (the day's farewell), then glides to the corner.
 */
export function SigilClock({
  target,
  total,
  label,
  readyLabel = 'つぎの扉が、ひらいた',
  goLabel = 'つぎへ',
  skipLabel,
  onSkip,
  onGo,
  top,
  intro,
  testId = 'sigil-clock',
}: {
  target: number;
  total: number;
  label: string;
  readyLabel?: string;
  goLabel?: string;
  /** 〔明日まで待てない〕 — only where the wait may be skipped */
  skipLabel?: string;
  onSkip?: () => void;
  onGo?: () => void;
  /** px under the safe area for the corner seal */
  top?: number;
  /** the farewell: big in the middle first, then to the corner (shown once per wait) */
  intro?: { lines: string[]; ms?: number };
  testId?: string;
}) {
  const left = useLeft(target);
  const ready = left <= 0;
  const progress = waitProgress(target, total, Date.now());
  const [open, setOpen] = useState(false);
  const [center, setCenter] = useState(!!intro);
  useEffect(() => {
    if (!intro) return;
    const t = setTimeout(() => setCenter(false), intro.ms ?? 3600);
    return () => clearTimeout(t);
  }, [intro]);
  const cornerTop = `calc(env(safe-area-inset-top) + ${top ?? 58}px)`;
  return (
    <>
      {center && intro && (
        <div className="sigil-farewell pointer-events-none fixed inset-x-0 top-[22%] z-[262] flex flex-col items-center gap-3 px-8 text-center" style={{ fontFamily: SERIF }} aria-live="polite">
          {intro.lines.map((l, i) => (
            <p key={i} className="text-[17px] tracking-[0.18em] text-[#f3ecd6]" style={{ textShadow: '0 0 14px rgba(0,0,0,.85)' }}>
              {l}
            </p>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={ready ? readyLabel : `${label} ${clockText(left)}`}
        data-testid={testId}
        data-ready={ready ? '1' : '0'}
        className="sigil-glide fixed z-[261] flex flex-col items-center [-webkit-tap-highlight-color:transparent]"
        style={
          center
            ? { top: '46%', right: '50%', transform: 'translate(50%,-50%) scale(2.4)' }
            : { top: cornerTop, right: 10, transform: 'none' }
        }
      >
        <SigilGlyph progress={progress} ready={ready} size={40} />
        <span className="mt-0.5 whitespace-nowrap tabular-nums text-[9.5px] tracking-[0.12em] text-[#f1e3b8]" style={{ fontFamily: SERIF, textShadow: '0 0 6px rgba(0,0,0,.9)' }}>
          {ready ? 'ひらいた' : clockText(left)}
        </span>
      </button>
      {open && (
        <div className="fixed inset-0 z-[300] flex items-end justify-center sm:items-center" role="dialog" aria-label={label} data-testid={`${testId}-bowl`}>
          <button type="button" aria-label="とじる" className="absolute inset-0 bg-black/55" onClick={() => setOpen(false)} />
          <div className="sigil-sheet relative w-full max-w-[420px] overflow-hidden rounded-t-[28px] sm:rounded-[28px]" style={{ boxShadow: '0 0 0 1px rgba(240,215,150,.4), 0 -10px 40px rgba(0,0,0,.6)', fontFamily: SERIF }}>
            {/* the temple's water bowl (the new temple, talk/moon/temple-bati.webp): the seal floats on the water */}
            <div className="relative h-[min(300px,42svh)] w-full overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/talk/moon/temple-bati.webp" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: '50% 66%' }} />
              <span aria-hidden className="absolute inset-0" style={{ background: 'radial-gradient(60% 40% at 50% 62%, rgba(180,200,255,.18), transparent 70%), linear-gradient(180deg, rgba(5,8,30,.15), rgba(5,8,30,.55) 85%, rgba(8,10,34,.98))' }} />
              <span className="sigil-float absolute left-1/2 top-[60%] -translate-x-1/2 -translate-y-1/2">
                <SigilGlyph progress={progress} ready={ready} size={112} />
              </span>
              <span aria-hidden className="sigil-ripple pointer-events-none absolute left-1/2 top-[79%] h-[22px] w-[170px] -translate-x-1/2 rounded-[50%]" />
            </div>
            <div className="relative -mt-6 bg-[#080a22] px-6 pb-[calc(env(safe-area-inset-bottom)+20px)] pt-2 text-center">
              <p className="text-[12px] tracking-[0.32em] text-[#c9d3ff]">{ready ? readyLabel : label}</p>
              {!ready && <p className="mt-1 tabular-nums text-[30px] tracking-[0.14em] text-white" style={{ textShadow: '0 0 14px rgba(200,215,255,.6)' }}>{clockText(left)}</p>}
              <div className="mt-4 flex flex-col items-center gap-2">
                {ready && onGo && (
                  <button type="button" onClick={() => { setOpen(false); onGo(); }} className="min-h-[44px] rounded-full px-8 text-[15px] tracking-[0.2em] text-[#1a1406]" style={{ background: 'linear-gradient(180deg,#f6dc93,#c99a45)', boxShadow: '0 0 18px rgba(240,205,130,.55)' }} data-testid={`${testId}-go`}>
                    {goLabel}
                  </button>
                )}
                {!ready && skipLabel && onSkip && (
                  <button type="button" onClick={() => { setOpen(false); onSkip(); }} className="min-h-[44px] rounded-full border border-[rgba(240,215,150,.55)] bg-black/30 px-7 text-[14px] tracking-[0.18em] text-[#f1e3b8]" data-testid={`${testId}-skip`}>
                    {skipLabel}
                  </button>
                )}
                <button type="button" onClick={() => setOpen(false)} className="min-h-[44px] px-6 text-[13px] tracking-[0.3em] text-white/60">
                  とじる
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <style>{`.sigil-glide{transition:top 1.4s cubic-bezier(.6,0,.2,1),right 1.4s cubic-bezier(.6,0,.2,1),transform 1.4s cubic-bezier(.6,0,.2,1)}.sigil-farewell{animation:sigilFarewell 3.6s ease both}@keyframes sigilFarewell{0%{opacity:0}18%,70%{opacity:1}100%{opacity:0}}.sigil-float{animation:sigilFloat 6s ease-in-out infinite}@keyframes sigilFloat{0%,100%{transform:translate(-50%,-50%)}50%{transform:translate(-50%,-54%)}}.sigil-ripple{background:radial-gradient(closest-side,rgba(220,230,255,.35),transparent);animation:sigilRipple 6s ease-in-out infinite}@keyframes sigilRipple{0%,100%{opacity:.35;transform:translateX(-50%) scaleX(.85)}50%{opacity:.8;transform:translateX(-50%) scaleX(1.1)}}.sigil-sheet{animation:sigilSheet .5s cubic-bezier(.2,1,.3,1) both}@keyframes sigilSheet{from{transform:translateY(30px);opacity:0}to{transform:none;opacity:1}}@media (prefers-reduced-motion: reduce){.sigil-glide{transition:none}.sigil-farewell,.sigil-float,.sigil-ripple,.sigil-sheet{animation:none}}`}</style>
    </>
  );
}
