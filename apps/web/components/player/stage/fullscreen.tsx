"use client";

import { type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { CHROME_MS } from "@/lib/player/stage";
import { MAGIC_ROUND, MAGIC_SERIF, tint } from "../controls";

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };
const fsElement = () => (typeof document === "undefined" ? null : (document.fullscreenElement ?? (document as FsDoc).webkitFullscreenElement ?? null));

function leave() {
  try {
    if (document.exitFullscreen && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else (document as FsDoc).webkitExitFullscreen?.();
  } catch {
    // already out
  }
}

/**
 * Client 2026-12-06 (没入感, for every planet): the real fullscreen where the browser has it (desktop, Android, iPad)
 * while `on`; an iPhone has none for a page, so there the place's own full-viewport layer is all (it covers the page
 * anyway). The browser's own way out (Esc, the iPad's gesture) calls `onExit` (back to the place). Leaving `on` or
 * unmounting gives the fullscreen back.
 */
export function useFullscreen(root: RefObject<HTMLElement | null>, on: boolean, onExit: () => void) {
  const mine = useRef(false);
  const exit = useRef(onExit);
  exit.current = onExit;
  const onRef = useRef(on);
  onRef.current = on;
  useEffect(() => {
    const el = root.current as FsEl | null;
    if (on && el && !fsElement()) {
      try {
        const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: "hide" }) : (el.webkitRequestFullscreen?.(), Promise.resolve());
        void Promise.resolve(p).then(
          () => void (mine.current = !!fsElement()),
          () => undefined,
        );
      } catch {
        // not allowed (no tap just before): the layer alone
      }
    }
    if (!on && mine.current) {
      mine.current = false;
      leave();
    }
  }, [on, root]);
  useEffect(() => {
    const f = () => {
      if (fsElement() || !mine.current) return;
      mine.current = false;
      if (onRef.current) exit.current();
    };
    document.addEventListener("fullscreenchange", f);
    document.addEventListener("webkitfullscreenchange", f);
    return () => {
      document.removeEventListener("fullscreenchange", f);
      document.removeEventListener("webkitfullscreenchange", f);
      if (mine.current) {
        mine.current = false;
        leave();
      }
    };
  }, []);
}

/**
 * Client 2026-12-06 (iPad): how much bigger the stage's cards and controls are drawn on a large screen — 1 on every
 * phone (short side up to 560px: Mars on a phone stays exactly as it was), growing with the short side up to 1.5.
 */
/**
 * the stage's own scale (end cards, chrome, place panels): 1 on every phone; a big screen grows it (by the short side) —
 * audit H2 / M4: up to 2× on a 1080p / 1440p screen, so a panel's words and buttons are not tiny there
 */
export const stageScale = (w: number, h: number) => Math.min(2, Math.max(1, Math.min(w, h) / 540));
export function useStageScale(): number {
  const [k, setK] = useState(1);
  useEffect(() => {
    const f = () => setK(stageScale(window.innerWidth, window.innerHeight));
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return k;
}

/** the thin controls over a fullscreen item: shown for CHROME_MS after `show()`, hidden by `hide()` */
export function useChrome() {
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const show = useCallback(() => {
    setShown(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setShown(false), CHROME_MS);
  }, []);
  const hide = useCallback(() => setShown(false), []);
  return { shown, show, hide };
}

/**
 * Over a fullscreen item: the top bar (← and the title, its maker), the big ▶ when the browser held the sound back (it
 * plays inside that tap), and the controls at the bottom. Mars's test ids by default (theater-chrome, theater-full-back,
 * theater-full-play).
 */
export function FullscreenChrome({ title, maker, glow, blocked, onBack, onPlay, children, playLabel = "再生する", testId = "theater" }: { title: string; maker: string; glow: string; blocked: boolean; onBack: () => void; onPlay: () => void; children: ReactNode; playLabel?: string; testId?: string }) {
  const k = useStageScale();
  return (
    <div className="pointer-events-none absolute inset-0 z-[70]" style={{ animation: "theaterFade .25s both" }} data-testid={`${testId}-chrome`}>
      <div className="pointer-events-auto absolute inset-x-0 top-0 flex items-center gap-3 px-3 pt-[max(12px,env(safe-area-inset-top))] pb-8" style={{ background: "linear-gradient(rgba(5,2,12,.7), transparent)" }} onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" onClick={onBack} aria-label="もどる" className="rounded-full border border-white/20 bg-black/45 px-3 py-1.5 text-sm font-bold backdrop-blur-sm" data-testid={`${testId}-full-back`}>
          ←
        </button>
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="truncate text-base" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, textShadow: `0 1px 6px #000, 0 0 12px ${tint(glow, 0.6)}` }}>
            {title}
          </b>
          <span className="truncate text-[11px] text-white/75" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800 }}>
            {maker}
          </span>
        </span>
      </div>
      {blocked ? (
        <button
          type="button"
          className="pointer-events-auto absolute top-1/2 left-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-3xl"
          style={{ background: "rgba(255,255,255,.12)", border: `2px solid ${glow}`, boxShadow: `0 0 26px ${tint(glow, 0.6)}`, backdropFilter: "blur(8px)" }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onPlay}
          aria-label={playLabel}
          data-testid={`${testId}-full-play`}
        >
          ▶
        </button>
      ) : null}
      <div className="pointer-events-auto absolute inset-x-0 bottom-0 flex justify-center px-6 pt-10 pb-[max(14px,env(safe-area-inset-bottom))]" style={{ background: "linear-gradient(transparent, rgba(5,2,12,.75) 50%)" }} onPointerDown={(e) => e.stopPropagation()}>
        <div className="flex w-full justify-center" style={k > 1 ?{ transform: `scale(${k})`, transformOrigin: "50% 100%" } : undefined}>{children}</div>
      </div>
    </div>
  );
}

/** the line being sung / said under a fullscreen item, like a subtitle (higher while the controls show) */
export function FullscreenLine({ line, glow, raised, testId = "theater" }: { line: string; glow: string; raised: boolean; testId?: string }) {
  if (!line) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 z-[65] flex justify-center px-6" style={{ bottom: raised ? "calc(max(14px, env(safe-area-inset-bottom)) + 118px)" : "calc(max(14px, env(safe-area-inset-bottom)) + 26px)", transition: "bottom .3s" }}>
      <span className="max-w-full truncate rounded-xl px-3 py-1 text-[17px]" style={{ fontFamily: MAGIC_SERIF, fontWeight: 800, background: "rgba(5,2,12,.35)", textShadow: `0 0 12px ${glow}, 0 1px 6px #000` }} data-testid={`${testId}-full-line`}>
        {line}
      </span>
    </div>
  );
}

/** an off-ratio picture in a fullscreen box: its own picture blurred behind it instead of black bars */
export function BlurFill({ src }: { src: string | null | undefined }) {
  // audit M11: brighter and richer, so a square film on a tall phone sits in its own glow, not in a dark screen
  return src ? (
    <>
      <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-125 object-cover" style={{ filter: "blur(36px) saturate(1.35) brightness(.95)", opacity: 0.85 }} draggable={false} />
      <i aria-hidden className="absolute inset-0 block" style={{ background: "radial-gradient(ellipse at 50% 50%, transparent 35%, rgba(0,0,0,.35) 100%)" }} />
    </>
  ) : null;
}
