'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { MIC, createMicMode, type MicCfg, type MicEvent, type MicStyle } from '@/lib/moonchat/micMode';
import { AttachTrayView, type AttachApi } from './AttachTray';
import { BtnArt, PAINT, INK, blobPath, crossGlyph, kbGlyph, micGlyph, phoneGlyph, planeGlyph, type BtnState } from './ButtonArt';
import { loadSheet, motionClock } from '@/lib/moonchat/motionPlayer';
import { SLOT_JA, SLOT_NAMES, orderedSlots, type StickerPack, type StickerSlot } from '@/lib/moonchat/stickers';
import { FONT } from './TypeLine';
import { maxLinesFor, FIELD_LINE, FIELD_PAD_V, fieldExtra, fieldHeight, FIELD_MIN, carWidthScale } from '@/lib/moonchat/fieldGrow';
import { CAR_NEAR, CAR_SMALL, carRowH, carOpacity, isShortScreen, CAR_SLOP, CAR_W, carScale, carX, dragPos, nearestIdx, settleIdx, tapIdx, STRIP_H, STRIP_RAISE, STRIP_REST_SCALE, STRIP_SEL_SCALE, STRIP_SEL_SLOT, STRIP_TAP, STRIP_GAP, STRIP_PAD, scrollToChosen, slotWidth } from '@/lib/moonchat/stripSel';
import { ArcFrame, CancelCloud, type ArcState } from './ArcFrame';
import { BluenaButton } from './BluenaButton';
import { BrushPlate } from './BrushPlate';

/**
 * The Moon chat's input. MIC FIRST (owner 12/20): a big round mic at the bottom centre — HOLD to talk, release to send, slide UP to cancel —
 * and a small keyboard button on the right (never over the stickers).
 *   layout 'arc' (default): the stickers sit ABOVE the mic on a shallow arc, the selected one large right over the mic, the others smaller and
 *     lower to both sides; swipe the arc area sideways (snap) to rotate it. The sticker over the mic is the speaker: while holding it pulses
 *     (flat rings, a bob, tiny dabs; no glow). Sliding the thumb sideways while holding switches the sticker mid-sentence (a mark); sliding
 *     up into the cancel band cancels. Zones: the mic (press), the arc (swipe), the band above it (cancel), each with its own flat outline.
 *   layout 'split': the earlier strip of all stickers above the mic (scroll, tap to choose).
 *   keyboard open: the strip + the text input (tap a different sticker to start another sticker from the caret).
 * Scales to 20-30+ stickers: only the ones near the centre are drawn, pictures load lazily.
 */
const CREAM = '#fff6de';
const NIGHT = '#1d1633';
const MIN_HIT = 56;

export type Layout = 'arc' | 'split';

/** keyboard mode: the field row's height for one line (4 px above the field, 6 px below) and the gap between it and the row of tools + stickers */
export const KB_BAR = 58;
export const KB_GAP = 2;
export const KB_SIDE = 12;
export const KB_TGAP = 6;
export type Metrics = { bottom: number; mic: number; center: number; arcH: number; step: number };
/** `compact` (the two-shot friend chat on a phone): a smaller sticker tray: the centre sticker 72 px (was 108), the arc 106 px high (was 148), the mic 88 px */
export function composerMetrics(layout: Layout, w: number, h: number, kb: boolean, noStickers: boolean, segments = false, compact = false, extra = 0): Metrics {
  const small = h < 640;
  const mic = small ? 80 : compact ? 88 : 96;
  const center = compact ? 72 : small ? 88 : 108;
  const arcH = center + (compact ? 2 : 40); // compact: the tray is just as tall as the centre sticker, which rests right over the mic
  const step = compact ? 64 : w < 360 ? 62 : w < 760 ? 72 : 96;
  const strip = noStickers ? 0 : kb ? carRowH(h) : STRIP_H;
  const bottom = kb ? KB_BAR + extra + strip + KB_GAP + (segments ? 38 : 0) + 8 : layout === 'arc' ? 14 + mic + 8 + (noStickers ? 0 : arcH) : 14 + mic + 8 + strip;
  return { bottom, mic, center, arcH, step };
}

const CSS = `
@keyframes mcc-ring{0%{transform:scale(.9);opacity:.9}100%{transform:scale(1.75);opacity:0}}
@keyframes mcc-bob{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-6px) scale(1.04)}}
@keyframes mcs-pop{0%{transform:scale(.7) rotate(-8deg);opacity:0}60%{transform:scale(1.06) rotate(1deg);opacity:1}100%{transform:scale(1) rotate(0);opacity:1}}
@keyframes mcc-dab{0%,100%{opacity:0;transform:scale(.3)}50%{opacity:1;transform:scale(1)}}
[data-mcc-ui]>*{pointer-events:auto}
@media (prefers-reduced-motion: reduce){[data-mcc-anim]{animation:none!important}[data-strip-it],[data-strip-btn]{transition:none!important}}
`;

/** head-and-shoulders crop of a picture from its opaque bounding box (the posters of motion stickers have the figure at different heights: a fixed crop showed an empty circle). Cached per url. */
type Crop = { w: number; l: number; t: number };
const crops = new Map<string, Crop>();
const DEFAULT_CROP: Crop = { w: 178, l: -39, t: -3 };
function useHeadCrop(url: string): Crop {
  const [c, setC] = useState<Crop>(crops.get(url) ?? DEFAULT_CROP);
  useEffect(() => {
    const hit = crops.get(url);
    if (hit) { setC(hit); return; }
    if (!url) return;
    let dead = false;
    const im = new Image();
    im.onload = () => {
      try {
        const cv = document.createElement('canvas');
        const W = 64;
        const H = Math.max(1, Math.round((im.naturalHeight / im.naturalWidth) * W));
        cv.width = W; cv.height = H;
        const g = cv.getContext('2d', { willReadFrequently: true });
        if (!g) return;
        g.drawImage(im, 0, 0, W, H);
        const d = g.getImageData(0, 0, W, H).data;
        let x0 = W, x1 = 0, y0 = H, y1 = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 <= x0 || y1 <= y0) return;
        // a square of 0.42 x the figure's height, centred on it, from the top of the figure (all in fractions of the picture's width)
        const bh = (y1 - y0 + 1) / W;
        const S = Math.max(0.3, 0.42 * bh);
        const cx = (x0 + x1 + 1) / 2 / W;
        const r: Crop = { w: 100 / S, l: -((cx - S / 2) / S) * 100, t: -((y0 / W) / S) * 100 - 2 };
        crops.set(url, r);
        if (!dead) setC(r);
      } catch { /* the default crop stays */ }
    };
    im.src = url;
    return () => { dead = true; };
  }, [url]);
  return c;
}

/** a round sticker: the picture cropped to head and shoulders, flat cream edge */
function Medal({ slot, size, chibi, edge = 4, style, play }: { slot: StickerSlot | null; size: number; chibi: string; edge?: number; style?: React.CSSProperties; /** loop the motion sticker's sheet here (the sticker over the mic while the mic is held) */ play?: boolean }) {
  const motion = slot?.kind === 'motion';
  const cv = useRef<HTMLCanvasElement>(null);
  const m = slot?.motion;
  const crop = useHeadCrop(slot?.still.url ?? chibi);
  useEffect(() => {
    if (!play || !m) return;
    let raf = 0;
    let dead = false;
    let im: HTMLImageElement | null = null;
    void loadSheet(m.url).then((x) => { im = x; });
    const t0 = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const c = cv.current;
      const g = c?.getContext('2d');
      if (!c || !g || !im || dead) return;
      if (c.width !== m.cellW) { c.width = m.cellW; c.height = m.cellH; }
      const { frame } = motionClock({ ...m, loop: true }, performance.now() - t0);
      g.clearRect(0, 0, m.cellW, m.cellH);
      g.drawImage(im, (frame % m.cols) * m.cellW, Math.floor(frame / m.cols) * m.cellH, m.cellW, m.cellH, 0, 0, m.cellW, m.cellH);
    };
    raf = requestAnimationFrame(loop);
    return () => { dead = true; cancelAnimationFrame(raf); };
  }, [play, m]);
  const src = slot?.still.url ?? chibi;
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', border: `${edge}px solid ${CREAM}`, boxShadow: `0 0 0 2px ${NIGHT}`, background: '#f3e4c2', position: 'relative', boxSizing: 'border-box', flex: 'none', ...style }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" loading="lazy" decoding="async" draggable={false} style={{ position: 'absolute', width: `${crop.w}%`, left: `${crop.l}%`, top: `${crop.t}%`, maxWidth: 'none', pointerEvents: 'none' }} />
      {play && m && <canvas ref={cv} data-medal-canvas style={{ position: 'absolute', width: `${crop.w}%`, left: `${crop.l}%`, top: `${crop.t}%`, maxWidth: 'none', pointerEvents: 'none' }} />}
      {motion && !play && <span data-motion-mark style={{ position: 'absolute', right: '6%', bottom: '6%', width: '32%', height: '32%', borderRadius: '50%', background: NIGHT, border: `2px solid ${CREAM}`, display: 'grid', placeItems: 'center' }}><svg width="55%" height="55%" viewBox="0 0 10 10"><path d="M2.5 1 L9 5 L2.5 9 Z" fill={CREAM} /></svg></span>}
    </div>
  );
}

export type ComposerProps = {
  layout: Layout;
  w: number;
  h: number;
  /** YOUR stickers; null = your chibi's head for the 8 slots */
  pack: StickerPack | null;
  sel: string;
  setSel: (id: string, from: 'arc' | 'slide' | 'strip') => void;
  /** no stickers at all (a chat with no pack, e.g. the Bati lab): no arc, no strip */
  noStickers?: boolean;
  kb: boolean;
  setKb: (v: boolean) => void;
  text: string;
  setText: (t: string) => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  /** the keyboard field grew by this many px (0 = one line): the stage makes that much room */
  onBarExtra?: (n: number) => void;
  onSendText: () => void;
  /** keyboard strip: the sticker that starts at the caret / the first one */
  onStripPick: (id: string) => void;
  /** which strip sticker is outlined in the keyboard */
  strip: { chosen: string | null };
  segments: { text: string; slot: string }[];
  talking: boolean;
  /** the talk was ended by sliding up: the cancel band is armed */
  cancelling: boolean;
  onTalkStart: () => void;
  onTalkEnd: (cancel: boolean) => void;
  /** mic input style (setting): hold / tap / both */
  micStyle?: MicStyle;
  /** the words so far (any change = something was heard: the silence timer restarts) */
  liveText?: string;
  /** extra round buttons left of the mic (the Bluena button, the device-files button) */
  leftTools?: React.ReactNode;
  /** the duo chat shows the phone items as its own draft (above the stickers); the old tray is hidden */
  hideAttachTray?: boolean;
  /** the mic cannot be used here (no support / refused): the button stays, a press shows why via onBlocked */
  micBlocked: boolean;
  onBlocked: () => void;
  hint: boolean;
  calm: boolean;
  /** the round Bluena button just LEFT of the mic (owner 12/21; same place in the friend chat and the Bati chat); opens the Bluena picker */
  onBluena?: () => void;
  /** a smaller sticker tray (see composerMetrics) */
  compactTray?: boolean;
  /** ring the keyboard button (the mic cannot be used: the keyboard is the alternative) */
  kbHighlight?: boolean;
  /** a counter: each change plays one tiny pulse on the Bluena button (a new version arrived) */
  bluenaPulse?: number;
  /** the phone button (pictures / videos from the phone) just left of Bluena + the tray above the composer; omit = no button */
  attach?: AttachApi;
  children?: React.ReactNode;
};

export function Composer(p: ComposerProps) {
  const [fieldH, setFieldH] = useState(FIELD_MIN);
  const extra = p.kb ? fieldExtra(fieldH) : 0;
  const m = composerMetrics(p.layout, p.w, p.h, p.kb, !!p.noStickers, p.segments.length > 0, !!p.compactTray, extra);
  const slots = useMemo(() => orderedSlots(p.pack), [p.pack]);
  const list: StickerSlot[] = useMemo(() => (slots.length ? slots : SLOT_NAMES.map((e, i) => ({ id: e, order: i, name: SLOT_JA[e], emotion: e, still: { kind: 'still' as const, url: '' } }))), [slots]);
  const selIdx = Math.max(0, list.findIndex((s) => s.id === p.sel));
  const chibi = '/lab/chibi2d/e01.webp';
  const [pos, setPos] = useState(selIdx);
  const [dragging, setDragging] = useState(false);
  const posRef = useRef(pos);
  posRef.current = pos;
  const arcDrag = useRef<{ x: number; pos: number; moved: boolean } | null>(null);
  const micStyle = p.micStyle ?? 'both';
  const micCfg = useRef<MicCfg>({ ...MIC });
  const mic = useRef(createMicMode(micStyle, () => performance.now(), micCfg.current));
  const [latched, setLatched] = useState(false);
  const [micHeld, setMicHeld] = useState(false);
  const timer = useRef<number | null>(null);
  const [cancelArmed, setCancelArmed] = useState(false);
  const [pressing, setPressing] = useState(false);
  const clamp = (v: number) => Math.max(0, Math.min(list.length - 1, v));

  // the selection from outside (last used, the keyboard strip, a mark) turns the arc
  useEffect(() => { if (!arcDrag.current && Math.round(posRef.current) !== selIdx) setPos(selIdx); }, [selIdx]);

  // ---- the arc's swipe
  const arcDown = (e: React.PointerEvent) => {
    if (p.talking && !latched) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    arcDrag.current = { x: e.clientX, pos: posRef.current, moved: false };
    setDragging(true);
  };
  const arcMove = (e: React.PointerEvent) => {
    const d = arcDrag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 6) d.moved = true;
    if (d.moved) setPos(clamp(d.pos - dx / m.step));
  };
  const arcUp = (e: React.PointerEvent) => {
    const d = arcDrag.current;
    arcDrag.current = null;
    setDragging(false);
    if (!d) return;
    let i = Math.round(posRef.current);
    if (!d.moved) {
      // a tap: the sticker under the finger comes to the centre
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const off = (e.clientX - (r.left + r.width / 2)) / m.step;
      i = clamp(Math.round(posRef.current + off));
    }
    i = clamp(i);
    setPos(i);
    p.setSel(list[i].id, 'arc');
  };

  // ---- the mic: hold (press, release sends, slide up cancels) and tap (start, tap again sends) on one button (lib/moonchat/micMode.ts)
  const cancelDy = -(m.mic / 2 + m.arcH + 16);
  const feed = (evs: MicEvent[]) => {
    for (const ev of evs) {
      if (ev.type === 'start') { setPressing(true); setLatched(ev.style === 'tap'); p.onTalkStart(); }
      else if (ev.type === 'step') {
        // sliding right brings the previous sticker over the mic (the arc follows the finger); only in hold mode
        const i = clamp(Math.round(posRef.current) - ev.delta);
        setPos(i);
        p.setSel(list[i].id, 'slide');
      } else if (ev.type === 'zone') setCancelArmed(ev.cancel);
      else if (ev.type === 'stop') { setPressing(false); setLatched(false); setCancelArmed(false); p.onTalkEnd(!ev.send); }
      else if (ev.type === 'hint') p.onBlocked();
    }
  };
  useEffect(() => { mic.current.style = micStyle; }, [micStyle]);
  micCfg.current.cancelDy = cancelDy;
  const micDown = (e: React.PointerEvent) => {
    if (p.micBlocked) { p.onBlocked(); return; }
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setMicHeld(true);
    feed(mic.current.down(e.clientX, e.clientY));
    if (timer.current) clearTimeout(timer.current);
    timer.current = window.setTimeout(() => feed(mic.current.tick()), MIC.tapMs + 5);
  };
  const micMove = (e: React.PointerEvent) => feed(mic.current.move(e.clientX, e.clientY));
  const micUp = () => { setMicHeld(false); if (timer.current) clearTimeout(timer.current); feed(mic.current.up()); };
  const micCancel = () => { setMicHeld(false); if (timer.current) clearTimeout(timer.current); feed(mic.current.pointerCancel()); };
  const cancelTake = () => feed(mic.current.cancelTake());
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  // the take ended by itself (denied, recogniser failed, capped): the machine goes idle
  useEffect(() => { if ((pressing || latched) && !p.talking) { mic.current.ended(); setPressing(false); setLatched(false); setCancelArmed(false); } }, [p.talking, pressing, latched]);
  // silence / length: a clock while a take is on
  useEffect(() => {
    if (!pressing) return;
    const iv = window.setInterval(() => feed(mic.current.tick()), 250);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pressing]);
  useEffect(() => { mic.current.heard(); }, [p.liveText]);
  // the app goes to the background: stop and throw the take away
  useEffect(() => {
    const off = () => { if (document.hidden) feed(mic.current.background()); };
    const off2 = () => feed(mic.current.background());
    document.addEventListener('visibilitychange', off);
    window.addEventListener('pagehide', off2);
    return () => { document.removeEventListener('visibilitychange', off); window.removeEventListener('pagehide', off2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const arcMode = p.layout === 'arc' && !p.kb && !p.noStickers;
  const micCx = p.w / 2;
  const speaking = p.talking && !p.calm;

  // sticker geometry on the arc: offset o (fractional) from the centre
  const geo = (o: number) => {
    const a = Math.abs(o);
    const size = a <= 1 ? m.center + (MIN_HIT + 6 - m.center) * a : Math.max(46, MIN_HIT + 6 - (a - 1) * 8);
    return { x: o * m.step * (a > 1 ? 1 : 1) + Math.sign(o) * Math.min(a, 1) * (m.center - 64) * 0.5, y: a * a * (m.arcH - m.center < 10 ? 6 : 14) + (a <= 1 ? (m.center - size) * 0.55 : 0), size, op: a > 3.2 ? 0 : a > 2.6 ? 0.4 : 1 };
  };
  const vis: { i: number; o: number }[] = [];
  for (let i = Math.max(0, Math.floor(pos - 3.3)); i <= Math.min(list.length - 1, Math.ceil(pos + 3.3)); i++) vis.push({ i, o: i - pos });

  const arcHalf = Math.min(p.w / 2 - 8, 3.4 * m.step + 60);
  // the arc through the sticker centres (container pixels), and the stickers on it now: what the painted frame is drawn along
  const arcLine = Array.from({ length: 29 }, (_, k) => { const o = -3.5 + k * 0.25; const g = geo(o); return { x: arcHalf + g.x, y: g.y + g.size / 2 }; });
  const arcItems = vis.map(({ o }) => { const g = geo(o); return { x: arcHalf + g.x, y: g.y + g.size / 2, size: g.size, o }; });
  const arcState: ArcState = cancelArmed ? 'cancel' : p.talking ? 'hold' : dragging ? 'swipe' : 'idle';

  // keyboard / split strip: the chosen sticker is bigger, raised and ringed with paint; the rest are calmer (see lib/moonchat/stripSel)
  const chosenId = p.kb ? p.strip.chosen : p.sel;
  const chosenIdx = list.findIndex((s) => s.id === chosenId);
  const stripScroll = useRef<HTMLDivElement>(null);
  const stripSeen = useRef(false);
  useEffect(() => {
    const el = stripScroll.current;
    if (!el || chosenIdx < 0) return;
    const left = scrollToChosen(chosenIdx, list.length, el.clientWidth, el.scrollLeft);
    if (Math.abs(left - el.scrollLeft) > 0.5) el.scrollTo({ left, behavior: stripSeen.current ? 'smooth' : 'auto' });
    stripSeen.current = true;
  }, [chosenIdx, list.length, p.kb, p.layout]);
  // ---- keyboard carousel: on the right, the centre sticker = the chosen one (big, painted ring), neighbours half visible; swipe sideways, it snaps (lib/moonchat/stripSel)
  const [kpos, setKpos] = useState(Math.max(0, chosenIdx));
  const [kdrag, setKdrag] = useState(false);
  const kposRef = useRef(kpos);
  kposRef.current = kpos;
  const kd = useRef<{ x: number; pos: number; moved: boolean; s: { x: number; t: number }[] } | null>(null);
  useEffect(() => { if (!kd.current && chosenIdx >= 0 && nearestIdx(kposRef.current, list.length) !== chosenIdx) setKpos(chosenIdx); }, [chosenIdx, list.length]);
  // the tools (phone | Bluena | mic) sit left of the carousel on the same row: the window is scaled down on narrow phones so both fit; a short screen scales it down a little more
  const toolBtn = p.w < 400 ? 44 : 48;
  const toolsN = (p.attach ? 1 : 0) + (p.onBluena ? 1 : 0) + 1;
  const toolsW = toolsN * toolBtn + (toolsN - 1) * KB_TGAP;
  const kbSide = Math.max(KB_SIDE, (p.w - 760) / 2); // the keyboard rows: wide screens keep them centred in at most 760 px
  const widthSc = carWidthScale(p.w, CAR_W, toolsW, KB_SIDE, KB_TGAP);
  const carSc = widthSc * (isShortScreen(p.h) ? CAR_SMALL : 1);
  const kDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    kd.current = { x: e.clientX, pos: kposRef.current, moved: false, s: [{ x: e.clientX, t: performance.now() }] };
    setKdrag(true);
  };
  const kMove = (e: React.PointerEvent) => {
    const d = kd.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > CAR_SLOP) d.moved = true;
    d.s.push({ x: e.clientX, t: performance.now() });
    if (d.s.length > 6) d.s.shift();
    if (d.moved) setKpos(dragPos(d.pos, dx, list.length, carSc));
  };
  const kUp = (e: React.PointerEvent) => {
    const d = kd.current;
    kd.current = null;
    setKdrag(false);
    if (!d) return;
    let i: number;
    if (!d.moved) {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      i = tapIdx(kposRef.current, e.clientX - (r.left + r.width / 2), list.length, carSc);
    } else {
      const a = d.s[0], b = d.s[d.s.length - 1];
      const dt = Math.max(16, b.t - a.t);
      const v = e.type === 'pointercancel' || performance.now() - b.t > 90 ? 0 : -((b.x - a.x) / dt) * 1000 / (CAR_NEAR * carSc); // places per second
      i = settleIdx(kposRef.current, v, list.length);
    }
    setKpos(i);
    if (list[i]) p.onStripPick(list[i].id);
  };
  const carEl = (
    <div data-carousel data-kdrag={kdrag ? 1 : 0} onPointerDown={kDown} onPointerMove={kMove} onPointerUp={kUp} onPointerCancel={kUp} style={{ position: 'relative', flex: 'none', width: Math.round(CAR_W * widthSc), height: carRowH(p.h), touchAction: 'none', cursor: 'grab', userSelect: 'none', WebkitUserSelect: 'none', overflow: 'hidden', maskImage: 'linear-gradient(90deg, transparent 0, #000 5%, #000 95%, transparent 100%)', WebkitMaskImage: 'linear-gradient(90deg, transparent 0, #000 5%, #000 95%, transparent 100%)' }}>
      <div style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: CAR_W, marginLeft: -CAR_W / 2, transform: `scale(${carSc})`, transformOrigin: '50% 50%' }}>
      {list.map((s, i) => {
        const o = i - kpos;
        if (Math.abs(o) > 3) return null;
        const center = i === nearestIdx(kpos, list.length);
        const sc = carScale(o);
        return (
          <div key={s.id} data-slot={s.id} data-chosen={chosenId === s.id ? 1 : 0} data-center={center ? 1 : 0} data-car-it role="button" aria-label={s.name ?? s.id} aria-pressed={chosenId === s.id} title={s.name ?? SLOT_JA[s.emotion ?? 'neutral']} style={{ position: 'absolute', left: `calc(50% + ${carX(o)}px)`, top: '50%', width: STRIP_TAP, height: STRIP_TAP, marginLeft: -STRIP_TAP / 2, marginTop: -STRIP_TAP / 2 - (center ? STRIP_RAISE : 0), transform: `scale(${sc})`, opacity: carOpacity(o), filter: center ? undefined : 'saturate(.8)', zIndex: center ? 2 : 1, transition: kdrag ? 'none' : 'left 260ms cubic-bezier(.3,.8,.3,1), transform 260ms cubic-bezier(.3,.8,.3,1), opacity 200ms, margin 200ms' }}>
            <Medal slot={s.still.url ? s : null} size={STRIP_TAP} chibi={chibi} edge={2} />
            {center && (
              <svg key={`r${s.id}`} data-strip-ring aria-hidden viewBox="0 0 100 100" width={STRIP_TAP * 1.2} height={STRIP_TAP * 1.2} style={{ position: 'absolute', left: -STRIP_TAP * 0.1, top: -STRIP_TAP * 0.1, pointerEvents: 'none', overflow: 'visible' }}>
                <g data-mcc-anim style={{ transformOrigin: '50px 50px', animation: 'mcs-pop 320ms cubic-bezier(.3,.8,.3,1) both' }}>
                  <path d={blobPath(11, 46.5, 0.03)} fill="none" stroke={INK} strokeWidth="10.5" strokeLinejoin="round" />
                  <path d={blobPath(11, 46.5, 0.03)} fill="none" stroke={PAINT} strokeWidth="6.5" strokeLinejoin="round" strokeLinecap="round" strokeDasharray="268 7" />
                </g>
              </svg>
            )}
          </div>
        );
      })}
      </div>
    </div>
  );
  const stripEl = (
    <div data-strip style={{ position: 'absolute', left: kbSide, right: kbSide, bottom: p.kb ? KB_BAR + KB_GAP : 14 + m.mic + 8, height: STRIP_H, display: 'flex', alignItems: 'center', gap: 8 }}>
      <div ref={stripScroll} data-strip-scroll style={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', gap: STRIP_GAP, overflowX: 'auto', overflowY: 'hidden', alignItems: 'center', padding: `${STRIP_PAD}px ${STRIP_PAD}px`, WebkitOverflowScrolling: 'touch' }}>
        {list.map((s) => {
          const chosen = chosenId === s.id;
          const w = slotWidth(chosen);
          return (
            <button key={s.id} data-slot={s.id} data-chosen={chosen ? 1 : 0} data-strip-btn title={s.name ?? SLOT_JA[s.emotion ?? 'neutral']} aria-label={s.name ?? s.id} aria-pressed={chosen} onClick={() => (p.kb ? p.onStripPick(s.id) : p.setSel(s.id, 'strip'))} style={{ flex: 'none', width: w, height: chosen ? STRIP_SEL_SLOT : STRIP_TAP, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', borderRadius: '50%', position: 'relative', display: 'grid', placeItems: 'center', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent', zIndex: chosen ? 2 : 1, transition: 'width 220ms cubic-bezier(.3,.8,.3,1), height 220ms cubic-bezier(.3,.8,.3,1)' }}>
              <span data-strip-it style={{ display: 'block', width: STRIP_TAP, height: STRIP_TAP, transform: chosen ? `translateY(-${STRIP_RAISE}px) scale(${STRIP_SEL_SCALE})` : `scale(${STRIP_REST_SCALE})`, opacity: chosen ? 1 : 0.78, transition: 'transform 240ms cubic-bezier(.3,.8,.3,1), opacity 200ms', filter: chosen ? undefined : 'saturate(.8)' }}>
                <Medal slot={s.still.url ? s : null} size={STRIP_TAP} chibi={chibi} edge={2} />
              </span>
              {chosen && (
                <svg data-strip-ring aria-hidden viewBox="0 0 100 100" width={STRIP_SEL_SLOT} height={STRIP_SEL_SLOT} style={{ position: 'absolute', left: (w - STRIP_SEL_SLOT) / 2, top: 0, pointerEvents: 'none', transform: `translateY(-${STRIP_RAISE}px)`, overflow: 'visible' }}>
                  <g data-mcc-anim style={{ transformOrigin: '50px 50px', animation: 'mcs-pop 320ms cubic-bezier(.3,.8,.3,1) both' }}>
                    <path d={blobPath(11, 46.5, 0.03)} fill="none" stroke={INK} strokeWidth="10.5" strokeLinejoin="round" />
                    <path d={blobPath(11, 46.5, 0.03)} fill="none" stroke={PAINT} strokeWidth="6.5" strokeLinejoin="round" strokeLinecap="round" strokeDasharray="268 7" />
                  </g>
                </svg>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  const reset: React.CSSProperties = { border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' };
  const [kbDown, setKbDown] = useState(false);
  // the field grows with its text (lib/moonchat/fieldGrow): measure with height auto, then set; tell the stage how much room it needs
  useLayoutEffect(() => {
    const ta = p.inputRef.current;
    if (!p.kb || !ta) return;
    ta.style.height = 'auto';
    const h = fieldHeight(ta.scrollHeight, maxLinesFor(p.h));
    ta.style.height = `${h}px`;
    setFieldH((o) => (o === h ? o : h));
  }, [p.text, p.kb, p.w, p.h, p.inputRef]);
  const onBarExtra = p.onBarExtra;
  useEffect(() => { onBarExtra?.(p.kb ? fieldExtra(fieldH) : 0); }, [fieldH, p.kb, onBarExtra]);
  // the row: phone | Bluena | mic | keyboard, mic centred; narrow phones (< 400 px) get 56 px buttons, 8 px gaps and a slightly smaller mic
  const narrow = p.w < 400;
  const bw = narrow ? 56 : 64;
  const gap = narrow ? 8 : 12;
  const micSize = narrow ? Math.min(m.mic + 8, 92) : m.mic + 8;
  const rowBottom = (size: number) => 14 + m.mic / 2 - size / 2;
  const rowBtn = p.w < 400 ? 44 : 48; // the keyboard row's buttons: one ring size for phone, Bluena and mic
  const slot1 = micCx - micSize / 2 - gap - bw; // the slot left of the mic (Bluena; とりけし while a take is latched)
  const slot2 = slot1 - gap - bw; // the slot left of that (the phone)
  const kbBtn = (
    <button data-kb aria-label="キーボード" onClick={() => p.setKb(!p.kb)} onPointerDown={() => setKbDown(true)} onPointerUp={() => setKbDown(false)} onPointerLeave={() => setKbDown(false)} onPointerCancel={() => setKbDown(false)} style={{ ...reset, position: 'absolute', left: micCx + micSize / 2 + gap, bottom: rowBottom(bw), width: bw, height: bw, zIndex: 6 }}>
      {p.kbHighlight && <span data-kb-hint aria-hidden style={{ position: 'absolute', inset: -2, borderRadius: '50%', border: '4px solid #ffd67a', outline: '2px solid #1d1633', pointerEvents: 'none' }} />}
      <BtnArt kind="kb" size={bw} glyph={kbGlyph} state={kbDown ? 'pressed' : 'idle'} calm={p.calm} />
    </button>
  );
  const micState: BtnState = p.micBlocked ? 'disabled' : pressing ? 'listening' : micHeld ? 'pressed' : 'idle';
  const bluenaBtn = p.onBluena ? <BluenaButton onClick={p.onBluena} pulse={p.bluenaPulse} calm={p.calm} size={bw} style={{ position: 'absolute', left: slot1, bottom: rowBottom(bw), zIndex: 6 }} /> : null;
  const fileIn = useRef<HTMLInputElement>(null);
  const [phoneDown, setPhoneDown] = useState(false);
  const phoneBtn = p.attach ? (
    <button data-phone-btn aria-label="スマホから えらぶ" onClick={() => fileIn.current?.click()} onPointerDown={() => setPhoneDown(true)} onPointerUp={() => setPhoneDown(false)} onPointerLeave={() => setPhoneDown(false)} onPointerCancel={() => setPhoneDown(false)} style={{ ...reset, position: 'absolute', left: p.onBluena ? slot2 : slot1, bottom: rowBottom(bw), width: bw, height: bw, zIndex: 6 }}>
      <BtnArt kind="phone" size={bw} glyph={phoneGlyph} state={phoneDown ? 'pressed' : 'idle'} calm={p.calm} />
    </button>
  ) : null;
  const micBtn = (
    <button data-mic data-holding={pressing ? 1 : 0} data-latched={latched ? 1 : 0} data-listening={pressing ? 1 : 0} aria-label={latched ? 'おくる' : 'はなす'} onPointerDown={micDown} onPointerMove={micMove} onPointerUp={micUp} onPointerCancel={micCancel} onContextMenu={(e) => e.preventDefault()} style={{ ...reset, position: 'absolute', left: micCx - micSize / 2, bottom: rowBottom(micSize), width: micSize, height: micSize, touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', zIndex: 5 }}>
      <BtnArt kind="mic" size={micSize} glyph={micGlyph(latched)} state={micState} calm={p.calm} />
      {p.micBlocked && <svg style={{ position: 'absolute', left: micSize * 0.1, top: micSize * 0.1 }} width={micSize * 0.8} height={micSize * 0.8} viewBox="0 0 24 24"><path d="M3.2 3.4 C9 9.4 15 15.6 20.8 20.6" stroke={PAINT} strokeWidth="2.6" strokeLinecap="round" fill="none" /></svg>}
    </button>
  );
  const cancelBtn = latched ? (
    <button data-mic-cancel aria-label="とりけし" onClick={cancelTake} style={{ ...reset, position: 'absolute', left: slot1, bottom: rowBottom(bw), width: bw, height: bw, zIndex: 6 }}>
      <BtnArt kind="cancel" size={bw} glyph={crossGlyph} label="とりけし" calm={p.calm} />
    </button>
  ) : null;

  return (
    <div data-composer={p.layout} data-kb={p.kb ? 1 : 0} data-talking={p.talking ? 1 : 0} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', fontFamily: FONT, color: CREAM, zIndex: 7 }}>
      <style>{CSS}</style>
      <div data-mcc-ui style={{ pointerEvents: 'none', position: 'absolute', inset: 0, transform: p.kb ? undefined : 'translateY(calc(-1 * env(safe-area-inset-bottom, 0px)))' }}>
        {p.kb ? (
          <>
            {p.segments.length > 0 && (
              <div data-segments style={{ position: 'absolute', left: kbSide, right: kbSide, bottom: KB_BAR + extra + KB_GAP + (p.noStickers ? 0 : carRowH(p.h)), height: 34, display: 'flex', gap: 6, alignItems: 'center', overflowX: 'auto', fontSize: 14 }}>
                {p.segments.map((s, i) => (
                  <span key={i} style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 4, background: '#1d1633cc', border: `2px solid ${CREAM}55`, borderRadius: 999, padding: '2px 10px 2px 3px' }}>
                    <Medal slot={list.find((l) => l.id === s.slot) ?? null} size={24} chibi={chibi} edge={1} />{s.text || '…'}
                  </span>
                ))}
              </div>
            )}
            {/* the upper row: the tools (phone | Bluena | mic, the same order as the voice row) at the left, the 5-sticker carousel at the right */}
            <div data-kbrow style={{ position: 'absolute', left: kbSide, right: kbSide, bottom: KB_BAR + extra + KB_GAP, height: p.noStickers ? toolBtn : carRowH(p.h), display: 'flex', alignItems: 'center', justifyContent: 'space-between', pointerEvents: 'none' }}>
              <div data-tools style={{ display: 'flex', gap: KB_TGAP, alignItems: 'center', pointerEvents: 'auto' }}>
                {p.attach && <button data-phone-btn aria-label="スマホから えらぶ" onClick={() => fileIn.current?.click()} style={{ ...reset, width: toolBtn, height: toolBtn, flex: 'none' }}><BtnArt kind="phone" size={toolBtn} glyph={phoneGlyph} calm={p.calm} /></button>}
                {p.onBluena && <BluenaButton onClick={p.onBluena} pulse={p.bluenaPulse} calm={p.calm} size={toolBtn} />}
                <button data-mic-back aria-label="はなす" onClick={() => p.setKb(false)} style={{ ...reset, width: toolBtn, height: toolBtn, flex: 'none' }}><BtnArt kind="mic" size={toolBtn} glyph={micGlyph(false)} calm={p.calm} /></button>
              </div>
              {!p.noStickers && <div style={{ pointerEvents: 'auto' }}>{carEl}</div>}
            </div>
            {/* the lower row: the field over the whole width (it grows with its text, up to 4 lines) and the send button at the right end, bottom aligned */}
            <div data-textbar style={{ position: 'absolute', left: kbSide, right: kbSide, bottom: 0, display: 'flex', gap: KB_TGAP, alignItems: 'flex-end', paddingTop: 4, paddingBottom: 'max(6px, env(safe-area-inset-bottom))' }}>
              <BrushPlate seed={7} fill="#fff6de" line={NIGHT} r={22} data-chat-field="" style={{ flex: 1, minWidth: 0, height: fieldH }}>
                <textarea ref={p.inputRef} data-chat-input rows={1} enterKeyHint="send" value={p.text} maxLength={2000} onChange={(e) => p.setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); p.onSendText(); } }} style={{ display: 'block', width: '100%', height: fieldH, boxSizing: 'border-box', fontSize: 17, lineHeight: `${FIELD_LINE}px`, padding: `${FIELD_PAD_V}px 18px`, border: 'none', background: 'transparent', color: NIGHT, caretColor: NIGHT, fontFamily: FONT, outline: 'none', resize: 'none', overflowY: fieldH >= FIELD_MIN + FIELD_LINE * (maxLinesFor(p.h) - 1) ? 'auto' : 'hidden' }} />
              </BrushPlate>
              <button data-chat-send data-active={p.text.trim() ? 1 : 0} aria-label="おくる" disabled={!p.text.trim()} onClick={p.onSendText} style={{ ...reset, width: rowBtn, height: rowBtn, flex: 'none', cursor: p.text.trim() ? 'pointer' : 'default' }}><BtnArt kind="send" size={rowBtn} glyph={planeGlyph} state={p.text.trim() ? 'idle' : 'disabled'} calm={p.calm} /></button>
            </div>
          </>
        ) : (
          <>
            {p.layout === 'split' && !p.noStickers && stripEl}
            {arcMode && (
              <div data-arc data-active={dragging || p.talking ? 1 : 0} onPointerDown={arcDown} onPointerMove={arcMove} onPointerUp={arcUp} onPointerCancel={arcUp} style={{ position: 'absolute', left: micCx - arcHalf, width: 2 * arcHalf, bottom: 14 + m.mic + 8, height: m.arcH, touchAction: 'none', cursor: 'grab', userSelect: 'none' }}>
                <ArcFrame w={2 * arcHalf} h={m.arcH} line={arcLine} items={arcItems} state={arcState} active={dragging || p.talking} />
                {vis.map(({ i, o }) => {
                  const g = geo(o);
                  const s = list[i];
                  const center = Math.abs(o) < 0.5;
                  return (
                    <div key={s.id} data-arc-slot={s.id} data-center={center ? 1 : 0} style={{ position: 'absolute', left: `calc(50% + ${g.x}px)`, top: g.y, width: g.size, height: g.size, marginLeft: -g.size / 2, opacity: g.op, transition: dragging ? 'none' : 'left 220ms cubic-bezier(.3,.8,.3,1), top 220ms, width 220ms, height 220ms, margin 220ms, opacity 220ms' }}>
                      <div data-mcc-anim style={{ width: '100%', height: '100%', animation: center && speaking ? 'mcc-bob .55s ease-in-out infinite' : undefined, position: 'relative' }}>
                        {center && speaking && [0, 1].map((k) => <span key={k} data-mcc-anim style={{ position: 'absolute', inset: -4, borderRadius: '50%', border: `3px solid ${CREAM}`, animation: `mcc-ring 1.1s ease-out ${k * 0.55}s infinite`, pointerEvents: 'none' }} />)}
                        <Medal slot={s.still.url ? s : null} size={g.size} chibi={chibi} edge={center ? 5 : 3} play={center && speaking} style={{ outline: center ? `3px solid ${NIGHT}` : undefined }} />
                        {center && speaking && [[-12, 8], [g.size - 4, 2], [g.size * 0.8, g.size - 10]].map(([x, y], k) => <svg key={k} data-mcc-anim width="14" height="14" viewBox="-7 -7 14 14" style={{ position: 'absolute', left: x, top: y, animation: `mcc-dab .8s ease-in-out ${k * 0.25}s infinite`, pointerEvents: 'none' }}><path d="M0 -6 L2 -2 L6 0 L2 2 L0 6 L-2 2 L-6 0 L-2 -2 Z" fill="#fff" /></svg>)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {p.talking && arcMode && (
              <div data-cancel-cloud onClick={latched ? cancelTake : undefined} style={{ position: 'absolute', left: micCx - 120, bottom: 14 + m.mic + 8 + m.arcH + 8, cursor: latched ? 'pointer' : undefined }}><CancelCloud w={240} armed={cancelArmed} /></div>
            )}
                        {cancelBtn}
            {!latched && bluenaBtn}
            {!latched && phoneBtn}
            {p.leftTools}
            {micBtn}
            {kbBtn}
          </>
        )}
      </div>
            {p.attach && <input ref={fileIn} data-phone-input type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { void p.attach?.files(e.target.files); e.target.value = ''; }} />}
      {p.attach && !p.talking && !p.hideAttachTray && <AttachTrayView a={p.attach} bottom={p.kb ? m.bottom + 6 : m.bottom + 8} />}
      {p.children}
    </div>
  );
}
