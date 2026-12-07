"use client";

import type { CSSProperties } from "react";
import { FitText } from "../controls/FitText";
import { MAGIC_SERIF } from "../controls";

/** the planets a place can be on (their icons are /planets/icon-<planet>.webp) */
export type WherePlanet = "saturn" | "jupiter" | "uranus" | "mars" | "mercury" | "venus" | "neptune" | "pluto";

/**
 * Client 2026-12-07 (idea 6): "where am I" — the same small chip in every place's top bar: the planet's icon and
 * 〇〇の〇〇 (whose place, which place), one line that shrinks to fit, so it is always clear whose room this is. It sits
 * in the bar beside ←, never over the content.
 */
export function WhereChip({ planet, label, glow, max = 16, min = 11, testId, style }: { planet: WherePlanet; label: string; glow: string; max?: number; min?: number; testId?: string; style?: CSSProperties }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center justify-center gap-1.5" style={style} data-testid="where-chip" data-planet={planet}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/planets/icon-${planet}.webp`} alt="" aria-hidden draggable={false} className="block shrink-0 rounded-full" style={{ width: max * 1.15, height: max * 1.15, boxShadow: `0 0 8px ${glow}` }} />
      <FitText text={label} max={max} min={min} className="block min-w-0 text-white" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, letterSpacing: "0.08em", textShadow: `0 0 12px ${glow}, 0 1px 4px #000` }} testId={testId} />
    </span>
  );
}
