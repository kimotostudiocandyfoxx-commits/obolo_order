'use client';

import { useEffect, useRef, useState } from 'react';
import { titleFor } from '@/lib/bluena/planetView';

/**
 * The chosen planet's TITLE in the seated dome, like a film title (owner 2026-12-21): the English name in capitals, wide tracking, a refined Trajan-like roman (Cinzel, loaded like the app's other web fonts),
 * pale-gold ink between two fine gold hairlines; the Japanese name tiny, light and quiet under it (a solid muted tone, crisp). When the planet changes the old title fades out and the new one
 * reveals with the letter-spacing easing from wider to final (0.8 s) and a soft rise of opacity: flat text, no glow / blur; reduced effects: an instant swap. Never takes a touch.
 */
const SERIF = "'Cinzel','Cormorant SC','Trajan Pro','Times New Roman',serif", MINCHO = "'Shippori Mincho','Zen Kaku Gothic New','Hiragino Mincho ProN','Yu Mincho',serif";
const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600&family=Shippori+Mincho:wght@400&display=swap';
export function PlanetTitle({ id, reduced = false }: { id: string; reduced?: boolean }) {
  const [prev, setPrev] = useState<string | null>(null);
  const last = useRef(id);
  useEffect(() => { if (document.querySelector('link[data-planet-title-font]')) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONT_HREF; l.setAttribute('data-planet-title-font', '1'); document.head.appendChild(l); }, []);
  useEffect(() => { if (last.current === id) return; setPrev(last.current); last.current = id; const t = window.setTimeout(() => setPrev(null), 320); return () => window.clearTimeout(t); }, [id]);
  const one = (pid: string, out: boolean) => {
    const t = titleFor(pid);
    return (
      <div key={`${pid}${out ? 'o' : ''}`} data-planet-title={out ? undefined : pid} style={{ position: out ? 'absolute' : 'relative', inset: out ? 0 : undefined, display: 'grid', justifyItems: 'center', gap: 5, animation: reduced ? undefined : out ? 'ptOut 300ms ease-in both' : 'ptIn 800ms cubic-bezier(.2,.7,.2,1) both' }}>
        <i style={{ display: 'block', width: 'min(210px, 52vw)', height: 1, background: '#c9a24a' }} />
        <span style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 21, letterSpacing: '0.4em', paddingLeft: '0.4em', color: '#f3e6bd', lineHeight: 1.2, textTransform: 'uppercase', animation: reduced || out ? undefined : 'ptSpace 800ms cubic-bezier(.2,.7,.2,1) both' }}>{t.en}</span>
        <i style={{ display: 'block', width: 'min(210px, 52vw)', height: 1, background: '#c9a24a' }} />
        {t.ja && <span style={{ fontFamily: MINCHO, fontWeight: 400, fontSize: 11.5, letterSpacing: '0.5em', paddingLeft: '0.5em', color: '#a89fbd' }}>{t.ja}</span>}
      </div>
    );
  };
  return (
    <div data-planet-title-host aria-hidden style={{ position: 'absolute', left: 0, right: 0, bottom: 102, zIndex: 18, pointerEvents: 'none', display: 'grid', justifyItems: 'center' }}>
      <style>{'@keyframes ptIn{from{opacity:0}to{opacity:1}}@keyframes ptSpace{from{letter-spacing:.95em}}@keyframes ptOut{from{opacity:1}to{opacity:0}}'}</style>
      <div style={{ position: 'relative' }}>{prev && one(prev, true)}{one(id, false)}</div>
    </div>
  );
}
