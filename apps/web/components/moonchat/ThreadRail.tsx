'use client';

import { useRef, type CSSProperties } from 'react';
import { threadTitle, type DayGroup, type Thread } from '@/lib/bati/threads';
import { batiLook } from '@/lib/bati/looks';
import { SHOW_THREAD_SEARCH } from '@/lib/bati/talkLab';
import { FONT } from './TypeLine';

/**
 * Bati's conversation history (owner 12/21): a SLIM rail of round thumbnails (landscape: vertical along the left edge; portrait / phone: a thin strip across the top),
 * grouped by day with tiny date marks. The open conversation has a painted ring; an unread one a small crescent (never a number). '+' starts a new one.
 * A small handle (or a long press on the rail) opens the DRAWER: wider, titles and dates, slides over the Bati area, closes on an outside tap.
 * Portrait uses the strip rather than a left rail because a 64 px rail would take 16 % of a 390 px phone; the strip costs 60 px of height and swipes naturally.
 */
const CREAM = '#fff6de';
const NIGHT = '#1d1633';
const GOLD = '#ffd67a';

export function Crescent({ size = 16 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden data-crescent><path d="M11.5 2.2A6.4 6.4 0 1 0 13.8 11 5.2 5.2 0 0 1 11.5 2.2Z" fill={GOLD} stroke={NIGHT} strokeWidth="1.3" strokeLinejoin="round" /></svg>;
}

export function Thumb({ t, size, current }: { t: Thread; size: number; current: boolean }) {
  const face = batiLook('moon').image;
  return (
    <span data-thread-thumb={t.id} data-current={current ? 1 : 0} style={{ position: 'relative', display: 'inline-block', width: size, height: size, flex: 'none' }}>
      <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden', background: '#f3d7cf', border: `3px solid ${CREAM}`, boxShadow: `0 0 0 2px ${NIGHT}`, boxSizing: 'border-box' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {t.thumb ? <img src={t.thumb} alt="" loading="lazy" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <img src={face} alt="" draggable={false} style={{ position: 'absolute', width: '150%', left: '-25%', top: '-8%', maxWidth: 'none' }} />}
      </span>
      {current && <span data-ring style={{ position: 'absolute', inset: -5, borderRadius: '50%', border: `4px solid ${GOLD}`, outline: `2px solid ${NIGHT}`, pointerEvents: 'none' }} />}
      {t.unread && <span style={{ position: 'absolute', right: -4, top: -4 }}><Crescent size={Math.max(16, size * 0.34)} /></span>}
    </span>
  );
}

const pill: CSSProperties = { border: `2px solid ${CREAM}88`, background: '#1d1633cc', cursor: 'pointer', padding: 0, display: 'grid', placeItems: 'center', flex: 'none', color: CREAM, fontFamily: FONT };

export function NewButton({ onClick, size }: { onClick: () => void; size: number }) {
  return <button data-new-thread aria-label="あたらしいおはなし" onClick={onClick} style={{ ...pill, width: size, height: size, borderRadius: '50%' }}><svg width={size * 0.46} height={size * 0.46} viewBox="0 0 20 20" aria-hidden><path d="M10 3v14M3 10h14" stroke={CREAM} strokeWidth="3" strokeLinecap="round" /></svg></button>;
}
function Handle({ onClick, vertical }: { onClick: () => void; vertical: boolean }) {
  return <button data-rail-handle aria-label="れきしを ひらく" onClick={onClick} style={{ ...pill, width: vertical ? 40 : 34, height: vertical ? 34 : 40, borderRadius: 14 }}><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden style={{ transform: vertical ? undefined : 'rotate(90deg)' }}><path d="M6 3l6 6-6 6" stroke={CREAM} strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></button>;
}
const DateMark = ({ label, style }: { label: string; style?: CSSProperties }) => <span style={{ fontSize: 11, color: CREAM, opacity: 0.85, fontFamily: FONT, WebkitTextStroke: `3px ${NIGHT}`, paintOrder: 'stroke fill', lineHeight: 1, ...style }}>{label}</span>;

export function ThreadRail({ groups, current, onSelect, onNew, onDrawer, orientation, size = 52, style }: { groups: DayGroup[]; current: string; onSelect: (id: string) => void; onNew: () => void; onDrawer: () => void; orientation: 'v' | 'h'; size?: number; style?: CSSProperties }) {
  const v = orientation === 'v';
  const hold = useRef<{ t: number; x: number; y: number } | null>(null);
  const clear = () => { if (hold.current) { clearTimeout(hold.current.t); hold.current = null; } };
  return (
    <div data-thread-rail={orientation} onPointerDown={(e) => { clear(); const x = e.clientX, y = e.clientY; hold.current = { t: window.setTimeout(() => { hold.current = null; onDrawer(); }, 550), x, y }; }} onPointerMove={(e) => { const h = hold.current; if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 8) clear(); }} onPointerUp={clear} onPointerCancel={clear} onContextMenu={(e) => e.preventDefault()}
      style={{ display: 'flex', flexDirection: v ? 'column' : 'row', alignItems: 'center', gap: v ? 8 : 10, overflow: 'hidden', ...style }}>
      <NewButton onClick={onNew} size={size - 4} />
      <div data-rail-scroll style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: v ? 'column' : 'row', alignItems: 'center', gap: v ? 10 : 12, overflow: 'auto', scrollbarWidth: 'none', overscrollBehavior: 'contain', padding: v ? '8px 0' : '0 8px', touchAction: v ? 'pan-y' : 'pan-x', width: v ? '100%' : undefined }}>
        {groups.map((g) => (
          <div key={g.key} data-day={g.key} style={{ display: 'flex', flexDirection: v ? 'column' : 'row', alignItems: 'center', gap: v ? 8 : 8, flex: 'none' }}>
            <DateMark label={g.label} />
            {g.threads.map((t) => <button key={t.id} data-thread={t.id} aria-label={threadTitle(t)} onClick={() => onSelect(t.id)} style={{ border: 'none', background: 'none', padding: 6, cursor: 'pointer', display: 'grid' }}><Thumb t={t} size={size} current={t.id === current} /></button>)}
          </div>
        ))}
      </div>
      <Handle onClick={onDrawer} vertical={v} />
    </div>
  );
}

/** the wider drawer: titles and dates; slides over the Bati area from the left; an outside tap closes it */
export function ThreadDrawer({ open, groups, current, onSelect, onNew, onClose }: { open: boolean; groups: DayGroup[]; current: string; onSelect: (id: string) => void; onNew: () => void; onClose: () => void }) {
  return (
    <div data-thread-drawer data-open={open ? 1 : 0} aria-hidden={!open} style={{ position: 'absolute', inset: 0, zIndex: 25, pointerEvents: open ? 'auto' : 'none' }}>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: '#0b0a24', opacity: open ? 0.5 : 0, transition: 'opacity 200ms' }} />
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 'min(340px, 86%)', transform: open ? 'translateX(0)' : 'translateX(-104%)', transition: 'transform 240ms cubic-bezier(.2,.9,.3,1)', background: '#232a63', borderRight: `3px solid ${CREAM}`, display: 'flex', flexDirection: 'column', fontFamily: FONT, color: CREAM }}>
        <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px' }}>
          <b style={{ fontSize: 18, flex: 1 }}>バティと はなした こと</b>
          <NewButton onClick={onNew} size={44} />
        </div>
        {SHOW_THREAD_SEARCH && <div style={{ flex: 'none', margin: '0 14px 6px', padding: '8px 14px', borderRadius: 999, border: `2px dashed ${CREAM}55`, fontSize: 13, opacity: 0.7 }}>さがす（あとで）</div>}
        <div data-drawer-list style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 8px 16px', overscrollBehavior: 'contain' }}>
          {groups.map((g) => (
            <div key={g.key}>
              <div style={{ fontSize: 12, opacity: 0.8, padding: '10px 8px 4px' }}>{g.label}</div>
              {g.threads.map((t) => (
                <button key={t.id} data-drawer-thread={t.id} onClick={() => onSelect(t.id)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 12, padding: '6px 8px', border: 'none', background: t.id === current ? '#ffffff14' : 'transparent', borderRadius: 14, cursor: 'pointer', color: CREAM, fontFamily: FONT, textAlign: 'left', minHeight: 56 }}>
                  <Thumb t={t} size={46} current={t.id === current} />
                  <span style={{ display: 'grid', gap: 2, minWidth: 0 }}><b style={{ fontSize: 16, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{threadTitle(t)}</b><span style={{ fontSize: 12, opacity: 0.75 }}>{g.label}</span></span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
