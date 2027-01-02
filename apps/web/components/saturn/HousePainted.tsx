'use client';
// The INSIDE of My Record's house as a PAINTED room (like NeptuneInterior / VenusInteriorPainted): the painting saturnRM1 (public/saturn/interior-room.webp) as a sideways-draggable room. The member's own PAST voices stand on the record shelves as round record sleeves
// (newest lowest-left, at most 88); hotspots: the arched door leaves, the gramophone plays the NEWEST voice, the shelf opens the list, a sleeve plays that voice. The animal never appears in the painting. Opt-in (?room=1) next to the approved trike ride (HouseInterior) until the owner picks one.
import { useEffect, useRef, useState } from 'react';
import { genreOf } from '@/lib/saturnplay/config';
import { dateLabel, type OwnVoice } from '@/lib/saturnplay/interiorLayout';
import { fakeOwnAudioUrl } from '@/lib/saturnplay/fakeFeed';
import type { SaturnSource } from '@/lib/saturnplay/types';

export type RoomApi = { state(): Record<string, unknown>; tap(i: number): boolean; tapGramophone(): boolean; showList(): void; exit(): void; stop(): void };
/** hotspot boxes in percent of the painting (tuned on saturnRM1; defaults follow the job prompt: door left, gramophone on its table, shelf wall centre, round window right) */
export const ROOM = { door: { l: 3.5, t: 20, w: 12, h: 40 }, gramo: { l: 81, t: 36, w: 16, h: 36 }, window: { l: 72, t: 6, w: 28, h: 44 }, shelf: { x: 22.5, y: 14, w: 46, h: 42, cols: 8, rows: 3 } } as const;
/** free bays on the three shelf planks of the painting (percent of the picture; the plank baselines y, x along the curve; plants and the two lamps are skipped): the sleeve STANDS on the plank, leaning a little, smaller towards the ends (the shelf curves away) */
const BASE_Y = [54.2, 44.1, 33.2] as const; const SKIP: readonly (readonly [number, number])[][] = [[[65, 70]], [[62.5, 68]], [[38, 45]]];
const SLOTS: readonly { x: number; y: number; rot: number; sz: number }[] = BASE_Y.flatMap((y, row) => Array.from({ length: 11 }, (_, k) => { const x = 24.5 + k * 4.05; return { x, y, rot: ((k * 7 + row * 3) % 9 - 4) * 0.9, sz: 1 - Math.abs(x - 45) * 0.006 }; }).filter((sl) => !SKIP[row].some(([a, b]) => sl.x > a && sl.x < b)));
const T = { out: 'でる', empty: 'まだ こえが ないよ', list: 'こえの いちらん' };
const audioUrl = (v: OwnVoice) => (v.mediaUrl.startsWith('fake:') ? fakeOwnAudioUrl(v) : v.mediaUrl);

export function HousePainted(p: { source: SaturnSource; manual?: boolean; onExit: () => void }) {
  const [voices, setVoices] = useState<OwnVoice[] | null>(null); const [list, setList] = useState(false); const [playing, setPlaying] = useState<OwnVoice | null>(null);
  const sc = useRef<HTMLDivElement>(null); const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => { let off = false; void p.source.ownVoices().then((v) => { if (!off) setVoices([...v].sort((a, b) => b.postedAt - a.postedAt).slice(0, 88)); }).catch(() => { if (!off) setVoices([]); }); return () => { off = true; }; }, [p.source]);
  useEffect(() => { const el = sc.current; if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) * 0.5; }, [voices]);
  const stop = () => { const a = audio.current; if (a) { a.pause(); audio.current = null; } setPlaying(null); };
  const play = (v: OwnVoice) => { stop(); setPlaying(v); if (p.manual) return; try { const a = new Audio(audioUrl(v)); audio.current = a; a.onended = () => { setPlaying(null); }; void a.play().catch(() => {}); } catch { /* no audio */ } };
  useEffect(() => () => { const a = audio.current; if (a) a.pause(); }, []);
  useEffect(() => { const w = window as unknown as { __saturnRoom?: RoomApi }; w.__saturnRoom = { state: () => ({ voices: voices?.length ?? 0, list, playing: playing?.id ?? null }), tap: (i) => { const v = voices?.[i]; if (!v) return false; play(v); return true; }, tapGramophone: () => { const v = voices?.[0]; if (!v) return false; play(v); return true; }, showList: () => setList(true), exit: p.onExit, stop }; return () => { delete w.__saturnRoom; }; });
  const pill: React.CSSProperties = { background: 'rgba(255,250,236,0.95)', color: '#6a5384', border: '2px solid #e8d3a0', borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '8px 22px', boxShadow: '0 6px 18px rgba(110,80,50,0.18)' };
  const hot = (h: { l: number; t: number; w: number; h: number }, id: string, onClick: () => void) => <button key={id} data-ui data-testid={id} aria-label={id} onClick={onClick} style={{ position: 'absolute', left: `${h.l}%`, top: `${h.t}%`, width: `${h.w}%`, height: `${h.h}%`, border: 'none', background: 'transparent', borderRadius: 24 }} />;
  const s = ROOM.shelf;
  return (
    <div data-testid="house-room" style={{ position: 'absolute', inset: 0, zIndex: 4, background: '#f1dcc0', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif', userSelect: 'none' }}>
      <style>{'@keyframes satRoomSpin { to { transform: rotate(360deg); } } @media (prefers-reduced-motion: reduce) { [data-testid=room-record] > div { animation: none !important; } }'}</style>
      <div ref={sc} style={{ position: 'absolute', inset: 0, overflowX: 'auto', overflowY: 'hidden', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' }}>
        <div style={{ position: 'relative', height: '100%', aspectRatio: '1.5', minWidth: '100%', backgroundImage: 'url(/saturn/interior-room.webp)', backgroundSize: '100% 100%' }}>
          {playing && <div data-testid="room-record" style={{ position: 'absolute', left: '90.3%', top: '62.6%', width: '8.6%', aspectRatio: '1.9', transform: 'translate(-50%,-50%)', pointerEvents: 'none' }}><div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'repeating-radial-gradient(circle, #3b2f4f 0 2px, #4a3a62 2px 4px)', boxShadow: '0 2px 4px rgba(0,0,0,0.3)', animation: 'satRoomSpin 1.6s linear infinite' }}><span style={{ position: 'absolute', left: '34%', top: '16%', width: '32%', height: '68%', borderRadius: '50%', background: genreOf(playing.genre)?.hex ?? '#f4b3c8' }} /></div><span style={{ position: 'absolute', right: '-4%', top: '-18%', width: '3px', height: '70%', background: '#d9ad4b', transform: 'rotate(38deg)', transformOrigin: '50% 0' }} /></div>}
          {hot(ROOM.door, 'room-door', p.onExit)}
          {hot(ROOM.window, 'room-window', p.onExit)}
          {hot(ROOM.gramo, 'room-gramophone', () => { const v = voices?.[0]; if (v) play(v); })}
          {hot({ l: s.x, t: s.y, w: s.w, h: s.h }, 'room-shelf', () => setList(true))}
          {(voices ?? []).slice(0, SLOTS.length).map((v, i) => { const sl = SLOTS[i], hex = genreOf(v.genre)?.hex ?? '#c9b6ea', w = 3.3 * sl.sz;
            return <button key={v.id} data-ui data-testid={`room-sleeve-${i}`} aria-label={dateLabel(v.postedAt)} onClick={() => play(v)} style={{ position: 'absolute', left: `${sl.x}%`, top: `${sl.y}%`, width: `${w}%`, aspectRatio: '0.78', transform: `translate(-50%,-100%) rotate(${sl.rot}deg)`, transformOrigin: '50% 100%', padding: 0, border: 'none', background: 'transparent', filter: 'drop-shadow(0 2px 2px rgba(80,50,30,0.35))' }}>
              <span style={{ position: 'absolute', left: '26%', top: '-8%', width: '86%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle, #f5e7f0 0 20%, #3b2f4f 21% 100%)' }} />
              <span style={{ position: 'absolute', inset: 0, borderRadius: 3, border: '1.5px solid rgba(255,250,240,0.9)', background: `linear-gradient(155deg, #fff8ee 0%, ${hex}dd 55%, ${hex}99 100%)`, outline: playing?.id === v.id ? '3px solid #f4a6c0' : 'none', boxShadow: 'inset 0 -3px 0 rgba(90,60,40,0.10)' }}><span style={{ position: 'absolute', left: '22%', top: '26%', width: '56%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle, #fff 0 22%, rgba(255,255,255,0.55) 24% 100%)' }} /></span>
            </button>; })}
        </div>
      </div>
      {!list && <button data-ui data-testid="room-list-open" style={{ ...pill, position: 'absolute', right: 12, top: 'max(12px, env(safe-area-inset-top))', minHeight: 44 }} onClick={() => setList(true)}>いちらん</button>}
      {!list && <button data-ui data-testid="room-exit" style={{ ...pill, position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))', minHeight: 44 }} onClick={p.onExit}>{T.out}</button>}
      {voices && voices.length === 0 && <div style={{ position: 'absolute', left: 0, right: 0, top: '45%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={pill}>{T.empty}</div></div>}
      {playing && <div data-testid="room-now" style={{ position: 'absolute', left: 12, right: 12, bottom: 'max(18px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center' }}><div style={{ ...pill, fontSize: 14, maxWidth: 420, textAlign: 'center' }}>{dateLabel(playing.postedAt)}{playing.text ? ` ・ ${playing.text}` : ''}<button data-ui data-testid="room-stop" onClick={stop} style={{ marginLeft: 10, border: 'none', background: 'transparent', fontWeight: 800, color: '#6a5384' }}>■</button></div></div>}
      {list && (
        <div data-testid="room-list" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '60%', overflowY: 'auto', padding: '14px 10px max(18px, env(safe-area-inset-bottom))', background: 'rgba(255,250,236,0.97)', borderRadius: '22px 22px 0 0', boxShadow: '0 -8px 24px rgba(110,80,50,0.25)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6a5384', fontWeight: 800, padding: '0 6px 8px' }}><span>{T.list} {voices?.length ?? 0}</span><button data-ui data-testid="room-list-close" style={{ ...pill, padding: '2px 14px', fontSize: 14 }} onClick={() => setList(false)}>×</button></div>
          {(voices ?? []).map((v, i) => <button key={v.id} data-ui data-testid={`room-past-${i}`} onClick={() => play(v)} style={{ display: 'block', width: '100%', textAlign: 'left', border: 'none', background: 'transparent', padding: '8px 6px', color: '#6a5384', fontSize: 14, fontWeight: 700, borderBottom: '1px solid #f0e0c0' }}>{dateLabel(v.postedAt)}　{v.text ?? ''}</button>)}
        </div>
      )}
    </div>
  );
}
