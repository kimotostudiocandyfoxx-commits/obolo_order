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

/** the swipeable sticker row: the centre one is chosen (big, painted ring); swipe sideways, it snaps; a tap on one brings it to the centre */
export function StickerRow({ list, sel, onSel, w, h, pos: ext }: { list: StickerSlot[]; sel: string; onSel: (id: string, from: 'row' | 'slide') => void; w: number; h: number; /** set by the mic's slide */ pos?: number }) {
  const selIdx = Math.max(0, list.findIndex((s) => s.id === sel));
  const [pos, setPos] = useState(selIdx); const [drag, setDrag] = useState(false); const posRef = useRef(pos); posRef.current = pos;
  const d = useRef<{ x: number; pos: number; moved: boolean; s: { x: number; t: number }[] } | null>(null);
  useEffect(() => { if (!d.current && nearestIdx(posRef.current, list.length) !== selIdx) setPos(selIdx); }, [selIdx, list.length]);
  useEffect(() => { if (ext !== undefined && !d.current) setPos(ext); }, [ext]);
  const sc = Math.min(1, h / 76);
  const down = (e: React.PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); d.current = { x: e.clientX, pos: posRef.current, moved: false, s: [{ x: e.clientX, t: performance.now() }] }; setDrag(true); };
  const move = (e: React.PointerEvent) => { const k = d.current; if (!k) return; const dx = e.clientX - k.x; if (Math.abs(dx) > CAR_SLOP) k.moved = true; k.s.push({ x: e.clientX, t: performance.now() }); if (k.s.length > 6) k.s.shift(); if (k.moved) setPos(dragPos(k.pos, dx, list.length, sc)); };
  const up = (e: React.PointerEvent) => {
    const k = d.current; d.current = null; setDrag(false); if (!k) return; let i: number;
    if (!k.moved) { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); i = tapIdx(posRef.current, e.clientX - (r.left + r.width / 2), list.length, sc); }
    else { const a = k.s[0], b = k.s[k.s.length - 1]; const dt = Math.max(16, b.t - a.t); const v = e.type === 'pointercancel' || performance.now() - b.t > 90 ? 0 : -((b.x - a.x) / dt) * 1000 / (CAR_NEAR * sc); i = settleIdx(posRef.current, v, list.length); }
    setPos(i); if (list[i]) onSel(list[i].id, 'row');
  };
  const centre = nearestIdx(pos, list.length);
  return (
    <div data-carousel data-kdrag={drag ? 1 : 0} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ position: 'relative', width: w, height: h, touchAction: 'none', cursor: 'grab', userSelect: 'none', WebkitUserSelect: 'none', overflow: 'hidden', maskImage: 'linear-gradient(90deg, transparent 0, #000 7%, #000 93%, transparent 100%)', WebkitMaskImage: 'linear-gradient(90deg, transparent 0, #000 7%, #000 93%, transparent 100%)' }}>
      <div style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 232, marginLeft: -116, transform: `scale(${sc})`, transformOrigin: '50% 50%' }}>
        {list.map((s, i) => {
          const o = i - pos; if (Math.abs(o) > 3.2) return null; const c = i === centre;
          return (
            <div key={s.id} data-slot={s.id} data-chosen={sel === s.id ? 1 : 0} data-center={c ? 1 : 0} data-car-it role="button" aria-label={s.name ?? s.id} aria-pressed={sel === s.id} title={s.name ?? s.id}
              style={{ position: 'absolute', left: `calc(50% + ${carX(o)}px)`, top: '50%', width: STRIP_TAP, height: STRIP_TAP, marginLeft: -STRIP_TAP / 2, marginTop: -STRIP_TAP / 2 - (c ? STRIP_RAISE : 0), transform: `scale(${carScale(o)})`, opacity: carOpacity(o), filter: c ? undefined : 'saturate(.8)', zIndex: c ? 2 : 1, transition: drag ? 'none' : 'left 260ms cubic-bezier(.3,.8,.3,1), transform 260ms cubic-bezier(.3,.8,.3,1), opacity 200ms, margin 200ms' }}>
              <Medal slot={s} size={STRIP_TAP} />
              {c && <svg aria-hidden viewBox="0 0 100 100" width={STRIP_TAP * 1.2} height={STRIP_TAP * 1.2} style={{ position: 'absolute', left: -STRIP_TAP * 0.1, top: -STRIP_TAP * 0.1, pointerEvents: 'none', overflow: 'visible' }}><path d={blobPath(11, 46.5, 0.03)} fill="none" stroke={INK} strokeWidth="10.5" strokeLinejoin="round" /><path d={blobPath(11, 46.5, 0.03)} fill="none" stroke={PAINT} strokeWidth="6.5" strokeLinejoin="round" strokeLinecap="round" strokeDasharray="268 7" /></svg>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export type VoiceProps = {
  ui: Ui; w: number; h: number; list: StickerSlot[]; sel: string; onSel: (id: string, from: 'row' | 'slide') => void;
  talking: boolean; micBlocked: boolean; micStyle?: MicStyle; liveText: string; kbHighlight?: boolean; calm: boolean;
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
        <StickerRow list={p.list} sel={p.sel} onSel={p.onSel} w={carW} h={ui.car} pos={rowPos} />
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

export type KbProps = { ui: Ui; w: number; h: number; list: StickerSlot[]; sel: string; onSel: (id: string, from: 'row' | 'slide') => void; text: string; setText: (t: string) => void; inputRef: RefObject<HTMLTextAreaElement | null>; onSend: () => void; onVoice: () => void; calm: boolean; visibleH: number; onExtra?: (n: number) => void };
/** keyboard mode: the sticker row stays; under it the field (grows with its text) between the mic (back to voice) and the send button */
export function KbDock(p: KbProps) {
  const [fh, setFh] = useState(FIELD_MIN); const rowH = p.ui.car - 6;
  useLayoutEffect(() => { const ta = p.inputRef.current; if (!ta) return; ta.style.height = 'auto'; const h = fieldHeight(ta.scrollHeight, maxLinesFor(p.visibleH)); ta.style.height = `${h}px`; setFh((o) => (o === h ? o : h)); }, [p.text, p.w, p.visibleH, p.inputRef]);
  useEffect(() => { p.onExtra?.(fh - FIELD_MIN); }, [fh, p]);
  useEffect(() => { const t = window.setTimeout(() => p.inputRef.current?.focus({ preventScroll: true }), 80); return () => clearTimeout(t); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const can = !!p.text.trim();
  return (
    <div data-dock="kb" style={{ position: 'relative', pointerEvents: 'none', fontFamily: FONT }}>
      <div style={{ display: 'flex', justifyContent: 'center', height: rowH, pointerEvents: 'auto' }}><StickerRow list={p.list} sel={p.sel} onSel={p.onSel} w={Math.min(p.w - 8, 340)} h={rowH} /></div>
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
