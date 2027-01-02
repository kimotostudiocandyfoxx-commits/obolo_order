'use client';
// The PAINTED rooms of Saturn (pattern B): inside My Record's house (?room=1, next to the approved trike ride HouseInterior until the owner picks one) and, always, inside each favourite record's cottage (its smaller painting, the cream cloth in the place's colour).
// The same way of choosing in both: the works stand on the shelf as painted record sleeves (all up to 88: move along the shelf); tap one and its record flies to the gramophone and turns there while the voice plays, then it goes back into its sleeve. Tap outside = put it back.
// A tap on the open work's card keeps it (other people's works only; nothing is kept by itself inside). でる top left; the one 推す heart top right (favourite records only). Data: lib/planet/plaza (past 88 h only, at most 88). Pure clock: lib/saturnplay/roomPlayer.ts.
import { useEffect, useMemo, useRef, useState } from 'react';
import { genreOf, type GenreId } from '@/lib/saturnplay/config';
import { dateLabel, type OwnVoice } from '@/lib/saturnplay/interiorLayout';
import { FAKE_NOW, fakeOwnAudioUrl } from '@/lib/saturnplay/fakeFeed';
import { TURNTABLE, createRoomPlayer, discAt, pickRecord, putBack, shelfCell, stepRoom, travelOf, type Disc } from '@/lib/saturnplay/roomPlayer';
import type { Orb, SaturnSource } from '@/lib/saturnplay/types';
import { voiceText } from '@/lib/saturnplay/voiceText';
import { oshi88, type WorkReader } from '@/lib/planet/plaza/rules';
import { useMyPlace, usePushed } from '@/lib/planet/plaza/hooks';
import { Heart } from '@/components/planet/plaza/Heart';

export type RoomApi = { step(sec: number): void; state(): Record<string, unknown>; tap(i: number): boolean; tapGramophone(): boolean; putBack(): void; scrollShelf(px: number): void; exit(): void };
type Work = { id: string; genre: GenreId; text: string; durationSec: number; postedAt: number; mediaUrl: string; authorId: string; authorName: string; keeps: number };
const read: WorkReader<Work> = (w) => ({ id: w.id, title: w.text, cover: '', postedAt: w.postedAt, authorId: w.authorId, authorName: w.authorName, keeps: w.keeps });
const ofOwn = (v: OwnVoice): Work => ({ id: v.id, genre: v.genre, text: voiceText(v), durationSec: v.durationSec, postedAt: v.postedAt, mediaUrl: v.mediaUrl, authorId: 'me', authorName: '', keeps: 0 });
const ofOrb = (o: Orb): Work => ({ id: o.workId, genre: o.genre, text: voiceText(o), durationSec: o.durationSec, postedAt: o.postedAt, mediaUrl: o.mediaUrl, authorId: o.author.userId, authorName: o.author.displayName, keeps: o.keeps ?? 0 });

type Box = { l: number; t: number; w: number; h: number };
/** the two paintings (percent of the picture): hotspots, and the shelf boards the sleeves stand on (rows = where a sleeve's foot stands; x .. x + w = the free length) */
const ROOMS: Record<'room' | 'oshi', { img: string; arm: string; armBox: Box; door: Box; gramo: Box; window: Box; shelf: { x: number; w: number; rows: readonly number[]; size: number; step: number }; disc: Disc; start: number }> = {
  room: { img: '/saturn/interior-room.webp', arm: '/saturn/arm-room.webp', armBox: { l: 92.25, t: 54.1, w: 2.93, h: 2.74 }, door: { l: 3.5, t: 20, w: 12, h: 40 }, gramo: { l: 81, t: 36, w: 16, h: 36 }, window: { l: 74, t: 6, w: 24, h: 30 }, shelf: { x: 30.3, w: 37.6, rows: [44.1, 34.0], size: 6.1, step: 6.5 }, disc: TURNTABLE.room, start: 0.44 },
  oshi: { img: '/saturn/interior-oshi.webp', arm: '/saturn/arm-oshi.webp', armBox: { l: 94.4, t: 53.81, w: 2.99, h: 2.83 }, door: { l: 4, t: 17, w: 14, h: 46 }, gramo: { l: 83, t: 40, w: 16, h: 34 }, window: { l: 73, t: 8, w: 20, h: 28 }, shelf: { x: 25.0, w: 43.4, rows: [47.9, 35.0], size: 6.6, step: 7.1 }, disc: TURNTABLE.oshi, start: 0.42 },
};
const T = { out: 'でる', empty: 'まだ こえが ないよ', kept: 'ブルーナに入れました', full: 'ブルーナがいっぱいです' };
const audioUrl = (v: Work) => (v.mediaUrl.startsWith('fake:') ? fakeOwnAudioUrl(v) : v.mediaUrl);
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
/** the place's colour for the cloth: the genre's pastel, a little richer so eight rooms are eight colours (never dark) */
export function clothColour(hex: string): string { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255], g = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return `rgb(${c.map((x, i) => Math.round(Math.max(120, Math.min(255, g + (x - g) * 1.3) * (i === 1 ? 0.97 : 1)))).join(',')})`; }
const PAPER: React.CSSProperties = { background: 'rgba(255,250,236,0.95)', color: '#6a5384', border: '2px solid #e8d3a0' };
const VINYL = 'repeating-radial-gradient(circle at 50% 50%, #453b52 0 2.2%, #574c63 2.6% 4.4%)';
const labelOf = (g: GenreId) => genreOf(g)?.hex ?? '#f4b3c8';

export function HousePainted(p: { source: SaturnSource; manual?: boolean; onExit: () => void; /** a favourite record's room (its genre) */ oshi?: GenreId }) {
  const { oshi } = p; const R = ROOMS[oshi ? 'oshi' : 'room']; const now = useMemo(() => (p.source.mode === 'fake' ? FAKE_NOW : Date.now()), [p.source]);
  const mine = useMyPlace<Work>({ planet: 'saturn', read, now: () => now }, () => (oshi ? Promise.resolve([]) : p.source.ownVoices().then((v) => v.map(ofOwn))));
  const [theirs, setTheirs] = useState<Work[] | null>(null);
  useEffect(() => { if (!oshi) return; let off = false; void (async () => {
    if (p.source.oshiWorks) return (await p.source.oshiWorks(oshi)).map(ofOrb);
    const got: Work[] = []; let cursor: string | null = null; for (let k = 0; k < 15; k++) { const pg = await p.source.exploreRows({ genre: oshi, course: `room-${oshi}`, cursor, rows: 6 }); got.push(...pg.rows.flatMap((r) => r.orbs).map(ofOrb)); cursor = pg.cursor; if (!cursor) break; } return got;
  })().then((w) => { if (!off) setTheirs(oshi88(w, read, now)); }, () => { if (!off) setTheirs([]); }); return () => { off = true; }; }, [p.source, oshi, now]);
  const works: Work[] | null = oshi ? theirs : mine ? mine.works() : null;
  const pushed = usePushed('saturn', { get: () => p.source.getOshi(), put: (ids) => p.source.putOshi(ids as GenreId[]) });

  const [open, setOpen] = useState<{ i: number; phase: string } | null>(null); const [toast, setToast] = useState<string | null>(null);
  const sc = useRef<HTMLDivElement>(null), pic = useRef<HTMLDivElement>(null), disc = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null), shelf = useRef<HTMLDivElement>(null);
  const S = useRef({ pl: createRoomPlayer(), pan: null as null | 'gramo' | 'shelf', home: 0, from: null as Disc | null, audio: null as HTMLAudioElement | null, live: false, key: '', toastT: 0, kept: new Set<string>(), works: [] as Work[] }); S.current.works = works ?? [];
  const reduced = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  useEffect(() => { const el = sc.current; if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) * R.start; }, [R]);

  const silence = () => { const s = S.current; if (s.audio) { s.audio.onended = null; s.audio.pause(); s.audio = null; } s.live = false; };
  const sound = (w: Work | undefined) => { silence(); if (!w || p.manual) return; const s = S.current; try { const a = new Audio(audioUrl(w)); s.audio = a; a.onplaying = () => { s.live = true; }; a.onerror = () => { s.live = false; }; a.onended = () => { s.live = false; putBack(s.pl); }; void a.play().catch(() => undefined); } catch { /* no audio: the clock ends it */ } };
  /** where a sleeve's record starts, in percent of the painting (the shelf may have been moved along) */
  const sleeveAt = (i: number): Disc => { const el = pic.current?.querySelector(`[data-sleeve="${i}"]`), box = pic.current?.getBoundingClientRect(); if (!el || !box) return { x: R.shelf.x + R.shelf.w / 2, y: R.shelf.rows[0] - 4, w: 5, flat: 1, tilt: 0 }; const b = el.getBoundingClientRect(); const lo = R.shelf.x + 1, hi = R.shelf.x + R.shelf.w - 1; return { x: Math.max(lo, Math.min(hi, ((b.left + b.width / 2 - box.left) / box.width) * 100)), y: ((b.top + b.height * 0.45 - box.top) / box.height) * 100, w: R.shelf.size * 0.9, flat: 1, tilt: 0 }; };
  const choose = (i: number) => { const s = S.current, w = s.works[i]; if (!w) return; if (s.pl.phase === 'shelf') { s.home = sc.current?.scrollLeft ?? 0; s.from = sleeveAt(i); } pickRecord(s.pl, i, w.durationSec); s.pan = s.pl.phase === 'back' ? 'shelf' : 'gramo'; };
  const back = () => { const s = S.current; if (s.pl.phase === 'shelf') return; putBack(s.pl); s.pan = 'shelf'; };
  const advance = (dt: number) => {
    const s = S.current, q = s.pl; const was = q.phase, wasI = q.i; stepRoom(q, dt, (i) => s.works[i]?.durationSec ?? 2, reduced, s.live);
    if (q.sound === 'start') sound(s.works[q.i]); else if (q.sound === 'stop') silence(); q.sound = null;
    if (q.phase === 'back' && was !== 'back') s.pan = 'shelf'; if (q.phase === 'out' && (was !== 'out' || wasI !== q.i)) { s.from = sleeveAt(q.i); s.pan = 'gramo'; }
    const el = sc.current; if (el && s.pan) { const max = el.scrollWidth - el.clientWidth, to = s.pan === 'gramo' ? max : Math.min(max, s.home); const d = to - el.scrollLeft; const mv = reduced ? d : d * (1 - Math.exp(-dt * 5)); if (Math.abs(d) < 1.5) { el.scrollLeft = to; s.pan = null; } else el.scrollLeft += Math.abs(mv) < 1 ? Math.sign(d) : mv; }
    const dv = disc.current; if (dv) { const k = travelOf(q); dv.style.display = q.phase === 'shelf' ? 'none' : 'block'; if (q.phase !== 'shelf' && s.from) { const o = discAt(s.from, R.disc, k); dv.style.left = `${o.x}%`; dv.style.top = `${o.y}%`; dv.style.width = `${o.w}%`; dv.style.transform = `translate(-50%,-50%) rotate(${o.tilt}deg) scaleY(${o.flat})`; (dv.firstElementChild as HTMLElement).style.transform = `rotate(${q.spin}rad)`; } }
    if (bar.current) bar.current.style.width = `${Math.min(100, ((s.live && s.audio ? s.audio.currentTime : q.elapsed) / Math.max(0.1, q.dur)) * 100)}%`;
    if (s.toastT > 0) { s.toastT -= dt; if (s.toastT <= 0) setToast(null); }
    const key = `${q.i}:${q.phase}`; if (key !== s.key) { s.key = key; setOpen(q.phase === 'shelf' ? null : { i: q.i, phase: q.phase }); }
  };
  const adv = useRef(advance); adv.current = advance;
  useEffect(() => { if (p.manual) return; let raf = 0, prev = performance.now(); const loop = (t: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (t - prev) / 1000)); prev = t; adv.current(dt); }; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf); }, [p.manual]);
  useEffect(() => () => silence(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = (w: Work) => { if (!oshi || S.current.kept.has(w.id)) return; S.current.kept.add(w.id); const say = (x: string) => { S.current.toastT = 2; setToast(x); }; void p.source.collect(w.id).then((r) => say(r.collected || r.already ? T.kept : T.full)).catch(() => { S.current.kept.delete(w.id); }); };
  useEffect(() => { const w = window as unknown as { __saturnRoom?: RoomApi }; w.__saturnRoom = { step: (sec) => { const n = Math.max(1, Math.round(sec * 60)); for (let i = 0; i < n; i++) adv.current(1 / 60); }, state: () => ({ voices: works ? works.length : 0, ready: !!works, phase: S.current.pl.phase, playing: S.current.pl.phase === 'play' || S.current.pl.phase === 'out' ? S.current.works[S.current.pl.i]?.id ?? null : null, youngestH: works?.length ? Math.min(...works.map((v) => now - v.postedAt)) / 3600e3 : null }), tap: (i) => { if (!S.current.works[i]) return false; choose(i); return true; }, tapGramophone: () => { if (!S.current.works[0]) return false; choose(0); return true; }, putBack: back, scrollShelf: (px) => { if (shelf.current) shelf.current.scrollLeft = px; }, exit: p.onExit }; return () => { delete w.__saturnRoom; }; });

  const hex = genreOf(oshi ?? '')?.hex; const cur = open && works ? works[open.i] : null; const rows = R.shelf.rows.length, cols = Math.ceil((works?.length ?? 0) / rows);
  /* the shelf strip's box in percent of the painting (1 % of its width = 1.5 % of its height) */ const stripTop = Math.min(...R.shelf.rows) - R.shelf.size * 1.5 - 1.6, stripH = Math.max(...R.shelf.rows) - stripTop + 0.8, wide = Math.max(R.shelf.w, cols * R.shelf.step + 1);
  const hot = (h: Box, id: string, onClick: () => void) => <button key={id} data-ui data-testid={id} aria-label={id} onClick={(e) => { e.stopPropagation(); onClick(); }} style={{ position: 'absolute', left: `${h.l}%`, top: `${h.t}%`, width: `${h.w}%`, height: `${h.h}%`, border: 'none', background: 'transparent', borderRadius: 24 }} />;
  return (
    <div data-testid="house-room" data-oshi={oshi} style={{ position: 'absolute', inset: 0, zIndex: 20, background: '#f1dcc0', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <style>{'[data-room-scroll]::-webkit-scrollbar{display:none}'}</style>
      <div ref={sc} data-room-scroll data-scroll data-testid="room-scroll" onPointerDown={() => { S.current.pan = null; }} onWheel={() => { S.current.pan = null; }} onClick={back} style={{ position: 'absolute', inset: 0, overflowX: 'auto', overflowY: 'hidden', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none' }}>
        <div ref={pic} style={{ position: 'relative', height: '100%', aspectRatio: '1.5', minWidth: '100%', backgroundImage: `url(${R.img})`, backgroundSize: '100% 100%' }}>
          {hex && <div data-testid="room-tint" aria-hidden style={{ position: 'absolute', inset: 0, backgroundColor: clothColour(hex), backgroundImage: 'url(/saturn/interior-oshi-tint.webp)', backgroundSize: '100% 100%', backgroundBlendMode: 'multiply', WebkitMaskImage: 'url(/saturn/interior-oshi-tint.webp)', maskImage: 'url(/saturn/interior-oshi-tint.webp)', WebkitMaskSize: '100% 100%', maskSize: '100% 100%', pointerEvents: 'none' }} />}
          {hot(R.door, 'room-door', p.onExit)}
          {hot(R.window, 'room-window', p.onExit)}
          {hot(R.gramo, 'room-gramophone', () => { if (S.current.pl.phase === 'shelf') choose(0); else back(); })}
          {/* the shelf: one strip over its boards; move along it for all the works */}
          <div ref={shelf} data-room-scroll data-scroll data-testid="room-shelf" style={{ position: 'absolute', left: `${R.shelf.x}%`, width: `${R.shelf.w}%`, top: `${stripTop}%`, height: `${stripH}%`, overflowX: 'auto', overflowY: 'hidden', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', overscrollBehaviorX: 'contain' }}>
            <div style={{ position: 'relative', height: '100%', width: `${(wide / R.shelf.w) * 100}%` }}>
              {(works ?? []).map((v, i) => { const { row, col } = shelfCell(i, rows), h = hash(v.id), cell = (i * 7 + (i >> 4) * 3) % 16, /* neighbours never share a cover */ mine2 = open?.i === i;
                return <button key={v.id} data-ui data-sleeve={i} data-testid={`room-sleeve-${i}`} aria-label={`${dateLabel(v.postedAt)} ${v.text}`} onClick={(e) => { e.stopPropagation(); choose(i); }} style={{ position: 'absolute', left: `${((col * R.shelf.step + 0.5) / wide) * 100}%`, bottom: `${((stripTop + stripH - R.shelf.rows[row]) / stripH) * 100}%`, width: `${(R.shelf.size / wide) * 100}%`, aspectRatio: '1', padding: 0, border: 'none', background: 'transparent', transform: `rotate(${((h >> 5) % 5 - 2) * 0.7}deg) translateY(${mine2 && open?.phase !== 'back' ? -9 : 0}%)`, transformOrigin: '50% 100%', transition: 'transform .25s ease-out' }}>
                  {!mine2 && <span style={{ position: 'absolute', left: '22%', top: '7%', width: '88%', height: '88%', borderRadius: '50%', background: `radial-gradient(circle, ${labelOf(v.genre)} 0 17%, transparent 17.6%), ${VINYL}` }} />}
                  <span style={{ position: 'absolute', left: 0, top: 0, width: '94%', height: '100%', borderRadius: 3, backgroundImage: 'url(/saturn/sleeves.webp)', backgroundSize: '400% 400%', backgroundPosition: `${((cell % 4) / 3) * 100}% ${(Math.floor(cell / 4) / 3) * 100}%`, boxShadow: 'inset 0 0 0 1px rgba(255,248,235,0.55), 1px 1px 2px rgba(110,70,50,0.35)' }} />
                </button>; })}
            </div>
          </div>
          {/* the record that is out: in flight, then lying exactly on the painted turntable (the same ellipse); the painted arm lies over it */}
          <div ref={disc} data-testid="room-record" style={{ position: 'absolute', display: 'none', aspectRatio: '1', pointerEvents: 'none' }}><div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: `conic-gradient(from 20deg, rgba(255,240,255,0.20), transparent 12%, transparent 46%, rgba(255,240,255,0.16) 52%, transparent 62%), ${VINYL}` }}>{cur && <span style={{ position: 'absolute', left: '31%', top: '31%', width: '38%', height: '38%', borderRadius: '50%', background: `conic-gradient(#fffaf0 0 14%, ${labelOf(cur.genre)} 14% 50%, #fffaf0 50% 64%, ${labelOf(cur.genre)} 64%)` }} />}<span style={{ position: 'absolute', left: '47%', top: '47%', width: '6%', height: '6%', borderRadius: '50%', background: '#6b5a7e' }} /></div></div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {open && <img src={R.arm} alt="" aria-hidden draggable={false} style={{ position: 'absolute', left: `${R.armBox.l}%`, top: `${R.armBox.t}%`, width: `${R.armBox.w}%`, height: `${R.armBox.h}%`, maxWidth: 'none', pointerEvents: 'none' }} />}
        </div>
      </div>
      {oshi && <Heart on={pushed.has(oshi)} onPush={() => void pushed.toggle(oshi)} testid="room-heart" />}
      <button data-ui data-testid="room-exit" style={{ ...PAPER, borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '8px 22px', position: 'absolute', left: 12, top: 'max(12px, env(safe-area-inset-top))', minHeight: 44 }} onClick={p.onExit}>{T.out}</button>
      {works && works.length === 0 && <div data-testid="room-empty" style={{ position: 'absolute', left: 0, right: 0, top: '46%', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ ...PAPER, borderRadius: 999, fontWeight: 700, padding: '8px 22px' }}>{T.empty}</div></div>}
      {cur && open?.phase !== 'back' && (
        <div data-testid="room-now" role="button" onClick={() => keep(cur)} style={{ ...PAPER, position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: 'max(20px, env(safe-area-inset-bottom))', width: 'min(304px, 86vw)', borderRadius: 22, padding: '9px 16px 10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, fontWeight: 700 }}><span style={{ width: 12, height: 12, borderRadius: 99, background: labelOf(cur.genre) }} />{oshi && <span>{cur.authorName}</span>}<span style={{ opacity: 0.65 }}>{dateLabel(cur.postedAt)}</span>{toast && <span data-testid="room-toast" style={{ marginLeft: 'auto', color: '#5d8a58' }}>{toast}</span>}</div>
          <div style={{ marginTop: 3, fontSize: 13.5, lineHeight: 1.4 }}>{cur.text}</div>
          <div style={{ marginTop: 6, height: 3, borderRadius: 9, background: '#eadfc6', overflow: 'hidden' }}><div ref={bar} style={{ width: 0, height: '100%', background: '#c9a85a' }} /></div>
        </div>)}
    </div>
  );
}
