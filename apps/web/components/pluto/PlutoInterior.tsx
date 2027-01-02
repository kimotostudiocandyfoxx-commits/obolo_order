'use client';
// The inside of My Library and of the 8 oshi libraries: a PAINTED drag panorama (public/pluto/room1.webp = plutoR1, room2.webp = plutoR2, 1536 x 1024, shown at the screen's height, dragged sideways).
// The real works stand among the painted books as spines CUT FROM THE PAINTING (public/pluto/spines1/2.webp) on measured shelf lines (lib/pluto/shelves.ts): pulled forward a little, a little lighter, with a soft shadow.
// Tap a spine: it slides out, turns to its cover, moves to the rug and opens (about 1 s, a tap skips) into the reader (page turns, page number, remembered page, one とじる).
// Drag up / down: the same shelves refill with the next works (88 max). My Library = my works older than 88 h through the shared place (order, pin, back to the Moon); an oshi library = oshi88 of that genre + one 推す heart.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Heart } from '@/components/planet/plaza/Heart';
import { MoonUndo, OwnerTools } from '@/components/planet/plaza/OwnerTools';
import { INSIDE_OUT, INSIDE_WORDS } from '@/lib/planet/insideUi';
import { useMyPlace, usePushed } from '@/lib/planet/plaza/hooks';
import { oshi88 } from '@/lib/planet/plaza/rules';
import { genreOf, siteById, type PlutoGenreId } from '@/lib/pluto/config';
import { loadPage, paginateFit, savePage, swipeTurn, type KV } from '@/lib/pluto/reader';
import { pageCount, shelfSlots, SPRITE_COUNT } from '@/lib/pluto/shelves';
import { readBook as read, type PlutoBook, type PlutoSource } from '@/lib/pluto/types';
import { PlanetFollowers } from '@/components/follower/PlanetFollowers';
import { playSe } from '@/lib/brushui/sound';
import { keepInPouch } from '@/lib/planet/plaza/pouch';
import { SnowCover } from './SnowCover';
import { EDGE, FONT, INK, PAPER, PicturePage, coverCell } from './book';

export type PlutoInteriorApi = { state(): Record<string, unknown>; scrollTo(x: number): void; open(n: number): boolean; cover(n: number): boolean; turn(d: -1 | 1): void; close(): void; page(d: number): void };
const memoryKv = (): KV => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };
const SLOT_SETS = { my: shelfSlots('my'), oshi: shelfSlots('oshi') };
/** the reading room's rug, chair and stool are tinted per genre (colour blend over painted ellipses, picture units) */
const TINTS: { cx: number; cy: number; rx: number; ry: number }[] = [{ cx: 750, cy: 784, rx: 464, ry: 116 }, { cx: 370, cy: 580, rx: 216, ry: 184 }, { cx: 1380, cy: 670, rx: 92, ry: 84 }];
type Stage = { n: number; page: number; phase: 'slide' | 'cover' | 'open'; from: { x: number; y: number } };

export function PlutoInterior({ source, onExit, site, guest }: { source: PlutoSource; onExit: () => void; /** an oshi library's site id, or null / 'my' for My Library */ site?: string | null; /** somebody else's place: I may read and keep, not rearrange */ guest?: { displayName: string } | null }) {
  const oshi = site && site !== 'my' ? siteById(site) : null; const genre: PlutoGenreId | null = oshi?.genre ?? null; const kind: 'my' | 'oshi' = genre ? 'oshi' : 'my';
  const place = useMyPlace<PlutoBook>({ planet: 'pluto', read, owner: !guest }, () => (kind === 'my' ? source.ownPast() : Promise.resolve([])));
  const [oshiBooks, setOshiBooks] = useState<PlutoBook[] | null>(null); const pushed = usePushed('pluto');
  const [x, setX] = useState(0.5); const [pg, setPg] = useState(0); const [stage, setStage] = useState<Stage | null>(null); const [undo, setUndo] = useState(0);
  // the painted room is shown when its picture is really there; until then the snow falls
  const [painted, setPainted] = useState(false), [kept, setKept] = useState<ReadonlySet<string>>(new Set()); const roomUrl = `/pluto/room${kind === 'my' ? 1 : 2}.webp`;
  useEffect(() => { let on = true; const done = () => { if (on) setPainted(true); }; void Promise.all([roomUrl, '/pluto/spines1.webp', '/pluto/spines2.webp'].map((u) => { const im = new Image(); im.src = u; return im.decode().catch(() => undefined); })).then(done); const t = window.setTimeout(done, 12_000); return () => { on = false; window.clearTimeout(t); }; }, [roomUrl]);
  const kv = useMemo<KV>(() => { try { return window.localStorage; } catch { return memoryKv(); } }, []);
  const host = useRef<HTMLDivElement>(null); const drag = useRef<{ x: number; y: number; x0: number; moved: boolean; dy: number } | null>(null); const touch = useRef<{ x: number; y: number } | null>(null); const [box, setBox] = useState({ w: 390, h: 844 });
  useEffect(() => { if (kind !== 'oshi' || !genre) return; let on = true; void (source.room ?? source.shelf)(genre, 200).then((b) => oshi88(b, read, Date.now())).then((b) => { if (on) setOshiBooks(b); }).catch(() => { if (on) setOshiBooks([]); }); return () => { on = false; }; }, [source, genre, kind]);
  useEffect(() => { const el = host.current; if (!el) return; const f = () => { const r = el.getBoundingClientRect(); setBox({ w: Math.max(1, r.width), h: Math.max(1, r.height) }); }; f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []);
  const all = kind === 'my' ? (place ? place.works() : null) : oshiBooks; const slots = SLOT_SETS[kind]; const pages = all ? pageCount(all.length, kind, slots.length) : 1; const pageNo = Math.min(pg, pages - 1);
  const shown = all ? all.slice(pageNo * slots.length, (pageNo + 1) * slots.length) : null;
  const imgW = box.h * 1.5, span = Math.max(0, imgW - box.w), offX = -x * span; const k = imgW / 1536; // screen px per picture unit
  /** the sheet of the open book; my own books leave room for my tools */ const sheetW = Math.min(box.w * 0.86, 360), sheetH = Math.min(box.h * 0.62, 520), cut = (b: PlutoBook) => paginateFit(b.text ?? '', Math.floor((sheetW - 48) / 17), Math.floor((sheetH - 38 - 24 - 12 - 40 - (kind === 'my' && !guest ? 58 : 0)) / 32.3));
  const book = stage && shown ? shown[stage.n] : null; const txt = useMemo(() => (book ? (book.text ? cut(book) : Array.from({ length: book.imagePages }, (_, i) => `${i + 1}`)) : []), [book, sheetW, sheetH]); // eslint-disable-line react-hooks/exhaustive-deps
  const openAt = (n: number, cover: boolean, from = { x: box.w / 2, y: box.h / 2 }) => { const b = shown?.[n]; if (!b) return false; const total = b.text ? cut(b).length : b.imagePages; setStage({ n, page: loadPage(kv, b.id, total), phase: cover ? 'slide' : 'open', from }); return true; };
  useEffect(() => { if (!stage || stage.phase === 'open') return; const t = window.setTimeout(() => setStage((s) => (s ? { ...s, phase: s.phase === 'slide' ? 'cover' : 'open' } : s)), stage.phase === 'slide' ? 480 : 520); return () => window.clearTimeout(t); }, [stage]);
  useEffect(() => {
    const w = window as unknown as { __plutoIn?: PlutoInteriorApi };
    w.__plutoIn = { state: () => ({ ready: shown !== null && painted, total: all?.length ?? 0, shown: shown?.length ?? 0, kind, x, pageNo, pages, open: stage?.phase === 'open' ? stage.n : null, cover: stage && stage.phase !== 'open' ? stage.n : null, page: stage?.phase === 'open' ? stage.page : null, pagesInBook: txt.length }), scrollTo: (v) => setX(Math.max(0, Math.min(1, v))), open: (n) => openAt(n, false), cover: (n) => { const s = slots[n]; return openAt(n, true, s ? { x: s.x * k + offX, y: (s.y - s.h / 2) * k } : undefined); }, turn: (d) => setStage((o) => (o ? { ...o, page: Math.max(0, Math.min(txt.length - 1, o.page + d)) } : o)), close: () => setStage(null), page: (d) => setPg((p) => Math.max(0, Math.min(pages - 1, p + d))) };
    return () => { delete w.__plutoIn; };
  });
  const turn = (d: -1 | 1) => setStage((o) => { if (!o) return o; const page = Math.max(0, Math.min(txt.length - 1, o.page + d)); if (book) savePage(kv, book.id, page); return { ...o, page }; });
  /** a tap on the open book of somebody else = Bluena keeps it; my own books cannot be kept, they have my tools */
  const keepIt = () => { if (!book || book.author.userId === 'me' || kept.has(book.id)) return; setKept((s) => new Set(s).add(book.id)); keepInPouch(book.id); playSe('confirm'); void source.keep(book.id); };
  const onDown = (e: React.PointerEvent) => { if (stage) return; drag.current = { x: e.clientX, y: e.clientY, x0: x, moved: false, dy: 0 }; };
  const onMove = (e: React.PointerEvent) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x; d.dy = e.clientY - d.y; if (Math.abs(dx) > 8 || Math.abs(d.dy) > 8) d.moved = true; if (d.moved && span > 0 && Math.abs(dx) > Math.abs(d.dy)) setX(Math.max(0, Math.min(1, d.x0 - dx / span))); };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null; if (!d || !shown || stage) return;
    if (d.moved) { if (Math.abs(d.dy) > 70 && Math.abs(d.dy) > Math.abs(e.clientX - d.x)) setPg((p) => Math.max(0, Math.min(pages - 1, p + (d.dy < 0 ? 1 : -1)))); return; }
    const r = host.current?.getBoundingClientRect(); if (!r) return; const px = e.clientX - r.left - offX, py = e.clientY - r.top; let best = -1, bd = 24;
    shown.forEach((_, i) => { const s = slots[i]; const dd = Math.hypot(s.x * k - px, (s.y - s.h / 2) * k - py); if (dd < bd) { bd = dd; best = i; } }); if (best >= 0) { const s = slots[best]; openAt(best, true, { x: s.x * k + offX, y: (s.y - s.h / 2) * k }); }
  };
  const btn: React.CSSProperties = { border: '2px solid #d9c8ee', background: 'rgba(252,248,255,0.95)', color: '#6c5a86', borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '10px 24px' };
  const gi = book ? coverCell(book) : 0; const tint = genre ? genreOf(genre)?.hex ?? '#ccc' : null; const sprites = SPRITE_COUNT[kind];
  const cellUrl = (i: number): { url: string; n: number; idx: number } => (kind === 'oshi' && i >= 4 ? { url: '/pluto/spines1.webp', n: 8, idx: i - 4 } : { url: kind === 'oshi' ? '/pluto/spines2.webp' : '/pluto/spines1.webp', n: kind === 'oshi' ? 4 : 8, idx: i });
  const coverBox = stage?.phase === 'slide' ? { left: stage.from.x, top: stage.from.y, w: 22, h: 60, rot: 0 } : { left: box.w / 2, top: box.h * 0.44, w: Math.min(box.w * 0.5, 220), h: Math.min(box.w * 0.5, 220) * 1.333, rot: 0 };
  return (
    <div data-testid="pluto-interior" style={{ position: 'fixed', inset: 0, background: '#f5e9e0', fontFamily: FONT, touchAction: 'none', overflow: 'hidden', userSelect: 'none' }}>
      <div ref={host} data-testid="room-painted" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; }}>
        <div style={{ position: 'absolute', left: offX, top: 0, width: imgW, height: box.h, backgroundImage: `url(${roomUrl})`, backgroundSize: '100% 100%' }}>
          {tint && TINTS.map((t, i) => <div key={i} style={{ position: 'absolute', left: (t.cx - t.rx) * k, top: (t.cy - t.ry) * k, width: t.rx * 2 * k, height: t.ry * 2 * k, borderRadius: '50%', background: tint, mixBlendMode: 'color', opacity: 0.55, pointerEvents: 'none' }} />)}
          {shown?.map((b, i) => { const s = slots[i]; const c = cellUrl(s.sprite % sprites); const hidden = stage && stage.n === i; return <div key={b.id} data-testid={`spine-${i}`} style={{ position: 'absolute', left: (s.x - s.w / 2) * k, top: (s.y - s.h - 6) * k, width: s.w * k, height: s.h * k, borderRadius: 1.5 * k, backgroundImage: `url(${c.url})`, backgroundSize: `${c.n * 100}% 100%`, backgroundPosition: `${(c.idx / Math.max(1, c.n - 1)) * 100}% 0`, transform: `rotate(${s.rot}deg) scale(1.1)`, transformOrigin: '50% 100%', filter: 'brightness(1.08) saturate(1.05) drop-shadow(1px 2px 2px rgba(80,55,90,0.35))', WebkitMaskImage: 'radial-gradient(ellipse 62% 64% at 50% 52%, #000 58%, transparent 100%)', maskImage: 'radial-gradient(ellipse 62% 64% at 50% 52%, #000 58%, transparent 100%)', opacity: hidden ? 0 : 1, pointerEvents: 'none' }} />; })}
        </div>
      </div>
      <button data-testid="exit" data-ui style={{ ...btn, ...INSIDE_OUT }} onClick={onExit}>{INSIDE_WORDS.out}</button>
      {kind === 'oshi' && site && <Heart on={pushed.has(site)} onPush={() => { pushed.toggle(site); }} testid="oshi-heart" />}
      {pages > 1 && <div data-testid="page-dots" style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(14px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', gap: 7, pointerEvents: 'none' }}>{Array.from({ length: pages }, (_, i) => <span key={i} style={{ width: 8, height: 8, borderRadius: 8, background: i === pageNo ? '#8a72b0' : 'rgba(138,114,176,0.35)' }} />)}</div>}
      {kind === 'my' && undo > 0 && place && <div style={{ position: 'absolute', right: 12, top: 'max(12px, env(safe-area-inset-top))' }}><MoonUndo key={undo} place={place} onGone={() => setUndo(0)} /></div>}
      {shown && shown.length === 0 && <div style={{ position: 'absolute', left: 0, right: 0, top: '44%', textAlign: 'center', color: '#6c5a86', fontWeight: 700 }}>まだ本がないよ</div>}
      {guest && kind === 'my' && !stage ? <div style={{ position: 'absolute', left: 96, right: 96, top: 'max(18px, calc(env(safe-area-inset-top) + 6px))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: PAPER, color: INK, border: `2px solid ${EDGE}`, borderRadius: 999, padding: '5px 16px', fontWeight: 700, whiteSpace: 'nowrap' }}>{guest.displayName}の図書館</div></div> : null}
      <PlanetFollowers scene="room" hidden={!!stage} />
      {book && stage && stage.phase !== 'open' && (
        <div data-testid="cover" style={{ position: 'absolute', inset: 0, background: 'rgba(255,244,236,0.16)' }} onClick={() => setStage({ ...stage, phase: 'open' })}>
          <div style={{ position: 'absolute', left: coverBox.left, top: coverBox.top, width: coverBox.w, height: coverBox.h, transform: `translate(-50%, -50%) rotateY(${stage.phase === 'slide' ? 80 : 0}deg)`, transition: 'all 480ms cubic-bezier(.3,.8,.3,1)', background: 'url(/pluto/books.webp) no-repeat', backgroundSize: '400% 200%', backgroundPosition: `${((gi % 4) / 3) * 100}% ${Math.floor(gi / 4) * 100}%`, filter: 'drop-shadow(0 10px 16px rgba(60,45,90,0.35))' }} />
          {stage.phase === 'cover' && <div style={{ position: 'absolute', left: 0, right: 0, top: `calc(${coverBox.top}px + ${coverBox.h / 2 + 10}px)`, display: 'flex', justifyContent: 'center' }}><div style={{ background: 'rgba(252,248,255,0.95)', color: '#5f4f7a', borderRadius: 16, padding: '6px 16px', textAlign: 'center', maxWidth: 300 }}><div style={{ fontWeight: 800 }}>{book.title}</div><div style={{ fontSize: 13, opacity: 0.8 }}>{book.author.displayName}</div></div></div>}
        </div>
      )}
      {book && stage && stage.phase === 'open' && (
        <div data-testid="reader" style={{ position: 'absolute', inset: 0, background: 'rgba(255,244,236,0.22)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onPointerDown={(e) => { touch.current = { x: e.clientX, y: e.clientY }; }} onPointerUp={(e) => { const t = touch.current; touch.current = null; if (!t || (e.target as HTMLElement).closest('button')) return; const dx = e.clientX - t.x, dy = e.clientY - t.y, d = swipeTurn(dx, dy); if (d) turn(d); else if (Math.hypot(dx, dy) < 12) { if ((e.target as HTMLElement).closest('[data-testid="page"]')) keepIt(); else setStage(null); } }}>
          <div data-testid="page" style={{ width: sheetW, height: sheetH, boxSizing: 'border-box', background: '#fbf4e6', borderRadius: 14, boxShadow: '0 10px 30px rgba(60,45,90,0.3)', padding: '22px 22px 16px', color: '#4e4060', display: 'flex', flexDirection: 'column', position: 'relative', animation: 'plutoOpen 320ms ease-out both' }}>
            <style>{'@keyframes plutoOpen{from{transform:translateY(28%) scale(.5);opacity:.2}to{transform:none;opacity:1}}'}</style>
            <div style={{ position: 'absolute', right: 26, top: -4, width: 16, height: 46, background: '#b9a6dd', clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)' }} /><div style={{ fontWeight: 800, fontSize: 15 }}>{book.title}</div>
            <div style={{ flex: 1, marginTop: 12, fontSize: 17, lineHeight: 1.9, whiteSpace: 'pre-wrap', overflow: 'hidden' }}>{book.text ? txt[stage.page] : <PicturePage book={book} page={stage.page} />}</div>
            {kind === 'my' && place && !guest && <div style={{ marginBottom: 8 }}><OwnerTools place={place} id={book.id} onMoon={() => { setStage(null); setUndo((n) => n + 1); }} /></div>}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}><span>{stage.page + 1} / {txt.length}</span>{kept.has(book.id) ? <span data-testid="kept" style={{ fontWeight: 700 }}>ブルーナに入れた</span> : null}<button data-testid="reader-close" data-ui style={{ ...btn, padding: '4px 16px', fontSize: 14 }} onClick={() => setStage(null)}>とじる</button></div>
          </div>
        </div>
      )}
      <SnowCover on={!painted || shown === null} testid="room-cover" />
    </div>
  );
}
