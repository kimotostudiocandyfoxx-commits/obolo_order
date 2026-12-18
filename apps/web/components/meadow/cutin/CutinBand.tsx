'use client';

import type { CSSProperties } from 'react';
import { FACE_W, type Rect } from '@/lib/meadow/cutinLayout';

/**
 * The meadow cut-in's band, standalone (client 2026-12-18, style D look: a moon-silver slab with rune marks): a dark blue-black band with a
 * thin silver top edge, the friend's BUST-UP at its left end (the head breaks out of the top a little; the picture is cut at the band's
 * bottom), the friend's name and the typed title on the right. Plain DOM + CSS only: no chat state, no provider, no canvas, no sound here.
 * `shown` = how many characters of the title are out (the caller types it and moves the mouth: `talk` picks the open-mouth picture).
 */
export const BAND_FACE = '/talk/friend/stand.webp';
export const BAND_FACE_TALK = '/talk/friend/stand-talk.webp';
/** the standing picture's proportions: width / height; where the head top and the chest line sit (share of its height) */
const ASPECT = 439 / 900;
const HEAD_TOP = 0.095;
const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊ';

export const BAND_CSS = `
@keyframes cb-in{0%{transform:translateX(105%)}70%{transform:translateX(-1.5%)}100%{transform:none}}
@keyframes cb-out{to{transform:translateX(105%)}}
@keyframes cb-rune{0%,100%{opacity:.16}50%{opacity:.34}}
`;

export function CutinBand({ band, name, title, shown, talk, out }: { band: Rect; name: string; title: string; shown: number; talk: boolean; out: boolean }) {
  const chars = [...title];
  const head = band.h * 1.7; // the picture's height: the bust fills the band
  const w = head * ASPECT;
  const root: CSSProperties = { position: 'absolute', left: band.x, top: band.y, width: band.w, height: band.h, animation: out ? 'cb-out .32s ease-in both' : 'cb-in .4s cubic-bezier(.2,1.1,.3,1) both', pointerEvents: 'none' };
  return (
    <div style={root} data-testid="meadow-cutin-band">
      {/* the slab: slightly slanted ends, deep moon-night blue; a thin silver edge along the top */}
      <div style={{ position: 'absolute', inset: 0, clipPath: 'polygon(0 7%, 100% 0, 100% 100%, 0 93%)', background: 'linear-gradient(100deg, #020a1a 0%, #0a2036 55%, #0d2a44 100%)', opacity: 0.94 }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 3, transform: 'skewY(-1.4deg)', transformOrigin: 'left top', background: 'linear-gradient(90deg, transparent, #cfeffc 14%, #8fe3ff 62%, #e8fbff 92%, transparent)', opacity: 0.9 }} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 5, height: 1.5, background: 'linear-gradient(90deg, transparent, #8fe3ff66 30%, transparent)' }} />
      {/* rune marks, faint, twinkling by alpha only */}
      <div aria-hidden style={{ position: 'absolute', right: 14, bottom: 12, display: 'flex', gap: 9, fontSize: 15, color: '#cfeffc' }}>
        {[...RUNES].slice(0, 6).map((r, i) => (
          <span key={i} style={{ animation: `cb-rune ${2.2 + (i % 3) * 0.5}s ${i * 0.25}s ease-in-out infinite` }}>{r}</span>
        ))}
      </div>
      {/* the bust-up: only above the band's bottom edge; the head may rise a little over the top */}
      <div style={{ position: 'absolute', left: 4, top: -18, width: FACE_W, height: band.h + 18 - 6, overflow: 'hidden' }} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={talk ? BAND_FACE_TALK : BAND_FACE} alt="" draggable={false} style={{ position: 'absolute', width: w, height: head, left: FACE_W / 2 - w / 2, top: 8 - head * HEAD_TOP }} />
      </div>
      {/* name + title, right of the bust-up; the round thumbnail sits on the band's top edge to the right of the centre */}
      <div style={{ position: 'absolute', left: FACE_W + 10, right: 12, top: 40, bottom: 12, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 3, color: '#fff' }}>
        <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.12em', color: '#a9e9ff' }}>{name}</div>
        <div style={{ fontSize: 21, fontWeight: 800, lineHeight: 1.25, textShadow: '0 1px 0 #02101f, 0 0 0 #02101f', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontFamily: "'Zen Maru Gothic','Hiragino Maru Gothic ProN','Hiragino Kaku Gothic ProN',sans-serif" }} data-testid="meadow-cutin-title">
          {chars.slice(0, shown).join('')}
          <span style={{ opacity: 0 }}>{chars.slice(shown).join('')}</span>
        </div>
      </div>
    </div>
  );
}
