'use client';
// The inside of My Theatre: the painted room marsC9 (public/mars/inside.webp) as a wide picture to drag sideways. My own past films hang in the painted frames (the 6 newest), the shelves open the list of all of them (newest first, the 88 cap), the big screen plays them one after another.
// The picture has no animal in it. Hotspots and frames are measured on the painting (1536 x 1024) and written in percent.
import { useEffect, useMemo, useRef, useState } from 'react';
import { NAMES, WALL } from '@/lib/marsplay/config';
import type { MarsFilm, MarsSource } from '@/lib/marsplay/types';
import { Film } from './Film';
import { FONT, INK, PILL } from './MarsPlay';

const W = 1536, H = 1024; const pc = (x: number, of: number) => `${(x / of) * 100}%`;
type Quad = readonly (readonly [number, number])[];
/** the picture areas of the six painted frames and of the big screen (corner points, clockwise from the top left) */
export const FRAMES: readonly Quad[] = [[[361, 332], [450, 341], [448, 418], [361, 412]], [[1039, 340], [1121, 332], [1120, 413], [1040, 416]], [[366, 454], [446, 455], [445, 517], [367, 515]], [[1043, 460], [1118, 457], [1118, 516], [1043, 518]], [[129, 267], [229, 291], [228, 390], [130, 377]], [[1210, 318], [1289, 297], [1290, 391], [1210, 407]]];
export const SCREEN = { x: 558, y: 313, w: 373, h: 216 } as const;
const box = (q: Quad) => { const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]); const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y; return { x, y, w, h, clip: `polygon(${q.map((p) => `${((p[0] - x) / w) * 100}% ${((p[1] - y) / h) * 100}%`).join(',')})` }; };
const T = { out: 'でる', empty: 'まだ映像がないよ', list: 'いままでの映像', stop: 'とじる', play: 'さいせい', pause: 'とめる' };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function MarsInterior({ source, onExit }: { source: MarsSource; onExit: () => void }) {
  const [films, setFilms] = useState<MarsFilm[] | null>(null); const [n, setN] = useState<number | null>(null); const [list, setList] = useState(false); const [playing, setPlaying] = useState(true); const [time, setTime] = useState<[number, number]>([0, 0]); const [box2, setBox2] = useState({ w: 390, h: 844 }); const sc = useRef<HTMLDivElement>(null);
  useEffect(() => { let on = true; void source.ownPast().then((f) => { if (on) setFilms(f.slice(0, WALL.cap)); }).catch(() => { if (on) setFilms([]); }); return () => { on = false; }; }, [source]);
  useEffect(() => { const el = sc.current!; const f = () => setBox2({ w: el.clientWidth, h: el.clientHeight }); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []);
  const pw = Math.max(box2.w, (box2.h * W) / H), ph = (pw * H) / W; const film = n === null ? null : films?.[n] ?? null;
  const centre = (x: number, smooth: boolean) => { const el = sc.current; el?.scrollTo({ left: (x / W) * pw - box2.w / 2, behavior: smooth ? 'smooth' : 'auto' }); };
  useEffect(() => { centre(SCREEN.x + SCREEN.w / 2, false); }, [pw, box2.w]); // eslint-disable-line react-hooks/exhaustive-deps
  const play = (i: number) => { if (!films?.[i]) return false; setN(i); setPlaying(true); setTime([0, films[i].seconds]); setList(false); return true; };
  const step = (d: 1 | -1) => { if (n === null || !films?.length) return; play((n + d + films.length) % films.length); };
  useEffect(() => { const w = window as unknown as { __marsIn?: unknown }; w.__marsIn = { state: () => ({ ready: films !== null, films: films?.length ?? 0, play: film?.id ?? null, playing, list, time: +time[0].toFixed(2), video: (() => { const v = document.querySelector('[data-testid="mars-inside"] video') as HTMLVideoElement | null; return v ? { t: v.currentTime, paused: v.paused, size: v.videoWidth } : null; })() }), play, step, list: (b: boolean) => setList(b), close: () => setN(null), scroll: (x: number) => centre(x, false) }; return () => { delete w.__marsIn; }; });
  // watching: the room comes closer until the painted screen fills the width of the phone
  const zoom = useMemo(() => Math.max(1, Math.min(2.6, (box2.w * 0.94) / ((SCREEN.w / W) * pw))), [box2.w, pw]); const cx = ((SCREEN.x + SCREEN.w / 2) / W) * pw, cy = ((SCREEN.y + SCREEN.h / 2) / H) * ph; const on = !!film;
  const at = (x: number, y: number, w: number, h: number): React.CSSProperties => ({ position: 'absolute', left: pc(x, W), top: pc(y, H), width: pc(w, W), height: pc(h, H) }); const hot: React.CSSProperties = { border: 'none', background: 'transparent', padding: 0, borderRadius: 20 };
  return (
    <div data-testid="mars-inside" style={{ position: 'fixed', inset: 0, background: '#f3c3cf', fontFamily: FONT, userSelect: 'none', WebkitUserSelect: 'none', overflow: 'hidden' }}>
      <div ref={sc} data-scroll style={{ position: 'absolute', inset: 0, overflowX: on ? 'hidden' : 'auto', overflowY: 'hidden', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x' }}>
        <div style={{ position: 'relative', width: pw, height: ph, marginTop: Math.min(0, (box2.h - ph) / 2), background: 'url(/mars/inside.webp) 0 0 / 100% 100%', transformOrigin: `${cx}px ${cy}px`, transform: on ? `translateY(${Math.round(box2.h * 0.4 - cy - Math.min(0, (box2.h - ph) / 2))}px) scale(${zoom})` : 'none', transition: 'transform .6s ease' }}>
          {FRAMES.map((q, i) => { const b = box(q), f = films?.[i]; return f ? <button key={f.id} data-testid={`frame-${i}`} aria-label={f.title} onClick={() => play(i)} style={{ ...at(b.x, b.y, b.w, b.h), border: 'none', padding: 0, clipPath: b.clip, background: `center/cover url(${f.poster})`, filter: 'saturate(.92) brightness(.97)' }} /> : null; })}
          <button data-testid="shelf-left" aria-label={T.list} onClick={() => setList(true)} style={{ ...at(60, 400, 290, 130), ...hot }} /><button data-testid="shelf-right" aria-label={T.list} onClick={() => setList(true)} style={{ ...at(1130, 420, 200, 120), ...hot }} />
          <button data-testid="projector" aria-label={T.play} onClick={() => play(0)} style={{ ...at(185, 470, 150, 200), ...hot }} /><button data-testid="inside-door" aria-label={T.out} onClick={onExit} style={{ ...at(1415, 320, 110, 390), ...hot }} />
          {film ? <div style={{ ...at(SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h) }}><Film film={film} playing={playing} muted={false} onTime={(t, d) => setTime([t, d])} onEnd={() => step(1)} style={{ position: 'absolute', inset: 0 }} /><button aria-label={playing ? T.pause : T.play} onClick={() => setPlaying((v) => !v)} style={{ position: 'absolute', inset: 0, ...hot }} /></div> : <button data-testid="screen" aria-label={T.play} onClick={() => play(0)} style={{ ...at(SCREEN.x, SCREEN.y, SCREEN.w, SCREEN.h), ...hot }} />}
        </div>
      </div>
      {!on && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(24px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', gap: 10 }}><button data-testid="open-list" style={PILL} onClick={() => setList((v) => !v)}>{T.list}</button><button data-testid="inside-exit" style={PILL} onClick={onExit}>{T.out}</button></div>}
      {!on && films?.length === 0 && <div style={{ position: 'absolute', left: 0, right: 0, top: '62%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ ...PILL }}>{T.empty}</div></div>}
      {film && <div style={{ position: 'absolute', left: 14, right: 14, bottom: 'max(20px, env(safe-area-inset-bottom))', background: 'rgba(255,250,246,0.96)', borderRadius: 24, padding: '14px 16px 16px', color: INK, boxShadow: '0 8px 24px rgba(150,80,100,0.28)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontWeight: 800, fontSize: 17 }}><span>{film.title}</span><span style={{ fontSize: 12, fontWeight: 700, opacity: 0.8 }}>{mmss(time[0])} / {mmss(time[1])}</span></div>
        <div style={{ height: 6, borderRadius: 3, background: '#f6dcdf', margin: '10px 0 14px', overflow: 'hidden' }}><div style={{ width: `${Math.min(100, (time[0] / Math.max(0.1, time[1])) * 100)}%`, height: '100%', background: '#e88ea4', borderRadius: 3 }} /></div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}><button data-testid="prev" aria-label="まえ" style={{ ...PILL, padding: '10px 18px' }} onClick={() => step(-1)}>‹</button><button data-testid="toggle" style={{ ...PILL, padding: '10px 22px' }} onClick={() => setPlaying((v) => !v)}>{playing ? T.pause : T.play}</button><button data-testid="next" aria-label="つぎ" style={{ ...PILL, padding: '10px 18px' }} onClick={() => step(1)}>›</button><button data-testid="stop" style={{ ...PILL, padding: '10px 18px' }} onClick={() => setN(null)}>{T.stop}</button></div></div>}
      {list && !on && <div data-testid="past-list" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '58%', display: 'flex', flexDirection: 'column', background: 'rgba(255,250,246,0.98)', borderRadius: '24px 24px 0 0', boxShadow: '0 -8px 24px rgba(150,80,100,0.25)', color: INK }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 18px 8px', fontWeight: 800 }}><span>{NAMES.mine}  {films?.length ?? 0}</span><button data-testid="list-close" style={{ ...PILL, padding: '6px 16px', fontSize: 14 }} onClick={() => setList(false)}>{T.stop}</button></div>
        <div data-scroll style={{ overflowY: 'auto', padding: '4px 14px max(18px, env(safe-area-inset-bottom))', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 10 }}>{films?.length ? films.map((f, i) => <button key={f.id} data-testid={`past-${i}`} onClick={() => play(i)} style={{ border: 'none', background: 'transparent', padding: 0, color: INK, fontFamily: 'inherit', fontSize: 11, fontWeight: 700 }}><div style={{ width: '100%', aspectRatio: '1.5', borderRadius: 12, marginBottom: 4, background: `center/cover url(${f.poster})` }} />{f.title}</button>) : <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 20 }}>{T.empty}</div>}</div></div>}
    </div>
  );
}
