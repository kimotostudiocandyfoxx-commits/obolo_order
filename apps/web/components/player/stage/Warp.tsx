"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { buzz } from "@/lib/player/haptics";
import { playSample } from "@/lib/planetTemplate/sfx";
import { warpPath, type WarpShape } from "@/lib/player/stage";
import { tint } from "../controls";

/** where the tapped figure was on the page (the warp starts and ends there) */
export interface WarpFrom {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** read a tapped element's spot on the page for the warp (none when it is not laid out) */
export function warpFromEl(el: Element | null | undefined): WarpFrom | null {
  const r = el?.getBoundingClientRect();
  return r && r.width > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
}

/** each shape's light (what the camera dives into) and its rings */
function lightOf(shape: WarpShape, glow: string) {
  switch (shape) {
    case "dome": // Venus: a warm cloud dome — a soft, wide light with a pale gold heart
      return { bg: `radial-gradient(ellipse 60% 50% at 50% 55%, #fff 0%, #ffe9c8 12%, ${glow} 28%, ${glow}aa 40%, #1a0f22 66%)`, ring: { radius: "50% 50% 12% 12% / 100% 100% 12% 12%", ratio: 0.45 } };
    case "bubble": // Neptune: a bubble — clear, with a bright rim
      return { bg: `radial-gradient(circle, #e8fbff 0%, ${glow}66 18%, ${glow}cc 30%, #021a2e 62%)`, ring: { radius: "50%", ratio: 1 } };
    case "door": // Pluto: the tower door — a tall arch of lamp light
      return { bg: `radial-gradient(ellipse 34% 60% at 50% 55%, #fff6dc 0%, #ffe3a1 16%, ${glow}cc 34%, #070a1c 64%)`, ring: { radius: "50% 50% 4% 4% / 30% 30% 4% 4%", ratio: 1.6 } };
    case "record": // Saturn / Mercury: a spinning record — grooves of light
      return { bg: `repeating-radial-gradient(circle, ${glow}55 0 3px, transparent 3px 9px), radial-gradient(circle, #fff 0%, ${glow} 16%, ${glow}cc 30%, #0b0618 62%)`, ring: { radius: "50%", ratio: 1 } };
    case "tree": // Jupiter: the light through the great tree's leaves
      return { bg: `radial-gradient(circle, #fffbe0 0%, #d8ffb0 12%, ${glow} 28%, #1d3b12 64%)`, ring: { radius: "46% 54% 42% 58% / 52% 44% 56% 48%", ratio: 0.8 } };
    case "shop": // Uranus: the shop door — a bright doorway under a striped awning
      return { bg: `radial-gradient(ellipse 40% 55% at 50% 55%, #fff 0%, #fff0f7 14%, ${glow} 30%, #2a1840 64%)`, ring: { radius: "18%", ratio: 1.3 } };
    default: // Mars: the rider's glowing disc
      return { bg: `radial-gradient(circle, #fff 0%, ${glow} 16%, ${glow}cc 30%, #0b0618 62%)`, ring: { radius: "50%", ratio: 1 / 3 } };
  }
}

/**
 * Client 2026-12-06 (the Mars warp, for every planet): the camera dives into the tapped figure — it flies from where it
 * was to the middle and grows until the light of its place (Mars's disc, Venus's dome, Neptune's bubble, …) fills the
 * screen; then the place comes out of that light. `dir="out"` plays it backwards (← out of the place). A tap skips it.
 * Drawn over the whole page (a portal). Mars's look is the default (shape "disc"); the test ids are Mars's
 * (theater / theater-warp / theater-warp-rider) unless `testId` says otherwise.
 */
export function Warp({
  dir,
  ms,
  from,
  picture,
  glow,
  shape = "disc",
  anchor = 0.86,
  onSkip,
  phase,
  testId = "theater",
}: {
  dir: "in" | "out";
  ms: number;
  from: WarpFrom | null;
  /** the figure that dives in (none: only the light) */
  picture: string | null;
  glow: string;
  shape?: WarpShape;
  /** where on the picture the light is (a fraction of its height: Mars's disc under the rider's feet) */
  anchor?: number;
  onSkip?: () => void;
  /** the data-phase on the layer (Mars: warp / leave) */
  phase?: string;
  testId?: string;
}) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => setSize({ w: window.innerWidth, h: window.innerHeight }), []);
  // client 2026-12-07 (idea 5): a light tap of the phone as the warp lands in the place
  useEffect(() => {
    // client 2026-12-07: a recorded whoosh as the warp starts (Kenney CC0, public/sfx/warp)
    playSample("warp", dir === "in" ? 0.8 : 0.55);
    if (dir !== "in") return;
    const t = setTimeout(() => buzz("land"), ms * 0.92);
    return () => clearTimeout(t);
  }, [dir, ms]);
  if (!size) return null;
  const p = warpPath(from, anchor, size.w, size.h);
  const look = lightOf(shape, glow);
  const reverse = dir === "out" ? "reverse" : "normal";
  return createPortal(
    <div className={`fixed inset-0 z-[1001] ${dir === "out" ? "pointer-events-none" : ""}`} data-testid={testId} data-phase={phase ?? (dir === "in" ? "warp" : "leave")} data-shape={shape} onClick={(e) => e.stopPropagation()}>
      <style>{`
@keyframes warpDim{from{opacity:0}to{opacity:1}}
@keyframes warpDive{0%{transform:translate3d(0,0,0) scale(1)}45%{transform:translate3d(var(--dx),var(--dy),0) scale(1.5)}100%{transform:translate3d(var(--dx),var(--dy),0) scale(9);opacity:.15}}
@keyframes warpLight{0%{transform:translate(-50%,-50%) scale(0);opacity:0}35%{opacity:.6}100%{transform:translate(-50%,-50%) scale(1);opacity:1}}
@keyframes warpRings{from{transform:translate(-50%,-50%) scale(.15);opacity:0}30%{opacity:.85}to{transform:translate(-50%,-50%) scale(1.6);opacity:0}}
`}</style>
      <div className="absolute inset-0 overflow-hidden" onClick={() => dir === "in" && onSkip?.()} data-testid={`${testId}-warp`} data-ms={ms}>
        {/* client 2026-12-07 (idea 1): the maker's member colour from the very first frame — the dark is tinted with it */}
        <div aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 55%, ${tint(glow, 0.32)}, #07030f 72%)`, opacity: 0.85, animation: `warpDim ${ms * 0.5}ms ease-out ${reverse} both` }} />
        {/* the place's light spreading from where the figure goes until it is everything */}
        <div aria-hidden className="absolute rounded-full" style={{ left: p.cx, top: p.cy, width: p.light, height: p.light, background: look.bg, animation: `warpLight ${ms}ms cubic-bezier(.7,0,.9,.5) ${reverse} both` }} />
        {[0, 1, 2].map((i) => (
          <i
            key={i}
            aria-hidden
            className="absolute block"
            style={{ borderRadius: look.ring.radius, left: p.cx, top: p.cy, width: p.ring * 0.9, height: p.ring * 0.9 * look.ring.ratio, border: `2px solid ${glow}`, boxShadow: `0 0 18px ${glow}`, animation: `warpRings ${ms * 0.7}ms ease-out ${i * ms * 0.12}ms ${reverse} both` }}
          />
        ))}
        {picture && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={picture}
            alt=""
            draggable={false}
            className="absolute"
            style={{ left: p.f.x, top: p.f.y, width: p.f.w, height: p.f.h, objectFit: "contain", transformOrigin: `50% ${anchor * 100}%`, ["--dx" as string]: `${p.dx}px`, ["--dy" as string]: `${p.dy}px`, animation: `warpDive ${ms}ms cubic-bezier(.55,0,.85,.35) ${reverse} both`, filter: `drop-shadow(0 0 18px ${glow})` }}
            data-testid={`${testId}-warp-rider`}
          />
        )}
      </div>
    </div>,
    document.body,
  );
}
