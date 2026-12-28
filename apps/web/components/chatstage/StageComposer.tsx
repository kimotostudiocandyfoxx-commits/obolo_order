'use client';
// Chat stage: the bottom UI of the OLD chat, brought over: MIC FIRST (a big round mic: hold to talk / tap to start and tap to send, slide up to cancel) under a swipeable STICKER row
// ("how to speak"); the row of buttons is  [phone][Bluena] [MIC] [うたう] [keyboard]  (the keyboard at the far right, the new sing button between the mic and the keyboard).
// The mic gesture machine (lib/moonchat/micMode) and the carousel maths (lib/moonchat/stripSel) are the old chat's, imported; the pieces drawn here are small copies (the old Composer is not reusable as a whole:
// it has no slot for a sing button). Nothing here knows about 3D: stickers are ids, the screen decides what they do (lib/chatstage/sticker3d).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { MIC, createMicMode, type MicCfg, type MicEvent, type MicStyle } from '@/lib/moonchat/micMode';
import { CAR_NEAR, CAR_SLOP, carOpacity, carScale, carX, dragPos, nearestIdx, settleIdx, tapIdx, STRIP_RAISE, STRIP_TAP } from '@/lib/moonchat/stripSel';
import { FIELD_LINE, FIELD_MIN, FIELD_PAD_V, fieldHeight, maxLinesFor } from '@/lib/moonchat/fieldGrow';
import type { StickerSlot } from '@/lib/moonchat/stickers';
import { BtnArt, PAINT, INK, blobPath, crossGlyph, kbGlyph, micGlyph, phoneGlyph, planeGlyph, type BtnState } from '@/components/moonchat/ButtonArt';
import { BluenaButton } from '@/components/moonchat/BluenaButton';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { CancelCloud } from '@/components/moonchat/ArcFrame';
import { KB_BAR, type Ui } from '@/lib/chatstage/layout';
import { C, FONT } from './MoonWindow';

const reset: CSSProperties = { border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent', flex: 'none' };
const singGlyph = ({ color }: { color: string; fill: string }) => <g fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="M9.2 17.6V5.8l9-2v11.6" /><ellipse cx="6.9" cy="17.8" rx="2.5" ry="2" fill={color} /><ellipse cx="15.9" cy="15.4" rx="2.5" ry="2" fill={color} /></g>;
const CHIBI = '/lab/chibi2d/e01.webp';
/** the painted buttons size their glyph in a 100-unit box (small at 44-48 px): scale it up about its centre */
const big = (g: (c: { color: string; fill: string }) => React.ReactNode, k = 1.55) => (c: { color: string; fill: string }) => <g transform={`translate(12 12) scale(${k}) translate(-12 -12)`}>{g(c)}</g>;

/** a round sticker: the picture cropped to head and shoulders, flat cream edge (the old Medal, still frame only) */
export function Medal({ slot, size, edge = 2 }: { slot: StickerSlot | null; size: number; edge?: number }) {
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', border: `${edge}px solid #fff6de`, boxShadow: `0 0 0 2px ${INK}`, background: '#f3e4c2', position: 'relative', boxSizing: 'border-box', flex: 'none' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={slot?.still.url || CHIBI} alt="" loading="lazy" decoding="async" draggable={false} style={{ position: 'absolute', width: '178%', left: '-39%', top: '-3%', maxWidth: 'none', pointerEvents: 'none' }} />
    </div>
  );
}

/** the three ways to show the sticker names (owner review 3; compare with ?stickerlabel=v1|v2|v3 in the lab): v1 = a tiny caption under each round icon, v2 = camera-dial: the chosen name above the row, v3 = icon + name chips */
export type LabelVariant = 'v1' | 'v2' | 'v3';
export const LABEL_DEFAULT: LabelVariant = 'v3';
/** the extra height of the sticker row for each variant, on top of the old chat's 68 px (60 on short screens): the caption row / the name strip; v3's chips are shorter */
export const LABEL_H: Record<LabelVariant, number> = { v1: 20, v2: 24, v3: -16 };
const HALO = { WebkitTextStroke: `2.5px ${C.night}`, paintOrder: 'stroke fill' } as CSSProperties;
const chipW = (name: string) => 8 + 30 + 6 + [...name].length * 13 + 10;

/** the swipeable sticker row: the centre one is chosen (big, painted ring); swipe sideways, it snaps; a tap on one brings it to the centre. The names: see LabelVariant */
export function StickerRow({ list, sel, onSel, w, h, pos: ext, variant = LABEL_DEFAULT }: { list: StickerSlot[]; sel: string; onSel: (id: string, from: 'row' | 'slide') => void; w: number; h: number; /** set by the mic's slide */ pos?: number; variant?: LabelVariant }) {
  const selIdx = Math.max(0, list.findIndex((s) => s.id === sel));
  const [pos, setPos] = useState(selIdx); const [drag, setDrag] = useState(false); const posRef = useRef(pos); posRef.current = pos;
  const d = useRef<{ x: number; pos: number; moved: boolean; s: { x: number; t: number }[] } | null>(null);
  useEffect(() => { if (!d.current && nearestIdx(posRef.current, list.length) !== selIdx) setPos(selIdx); }, [selIdx, list.length]);
  useEffect(() => { if (ext !== undefined && !d.current) setPos(ext); }, [ext]);
  const v3 = variant === 'v3'; const sc = v3 ? 1 : Math.min(1, h / (variant === 'v2' ? 92 : 88));
  // chips (v3): centres by cumulative width; the position between two chips is interpolated
  const chips = useMemo(() => { let x = 0; return list.map((s) => { const wd = chipW(s.name ?? s.id); const c = x + wd / 2; x += wd + 6; return { wd, c }; }); }, [list]);
  const cAt = (t: number) => { const i = Math.max(0, Math.min(list.length - 1, Math.floor(t))); const j = Math.min(list.length - 1, i + 1); const f = Math.max(0, Math.min(1, t - i)); return chips[i].c + (chips[j].c - chips[i].c) * f; };
  const avgPitch = v3 ? (chips[chips.length - 1].c - chips[0].c) / Math.max(1, list.length - 1) : CAR_NEAR;
  const xOf = (i: number) => (v3 ? cAt(i) - cAt(pos) : carX(i - pos));
  const down = (e: React.PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); d.current = { x: e.clientX, pos: posRef.current, moved: false, s: [{ x: e.clientX, t: performance.now() }] }; setDrag(true); };
  const move = (e: React.PointerEvent) => { const k = d.current; if (!k) return; const dx = e.clientX - k.x; if (Math.abs(dx) > CAR_SLOP) k.moved = true; k.s.push({ x: e.clientX, t: performance.now() }); if (k.s.length > 6) k.s.shift(); if (k.moved) setPos(v3 ? Math.max(0, Math.min(list.length - 1, k.pos - dx / avgPitch)) : dragPos(k.pos, dx, list.length, sc)); };
  const up = (e: React.PointerEvent) => {
    const k = d.current; d.current = null; setDrag(false); if (!k) return; let i: number;
    if (!k.moved) { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const dx = e.clientX - (r.left + r.width / 2); if (v3) { i = nearestIdx(posRef.current, list.length); let bd = Infinity; for (let j = 0; j < list.length; j++) { const dd = Math.abs(cAt(j) - cAt(posRef.current) - dx); if (dd < bd) { bd = dd; i = j; } } } else i = tapIdx(posRef.current, dx, list.length, sc); }
    else { const a = k.s[0], b = k.s[k.s.length - 1]; const dt = Math.max(16, b.t - a.t); const v = e.type === 'pointercancel' || performance.now() - b.t > 90 ? 0 : -((b.x - a.x) / dt) * 1000 / (avgPitch * sc); i = settleIdx(posRef.current, v, list.length); }
    setPos(i); if (list[i]) onSel(list[i].id, 'row');
  };
  const centre = nearestIdx(pos, list.length); const chosenName = list[centre]?.name ?? list[centre]?.id ?? '';
  const mask = 'linear-gradient(90deg, transparent 0, #000 7%, #000 93%, transparent 100%)';
  return (
    <div data-carousel data-variant={variant} data-kdrag={drag ? 1 : 0} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ position: 'relative', width: w, height: h, touchAction: 'none', cursor: 'grab', userSelect: 'none', WebkitUserSelect: 'none', overflow: 'hidden', maskImage: mask, WebkitMaskImage: mask }}>
      {variant === 'v2' && <div data-chosen-name aria-live="polite" style={{ position: 'absolute', left: 0, right: 0, top: 0, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><span key={chosenName} style={{ height: 20, lineHeight: '20px', padding: '0 12px', borderRadius: 10, background: C.plate, color: C.cream, fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', fontFamily: FONT, animation: 'cs-in .16s ease-out both' }}>{chosenName}</span></div>}
      <div style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 232, marginLeft: -116, transform: `scale(${sc})`, transformOrigin: '50% 50%' }}>
        {list.map((s, i) => {
          const o = i - pos; if (Math.abs(o) > (v3 ? 2.6 : 3.2)) return null; const c = i === centre; const name = s.name ?? s.id; const x = xOf(i);
          const move = drag ? 'none' : 'left 260ms cubic-bezier(.3,.8,.3,1), transform 260ms cubic-bezier(.3,.8,.3,1), opacity 200ms, margin 200ms';
          if (v3) {
            const cw = chips[i].wd; const op = Math.max(0.35, 1 - 0.22 * Math.abs(o));
            return (
              <div key={s.id} data-slot={s.id} data-chosen={sel === s.id ? 1 : 0} data-center={c ? 1 : 0} data-car-it role="button" aria-label={name} aria-pressed={sel === s.id} title={name}
                style={{ position: 'absolute', left: `calc(50% + ${x}px)`, top: '50%', width: cw, height: 44, marginLeft: -cw / 2, marginTop: -22, opacity: op, zIndex: c ? 2 : 1, transition: drag ? 'none' : 'left 260ms cubic-bezier(.3,.8,.3,1), opacity 200ms', display: 'flex', alignItems: 'center' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', height: 40, boxSizing: 'border-box', padding: '0 10px 0 5px', borderRadius: 20, background: c ? C.night : '#fff6de', color: c ? C.cream : C.night, boxShadow: c ? `0 0 0 3px ${PAINT}, 0 0 0 5px ${INK}` : `0 0 0 2px ${INK}`, fontFamily: FONT, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>
                  <Medal slot={s} size={30} edge={2} /><span>{name}</span>
                </span>
              </div>
            );
          }
          const medalTop = variant === 'v2' ? 55 : 35; const hitTop = variant === 'v2' ? 22 : 6; const hitH = variant === 'v2' ? 68 : 78; // medal centre y in the row, the item's tap box
          return (
            <div key={s.id} data-slot={s.id} data-chosen={sel === s.id ? 1 : 0} data-center={c ? 1 : 0} data-car-it role="button" aria-label={name} aria-pressed={sel === s.id} title={name}
              style={{ position: 'absolute', left: `calc(50% + ${x}px)`, top: hitTop, width: 54, height: hitH, marginLeft: -27, opacity: carOpacity(o), zIndex: c ? 2 : 1, transition: drag ? 'none' : 'left 260ms cubic-bezier(.3,.8,.3,1), opacity 200ms' }}>
              <div style={{ position: 'absolute', left: 5, top: medalTop - hitTop - STRIP_TAP / 2, width: STRIP_TAP, height: STRIP_TAP, transform: `scale(${carScale(o)})`, filter: c ? undefined : 'saturate(.8)', transition: drag ? 'none' : 'transform 260ms cubic-bezier(.3,.8,.3,1)' }}>
                <Medal slot={s} size={STRIP_TAP} />
                {c && <svg aria-hidden viewBox="0 0 100 100" width={STRIP_TAP * 1.2} height={STRIP_TAP * 1.2} style={{ position: 'absolute', left: -STRIP_TAP * 0.1, top: -STRIP_TAP * 0.1, pointerEvents: 'none', overflow: 'visible' }}><path d={blobPath(11, 46.5, 0.03)} fill="none" stroke={INK} strokeWidth="10.5" strokeLinejoin="round" /><path d={blobPath(11, 46.5, 0.03)} fill="none" stroke={PAINT} strokeWidth="6.5" strokeLinejoin="round" strokeLinecap="round" strokeDasharray="268 7" /></svg>}
              </div>
              {variant === 'v1' && Math.abs(o) <= 1.5 && <span data-caption style={{ position: 'absolute', left: -14, right: -14, top: 73 - hitTop, textAlign: 'center', fontFamily: FONT, fontSize: c ? 12 : 11, fontWeight: c ? 800 : 600, lineHeight: '14px', color: C.cream, whiteSpace: 'nowrap', opacity: Math.abs(o) > 1 ? 0.6 : 1, ...HALO, pointerEvents: 'none' }}>{name}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export type VoiceProps = {
  ui: Ui; w: number; h: number; list: StickerSlot[]; sel: string; onSel: (id: string, from: 'row' | 'slide') => void;
  variant?: LabelVariant; talking: boolean; micBlocked: boolean; micStyle?: MicStyle; liveText: string; kbHighlight?: boolean; calm: boolean;
  onTalkStart: () => void; onTalkEnd: (cancel: boolean) => void; onBlocked: () => void;
  onSing: () => void; onKb: () => void; onBluena: () => void; onFile: (f: File | undefined) => void;
};
/** the home of the bottom UI: sticker row over the button row */
export function VoiceDock(p: VoiceProps) {
  const { ui } = p; const [pressing, setPressing] = useState(false); const [latched, setLatched] = useState(false); const [held, setHeld] = useState(false); const [cancelArmed, setCancelArmed] = useState(false);
  const [rowPos, setRowPos] = useState<number | undefined>(undefined);
  const micCfg = useRef<MicCfg>({ ...MIC, cancelDy: -(ui.mic / 2 + ui.car + 16) }); micCfg.current.cancelDy = -(ui.mic / 2 + ui.car + 16);
  const mic = useRef(createMicMode(p.micStyle ?? 'both', () => performance.now(), micCfg.current)); const timer = useRef<number | null>(null);
  const selIdx = Math.max(0, p.list.findIndex((s) => s.id === p.sel)); const idxRef = useRef(selIdx); idxRef.current = selIdx;
  const feed = (evs: MicEvent[]) => {
    for (const ev of evs) {
      if (ev.type === 'start') { setPressing(true); setLatched(ev.style === 'tap'); p.onTalkStart(); }
      else if (ev.type === 'step') { const i = Math.max(0, Math.min(p.list.length - 1, idxRef.current - ev.delta)); idxRef.current = i; setRowPos(i); p.onSel(p.list[i].id, 'slide'); }
      else if (ev.type === 'zone') setCancelArmed(ev.cancel);
      else if (ev.type === 'stop') { setPressing(false); setLatched(false); setCancelArmed(false); p.onTalkEnd(!ev.send); }
      else if (ev.type === 'hint') p.onBlocked();
    }
  };
  const down = (e: React.PointerEvent) => { if (p.micBlocked) { p.onBlocked(); return; } (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); setHeld(true); feed(mic.current.down(e.clientX, e.clientY)); if (timer.current) clearTimeout(timer.current); timer.current = window.setTimeout(() => feed(mic.current.tick()), MIC.tapMs + 5); };
  const move = (e: React.PointerEvent) => feed(mic.current.move(e.clientX, e.clientY));
  const up = () => { setHeld(false); if (timer.current) clearTimeout(timer.current); feed(mic.current.up()); };
  const cancel = () => { setHeld(false); if (timer.current) clearTimeout(timer.current); feed(mic.current.pointerCancel()); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEffect(() => { if ((pressing || latched) && !p.talking) { mic.current.ended(); setPressing(false); setLatched(false); setCancelArmed(false); } }, [p.talking, pressing, latched]);
  useEffect(() => { if (!pressing) return; const iv = window.setInterval(() => feed(mic.current.tick()), 250); return () => clearInterval(iv); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [pressing]);
  useEffect(() => { mic.current.heard(); }, [p.liveText]);
  useEffect(() => { const off = () => { if (document.hidden) feed(mic.current.background()); }; document.addEventListener('visibilitychange', off); return () => document.removeEventListener('visibilitychange', off); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const fileIn = useRef<HTMLInputElement>(null); const [down2, setDown2] = useState<string | null>(null);
  const micState: BtnState = p.micBlocked ? 'disabled' : pressing ? 'listening' : held ? 'pressed' : 'idle';
  const bp = (k: string) => ({ onPointerDown: () => setDown2(k), onPointerUp: () => setDown2(null), onPointerLeave: () => setDown2(null), onPointerCancel: () => setDown2(null) });
  const btn = ui.btn; const carW = Math.min(p.w - 8, 340);
  return (
    <div data-dock="voice" data-talking={p.talking ? 1 : 0} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: ui.h, pointerEvents: 'none', fontFamily: FONT }}>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: ui.bottom + ui.row, height: ui.car, display: 'flex', justifyContent: 'center', alignItems: 'center', pointerEvents: 'auto' }}>
        <StickerRow list={p.list} sel={p.sel} onSel={p.onSel} w={carW} h={ui.car} pos={rowPos} variant={p.variant} />
      </div>
      {p.talking && <div data-cancel-cloud onClick={latched ? () => feed(mic.current.cancelTake()) : undefined} style={{ position: 'absolute', left: '50%', marginLeft: -110, bottom: ui.bottom + ui.row + ui.car + 4, width: 220, pointerEvents: latched ? 'auto' : 'none' }}><CancelCloud w={220} armed={cancelArmed} /></div>}
      <div data-row style={{ position: 'absolute', left: 0, right: 0, bottom: ui.bottom, height: ui.row, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: ui.gap, pointerEvents: 'none' }}>
        {latched ? <>
          <button data-mic-cancel aria-label="とりけし" onClick={() => feed(mic.current.cancelTake())} style={{ ...reset, width: btn, height: btn, pointerEvents: 'auto' }}><BtnArt kind="cancel" size={btn} glyph={crossGlyph} label="とりけし" calm={p.calm} /></button>
          <span style={{ width: btn, height: btn, flex: 'none' }} />
        </> : <>
          <button data-phone-btn aria-label="がぞう・どうが" onClick={() => fileIn.current?.click()} {...bp('p')} style={{ ...reset, width: btn, height: btn, pointerEvents: 'auto' }}><BtnArt kind="phone" size={btn} glyph={phoneGlyph} state={down2 === 'p' ? 'pressed' : 'idle'} calm={p.calm} /></button>
          <BluenaButton onClick={p.onBluena} calm={p.calm} size={btn} style={{ pointerEvents: 'auto', flex: 'none' }} />
        </>}
        <button data-mic data-holding={pressing ? 1 : 0} data-latched={latched ? 1 : 0} data-listening={pressing ? 1 : 0} aria-label={latched ? 'おくる' : 'はなす'} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onContextMenu={(e) => e.preventDefault()} style={{ ...reset, width: ui.mic, height: ui.mic, touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', pointerEvents: 'auto' }}>
          <BtnArt kind="mic" size={ui.mic} glyph={micGlyph(latched)} state={micState} calm={p.calm} />
          {p.micBlocked && <svg style={{ position: 'absolute', left: ui.mic * 0.1, top: ui.mic * 0.1 }} width={ui.mic * 0.8} height={ui.mic * 0.8} viewBox="0 0 24 24"><path d="M3.2 3.4 C9 9.4 15 15.6 20.8 20.6" stroke={PAINT} strokeWidth="2.6" strokeLinecap="round" fill="none" /></svg>}
        </button>
        <button data-sing-btn aria-label="うたう" onClick={p.onSing} {...bp('s')} style={{ ...reset, width: btn, height: btn, pointerEvents: 'auto' }}><BtnArt kind="send" size={btn} glyph={singGlyph} state={down2 === 's' ? 'pressed' : 'idle'} calm={p.calm} /></button>
        <button data-kb aria-label="キーボード" onClick={p.onKb} {...bp('k')} style={{ ...reset, width: btn, height: btn, pointerEvents: 'auto', position: 'relative' }}>
          {p.kbHighlight && <span data-kb-hint aria-hidden style={{ position: 'absolute', inset: -2, borderRadius: '50%', border: '4px solid #ffd67a', outline: `2px solid ${INK}`, pointerEvents: 'none' }} />}
          <BtnArt kind="kb" size={btn} glyph={kbGlyph} state={down2 === 'k' ? 'pressed' : 'idle'} calm={p.calm} />
        </button>
      </div>
      <input ref={fileIn} data-phone-input type="file" accept="image/*,video/*" hidden onChange={(e) => { p.onFile(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}

export type KbProps = { variant?: LabelVariant; ui: Ui; w: number; h: number; list: StickerSlot[]; sel: string; onSel: (id: string, from: 'row' | 'slide') => void; text: string; setText: (t: string) => void; inputRef: RefObject<HTMLTextAreaElement | null>; onSend: () => void; onVoice: () => void; calm: boolean; visibleH: number; onExtra?: (n: number) => void };
/** keyboard mode: the sticker row stays; under it the field (grows with its text) between the mic (back to voice) and the send button */
export function KbDock(p: KbProps) {
  const [fh, setFh] = useState(FIELD_MIN); const rowH = p.ui.car - 6;
  useLayoutEffect(() => { const ta = p.inputRef.current; if (!ta) return; ta.style.height = 'auto'; const h = fieldHeight(ta.scrollHeight, maxLinesFor(p.visibleH)); ta.style.height = `${h}px`; setFh((o) => (o === h ? o : h)); }, [p.text, p.w, p.visibleH, p.inputRef]);
  useEffect(() => { p.onExtra?.(fh - FIELD_MIN); }, [fh, p]);
  useEffect(() => { const t = window.setTimeout(() => p.inputRef.current?.focus({ preventScroll: true }), 80); return () => clearTimeout(t); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const can = !!p.text.trim();
  return (
    <div data-dock="kb" style={{ position: 'relative', pointerEvents: 'none', fontFamily: FONT }}>
      <div style={{ display: 'flex', justifyContent: 'center', height: rowH, pointerEvents: 'auto' }}><StickerRow list={p.list} sel={p.sel} onSel={p.onSel} w={Math.min(p.w - 8, 340)} h={rowH} variant={p.variant} /></div>
      <div data-textbar style={{ display: 'flex', gap: 6, alignItems: 'flex-end', padding: '4px 12px 6px', pointerEvents: 'auto' }}>
        <button data-mic-back aria-label="はなす" onClick={p.onVoice} style={{ ...reset, width: 48, height: 48 }}><BtnArt kind="mic" size={48} glyph={big(micGlyph(false))} calm={p.calm} /></button>
        <BrushPlate seed={7} fill="#fff6de" line={INK} r={22} data-chat-field="" style={{ flex: 1, minWidth: 0, height: fh }}>
          <textarea ref={p.inputRef} data-input aria-label="ことば" rows={1} enterKeyHint="send" value={p.text} maxLength={400} onChange={(e) => p.setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); p.onSend(); } }}
            style={{ display: 'block', width: '100%', height: fh, boxSizing: 'border-box', fontSize: 17, lineHeight: `${FIELD_LINE}px`, padding: `${FIELD_PAD_V}px 18px`, border: 'none', background: 'transparent', color: C.night, caretColor: C.night, fontFamily: FONT, outline: 'none', resize: 'none', userSelect: 'text', WebkitUserSelect: 'text', overflowY: 'auto' }} />
        </BrushPlate>
        <button data-send aria-label="おくる" disabled={!can} onClick={p.onSend} style={{ ...reset, width: 48, height: 48, cursor: can ? 'pointer' : 'default' }}><BtnArt kind="send" size={48} glyph={big(planeGlyph, 1.4)} state={can ? 'idle' : 'disabled'} calm={p.calm} /></button>
      </div>
    </div>
  );
}
export const KB_DOCK_H = (ui: Ui, extra = 0) => ui.car - 6 + KB_BAR + 6 + extra;
void useMemo;
