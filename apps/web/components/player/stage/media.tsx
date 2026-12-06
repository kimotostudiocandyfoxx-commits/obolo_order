"use client";

import { useEffect, useRef } from "react";
import { type Ambience, placeAmbience } from "@/lib/planetTemplate/sfx";
import type { AmbienceKind } from "@/lib/player/stage";

/**
 * The place's air (client 2026-12-06, for every planet): on while `on` (nothing plays: the room, the leader), faded out
 * when it goes off (the item starts, the place closes); the start cue plays each time `cue` turns to a new non-null key
 * (Mars: the buzzer as each film's leader starts). Silent when muted / before the first tap (the effects bus).
 */
export function usePlaceAmbience(kind: AmbienceKind, on: boolean, cue: string | null = null) {
  const amb = useRef<Ambience | null>(null);
  useEffect(() => {
    if (on) {
      if (!amb.current) amb.current = placeAmbience(kind);
      if (cue !== null) amb.current.buzzer();
    } else {
      amb.current?.stop();
      amb.current = null;
    }
  }, [on, cue, kind]);
  useEffect(() => () => amb.current?.stop(), []);
}

/**
 * The next item, loading quietly while this one plays (or while its poster is in front): a video or a sound by a hidden
 * element, a picture by the browser's cache. Nothing is shown.
 */
export function Preload({ src, kind, testId = "theater-preload" }: { src: string | null | undefined; kind: "video" | "audio" | "image"; testId?: string }) {
  useEffect(() => {
    if (!src || kind !== "image") return;
    const im = new Image();
    im.decoding = "async";
    im.src = src;
  }, [src, kind]);
  if (!src || kind === "image") return null;
  if (kind === "audio") return <audio key={src} src={src} preload="auto" className="hidden" aria-hidden data-testid={testId} />;
  return <video key={src} src={src} preload="auto" muted playsInline className="pointer-events-none absolute h-px w-px opacity-0" aria-hidden data-testid={testId} />;
}
