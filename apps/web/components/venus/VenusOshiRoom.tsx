'use client';
// The INSIDE of a favourite's hall (推しホール): the smaller painted room venusOR1 (public/venus/oshiroom.webp). 2 rows x 8 = 16 round niches hold record cookies (one page of the programmes within reach, up to the 88 cap); turning the cookie-radio's dial
// (tap or drag the pink dial) moves to the next page of 16 and the cookies change in the niches; tap a cookie = the radio player (resume, dial, 15 s back / forward, 1x); the door (left) and でる (top left) go out; one 推す heart at the top right.
// Own mechanism for Venus (owner: the inside does not follow Jupiter). Pure DOM. The pink accent of the painting is turned toward the hall's genre colour with a CSS hue turn.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { VenusSource, PastWork, RadioOrb } from '@/lib/venus/types';
import { VENUS_GENRES, genreOf, type VenusGenreId } from '@/lib/venus/config';
import { createFakeEngine, type KV } from '@/lib/venus/radioResume';
import { INSIDE_OUT, INSIDE_WORDS } from '@/lib/planet/insideUi';
import { RadioPlayer } from './RadioPlayer';
import { bestAndRotating, HOUR, type OshiPost } from '@/lib/oshi/gallery';

export const OSHI_ROOM = { cols: 8, rows: 2, cap: 88, niches: { x0: 31.4, y0: 36.1, dx: 5.28, dy: 11.75, d: 4.7 }, door: { l: 2, t: 28, w: 16, h: 42 }, dial: { l: 80.6, t: 47, w: 7.4 }, radio: { l: 78, t: 40, w: 12, h: 30 } } as const;
const PER_PAGE = OSHI_ROOM.cols * OSHI_ROOM.rows;
const FALLBACK_KV = (): KV => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };
const hueOf = (hex: string): number => { const n = parseInt(hex.slice(1), 16); const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 340; const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
const asPast = (o: RadioOrb): PastWork => ({ workId: o.workId, genre: o.genre, title: o.title, durationSec: o.durationSec, postedAt: o.postedAt });

/** the room's works = the curated 88 of lib/oshi/gallery.ts (44 best by keeps + 44 rotating, only programmes older than 88 h: the fresher ones float round the hall outside). The fake feed has no keeps and only fresh posts, so its posts are aged and ranked by position */
export function curated(orbs: readonly RadioOrb[], fake: boolean, now = Date.now()): PastWork[] {
  const by = new Map(orbs.map((o) => [o.workId, o] as const));
  const posts: OshiPost[] = orbs.map((o, i) => ({ id: o.workId, title: o.title, image: '', authorName: o.author.displayName, createdAt: fake ? now - 100 * HOUR - i * 60000 : o.postedAt, keeps: fake ? orbs.length - i : 0 }));
  return bestAndRotating(posts, OSHI_ROOM.cap, now).flatMap((q) => { const o = by.get(q.id); return o ? [asPast(o)] : []; });
}
export function VenusOshiRoom(p: { source: VenusSource; genre: VenusGenreId; manual?: boolean; onExit?: () => void }) {
  const [items, setItems] = useState<PastWork[] | null>(null); const [page, setPage] = useState(0); const [playing, setPlaying] = useState<PastWork | null>(null); const [heart, setHeart] = useState(false);
  const kv = useMemo((): KV => { try { return window.localStorage; } catch { return FALLBACK_KV(); } }, []);
  const hex = VENUS_GENRES.find((g) => g.id === p.genre)?.hex ?? '#f4a6c2'; const gi = Math.max(0, VENUS_GENRES.findIndex((g) => g.id === p.genre));
  useEffect(() => { let on = true; void p.source.next(p.genre, OSHI_ROOM.cap * 2).then((os) => { if (on) setItems(curated(os, p.source.mode === 'fake').slice(0, OSHI_ROOM.cap)); }).catch(() => { if (on) setItems([]); }); return () => { on = false; }; }, [p.source, p.genre]);
  useEffect(() => { try { setHeart(kv.getItem('venus.oshi.push.' + p.genre) === '1'); } catch { setHeart(false); } }, [kv, p.genre]);
  const pages = Math.max(1, Math.ceil((items?.length ?? 0) / PER_PAGE)); const shown = (items ?? []).slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
  const turn = () => setPage((x) => (x + 1) % pages);
  const scRef = useRef<HTMLDivElement>(null); useEffect(() => { const el = scRef.current; if (!el) return; const id = window.requestAnimationFrame(() => { el.scrollLeft = (el.scrollWidth - el.clientWidth) * 0.5; }); return () => window.cancelAnimationFrame(id); }, []);
  const dragRef = useRef<{ x: number; a: number } | null>(null);
  useEffect(() => { const w = window as unknown as { __venusOshiRoom?: unknown }; w.__venusOshiRoom = { state: () => ({ n: items?.length ?? 0, page, pages, shown: shown.length, playing: playing?.workId ?? null, heart }), turn }; return () => { delete w.__venusOshiRoom; }; });
  const N = OSHI_ROOM.niches; const corner = { ...INSIDE_OUT, left: 'auto', right: 12, height: 46, border: '2px solid #d9c6ee', background: 'rgba(255,250,254,0.95)', color: '#6e5a86', borderRadius: 999, fontWeight: 700 } as const;
  const outBtn = { ...INSIDE_OUT, border: '2px solid #d9c6ee', background: 'rgba(255,250,254,0.95)', color: '#6e5a86', borderRadius: 999, fontWeight: 700 } as const;
  return (
    <div data-testid="venus-oshi-room" style={{ position: 'absolute', inset: 0, background: '#f3d9c4', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div style={{ position: 'absolute', inset: 0, overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none' }} ref={scRef}>
        <div style={{ position: 'relative', height: '100%', aspectRatio: '1.5', minWidth: '100%' }}>
          <div aria-hidden style={{ position: 'absolute', inset: 0, backgroundImage: 'url(/venus/oshiroom.webp)', backgroundSize: '100% 100%' }} />
          {/* only the pink parts (canopy, twisted posts, rug, cushion) take the genre colour: a second copy of the painting, turned in hue and shown through a baked mask (oshiroomMask.png); walls, cream, cherry, wood and the sky keep the painting's colours */}
          <div aria-hidden data-testid="oshi-accent" style={{ position: 'absolute', inset: 0, backgroundImage: 'url(/venus/oshiroom.webp)', backgroundSize: '100% 100%', filter: `hue-rotate(${Math.round(hueOf(hex) - 340)}deg)`, WebkitMaskImage: 'url(/venus/oshiroomMask.png)', maskImage: 'url(/venus/oshiroomMask.png)', WebkitMaskSize: '100% 100%', maskSize: '100% 100%' }} />
          <button data-ui data-testid="oshi-door" aria-label="door" onClick={() => p.onExit?.()} style={{ position: 'absolute', left: `${OSHI_ROOM.door.l}%`, top: `${OSHI_ROOM.door.t}%`, width: `${OSHI_ROOM.door.w}%`, height: `${OSHI_ROOM.door.h}%`, background: 'transparent', border: 'none' }} />
          {shown.map((w, i) => { const col = i % OSHI_ROOM.cols, row = Math.floor(i / OSHI_ROOM.cols); return <button key={w.workId} data-ui data-testid={`oshi-niche-${i}`} aria-label={w.title} onClick={() => setPlaying(w)} style={{ position: 'absolute', left: `${N.x0 + col * N.dx - N.d / 2}%`, top: `calc(${N.y0 + row * N.dy}% - ${N.d * 1.5 / 2}vh * 0)`, width: `${N.d}%`, aspectRatio: '1', transform: 'translateY(-50%)', border: 'none', padding: 0, background: 'transparent', backgroundImage: 'url(/venus/cookies.webp)', backgroundSize: '400% 200%', backgroundPosition: `${(genreOf(w.genre) ? gi % 4 : 0) * 33.3333}% ${Math.floor(gi / 4) * 100}%`, filter: 'drop-shadow(0 3px 3px rgba(110,70,50,0.38))' }} />; })}
          <button data-ui data-testid="oshi-dial" aria-label="dial" onClick={turn}
            onPointerDown={(e) => { dragRef.current = { x: e.clientX, a: 0 }; (e.target as Element).setPointerCapture?.(e.pointerId); }}
            onPointerMove={(e) => { const d = dragRef.current; if (d && Math.abs(e.clientX - d.x) > 40) { d.x = e.clientX; turn(); } }} onPointerUp={() => { dragRef.current = null; }}
            style={{ position: 'absolute', left: `${OSHI_ROOM.dial.l}%`, top: `${OSHI_ROOM.dial.t}%`, width: `${OSHI_ROOM.dial.w}%`, aspectRatio: '1', borderRadius: '50%', border: '3px solid rgba(217,169,79,0.9)', background: 'rgba(255,240,246,0.55)', transform: `rotate(${page * 90}deg)`, transition: 'transform 0.5s cubic-bezier(.3,1.4,.5,1)', padding: 0, touchAction: 'none' }}><span style={{ position: 'absolute', left: '46%', top: '6%', width: '8%', height: '30%', borderRadius: 4, background: '#d9a94f' }} /></button>
        </div>
      </div>
      {items && items.length === 0 && <div style={{ position: 'absolute', left: 0, right: 0, top: '22%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(255,250,254,0.92)', color: '#6e5a86', borderRadius: 999, padding: '8px 20px' }}>まだ ばんぐみが ないよ</div></div>}
      {pages > 1 && <div data-testid="oshi-pages" style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(24px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', gap: 8, pointerEvents: 'none' }}>{Array.from({ length: pages }, (_, i) => <span key={i} style={{ width: i === page ? 22 : 9, height: 9, borderRadius: 5, background: i === page ? '#e98f84' : 'rgba(255,255,255,0.9)', border: '1px solid #d9c6ee', transition: 'width 0.3s' }} />)}</div>}
      {!playing && <button data-ui data-testid="oshi-out" style={outBtn} onClick={() => p.onExit?.()}>{INSIDE_WORDS.out}</button>}
      {!playing && <button data-ui data-testid="oshi-heart" aria-pressed={heart} aria-label="push" style={{ ...corner, minWidth: 56, width: 56, padding: 0, fontSize: 24, color: heart ? '#e2527c' : '#b9a6cc' }} onClick={() => { const v = !heart; setHeart(v); try { kv.setItem('venus.oshi.push.' + p.genre, v ? '1' : '0'); } catch { /* keep the local state */ } }}>{heart ? '♥' : '♡'}</button>}
      {playing && <PlayerOverlay work={playing} kv={kv} onClose={() => setPlaying(null)} />}
    </div>
  );
}
function PlayerOverlay({ work, kv, onClose }: { work: PastWork; kv: KV; onClose: () => void }) {
  const engine = useMemo(() => createFakeEngine(work.durationSec), [work.workId, work.durationSec]);
  useEffect(() => { const id = window.setInterval(() => engine.step?.(0.25), 250); return () => window.clearInterval(id); }, [engine]);
  return <div data-ui style={{ position: 'absolute', inset: 0 }}><RadioPlayer workId={work.workId} title={work.title} genreWord={genreOf(work.genre)?.word ?? ''} engine={engine} kv={kv} onClose={onClose} /></div>;
}
