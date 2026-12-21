'use client';

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createHold, HOLD } from '@/lib/moonchat/hold';
import { loadSheet, motionClock } from '@/lib/moonchat/motionPlayer';
import { SLOT_JA, SLOT_NAMES, orderedSlots, type StickerPack, type StickerSlot } from '@/lib/moonchat/stickers';
import { FONT } from './TypeLine';
import { ArcFrame, CancelCloud, type ArcState } from './ArcFrame';
import { BluenaButton } from './BluenaButton';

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
export type StickerMode = 'manual' | 'auto' | 'plain';
export const MODE_JA: Record<StickerMode, string> = { manual: '自分で', auto: '自動', plain: 'ふつう' };
export const MODES: StickerMode[] = ['manual', 'auto', 'plain'];

export type Metrics = { bottom: number; mic: number; center: number; arcH: number; step: number };
export function composerMetrics(layout: Layout, w: number, h: number, kb: boolean, mode: StickerMode, segments = false): Metrics {
  const small = h < 640;
  const mic = small ? 80 : 96;
  const center = small ? 88 : 108;
  const arcH = center + 40;
  const step = w < 360 ? 62 : w < 760 ? 72 : 96;
  const strip = mode === 'plain' ? 0 : 58;
  const bottom = kb ? 64 + strip + (segments ? 38 : 0) + 10 : layout === 'arc' ? 14 + mic + 8 + (mode === 'plain' ? 0 : arcH) : 14 + mic + 8 + strip;
  return { bottom, mic, center, arcH, step };
}

const CSS = `
@keyframes mcc-ring{0%{transform:scale(.9);opacity:.9}100%{transform:scale(1.75);opacity:0}}
@keyframes mcc-bob{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-6px) scale(1.04)}}
@keyframes mcc-dab{0%,100%{opacity:0;transform:scale(.3)}50%{opacity:1;transform:scale(1)}}
@media (prefers-reduced-motion: reduce){[data-mcc-anim]{animation:none!important}}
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
  mode: StickerMode;
  setMode: (m: StickerMode) => void;
  kb: boolean;
  setKb: (v: boolean) => void;
  text: string;
  setText: (t: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  onSendText: () => void;
  /** keyboard strip: the sticker that starts at the caret / the first one */
  onStripPick: (id: string) => void;
  /** which strip sticker is outlined in the keyboard (the auto one, a pick, or the manual selection) */
  strip: { chosen: string | null; auto: string | null };
  segments: { text: string; slot: string }[];
  talking: boolean;
  /** the talk was ended by sliding up: the cancel band is armed */
  cancelling: boolean;
  onTalkStart: () => void;
  onTalkEnd: (cancel: boolean) => void;
  /** the mic cannot be used here (no support / refused): the button stays, a press shows why via onBlocked */
  micBlocked: boolean;
  onBlocked: () => void;
  hint: boolean;
  calm: boolean;
  onPicToggle: () => void;
  /** the round Bluena button just LEFT of the mic (owner 12/21; same place in the friend chat and the Bati chat); opens the Bluena picker */
  onBluena?: () => void;
  /** no image button in the keyboard row (the Bati chat) */
  hidePic?: boolean;
  children?: React.ReactNode;
};

export function Composer(p: ComposerProps) {
  const m = composerMetrics(p.layout, p.w, p.h, p.kb, p.mode, p.segments.length > 0);
  const slots = useMemo(() => orderedSlots(p.pack), [p.pack]);
  const list: StickerSlot[] = useMemo(() => (slots.length ? slots : SLOT_NAMES.map((e, i) => ({ id: e, order: i, name: SLOT_JA[e], emotion: e, still: { kind: 'still' as const, url: '' } }))), [slots]);
  const selIdx = Math.max(0, list.findIndex((s) => s.id === p.sel));
  const chibi = '/lab/chibi2d/e01.webp';
  const [pos, setPos] = useState(selIdx);
  const [dragging, setDragging] = useState(false);
  const posRef = useRef(pos);
  posRef.current = pos;
  const arcDrag = useRef<{ x: number; pos: number; moved: boolean } | null>(null);
  const hold = useRef(createHold());
  const timer = useRef<number | null>(null);
  const [cancelArmed, setCancelArmed] = useState(false);
  const [pressing, setPressing] = useState(false);
  const clamp = (v: number) => Math.max(0, Math.min(list.length - 1, v));

  // the selection from outside (last used, the keyboard strip, a mark) turns the arc
  useEffect(() => { if (!arcDrag.current && Math.round(posRef.current) !== selIdx) setPos(selIdx); }, [selIdx]);

  // ---- the arc's swipe
  const arcDown = (e: React.PointerEvent) => {
    if (p.talking) return;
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

  // ---- the mic's hold
  const cancelDy = -(m.mic / 2 + m.arcH + 16);
  const feed = (evs: ReturnType<typeof hold.current.down>) => {
    for (const ev of evs) {
      if (ev.type === 'hold') { setPressing(true); p.onTalkStart(); }
      else if (ev.type === 'step') {
        // sliding right brings the previous sticker over the mic (the arc follows the finger)
        const i = clamp(Math.round(posRef.current) - ev.delta);
        setPos(i);
        p.setSel(list[i].id, 'slide');
      } else if (ev.type === 'zone') setCancelArmed(ev.cancel);
      else if (ev.type === 'release') { setPressing(false); setCancelArmed(false); p.onTalkEnd(ev.cancelled); }
      else if (ev.type === 'tap') p.onBlocked();
    }
  };
  const micDown = (e: React.PointerEvent) => {
    if (p.micBlocked) { p.onBlocked(); return; }
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    hold.current = createHold({ ...HOLD, cancelDy });
    feed(hold.current.down(e.clientX, e.clientY, performance.now()));
    if (timer.current) clearTimeout(timer.current);
    timer.current = window.setTimeout(() => feed(hold.current.tick(performance.now())), HOLD.holdMs + 5);
  };
  const micMove = (e: React.PointerEvent) => feed(hold.current.move(e.clientX, e.clientY, performance.now()));
  const micUp = (e: React.PointerEvent) => { if (timer.current) clearTimeout(timer.current); feed(hold.current.up(performance.now())); void e; };
  const micCancel = () => { if (timer.current) clearTimeout(timer.current); feed(hold.current.abort()); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const arcMode = p.layout === 'arc' && !p.kb && p.mode !== 'plain';
  const micCx = p.w / 2;
  const speaking = p.talking && !p.calm;

  // sticker geometry on the arc: offset o (fractional) from the centre
  const geo = (o: number) => {
    const a = Math.abs(o);
    const size = a <= 1 ? m.center + (MIN_HIT + 6 - m.center) * a : Math.max(46, MIN_HIT + 6 - (a - 1) * 8);
    return { x: o * m.step * (a > 1 ? 1 : 1) + Math.sign(o) * Math.min(a, 1) * (m.center - 64) * 0.5, y: a * a * 14 + (a <= 1 ? (m.center - size) * 0.55 : 0), size, op: a > 3.2 ? 0 : a > 2.6 ? 0.4 : 1 };
  };
  const vis: { i: number; o: number }[] = [];
  for (let i = Math.max(0, Math.floor(pos - 3.3)); i <= Math.min(list.length - 1, Math.ceil(pos + 3.3)); i++) vis.push({ i, o: i - pos });

  const arcHalf = Math.min(p.w / 2 - 8, 3.4 * m.step + 60);
  // the arc through the sticker centres (container pixels), and the stickers on it now: what the painted frame is drawn along
  const arcLine = Array.from({ length: 29 }, (_, k) => { const o = -3.5 + k * 0.25; const g = geo(o); return { x: arcHalf + g.x, y: g.y + g.size / 2 }; });
  const arcItems = vis.map(({ o }) => { const g = geo(o); return { x: arcHalf + g.x, y: g.y + g.size / 2, size: g.size, o }; });
  const arcState: ArcState = cancelArmed ? 'cancel' : p.talking ? 'hold' : dragging ? 'swipe' : 'idle';

  const stripEl = (
    <div data-strip style={{ position: 'absolute', left: p.kb ? 14 : 14, right: 14, bottom: p.kb ? 64 + 6 : 14 + m.mic + 8, height: 58, display: 'flex', alignItems: 'center', gap: 8 }}>
      <div data-strip-scroll style={{ flex: 1, minWidth: 0, display: 'flex', gap: 8, overflowX: 'auto', alignItems: 'center', padding: '4px 2px', scrollSnapType: 'x proximity' }}>
        {list.map((s) => {
          const chosen = (p.kb ? p.strip.chosen : p.sel) === s.id;
          const isAuto = p.kb && p.strip.auto === s.id && p.strip.chosen !== s.id;
          return (
            <button key={s.id} data-slot={s.id} data-chosen={chosen ? 1 : 0} data-auto={isAuto ? 1 : 0} title={s.name ?? SLOT_JA[s.emotion ?? 'neutral']} aria-label={s.name ?? s.id} onClick={() => (p.kb ? p.onStripPick(s.id) : p.setSel(s.id, 'strip'))} style={{ flex: 'none', width: MIN_HIT, height: MIN_HIT, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', scrollSnapAlign: 'start', borderRadius: '50%', outline: chosen ? `4px solid ${CREAM}` : isAuto ? `3px dashed ${CREAM}` : 'none', outlineOffset: 1 }}>
              <Medal slot={s.still.url ? s : null} size={MIN_HIT} chibi={chibi} edge={2} />
            </button>
          );
        })}
      </div>
    </div>
  );

  const modeBtn = (
    <button data-sticker-mode onClick={() => p.setMode(MODES[(MODES.indexOf(p.mode) + 1) % MODES.length])} title="ステッカーのえらびかた" style={{ position: 'absolute', left: 16, bottom: 14 + m.mic / 2 - 24, width: MIN_HIT, height: 48, borderRadius: 16, border: `2px solid ${CREAM}88`, background: '#1d1633cc', color: CREAM, fontFamily: FONT, fontSize: 13, cursor: 'pointer' }}>{MODE_JA[p.mode]}</button>
  );
  const kbBtn = (
    <button data-kb aria-label="キーボード" onClick={() => p.setKb(!p.kb)} style={{ position: 'absolute', right: 16, bottom: 14 + m.mic / 2 - MIN_HIT / 2, width: MIN_HIT, height: MIN_HIT, borderRadius: '50%', border: `2px solid ${CREAM}88`, background: '#1d1633cc', cursor: 'pointer', padding: 0, display: 'grid', placeItems: 'center', zIndex: 6 }}>
      <svg width="28" height="28" viewBox="0 0 28 28"><rect x="2" y="7" width="24" height="15" rx="3" fill="none" stroke={CREAM} strokeWidth="2" />{[6, 10.5, 15, 19.5].map((x) => <rect key={x} x={x} y="10.5" width="2.4" height="2.4" fill={CREAM} />)}{[8.5, 13, 17.5].map((x) => <rect key={x} x={x} y="14.5" width="2.4" height="2.4" fill={CREAM} />)}<rect x="9" y="18" width="10" height="2" fill={CREAM} /></svg>
    </button>
  );
  const bluenaBtn = p.onBluena ? <BluenaButton onClick={p.onBluena} size={MIN_HIT} style={{ position: 'absolute', left: micCx - m.mic / 2 - 14 - MIN_HIT, bottom: 14 + m.mic / 2 - MIN_HIT / 2, zIndex: 6 }} /> : null;
  const micBtn = (
    <button data-mic data-holding={pressing ? 1 : 0} aria-label="はなす" onPointerDown={micDown} onPointerMove={micMove} onPointerUp={micUp} onPointerCancel={micCancel} onContextMenu={(e) => e.preventDefault()} style={{ position: 'absolute', left: micCx - m.mic / 2, bottom: 14, width: m.mic, height: m.mic, borderRadius: '50%', border: 'none', background: pressing ? (cancelArmed ? '#7b2f3a' : '#e8573d') : CREAM, cursor: 'pointer', padding: 0, display: 'grid', placeItems: 'center', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', zIndex: 5, outline: pressing ? `5px solid ${CREAM}` : `4px solid ${NIGHT}`, outlineOffset: pressing ? 3 : 0, opacity: p.micBlocked ? 0.55 : 1, transition: 'background 120ms' }}>
      <svg width={m.mic * 0.42} height={m.mic * 0.42} viewBox="0 0 24 24"><rect x="8" y="2" width="8" height="13" rx="4" fill={pressing ? '#fff' : NIGHT} /><path d="M5 11 C5 16 8 18.5 12 18.5 C16 18.5 19 16 19 11" fill="none" stroke={pressing ? '#fff' : NIGHT} strokeWidth="2" strokeLinecap="round" /><path d="M12 18.5 L12 22 M8.5 22 L15.5 22" stroke={pressing ? '#fff' : NIGHT} strokeWidth="2" strokeLinecap="round" /></svg>
      {p.micBlocked && <svg style={{ position: 'absolute' }} width={m.mic * 0.8} height={m.mic * 0.8} viewBox="0 0 24 24"><path d="M3 3 L21 21" stroke="#e8573d" strokeWidth="2.5" strokeLinecap="round" /></svg>}
    </button>
  );

  return (
    <div data-composer={p.layout} data-kb={p.kb ? 1 : 0} data-talking={p.talking ? 1 : 0} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', fontFamily: FONT, color: CREAM, zIndex: 7 }}>
      <style>{CSS}</style>
      <div style={{ pointerEvents: 'auto' }}>
        {p.kb ? (
          <>
            {p.mode !== 'plain' && stripEl}
            {p.segments.length > 0 && (
              <div data-segments style={{ position: 'absolute', left: 14, right: 14, bottom: 64 + 6 + (p.mode === 'plain' ? 0 : 58), height: 34, display: 'flex', gap: 6, alignItems: 'center', overflowX: 'auto', fontSize: 14 }}>
                {p.segments.map((s, i) => (
                  <span key={i} style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 4, background: '#1d1633cc', border: `2px solid ${CREAM}55`, borderRadius: 999, padding: '2px 10px 2px 3px' }}>
                    <Medal slot={list.find((l) => l.id === s.slot) ?? null} size={24} chibi={chibi} edge={1} />{s.text || '…'}
                  </span>
                ))}
              </div>
            )}
            <div data-textbar style={{ position: 'absolute', left: 14, right: 14, bottom: 0, height: 64, display: 'flex', gap: 8, alignItems: 'center', paddingBottom: 'max(6px, env(safe-area-inset-bottom))' }}>
              <button data-mic-back aria-label="はなす" onClick={() => p.setKb(false)} style={{ width: MIN_HIT, height: MIN_HIT, borderRadius: '50%', border: 'none', background: CREAM, cursor: 'pointer', flex: 'none', padding: 0, display: 'grid', placeItems: 'center' }}><svg width="26" height="26" viewBox="0 0 24 24"><rect x="8" y="2" width="8" height="13" rx="4" fill={NIGHT} /><path d="M5 11 C5 16 8 18.5 12 18.5 C16 18.5 19 16 19 11" fill="none" stroke={NIGHT} strokeWidth="2" strokeLinecap="round" /></svg></button>
              {p.onBluena && <BluenaButton onClick={p.onBluena} size={44} />}
              {!p.hidePic && <button data-pic-toggle aria-label="しゃしん" onClick={p.onPicToggle} style={{ width: 44, height: 44, borderRadius: '50%', border: `2px solid ${CREAM}66`, background: 'transparent', cursor: 'pointer', flex: 'none', padding: 0, display: 'grid', placeItems: 'center' }}><svg width="20" height="20" viewBox="0 0 22 22"><rect x="2" y="4" width="18" height="14" rx="3" fill="none" stroke={CREAM} strokeWidth="2" /><circle cx="8" cy="9.5" r="2" fill={CREAM} /><path d="M3 16 L9 11 L13 14 L16 12 L20 16" fill="none" stroke={CREAM} strokeWidth="2" strokeLinejoin="round" /></svg></button>}
              <input ref={p.inputRef} data-chat-input value={p.text} maxLength={2000} onChange={(e) => p.setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) p.onSendText(); }} style={{ flex: 1, minWidth: 0, fontSize: 17, padding: '12px 18px', borderRadius: 999, border: `2px solid ${CREAM}55`, background: '#1d163399', color: CREAM, fontFamily: FONT, outline: 'none' }} />
              <button data-chat-send aria-label="おくる" disabled={!p.text.trim()} onClick={p.onSendText} style={{ width: MIN_HIT, height: MIN_HIT, borderRadius: '50%', border: 'none', background: CREAM, cursor: p.text.trim() ? 'pointer' : 'default', opacity: p.text.trim() ? 1 : 0.5, flex: 'none' }}><svg width="20" height="20" viewBox="0 0 20 20"><path d="M3 10 L17 3 L13 17 L10 11 Z" fill={NIGHT} /></svg></button>
            </div>
          </>
        ) : (
          <>
            {p.layout === 'split' && p.mode !== 'plain' && stripEl}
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
              <div style={{ position: 'absolute', left: micCx - 120, bottom: 14 + m.mic + 8 + m.arcH + 8 }}><CancelCloud w={240} armed={cancelArmed} /></div>
            )}
            {!(p.onBluena && p.mode === 'plain') && modeBtn}
            {bluenaBtn}
            {micBtn}
            {kbBtn}
          </>
        )}
      </div>
      {p.hint && !p.kb && !p.talking && <div data-hint style={{ position: 'absolute', left: 0, right: 0, bottom: m.bottom + 6, textAlign: 'center', fontSize: 14, pointerEvents: 'none' }}><span style={{ background: '#1d1633dd', border: `2px solid ${CREAM}55`, borderRadius: 999, padding: '4px 14px' }}>{p.mode === 'plain' ? 'ながおしで はなす ・ うえに ずらすと やめる' : 'ながおしで はなす ・ よこにずらして ひょうじょうを えらぶ'}</span></div>}
      {p.children}
    </div>
  );
}
