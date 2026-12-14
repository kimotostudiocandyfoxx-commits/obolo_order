"use client";

import { type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { CHROME_MS } from "@/lib/player/stage";
import { holdFullscreen } from "@/lib/bati/assistNav";
import { CONTROL_INK, DAB, MAGIC_ROUND, paintOf, tint } from "../controls";
import { InkSprite } from "@/components/brushui/InkStroke";
import { pick } from "@/lib/brushui/sprites";
import { playSe } from "@/lib/brushui/sound";
import { haptic } from "@/lib/brushui/haptics";
import { BRUSH_FACE } from "@/lib/brushui/tokens";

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
  // client 2026-12-07: the planets' {bati} button steps away while a fullscreen view is up
  useEffect(() => (on ? holdFullscreen() : undefined), [on]);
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
/** one item of the "next up" strip (a computer, under the fullscreen controls) */
export interface UpNextItem {
  key: string;
  pic: string | null;
  title: string;
  current?: boolean;
  onPick: () => void;
}

/** whether a mouse is the pointer (a computer): only then the strip and the hover previews show */
export function useFinePointer(): boolean {
  const [fine, setFine] = useState(false);
  useEffect(() => {
    const m = window.matchMedia?.("(hover: hover) and (pointer: fine)");
    if (!m) return;
    const on = () => setFine(m.matches);
    on();
    m.addEventListener?.("change", on);
    return () => m.removeEventListener?.("change", on);
  }, []);
  return fine;
}

export function FullscreenChrome({ title, maker, glow, blocked, onBack, onPlay, children, playLabel = "再生する", testId = "theater", upNext, bigPlay = true }: { title: string; maker: string; glow: string; blocked: boolean; onBack: () => void; onPlay: () => void; children: ReactNode; playLabel?: string; testId?: string; upNext?: UpNextItem[]; /** audit 3: false where the controls already have a big play (no second ▶ over the picture) */ bigPlay?: boolean }) {
  const k = useStageScale();
  const fine = useFinePointer();
  const strip = fine && upNext && upNext.length > 1 ? upNext : null;
  return (
    <div className="pointer-events-none absolute inset-0 z-[70]" style={{ animation: "theaterFade .25s both" }} data-testid={`${testId}-chrome`}>
      <div className="pointer-events-auto absolute inset-x-0 top-0 flex items-center gap-3 px-3 pt-[max(12px,env(safe-area-inset-top))] pb-8" style={{ background: "linear-gradient(rgba(5,2,12,.7), transparent)" }} onPointerDown={(e) => e.stopPropagation()}>
        {/* stage 3 (2026-12-14): ← on an ink blot (no glass), the title in brush lettering with a dark edge (no glow) */}
        <button
          type="button"
          onClick={() => {
            playSe("cancel");
            haptic("tap");
            onBack();
          }}
          aria-label="もどる"
          className="relative flex h-11 w-11 shrink-0 items-center justify-center text-[#fbf7ee] active:scale-90"
          style={{ transition: "transform 60ms", touchAction: "manipulation" }}
          data-testid={`${testId}-full-back`}
        >
          <span aria-hidden className="absolute inset-[3px] block" style={{ background: CONTROL_INK, opacity: 0.86, borderRadius: DAB, boxShadow: "inset 0 0 0 1.5px rgba(251,247,238,.24)", transform: "rotate(-8deg)" }} />
          <svg className="relative" width="20" height="20" viewBox="0 0 24 24" aria-hidden>
            <path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="truncate text-[17px]" style={{ fontFamily: BRUSH_FACE, fontWeight: 400, WebkitTextStroke: ".02em currentColor", textShadow: "0 1px 4px #000, 0 0 2px rgba(10,4,24,.9)" }}>
            {title}
          </b>
          <span className="truncate text-[11px] text-white/75" style={{ fontFamily: MAGIC_ROUND, fontWeight: 800 }}>
            {maker}
          </span>
        </span>
      </div>
      {blocked && bigPlay ? (
        <button
          type="button"
          className="pointer-events-auto absolute top-1/2 left-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center active:scale-90"
          style={{ transition: "transform 60ms", touchAction: "manipulation", color: "#fbf7ee" }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            playSe("confirm");
            haptic("confirm");
            onPlay();
          }}
          aria-label={playLabel}
          data-testid={`${testId}-full-play`}
        >
          <span aria-hidden className="absolute inset-[-6%] block" style={{ background: CONTROL_INK, opacity: 0.8, borderRadius: DAB, transform: "rotate(-6deg)" }} />
          <span aria-hidden className="absolute inset-[6%] block" style={{ background: paintOf(glow), borderRadius: DAB, boxShadow: `inset -4px -5px 0 rgba(20,12,34,.22)`, transform: "rotate(12deg)" }} />
          <InkSprite sprite={pick("halo", playLabel)} w={0} colour="#fff8ea" opacity={0.3} style={{ position: "absolute", left: "-4%", top: "4%", width: "108%", height: "auto", aspectRatio: "1.45 / 1" }} />
          <svg className="relative" width="30" height="30" viewBox="0 0 24 24" aria-hidden style={{ color: CONTROL_INK }}>
            <path d="M8 4.9v14.2a1.1 1.1 0 0 0 1.68.94l11.2-7.1a1.1 1.1 0 0 0 0-1.88L9.68 3.96A1.1 1.1 0 0 0 8 4.9Z" fill="currentColor" />
          </svg>
        </button>
      ) : null}
      <div className="pointer-events-auto absolute inset-x-0 bottom-0 flex justify-center px-6 pt-10 pb-[max(14px,env(safe-area-inset-bottom))]" style={{ background: "linear-gradient(transparent, rgba(5,2,12,.75) 50%)" }} onPointerDown={(e) => e.stopPropagation()}>
        {/* the chrome scales itself on a big screen (k): the kit's --bu is reset under it so the controls never grow twice */}
        <div className="flex w-full flex-col items-center gap-3" style={{ ["--bu" as string]: 1, ...(k > 1 ? { transform: `scale(${k})`, transformOrigin: "50% 100%" } : {}) }}>
          {/* client 2026-12-07 (idea 3, a computer): what comes next, as a strip of pictures over the controls — a click plays it */}
          {strip && (
            <div className="flex max-w-[min(92vw,820px)] gap-2 overflow-x-auto px-1 pt-1 pb-1" style={{ maskImage: "linear-gradient(90deg, transparent, #000 4%, #000 96%, transparent)" }} data-testid={`${testId}-upnext`}>
              {strip.map((it) => (
                <button
                  key={it.key}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    it.onPick();
                  }}
                  className="stage-thumb relative block h-[54px] w-[54px] shrink-0 overflow-hidden rounded-lg bg-white/10 bg-cover bg-center"
                  style={{ backgroundImage: it.pic ? `url(${it.pic})` : undefined, border: `2px solid ${it.current ? paintOf(glow) : "rgba(20,12,34,.7)"}`, outline: it.current ? `1px solid ${CONTROL_INK}` : undefined }}
                  aria-label={it.title || "作品"}
                  aria-current={it.current ? "true" : undefined}
                  data-preview={it.title || undefined}
                  data-testid={`${testId}-upnext-item`}
                />
              ))}
            </div>
          )}
          <div className="flex w-full justify-center">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** the line being sung / said under a fullscreen item, like a subtitle (higher while the controls show) */
export function FullscreenLine({ line, glow: _glow, raised, testId = "theater" }: { line: string; glow: string; raised: boolean; testId?: string }) {
  if (!line) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 z-[65] flex justify-center px-6" style={{ bottom: raised ? "calc(max(14px, env(safe-area-inset-bottom)) + 118px)" : "calc(max(14px, env(safe-area-inset-bottom)) + 26px)", transition: "bottom .3s" }}>
      <span className="max-w-full truncate rounded-xl px-3 py-1 text-[17px]" style={{ fontFamily: BRUSH_FACE, fontWeight: 400, background: "rgba(5,2,12,.42)", textShadow: "0 1px 4px #000, 0 0 2px rgba(10,4,24,.9)" }} data-testid={`${testId}-full-line`}>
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
