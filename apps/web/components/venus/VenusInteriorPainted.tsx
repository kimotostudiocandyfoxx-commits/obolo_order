'use client';
// The PAINTED inside of My Hall's cone tower (as Neptune's NeptuneInterior): the painting venusIN1 (public/venus/inside.webp) as a room you drag sideways, with tap hotspots: the little arched door (left) goes out, the cookie-radio
// (right) opens the newest programme, and the member's own past programmes stand as round record cookies in the niches of the cream shelf wall (4 rows x 8 = 32 on the wall, newest lowest-left; all of them, up to the 88 cap, in the list
// that the shelf bar opens). Pure DOM (no WebGL), so it is cheap and always smooth. The 3D spiral stays behind `?inside3d=1` for tuning.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { VenusSource, PastWork } from '@/lib/venus/types';
import { ARCHIVE, VENUS_GENRES, genreOf } from '@/lib/venus/config';
import { createFakeEngine, type KV } from '@/lib/venus/radioResume';
import { RadioPlayer } from './RadioPlayer';
import { useMyPlace } from '@/lib/planet/plaza/hooks';
import type { WorkReader } from '@/lib/planet/plaza/rules';
import { OwnerTools, MoonUndo } from '@/components/planet/plaza/OwnerTools';
import type { InteriorApi } from './VenusInterior';

const T = { out: 'でる', open: 'ひらく', empty: 'まだ ばんぐみが ないよ', all: 'ぜんぶ みる' };
/** where the 4 x 8 niches of the painted shelf wall sit, in percent of the picture (tuned on venusIN1) */
export const SHELF = { x: 28.1, y: 22.3, w: 42, h: 36.7, cols: 8, rows: 4 } as const;
/** the hotspots (percent of the picture): the door and the cookie-radio */
/** the niches in reading order (newest first, top-left); the left and right cells of the bottom row are hidden behind the painted cushions, so they are not used: 27 cookies on the wall, the rest in the list */
const CELLS: readonly (readonly [number, number])[] = (() => { const o: [number, number][] = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) { if (r === 3 && (c < 3 || c > 5)) continue; o.push([r, c]); } return o; })();
export const SPOTS = { door: { l: 2, t: 24, w: 15, h: 44 }, radio: { l: 83, t: 40, w: 13, h: 35 } } as const;
const FALLBACK_KV = (): KV => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };

/** how the shared layer reads one of my own programmes (88 h and the 88 limit are its rules; the owner order / pin / back to the Moon are its tools) */
const readPast: WorkReader<PastWork> = (w) => ({ id: w.workId, title: w.title, cover: '', postedAt: w.postedAt, authorId: 'me', authorName: '' });
export function VenusInteriorPainted(p: { source: VenusSource; manual?: boolean; onExit?: () => void }) {
  const place = useMyPlace<PastWork>({ planet: 'venus', read: readPast }, () => p.source.ownPast()); const items: PastWork[] | null = place ? place.works().slice(0, ARCHIVE.cap) : null; const [undo, setUndo] = useState(0); const [playing, setPlaying] = useState<PastWork | null>(null); const [list, setList] = useState(false); const sc = useRef<HTMLDivElement>(null);
  const kv = useMemo((): KV => { try { return window.localStorage; } catch { return FALLBACK_KV(); } }, []);
  useEffect(() => { const el = sc.current; if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) * 0.5; }, [items]);
  useEffect(() => {
    const w = window as unknown as { __venusIn?: InteriorApi };
    w.__venusIn = { step: () => undefined, state: () => ({ n: items?.length ?? 0, painted: true, list, ready: true, front: 0, focus: 0 }), stats: () => ({ calls: 0, tris: 0 }), focus: () => undefined, drag: () => undefined, tapFront: () => { if (!items?.[0]) return ''; setPlaying(items[0]); return items[0].workId; }, flush: async () => undefined } as InteriorApi;
    return () => { delete w.__venusIn; };
  }, [items, list]);
  const btn: React.CSSProperties = { pointerEvents: 'auto', border: '2px solid #d9c6ee', background: 'rgba(255,250,254,0.95)', color: '#6e5a86', borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '10px 22px', boxShadow: '0 6px 18px rgba(120,70,60,0.2)' };
  const hot = (s: { l: number; t: number; w: number; h: number }, id: string, onClick: () => void) => <button key={id} data-ui data-testid={id} aria-label={id} onClick={onClick} style={{ position: 'absolute', left: `${s.l}%`, top: `${s.t}%`, width: `${s.w}%`, height: `${s.h}%`, border: 'none', background: 'transparent', borderRadius: 24 }} />;
  const cookie = (w: PastWork, size: string): React.CSSProperties => { const gi = Math.max(0, VENUS_GENRES.findIndex((g) => g.id === w.genre)); return { width: size, height: size, border: 'none', padding: 0, background: 'transparent', backgroundImage: 'url(/venus/cookies.webp)', backgroundSize: '400% 200%', backgroundPosition: `${(gi % 4) * 33.3333}% ${Math.floor(gi / 4) * 100}%`, filter: 'drop-shadow(0 3px 3px rgba(110,70,50,0.38))' }; }; /* the painted record cookies (venusCK1): one per genre */
  return (
    <div data-testid="venus-interior" style={{ position: 'absolute', inset: 0, background: '#f3d9c4', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div ref={sc} style={{ position: 'absolute', inset: 0, overflowX: 'auto', overflowY: 'hidden', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' }}>
        <div style={{ position: 'relative', height: '100%', aspectRatio: '1.5', minWidth: '100%', backgroundImage: 'url(/venus/inside.webp)', backgroundSize: '100% 100%' }}>
          {hot(SPOTS.door, 'inside-door', () => p.onExit?.())}
          {hot(SPOTS.radio, 'inside-radio', () => { if (items?.[0]) setPlaying(items[0]); })}
          {(items ?? []).slice(0, CELLS.length).map((w, i) => { const [row, col] = CELLS[i]; const cw = SHELF.w / SHELF.cols, chh = SHELF.h / SHELF.rows;
            return <button key={w.workId} data-ui data-testid={`shelf-${i}`} aria-label={w.title} onClick={() => setPlaying(w)} style={{ position: 'absolute', left: `${SHELF.x + col * cw + cw * 0.06}%`, top: `${SHELF.y + row * chh + chh * 0.1}%`, ...cookie(w, '0'), width: `${cw * 0.88}%`, height: 'auto', aspectRatio: '1' }} />; })}
          {hot({ l: SHELF.x, t: SHELF.y - 4, w: SHELF.w, h: 4 }, 'inside-shelf', () => setList(true))}
        </div>
      </div>
      {items && items.length === 0 && <div style={{ position: 'absolute', left: 0, right: 0, top: '22%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(255,250,254,0.92)', color: '#6e5a86', borderRadius: 999, padding: '8px 20px' }}>{T.empty}</div></div>}
      {!playing && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(24px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', gap: 10, pointerEvents: 'none' }}><button data-ui data-testid="out" style={btn} onClick={() => p.onExit?.()}>{T.out}</button>{items && items.length > 0 && <button data-ui data-testid="all" style={btn} onClick={() => setList(true)}>{T.all}</button>}</div>}
      {list && !playing && (
        <div data-testid="inside-list" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '62%', overflowY: 'auto', padding: '14px 10px max(18px, env(safe-area-inset-bottom))', background: 'rgba(255,248,250,0.97)', borderRadius: '22px 22px 0 0', boxShadow: '0 -8px 24px rgba(120,70,60,0.25)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6e5a86', fontWeight: 800, padding: '0 6px 8px' }}><span>{items?.length ?? 0}</span><button data-ui style={{ ...btn, padding: '2px 14px', fontSize: 14 }} onClick={() => setList(false)}>×</button></div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {(items ?? []).map((w, i) => <button key={w.workId} data-ui data-testid={`past-${i}`} onClick={() => setPlaying(w)} style={{ flex: '0 0 auto', width: 76, border: 'none', background: 'transparent', color: '#6a4a46', fontSize: 11, fontWeight: 700, textAlign: 'center' }}><div style={{ ...cookie(w, '56px'), margin: '0 auto 4px' }} />{w.title}</button>)}
          </div>
        </div>
      )}
      {playing && <PlayerOverlay work={playing} kv={kv} onClose={() => setPlaying(null)} />}
      {playing && place && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(14px, env(safe-area-inset-bottom))', zIndex: 5 }}><OwnerTools place={place} id={playing.workId} onMoon={() => { setPlaying(null); setUndo((n) => n + 1); }} /></div>}
      {undo > 0 && !playing && place && <div style={{ position: 'absolute', right: 14, bottom: 'max(84px, calc(env(safe-area-inset-bottom) + 70px))' }}><MoonUndo key={undo} place={place} onGone={() => setUndo(0)} /></div>}
    </div>
  );
}
function PlayerOverlay({ work, kv, onClose }: { work: PastWork; kv: KV; onClose: () => void }) {
  const engine = useMemo(() => createFakeEngine(work.durationSec), [work.workId, work.durationSec]);
  useEffect(() => { const id = window.setInterval(() => engine.step?.(0.25), 250); return () => window.clearInterval(id); }, [engine]);
  return <div data-ui style={{ position: 'absolute', inset: 0 }}><RadioPlayer workId={work.workId} title={work.title} genreWord={genreOf(work.genre)?.word ?? ''} engine={engine} kv={kv} onClose={onClose} /></div>;
}
