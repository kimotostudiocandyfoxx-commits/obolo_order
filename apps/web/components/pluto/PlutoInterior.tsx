'use client';
// The inside of My Library and of the 8 oshi libraries: a PAINTED drag panorama (public/pluto/room1.webp = plutoR1, room2.webp = plutoR2, 1536 x 1024, shown at the screen's height and dragged sideways).
// The real works stand among the painted books as slightly pulled-out, brighter spines with a small gold motif; tap a spine -> the cover shows -> tap the cover -> it opens (the reader: page turns, page number, remembered page, one とじる).
// Works: My Library = my own past works (<= 88, newest at the left of the shelf wall); an oshi library = that genre's shelf (<= 68 slots on the right-hand shelves; the curated 88 of lib/oshi/gallery.ts comes with the real source).
import { useEffect, useMemo, useRef, useState } from 'react';
import { INSIDE_OUT, INSIDE_WORDS } from '@/lib/planet/insideUi';
import { PLUTO_GENRES, genreOf, siteById } from '@/lib/pluto/config';
import { Heart } from '@/components/planet/plaza/Heart';
import { usePushed } from '@/lib/planet/plaza/hooks';
import { oshi88, type WorkReader } from '@/lib/planet/plaza/rules';
import { loadPage, paginate, savePage, swipeTurn, type KV } from '@/lib/pluto/reader';
import type { PlutoGenreId } from '@/lib/pluto/config';
import type { PlutoBook, PlutoSource } from '@/lib/pluto/types';

export type PlutoInteriorApi = { state(): Record<string, unknown>; scrollTo(x: number): void; open(n: number): boolean; cover(n: number): boolean; turn(d: -1 | 1): void; close(): void };
const memoryKv = (): KV => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };
/** shelf slots in the 768 x 512 picture (half resolution): [x, y] of each spine's centre, book size 9 x 34 */
const grid = (x0: number, dx: number, cols: number, ys: number[]): [number, number][] => ys.flatMap((y) => Array.from({ length: cols }, (_, i) => [x0 + i * dx, y] as [number, number]));
const SLOTS: Record<'my' | 'oshi', [number, number][]> = {
  my: grid(190, 17.5, 22, [142, 196, 252, 308]),
  oshi: [...grid(600, 12.5, 8, [112, 158, 206, 254, 302]), ...grid(488, 12.5, 7, [138, 184, 230, 276])],
};
const BOOK = { w: 7, h: 30 };
/** the reading room's rug, chair and stool are tinted per genre (colour blend over painted ellipses) */
const TINTS: { cx: number; cy: number; rx: number; ry: number }[] = [{ cx: 375, cy: 392, rx: 232, ry: 58 }, { cx: 185, cy: 290, rx: 108, ry: 92 }, { cx: 690, cy: 335, rx: 46, ry: 42 }];

export function PlutoInterior({ source, onExit, site }: { source: PlutoSource; onExit: () => void; /** an oshi library's site id, or null / 'my' for My Library */ site?: string | null }) {
  const oshi = site && site !== 'my' ? siteById(site) : null; const genre: PlutoGenreId | null = oshi?.genre ?? null; const kind: 'my' | 'oshi' = genre ? 'oshi' : 'my';
  const [books, setBooks] = useState<PlutoBook[] | null>(null); const [x, setX] = useState(0.5); const [stage, setStage] = useState<{ n: number; page: number; cover: boolean } | null>(null); 
  const kv = useMemo<KV>(() => { try { return window.localStorage; } catch { return memoryKv(); } }, []);
  const host = useRef<HTMLDivElement>(null); const drag = useRef<{ x: number; x0: number; moved: boolean } | null>(null); const touch = useRef<{ x: number; y: number } | null>(null);
  const pushed = usePushed('pluto'); const [, bump] = useState(0); useEffect(() => pushed.subscribe(() => bump((n) => n + 1)), [pushed]);
  const [box, setBox] = useState({ w: 390, h: 844 });
  useEffect(() => { let on = true; const read: WorkReader<PlutoBook> = (b) => ({ id: b.id, title: b.title, cover: '', postedAt: b.postedAt, authorId: b.author.userId, authorName: b.author.displayName }); const p = genre ? (source.room ?? source.shelf)(genre, 200).then((b) => oshi88(b, read, Date.now())) : source.ownPast(); void p.then((b) => { if (on) setBooks(b.slice(0, SLOTS[kind].length)); }).catch(() => { if (on) setBooks([]); }); return () => { on = false; }; }, [source, genre, kind]);
  useEffect(() => { const el = host.current; if (!el) return; const f = () => { const r = el.getBoundingClientRect(); setBox({ w: Math.max(1, r.width), h: Math.max(1, r.height) }); }; f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []);
  const imgW = box.h * 1.5, span = Math.max(0, imgW - box.w), offX = -x * span; const k = imgW / 768; // screen px per picture unit
  const book = stage && books ? books[stage.n] : null; const pages = useMemo(() => (book ? (book.text ? paginate(book.text) : Array.from({ length: book.imagePages }, (_, i) => `${i + 1}`)) : []), [book]);
  const openAt = (n: number, cover: boolean) => { const b = books?.[n]; if (!b) return false; const pg = b.text ? paginate(b.text).length : b.imagePages; setStage({ n, page: loadPage(kv, b.id, pg), cover }); return true; };
  useEffect(() => {
    const w = window as unknown as { __plutoIn?: PlutoInteriorApi };
    w.__plutoIn = { state: () => ({ ready: books !== null, total: books?.length ?? 0, kind, x, open: stage && !stage.cover ? stage.n : null, cover: stage?.cover ? stage.n : null, page: stage && !stage.cover ? stage.page : null, pages: pages.length }), scrollTo: (v) => setX(Math.max(0, Math.min(1, v))), open: (n) => openAt(n, false), cover: (n) => openAt(n, true), turn: (d) => setStage((o) => (o ? { ...o, page: Math.max(0, Math.min(pages.length - 1, o.page + d)) } : o)), close: () => setStage(null) };
    return () => { delete w.__plutoIn; };
  });
  const turn = (d: -1 | 1) => setStage((o) => { if (!o) return o; const page = Math.max(0, Math.min(pages.length - 1, o.page + d)); if (book) savePage(kv, book.id, page); return { ...o, page }; });
  const onDown = (e: React.PointerEvent) => { if (stage) return; drag.current = { x: e.clientX, x0: x, moved: false }; };
  const onMove = (e: React.PointerEvent) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 8) d.moved = true; if (d.moved && span > 0) setX(Math.max(0, Math.min(1, d.x0 - dx / span))); };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null; if (!d || d.moved || !books || stage) return; const r = host.current?.getBoundingClientRect(); if (!r) return; const px = e.clientX - r.left - offX, py = e.clientY - r.top; let best = -1, bd = 26;
    books.forEach((_, i) => { const s = SLOTS[kind][i]; const dd = Math.hypot(s[0] * k - px, s[1] * k - py); if (dd < bd) { bd = dd; best = i; } }); if (best >= 0) openAt(best, true);
  };
  const btn: React.CSSProperties = { border: '2px solid #d9c8ee', background: 'rgba(252,248,255,0.95)', color: '#6c5a86', borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '10px 24px' };
  const gi = book ? Math.max(0, PLUTO_GENRES.findIndex((q) => q.id === book.genre)) : 0; const tint = genre ? genreOf(genre)?.hex ?? '#ccc' : null;
  return (
    <div data-testid="pluto-interior" style={{ position: 'fixed', inset: 0, background: '#f5e9e0', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif', touchAction: 'none', overflow: 'hidden', userSelect: 'none' }}>
      <div ref={host} data-testid="room-painted" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; }}>
        <div style={{ position: 'absolute', left: offX, top: 0, width: imgW, height: box.h, backgroundImage: `url(/pluto/room${kind === 'my' ? 1 : 2}.webp)`, backgroundSize: '100% 100%' }}>
          {tint && TINTS.map((t, i) => <div key={i} style={{ position: 'absolute', left: (t.cx - t.rx) * k, top: (t.cy - t.ry) * k, width: t.rx * 2 * k, height: t.ry * 2 * k, borderRadius: '50%', background: tint, mixBlendMode: 'color', opacity: 0.55, pointerEvents: 'none' }} />)}
          {books?.map((b, i) => { const s = SLOTS[kind][i], g = genreOf(b.genre)?.hex ?? '#b9a6dd'; return <div key={b.id} data-testid={`spine-${i}`} style={{ position: 'absolute', left: (s[0] - BOOK.w / 2) * k, top: (s[1] - BOOK.h / 2 - 2.5) * k, width: BOOK.w * k, height: BOOK.h * k, borderRadius: 2 * k, background: `radial-gradient(circle at 50% 30%, rgba(255,240,184,0.85) 0 11%, transparent 13%), linear-gradient(90deg, rgba(0,0,0,0.12), ${g} 30%, #fff8 55%, ${g} 80%)`, boxShadow: `0 ${2 * k}px ${3 * k}px rgba(70,50,100,0.35)`, filter: `saturate(1.1) brightness(${[1.0, 1.1, 0.94][i % 3]})`, opacity: 0.88, pointerEvents: 'none' }} />; })}
        </div>
      </div>
      <button data-testid="exit" data-ui style={{ ...btn, ...INSIDE_OUT }} onClick={onExit}>{INSIDE_WORDS.out}</button>
      {kind === 'oshi' && site && <Heart on={pushed.has(site)} onPush={() => { pushed.toggle(site); }} testid="oshi-heart" />}
      {books && books.length === 0 && <div style={{ position: 'absolute', left: 0, right: 0, top: '44%', textAlign: 'center', color: '#6c5a86', fontWeight: 700 }}>まだ本がないよ</div>}
      {book && stage?.cover && (
        <div data-testid="cover" style={{ position: 'absolute', inset: 0, background: 'rgba(60,45,90,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 10 }} onClick={() => setStage({ ...stage, cover: false })}>
          <div style={{ width: 'min(52vw, 230px)', aspectRatio: '3 / 4', background: 'url(/pluto/books.webp) no-repeat', backgroundSize: '400% 200%', backgroundPosition: `${((gi % 4) / 3) * 100}% ${Math.floor(gi / 4) * 100}%`, filter: 'drop-shadow(0 10px 18px rgba(60,45,90,0.4))' }} />
          <div style={{ background: 'rgba(252,248,255,0.95)', color: '#5f4f7a', borderRadius: 16, padding: '8px 16px', textAlign: 'center', maxWidth: 300 }}><div style={{ fontWeight: 800 }}>{book.title}</div><div style={{ fontSize: 13, opacity: 0.8 }}>{book.author.displayName}</div></div>
          <button data-testid="cover-open" data-ui style={btn} onClick={(e) => { e.stopPropagation(); setStage({ ...stage, cover: false }); }}>ひらく</button>
          <button data-testid="cover-back" data-ui style={{ ...btn, background: 'transparent', border: 'none', fontSize: 14 }} onClick={(e) => { e.stopPropagation(); setStage(null); }}>もどす</button>
        </div>
      )}
      {book && stage && !stage.cover && (
        <div data-testid="reader" style={{ position: 'absolute', inset: 0, background: 'rgba(60,45,90,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onPointerDown={(e) => { touch.current = { x: e.clientX, y: e.clientY }; }} onPointerUp={(e) => { const t = touch.current; touch.current = null; if (!t) return; const d = swipeTurn(e.clientX - t.x, e.clientY - t.y); if (d) turn(d); }}>
          <div style={{ width: 'min(86vw, 360px)', height: 'min(62vh, 520px)', background: '#fbf4e6', borderRadius: 14, boxShadow: '0 10px 30px rgba(60,45,90,0.3)', padding: '22px 22px 16px', color: '#4e4060', display: 'flex', flexDirection: 'column', position: 'relative' }}>
            <div style={{ position: 'absolute', right: 26, top: -4, width: 16, height: 46, background: '#b9a6dd', clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)' }} /><div style={{ fontWeight: 800, fontSize: 15 }}>{book.title}</div>
            <div style={{ flex: 1, marginTop: 12, fontSize: 17, lineHeight: 1.9, whiteSpace: 'pre-wrap', overflow: 'hidden' }}>{book.text ? pages[stage.page] : <div style={{ height: '100%', borderRadius: 10, background: genreOf(book.genre)?.hex ?? '#ddd', opacity: 0.5 }} />}</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}><span>{stage.page + 1} / {pages.length}</span><button data-testid="reader-close" data-ui style={{ ...btn, padding: '4px 16px', fontSize: 14 }} onClick={() => setStage(null)}>とじる</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
