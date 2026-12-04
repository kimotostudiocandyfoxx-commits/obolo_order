"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BOOTH_PLATTER, BOOTH_TILT, DJ_BOOTH, djBox, shipLayout, shipLightsMask, shipPicture, squareToQuad, type ShipLook } from "@/lib/player/ship";

/** the jacket element's side before it is warped onto the sail (px; the matrix scales it) */
const J = 1000;

/**
 * Client 2026-12-04 (水星): one person's ship, drawn the same on the home (small) and in the song player (big) — the
 * painted ship of their day-2 planet (natural wood and gold: a tinted hull looked cheap), its speaker portholes and
 * lanterns glowing in their colour (through the ship's lights mask) with a faint light of it on the water, the song's
 * jacket warped onto the sail's plane (whole and square, never cropped: M-R409; the sail's folds and shading laid over
 * it lightly) and, on the deck below the sail, the maker as a DJ behind a booth whose record turns while the song plays.
 * `record` draws that record (the player passes its spinning one).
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
  const ship = shipPicture(look.planet);
  const lights = `url(${shipLightsMask(look.planet)})`;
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
  const quadPx = L.sail.map(([x, y]) => [x * w, y * h] as [number, number]);
  const clip = `polygon(${L.sail.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(",")})`;
  const maskStyle = (m: string): CSSProperties => ({ WebkitMaskImage: m, maskImage: m, WebkitMaskSize: "100% 100%", maskSize: "100% 100%", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat" });
  // the DJ on the ship's open stage beside the sail (set per ship so the figure is big and never covers the jacket),
  // down into the booth (the booth hides their legs)
  const { top: djTop } = djBox(L.deck);
  const djH = L.deck.h;
  const fig =
    dj &&
    // eslint-disable-next-line @next/next/no-img-element
    <img src={dj} alt="" className="h-full w-auto max-w-none drop-shadow-[0_6px_10px_rgba(0,0,0,.5)]" draggable={false} />;
  return (
    <div ref={box} className={`relative ${className}`} style={{ aspectRatio: "3 / 4", ...style }} data-testid={testid} data-ship={look.planet} data-colour={look.colour}>
      {/* a faint light of their colour on the water under the ship */}
      <div className="pointer-events-none absolute" style={{ left: "14%", right: "14%", bottom: "2%", height: "9%", borderRadius: "50%", background: look.colour, opacity: 0.42, filter: "blur(14px)" }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={ship} alt="" className="absolute inset-0 h-full w-full object-contain" draggable={false} />
      {/* the portholes and lanterns in their colour: the hue laid on the lit pixels (their light kept), then a soft bloom */}
      <div className="pointer-events-none absolute inset-0" style={{ background: look.colour, mixBlendMode: "color", ...maskStyle(lights) }} />
      <div className="pointer-events-none absolute inset-0" style={{ background: look.colour, mixBlendMode: "screen", opacity: 0.28, ...maskStyle(lights) }} />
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
          style={{ backgroundImage: `url(${ship})`, backgroundSize: "100% 100%", clipPath: clip, WebkitClipPath: clip, mixBlendMode: "multiply", filter: "grayscale(1) contrast(1.5) brightness(1.18)", opacity: 0.5 }}
        />
      )}
      {/* the DJ at the booth on the deck */}
      <div
        className="absolute"
        style={{
          left: `${(L.deck.x - L.deck.w / 2) * 100}%`,
          width: `${L.deck.w * 100}%`,
          top: `${djTop * 100}%`,
          height: `${(L.deck.y - djTop) * 100}%`,
          animation: rocking ? `${rocking === "big" ? "mercRockBig .9s" : "mercRock 1.6s"} ease-in-out infinite` : undefined,
          transformOrigin: "50% 100%",
        }}
      >
        {fig && (
          <div className="absolute left-1/2 top-0 flex -translate-x-1/2 justify-center" style={{ height: `${(djH / (L.deck.y - djTop)) * 100}%` }} data-testid="ship-dj">
            {onDj ? (
              <button type="button" className="h-full" onClick={(e) => (e.stopPropagation(), onDj())} aria-label="プロフィール" data-testid="mercury-dj">
                {fig}
              </button>
            ) : (
              <div className="pointer-events-none h-full">{fig}</div>
            )}
          </div>
        )}
        <div className="absolute bottom-0 left-0 w-full">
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
