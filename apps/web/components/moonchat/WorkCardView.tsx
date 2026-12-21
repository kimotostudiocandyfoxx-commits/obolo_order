'use client';

import { useState } from 'react';
import type { CardItem } from '@/lib/moonchat/workCard';
import { FONT } from './TypeLine';

/** a 'work-card' message: round thumbnails + the title, tap to preview (same on both sides). Flat, cream edge, no glow. */
const CREAM = '#fff6de';
const NIGHT = '#1d1633';

export function Round({ item, size, selected, mark }: { item: CardItem; size: number; selected?: boolean; mark?: boolean }) {
  const col = item.kind === 'song' ? '#7a5fd0' : '#4a78c8';
  return (
    <span data-round={item.id} style={{ position: 'relative', display: 'inline-block', width: size, height: size, flex: 'none' }}>
      <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden', background: col, border: `3px solid ${CREAM}`, boxShadow: `0 0 0 2px ${NIGHT}`, boxSizing: 'border-box' }}>
        {item.kind === 'bundle' ? (
          <span style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: 1.5, background: NIGHT }}>
            {[0, 1, 2, 3].map((i) => (item.collage?.[i] ? /* eslint-disable-next-line @next/next/no-img-element */ <img key={i} src={item.collage[i]} alt="" loading="lazy" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} /> : <span key={i} style={{ background: '#3a3f7a' }} />))}
          </span>
        ) : item.imageUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */ <img src={item.imageUrl} alt="" loading="lazy" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }} />
        ) : null}
      </span>
      {item.media === 'video' && mark !== false && <span data-video-mark style={{ position: 'absolute', left: '50%', top: '50%', width: '38%', height: '38%', marginLeft: '-19%', marginTop: '-19%', borderRadius: '50%', background: NIGHT, border: `2px solid ${CREAM}`, display: 'grid', placeItems: 'center' }}><svg width="55%" height="55%" viewBox="0 0 10 10"><path d="M2.5 1 L9 5 L2.5 9 Z" fill={CREAM} /></svg></span>}
      {item.kind === 'song' && mark !== false && <span style={{ position: 'absolute', right: '4%', bottom: '4%', width: '32%', height: '32%', borderRadius: '50%', background: NIGHT, border: `2px solid ${CREAM}`, display: 'grid', placeItems: 'center' }}><svg width="55%" height="55%" viewBox="0 0 10 10"><path d="M2.5 1 L9 5 L2.5 9 Z" fill={CREAM} /></svg></span>}
      {selected && (
        <>
          <span data-selected style={{ position: 'absolute', inset: -5, borderRadius: '50%', border: '4px solid #ffd67a', outline: `2px solid ${NIGHT}`, pointerEvents: 'none' }} />
          <span style={{ position: 'absolute', right: -3, top: -3, width: Math.max(18, size * 0.3), height: Math.max(18, size * 0.3), borderRadius: '50%', background: '#ffd67a', border: `2px solid ${NIGHT}`, display: 'grid', placeItems: 'center', pointerEvents: 'none' }}><svg width="62%" height="62%" viewBox="0 0 12 12"><path d="M2.2 6.4 L5 9 L9.8 3" stroke={NIGHT} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
        </>
      )}
    </span>
  );
}

export const cardTitle = (items: readonly CardItem[]) => (items.length === 1 ? items[0].title : `${items[0].title} ほか ${items.length - 1}`);

export function WorkCardView({ items, side = 'them', base = 16, onOpen }: { items: readonly CardItem[]; side?: 'me' | 'them'; base?: number; onOpen?: (i: CardItem) => void }) {
  const size = Math.round(Math.max(48, base * 2.6));
  return (
    <div data-work-card data-count={items.length} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexDirection: side === 'me' ? 'row-reverse' : 'row', maxWidth: '100%', padding: '8px 14px 8px 10px', borderRadius: 999, background: '#1d1633d9', border: `2px solid ${CREAM}66`, fontFamily: FONT, color: CREAM }}>
      <span style={{ display: 'inline-flex', gap: items.length > 1 ? 4 : 0 }}>
        {items.map((it) => <button key={it.id} onClick={() => onOpen?.(it)} aria-label={it.title} style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', display: 'grid' }}><Round item={it} size={size} /></button>)}
      </span>
      <span style={{ fontSize: Math.max(13, base * 0.62), lineHeight: 1.25, textAlign: side === 'me' ? 'right' : 'left', minWidth: 0, overflowWrap: 'anywhere' }}>{cardTitle(items)}</span>
    </div>
  );
}

/** the preview opened by tapping a card's thumbnail */
export function CardPreview({ item, onClose }: { item: CardItem | null; onClose: () => void }) {
  if (!item) return null;
  return (
    <div data-card-preview onClick={onClose} style={{ position: 'absolute', inset: 0, zIndex: 30, background: '#0b0a24e6', display: 'grid', placeItems: 'center', fontFamily: FONT, color: CREAM }}>
      <div style={{ display: 'grid', gap: 12, justifyItems: 'center' }}>
        {item.videoUrl ? <video data-card-video src={item.videoUrl} controls playsInline autoPlay muted style={{ maxWidth: '80vw', maxHeight: '50vh', borderRadius: 18, border: `4px solid ${CREAM}` }} onClick={(e) => e.stopPropagation()} /> : <Round item={item} size={Math.min(300, typeof window === 'undefined' ? 300 : window.innerWidth * 0.7)} mark={false} />}
        <b style={{ fontSize: 20 }}>{item.title}</b>
        <span style={{ fontSize: 13, opacity: 0.8 }}>タップで とじる</span>
      </div>
    </div>
  );
}
export function useCardPreview() { const [it, set] = useState<CardItem | null>(null); return { it, open: set, close: () => set(null) }; }
