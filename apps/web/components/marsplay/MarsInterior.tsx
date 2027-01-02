'use client';
// Inside a theatre, Mars's own way (PLANET-RECIPE-V2, "What is the same as Jupiter, and what should differ"): My Theatre (my own films older than 88 h) or one of the 8 oshi theatres (the 88 of lib/oshi/gallery.ts). One wide painting to drag sideways; films hang as framed posters, the first ones near the door, the rest on the
// curtain wall further left. Tap a poster: the lights go down, the curtain opens, the film plays on the big screen. Tap the film again = keep it in Bluena; tap beside it = the lights go up again. でる is always at the top left; an oshi theatre has the one 推す heart. The pictures have no animal in them; places: lib/marsplay/rooms.ts.
import { useEffect, useMemo, useRef, useState } from 'react';
import { WALL, siteById } from '@/lib/marsplay/config';
import { ACT_CALM_MS, ACT_MS, MY_ROOM, WING, oshiRoom, wingAt, wingWidth, type Box, type Quad } from '@/lib/marsplay/rooms';
import type { MarsFilm, MarsSource } from '@/lib/marsplay/types';
import { CUES, type Cue } from '@/lib/marsplay/cues';
import { INSIDE_OUT, INSIDE_WORDS } from '@/lib/planet/insideUi';
import { playSample, playSfx } from '@/lib/planetTemplate/sfx';
import { Film } from './Film';
import { FONT, INK, PILL } from './MarsPlay';

const LOOK = { ...PILL, zIndex: 5 } as const;
const box = (q: Quad) => { const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]); const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y; return { x, y, w, h, clip: `polygon(${q.map((p) => `${((p[0] - x) / w) * 100}% ${((p[1] - y) / h) * 100}%`).join(',')})` }; };
const T = { out: INSIDE_WORDS.out, empty: 'まだ映像がないよ', stop: 'とじる', play: 'さいせい', kept: 'ブルーナに入れた', again: 'もういちど タップで ブルーナへ', push: '推す', unpush: '推すのをやめる' };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const sound = (c: Cue) => { const q = CUES[c]; if ('sfx' in q) playSfx(q.sfx, true); else playSample(q.sample, q.level); };
/** room = looking round, act = the lights go down and the curtain opens, play = the film runs */
type Phase = 'room' | 'act' | 'play';

export function MarsInterior({ site, source, pushed, onPush, onExit, reducedMotion }: { site: string; source: MarsSource; /** 推す (oshi theatres) */ pushed?: boolean; onPush?: () => void; onExit: () => void; reducedMotion?: boolean }) {
  const genre = siteById(site)?.genre ?? null, R = useMemo(() => (genre ? oshiRoom(genre) : MY_ROOM), [genre]); const W = R.w, H = R.h, S = R.screen;
  const calm = useMemo(() => !!reducedMotion || (typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches), [reducedMotion]);
  const [films, setFilms] = useState<MarsFilm[] | null>(null); const [n, setN] = useState<number | null>(null); const [phase, setPhase] = useState<Phase>('room'); const [kept, setKept] = useState<readonly string[]>([]); const [time, setTime] = useState<[number, number]>([0, 0]); const [view, setView] = useState({ w: 390, h: 844 }); const sc = useRef<HTMLDivElement>(null);
  useEffect(() => { let on = true; void (genre ? source.gallery(genre) : source.ownPast()).then((f) => { if (on) setFilms(f.slice(0, WALL.cap)); }).catch(() => { if (on) setFilms([]); }); return () => { on = false; }; }, [source, genre]);
  useEffect(() => { const el = sc.current!; const f = () => setView({ w: el.clientWidth, h: el.clientHeight }); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []);
  const u = Math.max(view.w / W, view.h / H), pw = W * u, ph = H * u, up = Math.min(0, (view.h - ph) / 2), wing = wingWidth(films?.length ?? 0, R.frames.length) * u; const film = n === null ? null : films?.[n] ?? null; const show = phase === 'act' || phase === 'play';
  const look = (x: number, smooth: boolean) => sc.current?.scrollTo({ left: wing + x * u - view.w / 2, behavior: smooth && !calm ? 'smooth' : 'auto' });
  useEffect(() => { look(R.enter, false); }, [pw, view.w, wing]); // eslint-disable-line react-hooks/exhaustive-deps
  /** a poster was tapped: the film goes to the big screen */
  const start = (i: number) => { if (!films?.[i]) return false; sound('start'); setN(i); setTime([0, films[i].seconds]); look(S.x + S.w / 2, true); setPhase('act'); return true; };
  const keep = () => { if (film && !kept.includes(film.id)) { setKept((k) => [...k, film.id]); void source.keep(film.id); sound('keep'); } };
  const back = () => { sound('close'); setPhase('room'); setN(null); };
  useEffect(() => { if (phase !== 'act') return; const t = window.setTimeout(() => setPhase('play'), calm ? ACT_CALM_MS : ACT_MS); return () => window.clearTimeout(t); }, [phase, calm]);
  useEffect(() => { const w = window as unknown as { __marsIn?: unknown }; w.__marsIn = { state: () => ({ ready: films !== null, site, films: films?.length ?? 0, phase, film: film?.id ?? null, kept: kept.length, time: +time[0].toFixed(2), video: (() => { const v = document.querySelector('[data-testid="mars-inside"] video') as HTMLVideoElement | null; return v ? { t: v.currentTime, paused: v.paused, size: v.videoWidth } : null; })() }), start, back, keep, look: (x: number) => look(x, false) }; return () => { delete w.__marsIn; }; });
  // watching: the camera moves in until the painted screen and a little of its curtains fill the width
  const zoom = Math.max(0.9, Math.min(2.4, (view.w * 0.86) / (S.w * u), (view.h * 0.62) / (S.h * u))); const cx = (S.x + S.w / 2) * u, cy = (S.y + S.h / 2) * u; const lift = Math.min(view.h * 0.42 - cy - up, zoom < 1 ? -up - cy * (1 - zoom) : Infinity); /* a painting made smaller stays at the top edge: below it the painted floor goes on, mirrored */ const ease = calm ? 'none' : 'transform .6s ease .4s';
  const at = (b: Box): React.CSSProperties => ({ position: 'absolute', left: b.x * u, top: b.y * u, width: b.w * u, height: b.h * u }); const hot: React.CSSProperties = { border: 'none', background: 'transparent', padding: 0, borderRadius: 20 };
  const half = (left: boolean): React.CSSProperties => ({ position: 'absolute', top: 0, bottom: 0, width: '51%', [left ? 'left' : 'right']: 0, background: `url(${R.curtain}) 0 0 / 100% 100%`, transformOrigin: left ? '0 0' : '100% 0', boxShadow: '0 2px 10px rgba(90,40,70,0.35)', animation: calm ? undefined : `mars-curtain ${ACT_MS}ms ease both` });
  return (
    <div data-testid="mars-inside" style={{ position: 'fixed', inset: 0, background: genre ? '#efcda6' : '#f3c3cf', fontFamily: FONT, userSelect: 'none', WebkitUserSelect: 'none', overflow: 'hidden', animation: 'mars-in .35s ease both' }}>
      <style>{'@keyframes mars-pop{40%{transform:scale(1.3)}}@keyframes mars-in{from{opacity:0}to{opacity:1}}@keyframes mars-up{from{opacity:0;transform:translateY(24px) scale(.94)}to{opacity:1;transform:none}}@keyframes mars-curtain{0%{opacity:0;transform:none}25%{opacity:1;transform:none}45%{transform:none}100%{opacity:1;transform:scaleX(.1)}}'}</style>
      <div ref={sc} data-scroll style={{ position: 'absolute', inset: 0, zIndex: 0, overflowX: show ? 'hidden' : 'auto', overflowY: 'hidden', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x' }}>
        <div style={{ position: 'relative', width: wing + pw, height: ph, marginTop: up }}>
          {wing > 0 && <div data-testid="wing" style={{ position: 'absolute', left: 0, top: 0, width: wing + 2, height: ph, overflow: 'hidden', background: `url(${R.wall}) right 0 top 0 / auto ${ph}px repeat-x` }}>
            {films!.slice(R.frames.length).map((f, i) => { const p = wingAt(i), j = i + R.frames.length; return <button key={f.id} data-testid={`frame-${j}`} aria-label={f.title} onClick={() => start(j)} style={{ position: 'absolute', right: p.right * u, top: p.y * u, width: WING.w * u, height: WING.h * u, padding: 0, border: `${9 * u}px solid #d9a860`, borderImage: 'url(/mars/frame.webp) 30 / 1 / 0 stretch', background: '#fdeee6' }}><img src={f.poster} alt="" loading="lazy" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></button>; })}</div>}
          <div style={{ position: 'absolute', left: wing, top: 0, width: pw, height: ph, background: `url(${R.img}) 0 0 / 100% 100%`, transformOrigin: `${cx}px ${cy}px`, transform: show ? `translateY(${lift}px) scale(${zoom})` : 'none', transition: ease, zIndex: show ? 2 : 0 }}>
            {zoom < 1 && <div aria-hidden style={{ position: 'absolute', left: 0, right: 0, top: '99.8%', height: '11.5%', background: `url(${R.img}) 0 100% / 100% ${ph}px`, transform: 'scaleY(-1)' }} />}
            {R.frames.map((q, i) => { const b = box(q), f = films?.[i]; return f ? <button key={f.id} data-testid={`frame-${i}`} aria-label={f.title} onClick={() => start(i)} style={{ ...at(b), border: 'none', padding: 0, clipPath: b.clip, background: `center/cover url(${f.poster})`, filter: 'saturate(.92) brightness(.97)' }} /> : null; })}
            {R.door && <button data-testid="inside-door" aria-label={T.out} onClick={onExit} style={{ ...at(R.door), ...hot }} />}
            <div style={{ ...at(S), boxShadow: `0 0 0 4000px rgba(74,40,72,${show ? 0.5 : 0})`, transition: 'box-shadow .35s', pointerEvents: show ? 'auto' : 'none' }}>
              {film && show && <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}><Film film={film} playing={phase === 'play'} muted={false} onTime={(t, d) => setTime([t, d])} onEnd={back} style={{ position: 'absolute', inset: 0 }} />{phase === 'act' && !calm && <><div style={half(true)} /><div style={half(false)} /></>}</div>}
            </div>
          </div>
        </div>
      </div>
      {phase === 'act' && <button data-testid="skip" aria-label={T.play} onClick={() => setPhase('play')} style={{ position: 'absolute', inset: 0, ...hot }} />}
      {phase === 'play' && film && <><button data-testid="stop" aria-label={T.stop} onClick={back} style={{ position: 'absolute', inset: 0, ...hot }} /><button data-testid="film" aria-label={film.title} onClick={keep} style={{ position: 'absolute', left: view.w / 2 - (S.w * u * zoom) / 2, top: up + lift + cy - (S.h * u * zoom) / 2, width: S.w * u * zoom, height: S.h * u * zoom, ...hot, borderRadius: 0 }} />
        <div style={{ position: 'absolute', left: 0, right: 0, top: up + lift + cy + (S.h * u * zoom) / 2 + 34, display: 'flex', justifyContent: 'center', pointerEvents: 'none', animation: 'mars-in .3s ease both' }}><div style={{ minWidth: 190, maxWidth: 'min(84vw, 420px)', background: 'rgba(255,250,246,0.95)', borderRadius: 20, padding: '10px 20px 12px', color: INK, textAlign: 'center', boxShadow: '0 8px 24px rgba(120,60,90,0.28)' }}>
          <div style={{ fontWeight: 800, fontSize: 17, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{film.title}</div><div style={{ fontSize: 13, opacity: 0.85, marginTop: 1 }}>{film.author.displayName}</div><div style={{ height: 5, borderRadius: 3, background: '#f6dcdf', margin: '8px 0 6px', overflow: 'hidden' }}><div style={{ width: `${Math.min(100, (time[0] / Math.max(0.1, time[1])) * 100)}%`, height: '100%', background: '#e88ea4' }} /></div><div data-testid="keep-line" style={{ fontSize: 12, opacity: 0.85 }}>{kept.includes(film.id) ? T.kept : T.again}</div></div></div></>}
      {films?.length === 0 && <div style={{ position: 'absolute', left: 0, right: 0, top: '62%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ ...PILL, pointerEvents: 'none' }}>{T.empty}</div></div>}
      <button data-testid="inside-exit" style={{ ...LOOK, ...INSIDE_OUT }} onClick={() => { sound('out'); onExit(); }}>{T.out}</button>
      {genre && onPush && <button data-testid="push" data-on={pushed ? '1' : '0'} aria-label={pushed ? T.unpush : T.push} aria-pressed={!!pushed} onClick={() => { sound(pushed ? 'close' : 'keep'); onPush(); }} style={{ ...LOOK, ...INSIDE_OUT, left: 'auto', right: 12, minWidth: 48, width: 48, height: 48, padding: 0, display: 'grid', placeItems: 'center' }}><svg key={String(pushed)} width="28" height="28" viewBox="0 0 24 24" aria-hidden style={{ animation: pushed ? 'mars-pop .4s both' : 'none' }}><path d="M12 20.6C5.2 15.6 3 12.2 3 9.2 3 6.6 5 4.8 7.4 4.8c1.9 0 3.5 1 4.6 2.7 1.1-1.7 2.7-2.7 4.6-2.7C19 4.8 21 6.6 21 9.2c0 3-2.2 6.4-9 11.4z" fill={pushed ? '#f0849c' : '#fff6ee'} stroke={pushed ? '#cf5f7c' : INK} strokeWidth="1.6" strokeLinejoin="round" /></svg></button>}
    </div>
  );
}
