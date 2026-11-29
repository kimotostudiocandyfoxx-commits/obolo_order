'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * The start screen of each day (〔信号を受信する〕 / 〔続きから〕; client 2026-11-29): the golden eclipse over the dark
 * universe as its background (public/onboarding/signal-bg.webp — the client's picture), the corona breathing slowly,
 * gold dust drifting, the words in Shippori Mincho in a gold sheen and 「Sounds -ON-」 in Cormorant beneath.
 * Until the picture is there, the same eclipse is drawn in CSS under it.
 */
export function SignalStart({ label, onStart }: { label: string; onStart: () => void }) {
  const [img, setImg] = useState(true);
  // a picture that failed before React was listening (the server-rendered <img>) never fires onError: the browser's
  // broken-image mark showed in the corner (2026-11-29). Checked once on mount too.
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0) setImg(false);
  }, []);
  return (
    <button className="absolute inset-0 z-20 overflow-hidden bg-black text-left" onClick={onStart} aria-label={`${label}（Sounds ON）`}>
      {/* the eclipse drawn in CSS (always there, under the picture) */}
      <span aria-hidden className="absolute left-1/2 top-[34.7%] h-[46vmin] w-[46vmin] -translate-x-1/2 -translate-y-1/2 rounded-full sig-corona" />
      <span aria-hidden className="absolute left-1/2 top-[34.7%] h-[34vmin] w-[34vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-black shadow-[0_0_0_2px_rgba(255,214,140,0.85),0_0_30px_6px_rgba(255,190,90,0.55)]" />
      {img && (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={ref} src="/onboarding/signal-bg.webp" alt="" onError={() => setImg(false)} className="absolute inset-0 h-full w-full object-cover sig-breathe" />
      )}
      {/* the corona's light breathing over the picture (centred by Tailwind's `translate`; its keyframes only scale — a
          translate in them too put the glow in the top-left corner) */}
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-[34.7%] h-[70vmin] w-[70vmin] -translate-x-1/2 -translate-y-1/2 rounded-full sig-glow" />
      {/* gold dust */}
      {Array.from({ length: 22 }, (_, k) => (
        <span
          key={k}
          aria-hidden
          className="pointer-events-none absolute h-[3px] w-[3px] rounded-full bg-amber-100 sig-dust"
          style={{ left: `${(k * 37) % 100}%`, top: `${45 + ((k * 23) % 55)}%`, animationDelay: `${(k * 0.53) % 6}s`, animationDuration: `${6 + (k % 5)}s` }}
        />
      ))}
      <span className="absolute inset-x-0 bottom-[22%] flex flex-col items-center gap-5 px-6">
        <span className="sig-title text-center text-[26px] font-semibold tracking-[0.42em]" style={{ fontFamily: '"Shippori Mincho", "Hiragino Mincho ProN", serif' }}>
          {label}
        </span>
        <span className="h-px w-28 bg-gradient-to-r from-transparent via-amber-200/70 to-transparent" aria-hidden />
        <span className="sig-sub text-[15px] tracking-[0.35em] text-amber-100/70" style={{ fontFamily: '"Cormorant Garamond", serif', fontWeight: 300 }}>
          Sounds -ON-
        </span>
      </span>
      <style>{`
        .sig-corona{background:radial-gradient(circle,rgba(255,200,110,.0) 52%,rgba(255,196,96,.55) 60%,rgba(255,170,60,.18) 72%,transparent 80%)}
        .sig-glow{background:radial-gradient(circle,rgba(255,206,120,.22) 0%,rgba(255,180,80,.08) 38%,transparent 62%);mix-blend-mode:screen;animation:sigGlow 5.5s ease-in-out infinite}
        .sig-breathe{animation:sigBreathe 18s ease-in-out infinite alternate}
        .sig-dust{opacity:0;box-shadow:0 0 6px 1px rgba(255,214,140,.8);animation-name:sigDust;animation-timing-function:ease-in-out;animation-iteration-count:infinite}
        .sig-title{background:linear-gradient(100deg,#b8862e 0%,#fff1c8 35%,#e9b95a 55%,#fff7dc 70%,#b8862e 100%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 10px rgba(255,200,110,.45));animation:sigIn 1.6s ease-out both,sigSheen 5s linear 1.6s infinite}
        .sig-sub{animation:sigIn 1.6s ease-out .5s both,sigBlink 3.2s ease-in-out 2.2s infinite}
        @keyframes sigGlow{0%,100%{opacity:.55;transform:scale(.96)}50%{opacity:1;transform:scale(1.04)}}
        @keyframes sigBreathe{from{transform:scale(1)}to{transform:scale(1.06)}}
        @keyframes sigDust{0%{opacity:0;transform:translateY(0)}30%{opacity:.9}100%{opacity:0;transform:translateY(-60px)}}
        @keyframes sigIn{from{opacity:0;letter-spacing:.8em;filter:blur(6px)}to{opacity:1}}
        @keyframes sigSheen{from{background-position:120% 0}to{background-position:-130% 0}}
        @keyframes sigBlink{0%,100%{opacity:.75}50%{opacity:.4}}
        @media (prefers-reduced-motion: reduce){.sig-glow,.sig-breathe,.sig-dust,.sig-title,.sig-sub{animation:none}.sig-dust{display:none}}
      `}</style>
    </button>
  );
}

/**
 * Day 3 on (client 2026-11-29, M-R362): no eclipse — the plain start the days had before SignalStart (a small breathing
 * light on black and one word). It stays only because the music and voices may start only inside a tap.
 */
export function PlainStart({ label, onStart }: { label: string; onStart: () => void }) {
  return (
    <button className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-6 bg-black" onClick={onStart} data-testid="plain-start">
      <span className="relative flex h-24 w-24 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-amber-200/20" />
        <span className="h-3 w-3 rounded-full bg-amber-100 shadow-[0_0_40px_12px_rgba(255,214,140,0.7)]" />
      </span>
      <span className="text-lg tracking-[0.3em] text-amber-100">{label}</span>
    </button>
  );
}
