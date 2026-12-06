"use client";

import type { CSSProperties } from "react";
import { lightPicture, type MiniLook } from "@/lib/player/ship";

/**
 * Client 2026-12-05 (水星のホーム, decided): one person's boat on the Mercury home — their mini (a cute deformed version
 * of their player ship with them DJing at its booth, cut out; until painted, the empty mini of their ship), bobbing on the
 * night sea with a small wake at its waterline and a soft glow of their ship's light colour on the water under it.
 */
export function MiniBoat({ look, className = "", style, testid, delay = 0, far = false }: { look: MiniLook; className?: string; style?: CSSProperties; testid?: string; delay?: number; far?: boolean }) {
  return (
    <div className={`relative ${className}`} style={{ aspectRatio: "1 / 1", ...style }} data-testid={testid} data-ship={look.ship} data-painted={look.painted ? "1" : "0"} data-colour={look.colour}>
      {/* a soft glow of their ship's light colour on the water */}
      <div className="pointer-events-none absolute" style={{ left: "12%", right: "12%", bottom: "6%", height: "16%", borderRadius: "50%", background: look.colour, opacity: 0.5, filter: "blur(12px)", animation: `mercSea 3.2s ease-in-out ${delay}s infinite` }} />
      <div className="absolute inset-0" style={{ animation: `mercBob 3.2s ease-in-out ${delay}s infinite`, transformOrigin: "50% 80%" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={lightPicture(look.src, far)} alt="" className="mini-pic absolute inset-0 h-full w-full object-contain" draggable={false} />
      </div>
      {/* a small wake at the waterline */}
      <div className="pointer-events-none absolute" style={{ left: "20%", right: "20%", bottom: "8%", height: "5%", borderRadius: "50%", border: "2px solid rgba(235,245,255,.55)", borderTopColor: "transparent", filter: "blur(1px)", animation: `mercWake 3.2s ease-in-out ${delay}s infinite` }} />
    </div>
  );
}

export const SHIP_KEYFRAMES = `
@keyframes mercRecordSpin { to { transform: rotate(360deg); } }
@keyframes mercRock { 0%,100% { transform: rotate(-0.8deg) translateY(0); } 50% { transform: rotate(0.8deg) translateY(-0.8%); } }
@keyframes mercRockBig { 0%,100% { transform: rotate(-1.8deg) translateY(0); } 50% { transform: rotate(1.8deg) translateY(-2%); } }
@keyframes mercSea { 0%,100% { opacity: .75; transform: scaleX(1); } 50% { opacity: 1; transform: scaleX(1.08); } }
@keyframes mercBob { 0%,100% { transform: translateY(0) rotate(-1deg); } 50% { transform: translateY(-3%) rotate(1deg); } }
@keyframes mercWake { 0%,100% { opacity: .35; transform: scaleX(.9); } 50% { opacity: .8; transform: scaleX(1.12); } }
@keyframes mercGlow { 0%,100% { transform: scale(1); opacity: .85; } 50% { transform: scale(1.08); opacity: 1; } }
@keyframes mercFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-2.5%); } }
@keyframes mercSway { 0%,100% { transform: scale(1.02) translateY(0); } 50% { transform: scale(1.03) translateY(-0.6%); } }
@keyframes mercFadeIn { from { opacity: 0; } to { opacity: 1; } }
`;
