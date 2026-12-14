"use client";

import { useEffect, useState } from "react";
import { END_NEXT_MS, type Motes, STAGE, type StagePlanet, visitLabel } from "@/lib/player/stage";
import { GlowPill } from "../controls/GlowPill";
import { MAGIC_ROUND, MAGIC_SERIF, tint } from "../controls";
import { useStageScale } from "./fullscreen";
import { playSample } from "@/lib/planetTemplate/sfx";
import { ScaledStroke, playSe, useUiTokens } from "@/components/brushui";
import { pick } from "@/lib/brushui/sprites";
import { BRUSH_FACE } from "@/lib/brushui/tokens";
import { InkSprite } from "@/components/brushui/InkStroke";

/** stage 3 (2026-12-14): the end card's word in Japanese — a planet that still passes an English one gets it translated */
const KICKER_JA: Record<string, string> = { "THE END": "おしまい", "GAME OVER": "ゲームオーバー", "CLEAR!": "クリア！", "ALL HEARD": "ぜんぶ聴いたよ" };
export const kickerWord = (k: string) => KICKER_JA[k] ?? k;

export { END_NEXT_MS };
/** client 2026-12-06 (火星のシアター): the film leader before a film (3·2·1), in ms */
export const LEADER_MS = 1350;

/** a few motes in the light (fixed, so every render draws the same) */
const MOTES = Array.from({ length: 14 }, (_, i) => ({
  x: (i * 37) % 100,
  y: (i * 53) % 100,
  r: 1 + (i % 3) * 0.6,
  d: 5 + (i % 5) * 1.7,
  delay: -((i * 1.3) % 7),
}));

/** one mote, drawn the planet's way (Mars's dust is a soft white dot; the others their own little shape) */
function Mote({ kind, m }: { kind: Motes; m: (typeof MOTES)[number] }) {
  const base = { left: `${m.x}%`, top: `${m.y}%`, animation: `idle${kind === "snow" ? "Snow" : kind === "bubbles" ? "Bubble" : "Dust"} ${m.d}s linear ${m.delay}s infinite` } as const;
  if (kind === "dust") return <i className="absolute block rounded-full bg-white" style={{ ...base, width: m.r * 2, height: m.r * 2, opacity: 0.5 }} />;
  if (kind === "bubbles") return <i className="absolute block rounded-full" style={{ ...base, width: m.r * 5, height: m.r * 5, border: "1px solid rgba(255,255,255,.7)", background: "radial-gradient(circle at 30% 30%, rgba(255,255,255,.6), transparent 60%)" }} />;
  if (kind === "snow") return <i className="absolute block rounded-full bg-white" style={{ ...base, width: m.r * 2.6, height: m.r * 2.6, opacity: 0.8, filter: "blur(.4px)" }} />;
  const ch = kind === "notes" ? (m.x % 2 ? "♪" : "♫") : kind === "petals" ? "❀" : "✦";
  return (
    <i className="absolute block not-italic leading-none text-white" style={{ ...base, fontSize: 6 + m.r * 4, opacity: 0.7, textShadow: "0 1px 2px rgba(10,4,24,.6)" }}>
      {ch}
    </i>
  );
}

/**
 * The big screen while nothing plays (client 2026-12-06: never plain black): the item in front — its picture blurred
 * and softly glowing, a beam of light with motes drifting in it, a small marquee (NOW SHOWING · まもなく上映 · its
 * title); nothing yet: a velvet curtain that sways a little (COMING SOON). Mars's words and dust by default; a planet
 * passes its own (`planet`, lib/player/stage.ts) or overrides any of them.
 */
export function IdleScreen({
  size,
  jacket,
  title,
  glow,
  planet = "mars",
  motes,
  beam = true,
  lamp = false,
  testId = "theater",
}: {
  size: number;
  jacket: string | null;
  title: string;
  glow: string;
  planet?: StagePlanet;
  motes?: Motes;
  /** the projector's beam (Mars); a planet without one: only the glow */
  beam?: boolean;
  /** client 2026-12-07 (idea 2, Venus): a red studio lamp in the marquee, blinking on standby */
  lamp?: boolean;
  /** the test id prefix (Mars: theater-idle, theater-marquee, theater-idle-title) */
  testId?: string;
}) {
  const look = STAGE[planet];
  const kind = motes ?? look.motes;
  const fs = Math.max(9, size * 0.042);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: "#12071f" }} data-testid={`${testId}-idle`} data-kind={jacket ? "jacket" : "curtain"}>
      {jacket ? (
        <>
          <img src={jacket} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ filter: "blur(12px) saturate(1.25)", transform: "scale(1.25)", opacity: 0.6, animation: "idleDrift 18s ease-in-out infinite alternate" }} />
          <img src={jacket} alt="" draggable={false} className="absolute object-cover" style={{ left: "26%", top: "18%", width: "48%", height: "48%", borderRadius: size * 0.02, opacity: 0.88, boxShadow: `0 ${size * 0.02}px ${size * 0.05}px rgba(0,0,0,.6)`, outline: `${Math.max(2, size * 0.008)}px solid rgba(20,12,34,.75)`, animation: "idleBreath 6s ease-in-out infinite" }} />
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
      {/* the beam of light from below, motes drifting in it */}
      {beam && (
        <i
          className="absolute block"
          style={{ left: "-10%", right: "-10%", bottom: "-5%", height: "120%", background: `linear-gradient(to top, rgba(255,240,220,.12), rgba(255,240,220,.03) 70%, transparent)`, clipPath: "polygon(44% 100%, 56% 100%, 100% 0, 0 0)", animation: "idleBeam 4.5s ease-in-out infinite" }}
        />
      )}
      {MOTES.map((m, i) => (
        <Mote key={i} kind={kind} m={m} />
      ))}
      {/* the marquee */}
      {/* stage 3 (2026-12-14): the marquee is a stroke of night ink with brush lettering (Japanese), never a glowing pill */}
      <span className="absolute top-[5%] left-1/2 -translate-x-1/2 px-[1.1em] py-[0.3em] whitespace-nowrap" style={{ fontSize: Math.max(12, fs * 0.9), fontFamily: BRUSH_FACE, letterSpacing: "0.18em", color: "#fff3d6" }} data-testid={`${testId}-marquee`}>
        <InkSprite sprite={pick("band", look.kicker)} w={0} colour="#140c22" opacity={0.86} style={{ position: "absolute", left: "-6%", right: "-6%", top: "-10%", bottom: "-10%", width: "auto", height: "auto" }} />
        <span className="relative">
          {lamp && <i className="mr-[0.5em] inline-block rounded-full align-middle" style={{ width: fs * 0.5, height: fs * 0.5, background: "#e0485f", animation: "idleLamp 2.2s ease-in-out infinite" }} data-testid={`${testId}-lamp`} />}
          {jacket ? look.kicker : look.emptyKicker}
        </span>
      </span>
      <span className="absolute inset-x-[6%] bottom-[6%] flex flex-col items-center text-center" style={{ textShadow: "0 1px 3px #000, 0 0 2px rgba(10,4,24,.9)" }}>
        <span style={{ fontSize: Math.max(11, fs * 0.78), fontFamily: BRUSH_FACE, letterSpacing: "0.2em", color: "#ffe9f5" }}>{jacket ? look.soon : look.emptySoon}</span>
        {jacket && title ? (
          <b className="max-w-full truncate" style={{ fontSize: fs * 1.35, fontFamily: BRUSH_FACE, fontWeight: 400, letterSpacing: "0.06em" }} data-testid={`${testId}-idle-title`}>
            {title}
          </b>
        ) : null}
      </span>
    </div>
  );
}

/** the leader just before an item: the old film countdown (a sweeping hand, 3·2·1), a little flicker */
export function Leader({ size, glow, testId = "theater" }: { size: number; glow: string; testId?: string }) {
  const step = LEADER_MS / 3;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: "radial-gradient(circle, #d9cbb8, #8b7d6c 75%)", animation: "leaderFlicker .12s steps(2) infinite" }} data-testid={`${testId}-leader`}>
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
 * The end of an item (client 2026-12-06, the agreed set): its maker's icon and name, the title, 〔次の…〕 (by itself
 * after 5 s, the count on its button), 〔もう一度〕, 〔この人の〇〇へ〕, 〔もどる〕 — the words the planet's
 * (lib/player/stage.ts; Mars: 次の作品 / この人のシアターへ).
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
  planet = "mars",
  testId = "theater-end",
  auto = true,
  kicker = "おしまい",
  nextPic = null,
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
  planet?: StagePlanet;
  /** the test id prefix (Mars: theater-end, theater-end-next, …) */
  testId?: string;
  /** 〔次の…〕 by itself after 5 s (client 2026-12-06: a game waits for the player — Neptune passes false) */
  auto?: boolean;
  /** the word over the card (THE END; a game: GAME OVER / CLEAR!) */
  kicker?: string;
  /** client 2026-12-07 (idea 4): the next item's picture, shown on 〔次の…〕 with the countdown as a ring round it */
  nextPic?: string | null;
}) {
  const [left, setLeft] = useState(Math.round(END_NEXT_MS / 1000));
  // client 2026-12-06 (iPad): the card a size bigger on a large screen (1 on every phone)
  const k = useStageScale();
  // client 2026-12-07: a short recorded fanfare as the end card comes up (効果音ラボ, public/sfx/lab)
  useEffect(() => playSample("fanfare", 0.6), []);
  useEffect(() => {
    if (!onNext || !auto) return;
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
    <div className="absolute inset-0 z-[80] flex flex-col items-center justify-center gap-3 px-6 text-white" style={{ animation: "theaterFade .5s both" }} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} data-testid={testId}>
      {jacket && <img src={jacket} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" style={{ filter: "blur(22px) brightness(.45) saturate(1.2)", transform: "scale(1.2)" }} />}
      <i className="absolute inset-0 block" style={{ background: `radial-gradient(circle at 50% 40%, ${tint(glow, 0.25)}, rgba(8,3,18,.82) 70%)` }} />
      <div className="relative flex flex-col items-center gap-3" style={k > 1 ? { transform: `scale(${k})` } : undefined} data-scale={k}>
      <div className="relative flex flex-col items-center gap-1">
        <span className="text-[13px] tracking-[0.3em] text-white/80" style={{ fontFamily: BRUSH_FACE }} data-testid={`${testId}-kicker`}>
          {kickerWord(kicker)}
        </span>
        <span className="mt-1 block h-[88px] w-[88px] overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,.08)", border: `2px solid ${tint(glow, 0.85)}` }}>
          {icon ? <img src={icon} alt="" draggable={false} className="h-full w-full object-contain" /> : null}
        </span>
        <b className="max-w-[80vw] truncate text-lg" style={{ fontFamily: BRUSH_FACE, fontWeight: 400, WebkitTextStroke: ".03em currentColor", textShadow: "0 2px 6px rgba(0,0,0,.6)" }} data-testid={`${testId}-maker`}>
          {maker}
        </b>
        {title && (
          <span className="max-w-[80vw] truncate text-[15px] text-white/85" style={{ fontFamily: BRUSH_FACE }}>
            『{title}』
          </span>
        )}
      </div>
      <div className="relative mt-3 flex flex-col items-center gap-2.5">
        {onNext && nextPic ? (
          <NextUp pic={nextPic} label={auto && left > 0 ? `${STAGE[planet].next} ${left}` : STAGE[planet].next} glow={glow} ring={auto} onPress={onNext} testId={`${testId}-next`} />
        ) : onNext ? (
          <GlowPill label={auto && left > 0 ? `${STAGE[planet].next} ${left}` : STAGE[planet].next} color={glow} onPress={onNext} testId={`${testId}-next`} />
        ) : null}
        <div className="flex flex-wrap justify-center gap-2.5">
          <GlowPill label="もう一度" color={glow} ghost onPress={onAgain} testId={`${testId}-again`} />
          {onVisit && <GlowPill label={visitLabel(planet)} color={glow} ghost onPress={onVisit} testId={`${testId}-visit`} />}
        </div>
        <GlowPill label="もどる" color={glow} ghost onPress={onBack} testId={`${testId}-back`} />
      </div>
      </div>
    </div>
  );
}

/**
 * 〔次の…〕 with the next item on it (client 2026-12-07, idea 4): its picture in a round window, the countdown drawn as
 * a ring that closes round it in END_NEXT_MS, the words beside it. One button (≥ 52 px tall), the member colour.
 */
function NextUp({ pic, label, glow: _glow, ring, onPress, testId }: { pic: string; label: string; glow: string; ring: boolean; onPress: () => void; testId: string }) {
  const tk = useUiTokens();
  const R = 22;
  const C = 2 * Math.PI * R;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onPress();
      }}
      className="bu-press relative flex items-center gap-3 py-1.5 pr-6 pl-1.5"
      style={{ minHeight: 52, background: "transparent", border: 0, color: tk.textOnLight, fontFamily: BRUSH_FACE, letterSpacing: "0.06em", WebkitTextStroke: `.03em ${tk.textOnLight}` }}
      data-testid={testId}
    >
      <style>{"@keyframes endRing{from{stroke-dashoffset:var(--c)}to{stroke-dashoffset:0}}"}</style>
      {/* stage 1 (2026-12-14, C1): a stroke of the planet's light behind it (the kit's primary button), no glowing pill */}
      <span aria-hidden style={{ position: "absolute", left: "-4%", right: "-4%", top: "50%", height: 62, transform: "translateY(-50%) rotate(-0.8deg)" }}>
        <ScaledStroke sprite={pick("slab", label)} colour={tk.light} h={62} opacity={1} />
      </span>
      <span className="relative block h-[48px] w-[48px] shrink-0">
        <img src={pic} alt="" draggable={false} className="absolute inset-[4px] h-[40px] w-[40px] rounded-full object-cover" />
        <svg viewBox="0 0 48 48" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
          <circle cx="24" cy="24" r={R} fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="3" />
          {ring && <circle cx="24" cy="24" r={R} fill="none" stroke={tk.ink} strokeWidth="3" strokeLinecap="round" strokeDasharray={C} style={{ animation: `endRing ${END_NEXT_MS}ms linear both`, ["--c" as string]: `${C}` }} data-testid={`${testId}-ring`} />}
        </svg>
      </span>
      <span className="relative text-[16px]">{label}</span>
    </button>
  );
}

/** an empty frame in a room with few works (client 2026-12-06): the next one will hang here */
export function PlaceholderPoster({ d, glow, planet = "mars", testId = "theater-placeholder" }: { d: number; glow: string; planet?: StagePlanet; testId?: string }) {
  const word = STAGE[planet].next.replace(/^次の/, "");
  return (
    <span className="relative flex items-center justify-center text-center" style={{ width: d, height: d, borderRadius: d * 0.06, border: `${Math.max(1.5, d * 0.012)}px dashed ${tint(glow, 0.6)}`, background: `radial-gradient(circle at 50% 40%, ${tint(glow, 0.18)}, rgba(20,10,38,.62) 75%)` }} data-testid={testId}>
      <span className="px-[8%] leading-snug text-white/85" style={{ fontSize: Math.max(11, d * 0.085), fontFamily: BRUSH_FACE, textShadow: "0 1px 3px #000" }}>
        <span className="mb-[6%] block text-[1.6em] leading-none" style={{ color: tint(glow, 0.9), animation: "idleBreath 3s ease-in-out infinite" }}>
          ✦
        </span>
        次の{word}が
        <br />
        ここに飾られる
      </span>
    </span>
  );
}

/** the keyframes the screens use (drawn once by the place that shows them) */
export const SCREEN_KEYFRAMES = `
@keyframes idleDrift { from { transform: scale(1.25) translate3d(-2%, -1%, 0) } to { transform: scale(1.32) translate3d(2%, 1%, 0) } }
@keyframes idleBreath { 0%,100% { opacity: .86 } 50% { opacity: 1 } }
@keyframes idleLamp { 0%,55%,100% { opacity: .35 } 65%,85% { opacity: 1 } }
@keyframes idleBeam { 0%,100% { opacity: .75 } 50% { opacity: 1 } }
@keyframes idleDust { 0% { transform: translate3d(0, 0, 0); opacity: 0 } 15% { opacity: .55 } 85% { opacity: .4 } 100% { transform: translate3d(14px, -40px, 0); opacity: 0 } }
@keyframes idleBubble { 0% { transform: translate3d(0, 0, 0); opacity: 0 } 15% { opacity: .8 } 100% { transform: translate3d(6px, -70px, 0); opacity: 0 } }
@keyframes idleSnow { 0% { transform: translate3d(0, -20px, 0); opacity: 0 } 15% { opacity: .85 } 100% { transform: translate3d(-10px, 50px, 0); opacity: 0 } }
@keyframes idleCurtain { from { transform: skewX(-1deg) scaleX(1.01) } to { transform: skewX(1deg) scaleX(.99) } }
@keyframes leaderFlicker { from { filter: brightness(1) } to { filter: brightness(.9) } }
@keyframes leaderHand { from { transform: translate(-50%,-100%) rotate(0deg) } to { transform: translate(-50%,-100%) rotate(360deg) } }
@keyframes leaderNum { 0% { opacity: 1 } 92% { opacity: 1 } 100% { opacity: 0 } }
@keyframes theaterArrive { from { opacity: 0; transform: scale(1.14); filter: brightness(1.8) } to { opacity: 1; transform: none; filter: none } }
@keyframes endRing { from { stroke-dashoffset: var(--c) } to { stroke-dashoffset: 0 } }
@keyframes theaterFade { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
`;
