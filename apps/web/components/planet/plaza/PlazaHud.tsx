'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { BluenaMark } from '@/components/bluena/BluenaMark';
import { InkWipe } from '@/components/trip3d/InkWipe';
import { useUiScale } from '@/lib/meadow/useUiScale';
import { discIcon } from '@/components/planet/warp/discPaint';
import { currentPlanet } from '@/lib/planet/current';
import { planetOf } from '@/lib/planet/planets';
import type { PlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';

/**
 * THE SCREEN of every plaza, as on Jupiter: pouch with the keep count top left; small round map, おうち and ちず top right. Icons only, nothing else. The planet gives its colours and, ten times a second, where things are.
 */
export type MapView = { /** world units from the centre to the map's edge */ radius: number; me: { x: number; z: number }; places: readonly { x: number; z: number; colour: string; my?: boolean }[]; things?: readonly { x: number; z: number; colour: string }[] };
/** paints the round map (pure but for the canvas): ground, things as dots, places, me in red */
export function paintPlazaMap(g: CanvasRenderingContext2D, W: number, v: MapView, c: { ground: string; outside: string; ink: string }) {
  const k = W / 2 / (v.radius * 1.08), u = W / 124, at = (x: number, z: number, r: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc(W / 2 + x * k, W / 2 + z * k, r * u, 0, Math.PI * 2); g.fill(); };
  g.clearRect(0, 0, W, W); g.save(); g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); g.clip(); g.fillStyle = c.outside; g.fillRect(0, 0, W, W); g.fillStyle = c.ground; g.beginPath(); g.arc(W / 2, W / 2, v.radius * k, 0, Math.PI * 2); g.fill();
  for (const t of v.things ?? []) at(t.x, t.z, 1.6, t.colour); for (const p of v.places) at(p.x, p.z, p.my ? 5.4 : 3.6, p.colour); at(v.me.x, v.me.z, 3.9, '#e8584a'); g.restore();
  g.strokeStyle = `${c.ink}88`; g.lineWidth = 2 * u; g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2 * u, 0, Math.PI * 2); g.stroke();
}
export type PlazaHudProps = { pouch: number; map: () => MapView | null; /** at home: glide back to the start; while visiting: go home */ onHome: () => void; /** a small planet under ちず: opens the rocket's destination card (Jupiter: the planet in the sky, or this icon while it is hidden) */ onRocket?: () => void; paper?: string; ink?: string; shade?: string; ground?: string; outside?: string; hidden?: boolean };
export function PlazaHud({ pouch, map, onHome, onRocket, paper = '#fff6de', ink = '#6b4a2e', shade = '#d9c49a', ground = '#dfe6f4', outside = '#cfe0f5', hidden }: PlazaHudProps) {
  const k = useUiScale(), small = useRef<HTMLCanvasElement>(null), big = useRef<HTMLCanvasElement>(null), mapRef = useRef(map); mapRef.current = map; const [open, setOpen] = useState(false), sky = useMemo(() => (onRocket ? discIcon(currentPlanet().world.skyDisc.planet, 72) : ''), [!!onRocket]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (hidden) return; const draw = () => { const v = mapRef.current(); if (v) for (const c of [small.current, big.current]) { const g = c?.getContext('2d'); if (c && g) paintPlazaMap(g, c.width, v, { ground, outside, ink }); } }; draw(); const id = window.setInterval(draw, 120); return () => window.clearInterval(id); }, [hidden, open, ground, outside, ink]);
  if (hidden) return null;
  const round: CSSProperties = { background: paper, borderRadius: 999, border: `2px solid ${ink}22`, boxShadow: `0 2px 0 ${shade}`, display: 'grid', placeItems: 'center', padding: 0 }, p = { fill: 'none', stroke: ink, strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }, pz = Math.max(56, 44 * k), top = 'max(12px, env(safe-area-inset-top))', stop = (e: React.PointerEvent) => e.stopPropagation();
  return (
    <>
      <div data-plaza-pouch data-testid="plaza-pouch" style={{ ...round, position: 'absolute', left: 12, top, width: pz, height: pz, pointerEvents: 'none' }}><BluenaMark size={pz * 0.84} /><span style={{ position: 'absolute', right: -6, bottom: -4, minWidth: 20 * k, height: 20 * k, borderRadius: 99, background: '#f4a98a', color: '#fff', fontSize: 12 * k, fontWeight: 800, display: 'grid', placeItems: 'center', padding: '0 5px', border: `2px solid ${paper}` }}>{pouch}</span></div>
      <div style={{ ...round, position: 'absolute', right: 10, top, width: 70 * k, height: 70 * k, pointerEvents: 'none' }}><canvas ref={small} width={Math.round(124 * k)} height={Math.round(124 * k)} style={{ width: 62 * k, height: 62 * k }} /></div>
      <div style={{ position: 'absolute', right: 12, top: `calc(${top} + ${82 * k}px)`, display: 'flex', flexDirection: 'column', gap: 10 * k }}>
        <button data-ui aria-label="おうち" data-testid="plaza-home" onPointerDown={stop} onClick={onHome} style={{ ...round, width: 44 * k, height: 44 * k, pointerEvents: 'auto' }}><svg width={24 * k} height={24 * k} viewBox="0 0 24 24" aria-hidden><path {...p} d="M4 11l8-6 8 6" /><path {...p} d="M6 10v9h12v-9" fill="#f2e2b8" /><path {...p} d="M10 19v-5h4v5" /></svg></button>
        <button data-ui aria-label="ちず" data-testid="plaza-map" onPointerDown={stop} onClick={() => setOpen(true)} style={{ ...round, width: 44 * k, height: 44 * k, pointerEvents: 'auto' }}><svg width={24 * k} height={24 * k} viewBox="0 0 24 24" aria-hidden><path {...p} d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z" fill={ground} /><path {...p} d="M9 4v14M15 6v14" /></svg></button>
        {onRocket ? <button data-ui aria-label="惑星" data-testid="plaza-rocket" onPointerDown={stop} onClick={onRocket} style={{ ...round, width: 44 * k, height: 44 * k, padding: 4, pointerEvents: 'auto' }}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={sky} alt="" draggable={false} style={{ width: '100%', height: '100%' }} /></button> : null}
      </div>
      {open ? <div data-ui data-testid="plaza-big-map" onPointerDown={stop} onPointerUp={stop} /* closes on the click: closing on the press would give the click to what lies below */ onClick={(e) => { e.stopPropagation(); setOpen(false); }} style={{ position: 'absolute', inset: 0, zIndex: 30, display: 'grid', placeItems: 'center', background: '#3a241022', pointerEvents: 'auto' }}><div style={{ ...round, width: 'min(84vw, 70vh, 560px)', aspectRatio: '1', borderRadius: '50%' }}><canvas ref={big} width={720} height={720} style={{ width: '94%', height: '94%' }} /></div></div> : null}
    </>
  );
}

/** the flight to someone's plaza and back: the brush wipe in the planet's colours, the swap under it, then the name for 3 s. Put it once over the whole plaza, outside the part that is rebuilt */
export function PlazaVisitLayer({ planet, v, ready, paper = '#fff6de', ink = '#6b4a2e', font }: { planet: string; v: PlazaVisit; /** the new scene has drawn (asked after the swap; at most 2.6 s) */ ready?: () => boolean; paper?: string; ink?: string; font?: string }) {
  const [shown, setShown] = useState<number | null>(null);
  // the name comes when the new scene is on the screen (the wipe holds for at most 2.6 s)
  useEffect(() => { if (!v.banner) return; const k = v.banner.key, t0 = performance.now(); let t = 0; const wait = () => { const ms = performance.now() - t0; if (ms < 400 || (ready && !ready() && ms < 2600)) { t = window.setTimeout(wait, 120); return; } setShown(k); t = window.setTimeout(() => setShown((s) => (s === k ? null : s)), 3800); }; wait(); return () => window.clearTimeout(t); }, [v.banner]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <InkWipe run={v.flight} onCovered={v.covered} ready={ready} colors={[...planetOf(planet).paint.wipe]} />
      {v.banner && shown === v.banner.key ? <div key={shown} data-testid="plaza-banner" style={{ position: 'absolute', left: '50%', top: 'calc(max(12px, env(safe-area-inset-top)) + 64px)', transform: 'translateX(-50%)', background: paper, color: ink, border: `2px solid ${ink}33`, borderRadius: 999, padding: '8px 16px', fontWeight: 800, fontSize: 14, whiteSpace: 'nowrap', pointerEvents: 'none', zIndex: 8, fontFamily: font, animation: 'pz-name 3.8s ease both' }}><style>{'@keyframes pz-name{0%,10%{opacity:0}22%,84%{opacity:1}100%{opacity:0}}@media (prefers-reduced-motion: reduce){[data-testid=plaza-banner]{animation:none!important}}'}</style>{v.banner.text}</div> : null}
    </>
  );
}
