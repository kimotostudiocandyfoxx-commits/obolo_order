"use client";

import { useEffect, useState } from "react";
import { GlowPill } from "./controls/GlowPill";
import { MAGIC_ROUND, MAGIC_SERIF, tint } from "./controls";

/** client 2026-12-06 (火星のシアター): the film leader before a film (3·2·1), in ms */
export const LEADER_MS = 1350;
/** the end card's wait before the next film plays by itself */
export const END_NEXT_MS = 5000;

/** a few motes of dust in the projector's light (fixed, so every render draws the same) */
const DUST = Array.from({ length: 14 }, (_, i) => ({
  x: (i * 37) % 100,
  y: (i * 53) % 100,
  r: 1 + (i % 3) * 0.6,
  d: 5 + (i % 5) * 1.7,
  delay: -((i * 1.3) % 7),
}));

/**
 * The big screen while no film plays (client 2026-12-06: never plain black): the film in front — its jacket blurred and
 * softly glowing, the projector's beam with dust drifting in it, a small marquee (NOW SHOWING · まもなく上映 · its title);
 * no films: a velvet curtain that sways a little (COMING SOON).
 */
export function IdleScreen({ size, jacket, title, glow }: { size: number; jacket: string | null; title: string; glow: string }) {
  const fs = Math.max(9, size * 0.042);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: "#12071f" }} data-testid="theater-idle" data-kind={jacket ? "jacket" : "curtain"}>
      {jacket ? (
        <>
          <img src={jacket} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ filter: "blur(12px) saturate(1.25)", transform: "scale(1.25)", opacity: 0.6, animation: "idleDrift 18s ease-in-out infinite alternate" }} />
          <img src={jacket} alt="" draggable={false} className="absolute object-cover" style={{ left: "26%", top: "18%", width: "48%", height: "48%", borderRadius: size * 0.02, opacity: 0.88, boxShadow: `0 0 ${size * 0.08}px ${tint(glow, 0.55)}, 0 ${size * 0.02}px ${size * 0.05}px rgba(0,0,0,.6)`, animation: "idleBreath 6s ease-in-out infinite" }} />
        </>
      ) : (
        <>
          <i className="absolute inset-[-4%] block" style={{ background: "repeating-linear-gradient(90deg, #3a0618 0%, #7a1638 3.5%, #a8295a 5%, #6a1030 7%, #3a0618 10%)", animation: "idleCurtain 7s ease-in-out infinite alternate", transformOrigin: "50% 0" }} />
          <i className="absolute inset-x-0 top-0 block h-[13%]" style={{ background: "linear-gradient(#5a0c28, #8a1d48 70%, #3a0618)", boxShadow: "0 6px 14px rgba(0,0,0,.55)" }} />
          <i className="absolute inset-x-0 top-[13%] block h-[3%]" style={{ background: "repeating-linear-gradient(90deg, #e9c46a 0 6px, #b58a2f 6px 12px)", opacity: 0.8 }} />
        </>
      )}
      {/* the screen's own glow, the colour of the room */}
      <i className="absolute inset-0 block" style={{ background: `radial-gradient(ellipse at 50% 45%, transparent 35%, rgba(10,4,24,.55) 100%), radial-gradient(circle at 50% 110%, ${tint(glow, 0.35)}, transparent 55%)` }} />
      {/* the projector's beam from behind the seats, dust drifting in it */}
      <i
        className="absolute block"
        style={{ left: "-10%", right: "-10%", bottom: "-5%", height: "120%", background: `linear-gradient(to top, rgba(255,240,220,.22), rgba(255,240,220,.04) 70%, transparent)`, clipPath: "polygon(44% 100%, 56% 100%, 100% 0, 0 0)", mixBlendMode: "screen", animation: "idleBeam 4.5s ease-in-out infinite" }}
      />
      {DUST.map((d, i) => (
        <i key={i} className="absolute block rounded-full bg-white" style={{ left: `${d.x}%`, top: `${d.y}%`, width: d.r * 2, height: d.r * 2, opacity: 0.5, animation: `idleDust ${d.d}s linear ${d.delay}s infinite` }} />
      ))}
      {/* the marquee */}
      <span className="absolute top-[5%] left-1/2 -translate-x-1/2 rounded-full px-[0.9em] py-[0.25em] whitespace-nowrap" style={{ fontSize: fs * 0.8, fontFamily: MAGIC_ROUND, fontWeight: 800, letterSpacing: "0.32em", color: "#ffe7a8", background: "rgba(10,4,24,.55)", border: `1px solid ${tint("#ffe7a8", 0.45)}`, boxShadow: `0 0 ${fs}px ${tint(glow, 0.45)}` }} data-testid="theater-marquee">
        {jacket ? "NOW SHOWING" : "COMING SOON"}
      </span>
      <span className="absolute inset-x-[6%] bottom-[6%] flex flex-col items-center text-center" style={{ textShadow: `0 1px 4px #000, 0 0 ${fs}px ${tint(glow, 0.7)}` }}>
        <span style={{ fontSize: fs * 0.78, fontFamily: MAGIC_ROUND, fontWeight: 800, letterSpacing: "0.3em", color: "#ffd9f3" }}>{jacket ? "まもなく上映" : "次の作品をおたのしみに"}</span>
        {jacket && title ? (
          <b className="max-w-full truncate" style={{ fontSize: fs * 1.35, fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: "0.06em" }} data-testid="theater-idle-title">
            {title}
          </b>
        ) : null}
      </span>
    </div>
  );
}

/** the film leader just before a film: the old countdown (a sweeping hand, 3·2·1), a little flicker */
export function FilmLeader({ size, glow }: { size: number; glow: string }) {
  const step = LEADER_MS / 3;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: "radial-gradient(circle, #d9cbb8, #8b7d6c 75%)", animation: "leaderFlicker .12s steps(2) infinite" }} data-testid="theater-leader">
      <i className="absolute top-1/2 left-0 block h-px w-full bg-black/50" />
      <i className="absolute top-0 left-1/2 block h-full w-px bg-black/50" />
      <i className="absolute top-1/2 left-1/2 block rounded-full border-black/60" style={{ width: size * 0.62, height: size * 0.62, borderWidth: Math.max(1.5, size * 0.008), transform: "translate(-50%,-50%)" }} />
      <i className="absolute top-1/2 left-1/2 block rounded-full border-black/40" style={{ width: size * 0.5, height: size * 0.5, borderWidth: Math.max(1, size * 0.005), transform: "translate(-50%,-50%)" }} />
      <i className="absolute top-1/2 left-1/2 block origin-bottom" style={{ width: Math.max(2, size * 0.01), height: size * 0.31, background: "rgba(0,0,0,.55)", transform: "translate(-50%,-100%)", animation: `leaderHand ${step}ms linear 3` }} />
      {[3, 2, 1].map((n, i) => (
        <b key={n} className="absolute top-1/2 left-1/2 opacity-0" style={{ fontSize: size * 0.3, lineHeight: 1, fontFamily: "Georgia, serif", fontWeight: 700, color: "#1b1410", transform: "translate(-50%,-50%)", animation: `leaderNum ${step}ms linear ${i * step}ms 1` }}>
          {n}
        </b>
      ))}
      <i className="absolute inset-0 block" style={{ boxShadow: `inset 0 0 ${size * 0.12}px rgba(0,0,0,.65), inset 0 0 ${size * 0.04}px ${tint(glow, 0.5)}` }} />
    </div>
  );
}

/**
 * The end of a film (client 2026-12-06, the agreed set): its maker's icon and name, the title, 〔もう一度〕〔次の作品〕
 * 〔この人のシアターへ〕〔もどる〕; with a next film it plays by itself after 5 s (the count shown on its button).
 */
export function EndCard({
  icon,
  maker,
  title,
  jacket,
  glow,
  onAgain,
  onNext,
  onVisit,
  onBack,
}: {
  icon: string | null;
  maker: string;
  title: string;
  jacket: string | null;
  glow: string;
  onAgain: () => void;
  onNext: (() => void) | null;
  onVisit: (() => void) | null;
  onBack: () => void;
}) {
  const [left, setLeft] = useState(Math.round(END_NEXT_MS / 1000));
  useEffect(() => {
    if (!onNext) return;
    const t0 = performance.now();
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((END_NEXT_MS - (performance.now() - t0)) / 1000));
      setLeft(s);
      if (s <= 0) {
        clearInterval(id);
        onNext();
      }
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="absolute inset-0 z-[80] flex flex-col items-center justify-center gap-3 px-6 text-white" style={{ animation: "theaterFade .5s both" }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} data-testid="theater-end">
      {jacket && <img src={jacket} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ filter: "blur(22px) brightness(.45) saturate(1.2)", transform: "scale(1.2)" }} />}
      <i className="absolute inset-0 block" style={{ background: `radial-gradient(circle at 50% 40%, ${tint(glow, 0.25)}, rgba(8,3,18,.82) 70%)` }} />
      <div className="relative flex flex-col items-center gap-1">
        <span className="text-[11px] tracking-[0.4em] text-white/70" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800 }}>
          THE END
        </span>
        <span className="mt-1 block h-[88px] w-[88px] overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,.08)", border: `2px solid ${glow}`, boxShadow: `0 0 22px ${tint(glow, 0.6)}` }}>
          {icon ? <img src={icon} alt="" draggable={false} className="h-full w-full object-contain" /> : null}
        </span>
        <b className="max-w-[80vw] truncate text-lg" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800, textShadow: `0 0 12px ${tint(glow, 0.6)}` }} data-testid="theater-end-maker">
          {maker}
        </b>
        {title && (
          <span className="max-w-[80vw] truncate text-[15px] text-white/85" style={{ fontFamily: MAGIC_SERIF, fontWeight: 700 }}>
            『{title}』
          </span>
        )}
      </div>
      <div className="relative mt-3 flex flex-col items-center gap-2.5">
        {onNext && <GlowPill label={`次の作品 ${left}`} color={glow} onPress={onNext} testId="theater-end-next" />}
        <div className="flex flex-wrap justify-center gap-2.5">
          <GlowPill label="もう一度" color={glow} ghost onPress={onAgain} testId="theater-end-again" />
          {onVisit && <GlowPill label="この人のシアターへ" color={glow} ghost onPress={onVisit} testId="theater-end-visit" />}
        </div>
        <GlowPill label="もどる" color={glow} ghost onPress={onBack} testId="theater-end-back" />
      </div>
    </div>
  );
}

/** an empty frame on the arc in a theater with few films (client 2026-12-06): the next film will hang here */
export function PlaceholderPoster({ d, glow }: { d: number; glow: string }) {
  return (
    <span className="relative flex items-center justify-center text-center" style={{ width: d, height: d, borderRadius: d * 0.06, border: `${Math.max(1.5, d * 0.012)}px dashed ${tint(glow, 0.6)}`, background: `radial-gradient(circle at 50% 40%, ${tint(glow, 0.18)}, rgba(20,10,38,.55) 75%)`, boxShadow: `0 0 ${d * 0.12}px ${tint(glow, 0.25)}`, backdropFilter: "blur(3px)" }} data-testid="theater-placeholder">
      <span className="px-[8%] leading-snug text-white/80" style={{ fontSize: Math.max(10, d * 0.085), fontFamily: MAGIC_ROUND, fontWeight: 800, textShadow: "0 1px 3px #000" }}>
        <span className="mb-[6%] block text-[1.6em] leading-none" style={{ color: tint(glow, 0.9), animation: "idleBreath 3s ease-in-out infinite" }}>
          ✦
        </span>
        次の作品が
        <br />
        ここに飾られる
      </span>
    </span>
  );
}

export const SCREEN_KEYFRAMES = `
@keyframes idleDrift { from { transform: scale(1.25) translate3d(-2%, -1%, 0) } to { transform: scale(1.32) translate3d(2%, 1%, 0) } }
@keyframes idleBreath { 0%,100% { opacity: .82; filter: brightness(1) } 50% { opacity: 1; filter: brightness(1.12) } }
@keyframes idleBeam { 0%,100% { opacity: .75 } 50% { opacity: 1 } }
@keyframes idleDust { 0% { transform: translate3d(0, 0, 0); opacity: 0 } 15% { opacity: .55 } 85% { opacity: .4 } 100% { transform: translate3d(14px, -40px, 0); opacity: 0 } }
@keyframes idleCurtain { from { transform: skewX(-1deg) scaleX(1.01) } to { transform: skewX(1deg) scaleX(.99) } }
@keyframes leaderFlicker { from { filter: brightness(1) } to { filter: brightness(.9) } }
@keyframes leaderHand { from { transform: translate(-50%,-100%) rotate(0deg) } to { transform: translate(-50%,-100%) rotate(360deg) } }
@keyframes leaderNum { 0% { opacity: 1 } 92% { opacity: 1 } 100% { opacity: 0 } }
@keyframes theaterArrive { from { opacity: 0; transform: scale(1.14); filter: brightness(1.8) } to { opacity: 1; transform: none; filter: none } }
`;
