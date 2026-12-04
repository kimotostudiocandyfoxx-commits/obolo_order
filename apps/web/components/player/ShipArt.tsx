"use client";

import type { CSSProperties, ReactNode } from "react";
import { BOOTH_PLATTER, BOOTH_TILT, DJ_BOOTH, shipLayout, shipPicture, shipTintMask, type ShipLook } from "@/lib/player/ship";

/**
 * Client 2026-12-04 (水星): one person's ship, drawn the same on the home (small) and in the song player (big) — the
 * painted ship of their day-2 planet, its pearl hull tinted with their colour (through the ship's mask), the song's
 * jacket on the big square sail (whole, never cropped: M-R409) and, on the deck, the maker as a DJ behind a booth whose
 * record turns while the song plays. `record` draws that record (the player passes its spinning one).
 */
export function ShipArt({
  look,
  jacket,
  dj,
  record,
  rocking = null,
  onDj,
  className = "",
  style,
  testid,
}: {
  look: ShipLook;
  jacket: string | null;
  dj: string | null;
  record?: ReactNode;
  /** rock with the music: 'soft' / 'big' (the chorus); null: still */
  rocking?: "soft" | "big" | null;
  onDj?: () => void;
  className?: string;
  style?: CSSProperties;
  testid?: string;
}) {
  const L = shipLayout(look.planet);
  const mask = `url(${shipTintMask(look.planet)})`;
  return (
    <div className={`relative ${className}`} style={{ aspectRatio: "3 / 4", ...style }} data-testid={testid} data-ship={look.planet} data-colour={look.colour}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={shipPicture(look.planet)} alt="" className="absolute inset-0 h-full w-full object-contain" draggable={false} />
      {/* the hull in their colour: the pearl paintwork multiplied by it, through the ship's mask */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: look.colour, mixBlendMode: "multiply", WebkitMaskImage: mask, maskImage: mask, WebkitMaskSize: "contain", maskSize: "contain", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat", WebkitMaskPosition: "center", maskPosition: "center" }}
      />
      {/* the jacket on the sail: square, whole */}
      <div
        className="absolute overflow-hidden rounded-[4%]"
        style={{ left: `${L.sail.x * 100}%`, top: `${L.sail.y * 100}%`, width: `${L.sail.w * 100}%`, aspectRatio: "1 / 1", boxShadow: "0 0 0 2px rgba(255,236,190,.95), 0 0 0 4px rgba(120,80,20,.35), 0 6px 18px rgba(0,0,0,.45)", background: "#1a1a24" }}
        data-testid={testid ? `${testid}-sail` : undefined}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {jacket && <img src={jacket} alt="" className="h-full w-full object-contain" draggable={false} />}
      </div>
      {/* the DJ behind the booth on the deck (the booth hides their legs) */}
      <div
        className="absolute"
        style={{
          left: `${(L.deck.x - L.deck.w / 2) * 100}%`,
          width: `${L.deck.w * 100}%`,
          bottom: `${(1 - L.deck.y) * 100}%`,
          animation: rocking ? `${rocking === "big" ? "mercRockBig .9s" : "mercRock 1.6s"} ease-in-out infinite` : undefined,
          transformOrigin: "50% 100%",
        }}
      >
        {dj &&
          (onDj ? (
            <button type="button" className="absolute bottom-[52%] left-1/2 w-[92%] -translate-x-1/2" onClick={(e) => (e.stopPropagation(), onDj())} aria-label="プロフィール" data-testid="mercury-dj">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={dj} alt="" className="w-full drop-shadow-[0_6px_10px_rgba(0,0,0,.5)]" draggable={false} />
            </button>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={dj} alt="" className="pointer-events-none absolute bottom-[52%] left-1/2 w-[92%] -translate-x-1/2" draggable={false} />
          ))}
        <div className="relative w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={DJ_BOOTH} alt="" className="w-full" draggable={false} />
          {record && (
            <div className="absolute" style={{ left: `${BOOTH_PLATTER.x * 100}%`, top: `${BOOTH_PLATTER.y * 100}%`, width: `${BOOTH_PLATTER.w * 100}%`, transform: `translate(-50%,-50%) scaleY(${BOOTH_TILT})` }}>
              {record}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export const SHIP_KEYFRAMES = `
@keyframes mercRecordSpin { to { transform: rotate(360deg); } }
@keyframes mercRock { 0%,100% { transform: rotate(-1.4deg) translateY(0); } 50% { transform: rotate(1.4deg) translateY(-1.5%); } }
@keyframes mercRockBig { 0%,100% { transform: rotate(-3deg) translateY(0); } 50% { transform: rotate(3deg) translateY(-4%); } }
@keyframes mercSea { 0%,100% { opacity: .75; transform: scaleX(1); } 50% { opacity: 1; transform: scaleX(1.08); } }
@keyframes mercBob { 0%,100% { transform: translateY(0) rotate(-1deg); } 50% { transform: translateY(-3%) rotate(1deg); } }
`;
