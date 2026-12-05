"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { squareToQuad, type ShipLook } from "@/lib/player/ship";

/** the jacket element's side before it is warped onto the sail (px; the matrix scales it) */
const J = 1000;

/**
 * Client 2026-12-04 (水星の船): one person's ship, drawn the same on the home (small) and in the song player (big) — their
 * own painted picture (them DJing on their catalog ship; until it is painted, the catalog ship empty), a faint light of
 * their colour on the water, and the song's jacket warped onto the sail's plane (whole and square, never cropped:
 * M-R409; the sail's folds and shading laid over it lightly). `rocking` sways the ship with the music (bigger on the
 * chorus); `onPerson` (the player's middle ship): a tap on the deck opens the maker's profile.
 */
export function ShipArt({
  look,
  jacket,
  rocking = null,
  onPerson,
  className = "",
  style,
  testid,
}: {
  look: ShipLook;
  jacket: string | null;
  rocking?: "soft" | "big" | null;
  onPerson?: () => void;
  className?: string;
  style?: CSSProperties;
  testid?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const h = (w * 4) / 3;
  const quadPx = look.sail.map(([x, y]) => [x * w, y * h] as [number, number]);
  const clip = `polygon(${look.sail.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(",")})`;
  const sailBottom = Math.max(look.sail[2][1], look.sail[3][1]);
  return (
    <div ref={box} className={`relative ${className}`} style={{ aspectRatio: "3 / 4", ...style }} data-testid={testid} data-ship={look.ship} data-painted={look.painted ? "1" : "0"} data-colour={look.colour}>
      {/* a faint light of their colour on the water under the ship */}
      <div className="pointer-events-none absolute" style={{ left: "14%", right: "14%", bottom: "2%", height: "9%", borderRadius: "50%", background: look.colour, opacity: 0.42, filter: "blur(14px)" }} />
      <div className="absolute inset-0" style={{ animation: rocking ? `${rocking === "big" ? "mercRockBig .9s" : "mercRock 1.6s"} ease-in-out infinite` : undefined, transformOrigin: "50% 85%" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={look.src} alt="" className="absolute inset-0 h-full w-full object-contain" draggable={false} />
        {/* the jacket on the sail's plane: square and whole, a thin trim, then the sail's own folds over it */}
        {w > 0 && (
          <div className="pointer-events-none absolute left-0 top-0" style={{ width: J, height: J, transformOrigin: "0 0", transform: squareToQuad(quadPx, J) }} data-testid={testid ? `${testid}-sail` : undefined}>
            <div className="h-full w-full overflow-hidden" style={{ background: "#1a1a24", boxShadow: "inset 0 0 0 14px rgba(255,236,196,.92), inset 0 0 0 20px rgba(120,80,20,.35)" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {jacket && <img src={jacket} alt="" className="h-full w-full object-contain" style={{ padding: 20 }} draggable={false} />}
            </div>
          </div>
        )}
        {jacket && w > 0 && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{ backgroundImage: `url(${look.src})`, backgroundSize: "100% 100%", clipPath: clip, WebkitClipPath: clip, mixBlendMode: "multiply", filter: "grayscale(1) contrast(1.5) brightness(1.18)", opacity: 0.5 }}
          />
        )}
        {/* the deck below the sail (where they DJ): a tap there opens their profile */}
        {onPerson && (
          <button
            type="button"
            className="absolute left-[22%] w-[56%]"
            style={{ top: `${sailBottom * 100}%`, height: `${Math.max(0.12, 0.72 - sailBottom) * 100}%` }}
            onClick={(e) => (e.stopPropagation(), onPerson())}
            aria-label="プロフィール"
            data-testid="mercury-dj"
          />
        )}
      </div>
    </div>
  );
}

export const SHIP_KEYFRAMES = `
@keyframes mercRecordSpin { to { transform: rotate(360deg); } }
@keyframes mercRock { 0%,100% { transform: rotate(-0.8deg) translateY(0); } 50% { transform: rotate(0.8deg) translateY(-0.8%); } }
@keyframes mercRockBig { 0%,100% { transform: rotate(-1.8deg) translateY(0); } 50% { transform: rotate(1.8deg) translateY(-2%); } }
@keyframes mercSea { 0%,100% { opacity: .75; transform: scaleX(1); } 50% { opacity: 1; transform: scaleX(1.08); } }
@keyframes mercBob { 0%,100% { transform: translateY(0) rotate(-1deg); } 50% { transform: translateY(-3%) rotate(1deg); } }
@keyframes mercGlow { 0%,100% { transform: scale(1); opacity: .85; } 50% { transform: scale(1.08); opacity: 1; } }
@keyframes mercFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-2.5%); } }
@keyframes mercSway { 0%,100% { transform: scale(1.02) translateY(0); } 50% { transform: scale(1.03) translateY(-0.6%); } }
@keyframes mercFadeIn { from { opacity: 0; } to { opacity: 1; } }
`;
