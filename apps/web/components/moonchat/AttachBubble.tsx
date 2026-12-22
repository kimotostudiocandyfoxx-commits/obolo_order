'use client';

import { useState, type CSSProperties } from 'react';
import { BrushPlate } from './BrushPlate';
import { shelfHash } from '@/lib/bluena/shelfStyle';
import { REPORTED_JA, SAVED_JA, frameFor, gridFor, shortName, deliveryNote, type Delivery } from '@/lib/moonchat/attachMsg';
import { fmtDuration } from '@/lib/moonchat/attach';
import type { CardItem } from '@/lib/moonchat/workCard';
import { FONT } from './TypeLine';

/**
 * An attachment as a chat item, in the app's own hand-drawn style (no emoji, no glow): cream paper with a uneven navy brush outline (BrushPlate), a soft folded corner, thumbnails kept in their shape,
 * a drawn play mark for a video, a drawn kind mark for a Bluena work (picture / song / bundle), a brush check when it was sent, a soft sweep while it is sending, a quiet retry when it failed.
 * `bubble` = the newest message (the big spot); `plate` = the small form in the history. A RECEIVED item shows two actions from the start: open (the thumbnail / the play ring) and 'ブルーナにしまう'
 * (gently larger once the item was opened; the quiet saved state afterwards).
 */
const CREAM = '#fff6de';
const NIGHT = '#1d1633';
const PAINT = '#e8573d';
/** every button of an attachment: no tap-highlight box, no square outline remnant, no native button paint behind the brush shape */
export const ATTACH_BTN_CSS = `[data-attach-bubble] button,[data-attach-draft-wrap] button,[data-media-viewer] button,[data-unsend-menu] button{-webkit-tap-highlight-color:transparent;outline:none;-webkit-appearance:none;appearance:none;background-color:transparent;border-radius:0}[data-attach-bubble] button:focus-visible,[data-attach-draft-wrap] button:focus-visible{outline:2px solid #fff6de;outline-offset:2px;border-radius:14px}`;
export const ATTACH_CSS = `@keyframes mc-sweep{0%{transform:translateX(-120%)}100%{transform:translateX(220%)}}@keyframes mc-check{0%{stroke-dashoffset:30}100%{stroke-dashoffset:0}}@keyframes mc-nudge{0%{transform:scale(1)}40%{transform:scale(1.14)}100%{transform:scale(1.06)}}`;

export function KindMark({ item, size = 18, color = NIGHT }: { item: CardItem; size?: number; color?: string }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" data-kind-mark={item.media === 'video' ? 'video' : item.media === 'image' ? 'image' : item.kind}>
      {item.media === 'video' ? <><path d="M3.4 6.6 C8 5.8 14 5.9 17 6.4 C18.4 6.7 18.8 7.6 18.7 9 L18.8 15.2 C18.7 16.6 18.2 17.4 16.8 17.6 C13.6 18 8 18 4.4 17.6 C3 17.4 2.4 16.6 2.5 15.2 L2.5 9 C2.5 7.6 2.7 6.8 3.4 6.6 Z" /><path d="M18.8 10.6 L21.6 8.4 L21.6 15.8 L18.8 13.6" /></>
        : item.media === 'image' ? <><path d="M3.6 4.8 C8 4.2 15.6 4.3 20.2 4.8 C21.4 5 21.8 5.8 21.7 7 L21.8 17 C21.7 18.2 21.2 18.9 20 19.1 C15.6 19.6 8 19.6 4 19.1 C2.8 18.9 2.3 18.2 2.4 17 L2.4 7 C2.4 5.8 2.7 5 3.6 4.8 Z" /><path d="M3.4 16.6 L8.6 11.4 L12 14.6 L15 12 L20.6 16.6" strokeWidth="1.8" /><path d="M16.2 8.6 l.1 .05" strokeWidth="3" /></>
        : item.kind === 'song' ? <><path d="M9 17.6 L9 5.6 L19 3.8 L19 15.6" /><path d="M9 17.7 C9 19.2 7.6 20.2 6.2 19.9 C4.8 19.6 4.4 18 5.2 17 C6.2 15.9 8.2 16.2 9 17.7 Z" /><path d="M19 15.7 C19 17.2 17.6 18.2 16.2 17.9 C14.8 17.6 14.4 16 15.2 15 C16.2 13.9 18.2 14.2 19 15.7 Z" /></>
        : item.kind === 'bundle' ? <><path d="M5.4 8.6 C9 8 15.4 8.1 18.6 8.6 C19.8 8.8 20.2 9.6 20.1 10.8 L20.2 18 C20.1 19.2 19.6 19.8 18.4 20 C15 20.4 9 20.4 5.8 20 C4.6 19.8 4.1 19.2 4.2 18 L4.2 10.8 C4.2 9.6 4.5 8.8 5.4 8.6 Z" /><path d="M7.6 5.4 C10.4 4.9 14.4 5 16.6 5.4" /></>
        : <><path d="M3.6 4.8 C8 4.2 15.6 4.3 20.2 4.8 C21.4 5 21.8 5.8 21.7 7 L21.8 17 C21.7 18.2 21.2 18.9 20 19.1 C15.6 19.6 8 19.6 4 19.1 C2.8 18.9 2.3 18.2 2.4 17 L2.4 7 C2.4 5.8 2.7 5 3.6 4.8 Z" /><path d="M5.4 15.4 L9 10.6 L12 13.6 L14.4 11.2 L18.6 15.4" strokeWidth="1.8" /></>}
    </svg>
  );
}
const PlayMark = ({ size }: { size: number }) => (
  <svg aria-hidden data-video-mark width={size} height={size} viewBox="0 0 24 24"><path d="M12 1.8 C17.6 1.6 22.2 6.2 22.1 11.9 C22 17.6 17.5 22.3 11.9 22.2 C6.3 22.1 1.8 17.6 1.9 12 C2 6.3 6.5 1.9 12 1.8 Z" fill={CREAM} stroke={NIGHT} strokeWidth="2" /><path d="M9.6 7.6 C11.8 8.9 14.2 10.4 16.4 11.9 C14.2 13.4 11.8 14.9 9.6 16.4 C9.3 13.5 9.3 10.4 9.6 7.6 Z" fill={NIGHT} stroke={NIGHT} strokeWidth="1.2" strokeLinejoin="round" /></svg>
);
const Tile = ({ item, w, h, seed, delivery, onOpen, flat }: { item: CardItem; w: number; h: number; seed: string; delivery?: Delivery; onOpen?: (i: CardItem) => void; flat?: boolean }) => {
  const [bad, setBad] = useState(false);
  const src = item.kind === 'bundle' ? item.collage?.[0] ?? item.imageUrl : item.imageUrl;
  return (
    <button data-attach-tile={item.media ?? item.kind} onClick={() => onOpen?.(item)} aria-label={item.title} style={{ position: 'relative', border: 'none', background: 'none', padding: 0, margin: 0, cursor: onOpen ? 'pointer' : 'default', width: w, height: h, flex: 'none', WebkitTouchCallout: 'none', display: 'block' }}>
      <BrushPlate seed={shelfHash(seed)} fill={CREAM} line={NIGHT} r={flat ? 9 : 14} style={{ width: w, height: h, boxSizing: 'border-box', padding: flat ? 3 : 5, overflow: 'visible' }}>
        <span style={{ position: 'relative', display: 'block', width: w - (flat ? 6 : 10), height: h - (flat ? 6 : 10), borderRadius: flat ? 6 : 10, overflow: 'hidden', background: '#cbbfe8' }}>
          {src && !bad ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={src} alt="" draggable={false} onError={() => setBad(true)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', filter: delivery === 'failed' ? 'saturate(.5) brightness(.8)' : undefined }} />
          ) : <span data-attach-missing style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', opacity: 0.7 }}><KindMark item={item} size={Math.min(34, w * 0.5)} /></span>}
          {delivery === 'sending' && <span aria-hidden data-attach-sweep style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}><span style={{ position: 'absolute', top: 0, bottom: 0, width: '45%', background: 'linear-gradient(100deg, transparent, rgba(255,246,222,.75), transparent)', animation: 'mc-sweep 1s ease-in-out infinite' }} /></span>}
        </span>
        {item.media === 'video' && <span style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', pointerEvents: 'none', opacity: delivery === 'failed' ? 0.5 : 1 }}><PlayMark size={Math.max(24, Math.min(40, w * 0.3))} /></span>}
        {item.media === 'video' && !!item.durationS && !flat && <span style={{ position: 'absolute', left: 8, bottom: 7, fontSize: 11, fontFamily: FONT, fontWeight: 700, background: `${NIGHT}d0`, color: CREAM, borderRadius: 7, padding: '0 5px', lineHeight: '16px' }}>{fmtDuration(item.durationS)}</span>}
      </BrushPlate>
    </button>
  );
};

export type AttachBubbleProps = {
  items: readonly CardItem[]; variant: 'bubble' | 'plate'; side: 'me' | 'them'; seed?: string; maxW?: number;
  delivery?: Delivery; online?: boolean; sentMark?: boolean; reported?: boolean;
  /** received: has it been opened / saved; the save may be refused (the bag is full: the line to show) */
  opened?: boolean; saved?: boolean; saveNote?: string | null;
  onOpen?: (i: CardItem) => void; onSave?: () => void; onRetry?: () => void;
  /** the root's extra style (the appear animation) */
  style?: CSSProperties;
};
export function AttachBubble(p: AttachBubbleProps) {
  const { items, variant, side, seed = 'att', delivery, online = true } = p;
  const first = items[0];
  const plate = variant === 'plate';
  if (p.reported) {
    return <BrushPlate data-body="" data-bigbubble={plate ? undefined : 'card'} seed={shelfHash(seed + 'r')} fill="rgba(24,19,56,.4)" line="#8a8fbd88" style={{ padding: '6px 16px', ...p.style }}><span style={{ fontSize: 13, fontWeight: 700, opacity: 0.75, fontFamily: FONT, color: CREAM }}>{REPORTED_JA}</span></BrushPlate>;
  }
  if (!first) return null;
  const n = Math.min(4, items.length);
  if (plate) {
    return (
      <BrushPlate data-body="" data-attach-plate={n} seed={shelfHash(seed + 'p')} fill={CREAM} line={NIGHT} r={12} style={{ padding: '4px 6px', display: 'inline-block', maxWidth: '100%', ...p.style }}>
        <span style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
          {items.slice(0, n).map((it, i) => <Tile key={it.id} item={it} w={44} h={44} seed={`${seed}p${i}`} flat onOpen={p.onOpen} />)}
          {first.kind !== 'bundle' && !first.media && n === 1 && <span style={{ fontSize: 13, fontWeight: 700, fontFamily: FONT, color: NIGHT, maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{shortName(first.title, 10)}</span>}
          {p.saved && <svg aria-hidden width="14" height="14" viewBox="0 0 16 16"><path d="M2.6 8.6 C4 10 5.2 11.2 6.4 12.4 C8.8 9 11.4 5.8 13.6 3.6" fill="none" stroke={NIGHT} strokeWidth="2.2" strokeLinecap="round" /></svg>}
        </span>
      </BrushPlate>
    );
  }
  const maxW = p.maxW ?? 232;
  const g = gridFor(n);
  const recvAct = side === 'them';
  const one = n === 1 ? frameFor(first.aspect, maxW - 18, recvAct ? 150 : 190) : null;
  const cell = n === 1 ? null : Math.floor((maxW - 18 - 8) / 2) * (recvAct ? 0.78 : 1);
  const titled = items.slice(0, n).filter((i) => !i.media);
  const recv = side === 'them';
  return (
    <div data-bigbubble="card" data-attach-bubble={n} data-delivery={delivery ?? 'sent'} data-side={side} style={{ position: 'relative', display: 'inline-block', maxWidth: '100%', ...p.style }}>
      <style>{ATTACH_CSS + ATTACH_BTN_CSS}</style>
      <BrushPlate seed={shelfHash(seed + 'b')} fill={CREAM} line={NIGHT} r={20} style={{ padding: '10px 9px 10px', transform: side === 'me' ? 'rotate(.6deg)' : 'rotate(-.6deg)' }}>
        <span style={{ display: 'grid', gridTemplateColumns: `repeat(${g.cols}, auto)`, gap: 8, justifyContent: 'center' }}>
          {items.slice(0, n).map((it, i) => <Tile key={it.id} item={it} w={one ? one.w + 10 : (cell as number)} h={one ? one.h + 10 : (cell as number)} seed={`${seed}b${i}`} delivery={delivery} onOpen={p.onOpen} />)}
        </span>
        {titled.length > 0 && (
          <span style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 7, padding: '0 4px' }}>
            {titled.slice(0, 2).map((it) => <span key={it.id} data-attach-title style={{ display: 'flex', alignItems: 'center', gap: 6, fontFamily: FONT, fontWeight: 700, fontSize: 14, color: NIGHT, minWidth: 0 }}><KindMark item={it} size={18} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{shortName(it.title, 16)}</span></span>)}
          </span>
        )}
      </BrushPlate>
      {/* the folded corner, painted */}
      <svg aria-hidden width="26" height="26" viewBox="0 0 26 26" style={{ position: 'absolute', right: -3, top: -3, pointerEvents: 'none' }}><path d="M3 3 C10 2.4 17 2.6 23 3 C23.6 8.6 23.4 15.6 23 23 C19 17 12 9 3 3 Z" fill="#e6d8b4" stroke={NIGHT} strokeWidth="2.2" strokeLinejoin="round" /></svg>
      {side === 'me' && delivery !== 'failed' && p.sentMark !== false && delivery === 'sent' && (
        <svg aria-hidden data-sent-mark width="26" height="22" viewBox="0 0 26 22" style={{ position: 'absolute', right: 8, bottom: -9 }}><path d="M3 11.5 C6 14 8.4 16.4 10.6 19 C14.6 12.6 19 7.4 23 3.4" fill="none" stroke={NIGHT} strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" /><path d="M3 11.5 C6 14 8.4 16.4 10.6 19 C14.6 12.6 19 7.4 23 3.4" fill="none" stroke={CREAM} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="30" style={{ animation: 'mc-check .45s ease-out both' }} /></svg>
      )}
      {side === 'me' && delivery === 'failed' && (
        <>
          <button data-attach-retry aria-label="もういちど" disabled={!online} onClick={p.onRetry} style={{ position: 'absolute', left: '50%', top: '50%', width: 48, height: 48, marginLeft: -24, marginTop: -24, borderRadius: '50%', border: `3px solid ${NIGHT}`, background: CREAM, cursor: online ? 'pointer' : 'default', padding: 0, display: 'grid', placeItems: 'center', opacity: online ? 1 : 0.55 }}>
            <svg aria-hidden width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={NIGHT} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M19.4 12.4 C19.2 16.2 16 19.2 12 19 C8 18.8 4.8 15.6 5 11.6 C5.2 7.8 8.4 4.8 12.2 5 C14 5.1 15.6 5.9 16.8 7.2" /><path d="M17.2 3.4 L17 7.6 L12.8 7.4" /></svg>
          </button>
          <span data-attach-note style={{ position: 'absolute', left: 0, right: 0, bottom: -26, textAlign: 'center', fontSize: 12, fontFamily: FONT, color: CREAM, opacity: 0.85 }}>{deliveryNote('failed', online)}</span>
        </>
      )}
      {recv && (
        <span data-attach-actions style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 10 }}>
          <button data-attach-open aria-label="ひらく" onClick={() => first && p.onOpen?.(first)} style={{ width: 46, height: 46, borderRadius: '50%', border: `3px solid ${NIGHT}`, background: CREAM, padding: 0, cursor: 'pointer', display: 'grid', placeItems: 'center' }}>
            {first.media === 'image' || (!first.media && first.kind !== 'song') ? <KindMark item={{ ...first, media: first.media ?? 'image' }} size={24} /> : <svg aria-hidden width="22" height="22" viewBox="0 0 24 24"><path d="M8 5 C11 7 14.6 9.4 18.4 12 C14.6 14.6 11 17 8 19 C7.6 14.8 7.6 9.2 8 5 Z" fill={NIGHT} stroke={NIGHT} strokeWidth="1.6" strokeLinejoin="round" /></svg>}
          </button>
          {p.saved ? (
            <span data-attach-saved style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: FONT, fontWeight: 700, fontSize: 14, color: CREAM, opacity: 0.9 }}>
              <svg aria-hidden width="18" height="18" viewBox="0 0 16 16"><path d="M2.6 8.6 C4 10 5.2 11.2 6.4 12.4 C8.8 9 11.4 5.8 13.6 3.6" fill="none" stroke={CREAM} strokeWidth="2.4" strokeLinecap="round" /></svg>{SAVED_JA}
            </span>
          ) : (
            <BrushPlate as="button" onClick={p.onSave} data-attach-save="" data-emph={p.opened ? 1 : 0} seed={shelfHash(seed + 's')} fill={p.opened ? '#ffe9a8' : CREAM} line={NIGHT} r={20} style={{ minHeight: 46, padding: '0 16px', cursor: 'pointer', border: 'none', background: 'none', fontFamily: FONT, fontWeight: 700, fontSize: p.opened ? 16 : 14, color: NIGHT, transform: p.opened ? 'scale(1.06)' : undefined, animation: p.opened ? 'mc-nudge .5s ease-out both' : undefined, transition: 'font-size .2s' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 46 }}>ブルーナにしまう</span>
            </BrushPlate>
          )}
        </span>
      )}
      {recv && p.saveNote && <span data-attach-savenote style={{ display: 'block', marginTop: 6, textAlign: 'center', fontSize: 12, fontFamily: FONT, color: CREAM, opacity: 0.9 }}>{p.saveNote}</span>}
      {recv && <span aria-hidden style={{ display: 'none', color: PAINT }} />}
    </div>
  );
}
