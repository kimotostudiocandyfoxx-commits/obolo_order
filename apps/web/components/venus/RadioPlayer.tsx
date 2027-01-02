'use client';
// The radio player of Venus (VENUS-DESIGN-V2 section 7): a dial ring with a needle (drag to seek), play / pause, +-15 s, speed 1 / 1.25 / 1.5, and RESUME where you stopped. All rules are pure (lib/venus/radioResume.ts);
// this file is only the picture and the pointer. The engine is injected: the real one wraps an audio element, the lab / tests use the fake with a manual clock (window.__radio.step).
import { useEffect, useMemo, useRef, useState } from 'react';
import { DIAL_SWEEP, MAX_SEC, SPEEDS, angleOfPoint, createResumeStore, dialToSec, formatTime, nextSpeed, resumePoint, secToDial, skip, type KV, type RadioEngine } from '@/lib/venus/radioResume';

export type RadioPlayerProps = { workId: string; title: string; genreWord: string; engine: RadioEngine; kv: KV; onClose?: () => void };
export type RadioApi = { state(): Record<string, unknown>; step(sec: number): void; seekDial(rad: number): void; skip(dir: 1 | -1): void; speed(): void; toggle(): void; flush(): void };
const T = { play: 'さいせい', pause: 'ていし', back: 'もどる', resume: 'つづきから', speed: 'はやさ', back15: '15びょう もどる', fwd15: '15びょう すすむ' };
const SIZE = 300, C = SIZE / 2, R = 118;
const pt = (a: number, r: number) => ({ x: C + Math.sin(a) * r, y: C - Math.cos(a) * r });

export function RadioPlayer(p: RadioPlayerProps) {
  const store = useMemo(() => createResumeStore(p.kv), [p.kv]);
  const [snap, setSnap] = useState({ pos: 0, dur: p.engine.duration(), playing: false, rate: 1, resumed: false });
  const dragging = useRef(false); const svg = useRef<SVGSVGElement>(null); const clock = useRef(0);
  const read = (resumed?: boolean) => setSnap((s) => ({ pos: p.engine.position(), dur: Math.min(MAX_SEC, p.engine.duration()), playing: p.engine.playing(), rate: p.engine.rate(), resumed: resumed ?? s.resumed }));
  useEffect(() => {
    const at = resumePoint(store.get(p.workId), p.engine.duration()); if (at > 0) { p.engine.seek(at); read(true); } else read(false);
    const id = window.setInterval(() => { clock.current += 0.25; read(); if (p.engine.playing()) store.save(p.workId, p.engine.position(), clock.current); }, 250);
    return () => { window.clearInterval(id); store.flush(p.workId, p.engine.position()); p.engine.pause(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toggle = () => { if (p.engine.playing()) { p.engine.pause(); store.flush(p.workId, p.engine.position()); } else p.engine.play(); read(); };
  const seekTo = (sec: number) => { p.engine.seek(sec); store.flush(p.workId, p.engine.position()); read(); };
  const onPointer = (e: React.PointerEvent) => { const r = svg.current!.getBoundingClientRect(); const k = SIZE / r.width; seekTo(dialToSec(angleOfPoint(C, C, (e.clientX - r.left) * k, (e.clientY - r.top) * k), snap.dur)); };
  useEffect(() => {
    const w = window as unknown as { __radio?: RadioApi };
    w.__radio = { state: () => ({ pos: p.engine.position(), dur: p.engine.duration(), playing: p.engine.playing(), rate: p.engine.rate(), saved: store.get(p.workId) }), step: (s) => { p.engine.step?.(s); clock.current += s; if (p.engine.playing()) store.save(p.workId, p.engine.position(), clock.current); read(); }, seekDial: (a) => seekTo(dialToSec(a, p.engine.duration())), skip: (d) => seekTo(skip(p.engine.position(), p.engine.duration(), d)), speed: () => { p.engine.setRate(nextSpeed(p.engine.rate())); read(); }, toggle, flush: () => store.flush(p.workId, p.engine.position()) };
    return () => { delete w.__radio; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const a = secToDial(snap.pos, snap.dur); const needle = pt(a, R - 10), tail = pt(a + Math.PI, 14);
  const ticks = Array.from({ length: 28 }, (_, i) => { const t = -DIAL_SWEEP / 2 + (i / 27) * DIAL_SWEEP; const big = i % 3 === 0; return { a: pt(t, R - (big ? 18 : 10)), b: pt(t, R), big }; });
  const arcEnd = pt(a, R - 2), arcStart = pt(-DIAL_SWEEP / 2, R - 2);
  const btn = { border: '2px solid #d9c6ee', background: 'rgba(255,250,254,0.96)', color: '#6e5a86', borderRadius: 999, fontWeight: 700, fontSize: 15, padding: '10px 16px', boxShadow: '0 4px 14px rgba(120,70,60,0.18)', touchAction: 'manipulation' } as const;
  return (
    <div data-testid="radio-player" style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, background: 'linear-gradient(#cdb5e4, #f3c7ba 55%, #f9dcc0)', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif', color: '#6a4a46', userSelect: 'none', WebkitUserSelect: 'none' }}>
      {p.onClose && <button style={{ ...btn, position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))', padding: '6px 16px' }} onClick={p.onClose} aria-label={T.back}>‹</button>}
      <div style={{ textAlign: 'center' }}><div style={{ fontWeight: 800, fontSize: 20 }}>{p.title}</div><div style={{ fontSize: 13, opacity: 0.75, marginTop: 2 }}>{p.genreWord}{snap.resumed ? `  ・  ${T.resume}` : ''}</div></div>
      <svg ref={svg} viewBox={`0 0 ${SIZE} ${SIZE}`} width="min(78vw, 330px)" height="min(78vw, 330px)" style={{ touchAction: 'none' }} onPointerDown={(e) => { dragging.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); onPointer(e); }} onPointerMove={(e) => { if (dragging.current) onPointer(e); }} onPointerUp={() => { dragging.current = false; }} onPointerCancel={() => { dragging.current = false; }}>
        <circle cx={C} cy={C} r={R + 14} fill="#fdf6ff" stroke="#d9c6ee" strokeWidth="4" />
        <circle cx={C} cy={C} r={R - 24} fill="#fbe3d0" />
        {ticks.map((t, i) => <line key={i} x1={t.a.x} y1={t.a.y} x2={t.b.x} y2={t.b.y} stroke="#9a7a6a" strokeWidth={t.big ? 3 : 2} strokeLinecap="round" />)}
        <path d={`M ${arcStart.x} ${arcStart.y} A ${R - 2} ${R - 2} 0 ${a + DIAL_SWEEP / 2 > Math.PI ? 1 : 0} 1 ${arcEnd.x} ${arcEnd.y}`} fill="none" stroke="#e98f84" strokeWidth="6" strokeLinecap="round" opacity="0.8" />
        <line x1={tail.x} y1={tail.y} x2={needle.x} y2={needle.y} stroke="#cf6f68" strokeWidth="6" strokeLinecap="round" /><circle cx={C} cy={C} r="12" fill="#d9ad4b" />
        <text x={C} y={C + 58} textAnchor="middle" fontSize="26" fontWeight="800" fill="#6a4a46">{formatTime(snap.pos)}</text>
        <text x={C} y={C + 80} textAnchor="middle" fontSize="14" fill="#8a6a60">{formatTime(snap.dur)}</text>
      </svg>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <button data-testid="back15" style={btn} onClick={() => seekTo(skip(snap.pos, snap.dur, -1))} aria-label={T.back15}>-15</button>
        <button data-testid="toggle" style={{ ...btn, padding: '16px 30px', fontSize: 18, background: '#fff0e2' }} onClick={toggle}>{snap.playing ? T.pause : T.play}</button>
        <button data-testid="fwd15" style={btn} onClick={() => seekTo(skip(snap.pos, snap.dur, 1))} aria-label={T.fwd15}>+15</button>
      </div>
      <button data-testid="speed" style={btn} onClick={() => { p.engine.setRate(nextSpeed(snap.rate)); read(); }} aria-label={T.speed}>{snap.rate === 1 ? '1x' : `${snap.rate}x`}</button>
      <div style={{ fontSize: 11, opacity: 0.6 }}>{SPEEDS.join(' / ')}x</div>
    </div>
  );
}
