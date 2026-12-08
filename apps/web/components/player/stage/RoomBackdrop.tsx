"use client";

import { tint } from "../controls";

/** where a work goes on a room picture: centre x, centre y, width, height — fractions of its 9:16 box */
export type BackdropArea = readonly [number, number, number, number];

/**
 * the 9:16 room picture covering a w×h screen (the same box as CSS `background-size: cover; background-position:
 * center`), so a spot measured on the picture (planetRoomsRig.json) can be found on the screen
 */
export function coverBox(w: number, h: number, ratio = 9 / 16): { left: number; top: number; width: number; height: number } {
  const width = Math.max(w, h * ratio);
  const height = width / ratio;
  return { left: (w - width) / 2, top: (h - height) / 2, width, height };
}

/** a measured spot of the picture on the screen (px) */
export function areaInCover(area: BackdropArea, box: { left: number; top: number; width: number; height: number }) {
  const [cx, cy, aw, ah] = area;
  return { left: box.left + (cx - aw / 2) * box.width, top: box.top + (cy - ah / 2) * box.height, width: aw * box.width, height: ah * box.height };
}

/**
 * Client 2026-12-06 (before R52): the maker's room picture behind their Venus radio / Neptune arcade / Pluto library.
 * The painted room has its own blank display (a screen, a cabinet's glass, an open book) at a spot we measured; left
 * blank, it showed as an empty painted screen next to our own monitor. So that spot is never blank: it shows the work
 * now on (its picture, glowing in the room's light — on a book, printed faintly on the pages). A picture with no
 * measured spot (a place's own picture) is drawn as before.
 */
export function RoomBackdrop({
  src,
  area,
  w,
  h,
  fill,
  glow,
  paper = false,
  base,
  testId,
}: {
  src: string;
  area: BackdropArea | null;
  w: number;
  h: number;
  /** the picture shown in the room's own display */
  fill?: string | null;
  glow: string;
  /** the display is an open book: the picture printed on the paper, not lit like a screen */
  paper?: boolean;
  base: string;
  testId: string;
}) {
  if (!area || !w || !h) {
    return <div aria-hidden className="absolute inset-0" style={{ backgroundImage: `url(${src})`, backgroundSize: "cover", backgroundPosition: "center", backgroundColor: base }} data-testid={`${testId}-bg`} data-bg={src} />;
  }
  const box = coverBox(w, h);
  const a = areaInCover(area, box);
  const r = Math.min(a.width, a.height) * 0.05;
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden" style={{ backgroundColor: base }} data-testid={`${testId}-bg`} data-bg={src}>
      <img src={src} alt="" draggable={false} decoding="async" className="absolute max-w-none select-none" style={{ left: box.left, top: box.top, width: box.width, height: box.height }} />
      <div
        className="absolute overflow-hidden"
        style={{
          left: a.left,
          top: a.top,
          width: a.width,
          height: a.height,
          borderRadius: r,
          // client 2026-12-08 (R59): never a hard rectangle on the painting — a book's print sits on its own paper, a screen's edges fade into the glass
          background: paper ? "transparent" : "#0c0816",
          mixBlendMode: paper ? "multiply" : undefined,
          boxShadow: paper ? undefined : `0 0 ${a.width * 0.08}px ${tint(glow, 0.35)}`,
          WebkitMaskImage: paper ? "radial-gradient(ellipse at 50% 50%, #000 62%, transparent 100%)" : `linear-gradient(to right, transparent, #000 ${r}px, #000 calc(100% - ${r}px), transparent)`,
          maskImage: paper ? "radial-gradient(ellipse at 50% 50%, #000 62%, transparent 100%)" : `linear-gradient(to right, transparent, #000 ${r}px, #000 calc(100% - ${r}px), transparent)`,
        }}
        data-testid={`${testId}-display`}
      >
        {fill ? (
          <>
            {/* audit M1: on a screen the picture is fitted whole (never a huge crop), its own blur filling the rest */}
            {!paper && <img src={fill} alt="" aria-hidden draggable={false} className="absolute inset-0 h-full w-full scale-110 object-cover" style={{ filter: "blur(14px) brightness(.6)" }} />}
            <img src={fill} alt="" draggable={false} className={`absolute inset-0 h-full w-full ${paper ? "object-cover" : "object-contain"}`} style={paper ? { opacity: 0.5, mixBlendMode: "multiply", filter: "sepia(.25) saturate(.8)" } : { opacity: 0.92 }} />
            {!paper && <i className="absolute inset-0 block" style={{ background: `linear-gradient(160deg, rgba(255,255,255,.18), transparent 38%), radial-gradient(ellipse at 50% 50%, transparent 55%, rgba(0,0,0,.45))` }} />}
          </>
        ) : (
          paper ? null : <i className="absolute inset-0 block" style={{ background: `radial-gradient(circle at 50% 45%, ${tint(glow, 0.5)}, #0c0816 75%)` }} />
        )}
      </div>
    </div>
  );
}
