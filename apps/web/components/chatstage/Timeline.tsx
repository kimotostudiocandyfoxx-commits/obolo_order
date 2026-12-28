'use client';
// Chat stage: the conversation. It lives ABOVE the heads (the upper ~54 % of the screen), as in the old chat: soft dark plates (the old chat's BrushPlate), the newest nearest the characters,
// older lines flowing up; scroll it to go back. Partner lines sit a little to the LEFT, yours a little to the RIGHT (a small shift only). Auto-follows the newest line only while you are at
// the bottom; scrolled back it never moves and a small marker counts what is new (lib/chatstage/follow).
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { BtnArt } from '@/components/moonchat/ButtonArt';
import { UnreadMark } from '@/components/moonmark/UnreadMark';
import { START_FOLLOW, newestTop, onNewLine, onScroll, shouldFollowGrowth, type FollowState } from '@/lib/chatstage/follow';
import type { Msg } from '@/lib/chatstage/script';
import { C, FONT, Icon } from './MoonWindow';

export type Row = Msg & { name: string; mine: boolean; /** text shown so far (typewriter); the rest of the rows show all */ shown?: string; /** a take being heard: dashed outline */ draft?: boolean; live?: boolean };
const seedOf = (id: number) => (Math.abs(id) * 2654435761) % 997;
const SHIFT = 16; // px: the partner's lines sit this far left of the centre, yours this far right (subtle)

const PlateRow = memo(function PlateRow({ r, group, big, w }: { r: Row; group: boolean; big: boolean; w: number }) {
  const mine = r.mine; const fs = big ? 18 : 16.5; const maxW = Math.min(w - 24 - SHIFT, 330 + (w > 600 ? 200 : 0));
  const st: CSSProperties = { alignSelf: 'center', transform: `translateX(${mine ? SHIFT : -SHIFT}px)`, maxWidth: maxW, minWidth: 0, margin: '4px 0', animation: r.live ? 'cs-in .22s ease-out both' : undefined };
  const text = r.shown ?? r.text;
  return (
    <div data-row={r.id} data-mine={mine ? 1 : 0} data-draft={r.draft ? 1 : 0} style={st}>
      {group && !mine && <div style={{ fontSize: 12, color: C.lav, margin: '0 0 1px 10px', lineHeight: '15px' }}>{r.name}</div>}
      <BrushPlate seed={seedOf(r.id)} fill={mine ? 'rgba(78,64,140,.92)' : 'rgba(24,19,56,.86)'} line={mine ? '#c9bff0' : '#8a8fbd'} dashed={r.draft ? '9 7' : undefined} style={{ padding: r.kind === 'image' || r.kind === 'video' ? '8px' : '7px 15px', boxSizing: 'border-box', color: C.cream, fontFamily: FONT, fontSize: fs, lineHeight: 1.45, opacity: r.draft ? 0.9 : 1 }}>
        {r.kind === 'song' && <span style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, color: C.lav, marginBottom: 2 }}>{Icon.note(C.lav)}{r.sub}</span>}
        {r.kind === 'work' && <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span style={{ width: 44, height: 44, borderRadius: 10, background: `hsl(${(r.sub ?? '').length * 40 + 200} 38% 72%)`, flex: 'none' }} /><span><span style={{ fontSize: 12, color: C.lav, display: 'block' }}>{r.sub}</span>{text}</span></span>}
        {(r.kind === 'image' || r.kind === 'video') && (r.src ? (r.kind === 'image' ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={r.src} alt="" style={{ display: 'block', maxWidth: 200, maxHeight: 130, borderRadius: 8 }} /> : <video src={r.src} muted playsInline style={{ display: 'block', maxWidth: 200, maxHeight: 130, borderRadius: 8 }} />) : <span>{r.kind === 'image' ? 'がぞう' : 'どうが'}</span>)}
        {r.kind !== 'work' && r.kind !== 'image' && r.kind !== 'video' && <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', wordBreak: 'break-all' }}>{text || (r.draft ? '…' : '')}</span>}
      </BrushPlate>
    </div>
  );
}, (a, b) => a.r.id === b.r.id && a.r.shown === b.r.shown && a.r.text === b.r.text && a.r.draft === b.r.draft && a.big === b.big && a.w === b.w && a.group === b.group && a.r.sub === b.r.sub);

export function Timeline({ rows, top, height, w, group, onTap, reduced }: { rows: Row[]; top: number; height: number; w: number; group: boolean; onTap: () => void; reduced: boolean }) {
  const ref = useRef<HTMLDivElement>(null); const fol = useRef<FollowState>(START_FOLLOW); const [shownMark, setShownMark] = useState({ pinned: true, unseen: 0 });
  const seen = useRef(0); const lastLive = useRef('');
  const set = (s: FollowState) => { fol.current = s; setShownMark((o) => (o.pinned === s.pinned && o.unseen === s.unseen ? o : { pinned: s.pinned, unseen: s.unseen })); };
  const toNewest = useCallback((smooth = false) => { const el = ref.current; if (!el) return; const m = { scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }; el.scrollTo({ top: newestTop(m), behavior: smooth && !reduced ? 'smooth' : 'auto' }); }, [reduced]);
  // a new row: mine always follows; a partner's follows only while pinned (else counted)
  useLayoutEffect(() => {
    const n = rows.length; const prev = seen.current; seen.current = n; if (n <= prev) return; if (prev === 0) { toNewest(); return; }
    for (let i = prev; i < n; i++) { const r = onNewLine(fol.current, rows[i].mine); set(r.s); if (r.follow) toNewest(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.length]);
  // the live line grows (typewriter): follow only while pinned
  useLayoutEffect(() => { const k = rows.map((r) => r.shown ?? '').join('|'); if (k !== lastLive.current) { lastLive.current = k; if (shouldFollowGrowth(fol.current)) toNewest(); } });
  // size changes (keyboard / resize): stay at the bottom when pinned
  useEffect(() => { const el = ref.current; if (!el || typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(() => { if (fol.current.pinned) toNewest(); }); ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild); return () => ro.disconnect(); }, [toNewest]);
  const onScr = () => { const el = ref.current; if (!el) return; set(onScroll(fol.current, { scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight })); };
  const edge = shownMark.pinned ? 'linear-gradient(to bottom, transparent 0, #000 26px, #000 100%)' : 'linear-gradient(to bottom, transparent 0, #000 26px, #000 calc(100% - 22px), transparent 100%)';
  return (
    <div data-timeline-wrap style={{ position: 'absolute', left: 0, right: 0, top, height, zIndex: 3 }}>
      <div ref={ref} data-timeline data-pinned={shownMark.pinned ? 1 : 0} onScroll={onScr} onClick={onTap} style={{ position: 'absolute', inset: 0, overflowY: 'auto', overflowX: 'hidden', overscrollBehavior: 'contain', touchAction: 'pan-y', WebkitOverflowScrolling: 'touch', maskImage: edge, WebkitMaskImage: edge, scrollbarWidth: 'none', padding: '0 12px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%', justifyContent: 'flex-end', padding: '28px 0 4px' }}>
          {rows.map((r, i) => <PlateRow key={r.id} r={r} group={group} big={i === rows.length - 1} w={w} />)}
        </div>
      </div>
      {!shownMark.pinned && (
        <button data-new aria-label="いちばん あたらしい ところへ" onClick={() => { set({ pinned: true, unseen: 0 }); toNewest(true); }} style={{ position: 'absolute', right: 8, bottom: 2, width: 48, height: 48, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent' }}>
          <BtnArt kind="cancel" size={44} glyph={({ color }) => <g transform="translate(12 12) scale(1.7) translate(-12 -12)"><path d="M5.5 9.2 C8.4 12 10.2 14 12 15.8 C13.8 14 15.6 12 18.5 9.2" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></g>} calm={reduced} />
          {shownMark.unseen > 0 && <span data-unseen={shownMark.unseen} style={{ position: 'absolute', right: -4, top: -6, display: 'inline-flex' }}><UnreadMark n={shownMark.unseen} scale={0.55} /></span>}
        </button>
      )}
    </div>
  );
}
