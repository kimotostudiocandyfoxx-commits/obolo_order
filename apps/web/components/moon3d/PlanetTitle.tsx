'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { titleFor } from '@/lib/bluena/planetView';
import { PL, TYPES, loadDomeFonts, type TypeSet } from '@/lib/bluena/planetariumTheme';
import { CINEMA, CINEMA_CSS, entranceDelay, entranceMs } from '@/lib/bluena/cinema';

/**
 * The chosen planet's TITLE in the seated planetarium (owner 2026-12-21): like a film title card. The English name in tracked capitals (the direction's title face), a single champagne hairline over the
 * tiny, quiet Japanese name. A change fades the old out and reveals the new with the letter-spacing easing in slowly (0.6 s). Flat text, no glow; reduced effects: instant. Never takes a touch.
 */
export function PlanetTitle({ id, reduced = false, leaving = false, type = TYPES[1], bottom = 104, top }: { /** CSS top of the title (the sky layout puts it right under the planet at the top); when set it replaces `bottom` */ top?: number | string; /** CSS bottom of the title (px or any CSS length): the sky prototype lifts it above the planet at the bottom */ bottom?: number | string; id: string; reduced?: boolean; leaving?: boolean; type?: TypeSet }) {
  const [prev, setPrev] = useState<string | null>(null);
  const last = useRef(id);
  useEffect(() => { loadDomeFonts(type); }, [type]);
  useEffect(() => { if (last.current === id) return; setPrev(last.current); last.current = id; const t = window.setTimeout(() => setPrev(null), 400); return () => window.clearTimeout(t); }, [id]);
  const one = (pid: string, out: boolean) => {
    const t = titleFor(pid);
    return (
      <div key={`${pid}${out ? 'o' : ''}`} data-planet-title={out ? undefined : pid} style={{ position: out ? 'absolute' : 'relative', inset: out ? 0 : undefined, display: 'grid', justifyItems: 'center', gap: 9, animation: reduced ? undefined : out ? 'ptOut 350ms ease-in both' : 'ptIn 600ms cubic-bezier(.4,0,.2,1) both' }}>
        <span style={{ fontFamily: type.title, fontWeight: type.titleWeight, fontSize: 20, letterSpacing: `${type.tracking + 0.1}em`, paddingLeft: `${type.tracking + 0.1}em`, color: PL.ivory, lineHeight: 1.2, textTransform: 'uppercase', animation: reduced || out ? undefined : 'ptSpace 600ms cubic-bezier(.4,0,.2,1) both' }}>{t.en}</span>
        <i style={{ display: 'block', width: 'min(120px, 30vw)', height: 1, background: PL.champagne }} />
        {t.ja && <span style={{ fontFamily: type.ja, fontWeight: type.jaWeight, fontSize: 12, letterSpacing: '0.5em', paddingLeft: '0.5em', color: PL.quiet }}>{t.ja}</span>}
      </div>
    );
  };
  return (
    <div data-planet-title-host aria-hidden style={{ position: 'absolute', left: 0, right: 0, ...(top !== undefined ? { top } : { bottom }), zIndex: 18, pointerEvents: 'none', display: 'grid', justifyItems: 'center', '--rise': `${CINEMA.risePx.title}px`, animation: leaving ? `clOut ${reduced ? 200 : 380}ms ease-in both` : `${reduced ? 'clFade' : 'clIn'} ${entranceMs(reduced)}ms ${PL.ease} ${entranceDelay('title', reduced)}ms both` } as unknown as CSSProperties}>
      <style>{CINEMA_CSS + '@keyframes ptIn{from{opacity:0}to{opacity:1}}@keyframes ptSpace{from{letter-spacing:.8em}}@keyframes ptOut{from{opacity:1}to{opacity:0}}'}</style>
      <div style={{ position: 'relative' }}>{prev && one(prev, true)}{one(id, false)}</div>
    </div>
  );
}
