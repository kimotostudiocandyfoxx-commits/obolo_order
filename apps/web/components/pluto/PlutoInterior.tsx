'use client';
// The inside of My Library (lab shell): the past works on a round shelf wall (8 columns x 11 rows = the 88 cap), newest at the door. DOM + CSS only (¥0): drag turns the wall (horizontal) and climbs (vertical),
// a tap opens the reader (one page at a time, horizontal swipe turns pages, the page is remembered). The real scene (interior art from the concept rounds) replaces the CSS wall later; the logic (lib/pluto/archive, reader) stays.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { createRoom, type Room } from './room';
import { SHELF, genreOf } from '@/lib/pluto/config';
import { clampRow, windowCells } from '@/lib/pluto/archive';
import { loadPage, paginate, savePage, swipeTurn, type KV } from '@/lib/pluto/reader';
import type { PlutoBook, PlutoSource } from '@/lib/pluto/types';

export type PlutoInteriorApi = { state(): Record<string, unknown>; scrollTo(col: number, row: number): void; open(n: number): boolean; turn(d: -1 | 1): void; close(): void };
const memoryKv = (): KV => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };
export function PlutoInterior({ source, onExit }: { source: PlutoSource; onExit: () => void }) {
  const [books, setBooks] = useState<PlutoBook[] | null>(null); const [col, setCol] = useState(0); const [row, setRow] = useState(0); const [open, setOpen] = useState<{ n: number; page: number } | null>(null);
  const kv = useMemo<KV>(() => { try { return window.localStorage; } catch { return memoryKv(); } }, []);
  const host = useRef<HTMLDivElement>(null); const roomRef = useRef<{ room: Room; render(): void } | null>(null); const [roomStat, setRoomStat] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; c: number; r: number; moved: boolean } | null>(null); const touch = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => { let on = true; void source.ownPast().then((b) => { if (on) setBooks(b); }).catch(() => { if (on) setBooks([]); }); return () => { on = false; }; }, [source]);
  const total = books?.length ?? 0; const rowClamp = (r: number) => Math.max(0, Math.min(Math.max(0, Math.ceil(Math.min(total, SHELF.cap) / SHELF.cols) - 1), r)); const book = open && books ? books[open.n] : null; const pages = useMemo(() => (book ? (book.text ? paginate(book.text) : Array.from({ length: book.imagePages }, (_, i) => `${i + 1}`)) : []), [book]);
  useEffect(() => {
    const w = window as unknown as { __plutoIn?: PlutoInteriorApi };
    w.__plutoIn = { state: () => ({ ready: books !== null, total, col, row, open: open?.n ?? null, page: open?.page ?? null, pages: pages.length }), scrollTo: (c, r) => { setCol(c); setRow(rowClamp(r)); }, open: (n) => { if (!books?.[n]) return false; const b = books[n]; const pg = b.text ? paginate(b.text).length : b.imagePages; setOpen({ n, page: loadPage(kv, b.id, pg) }); return true; }, turn: (d) => setOpen((o) => (o ? { ...o, page: Math.max(0, Math.min(pages.length - 1, o.page + d)) } : o)), close: () => setOpen(null) };
    return () => { delete w.__plutoIn; };
  });
  useEffect(() => {
    if (!books || !host.current) return; const el = host.current; const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.prepend(renderer.domElement); renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; const room = createRoom(books);
    const resize = () => { const r = el.getBoundingClientRect(); renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false); room.camera.aspect = Math.max(1, r.width) / Math.max(1, r.height); room.camera.updateProjectionMatrix(); }; resize(); const ro = new ResizeObserver(resize); ro.observe(el);
    roomRef.current = { room, render: () => renderer.render(room.scene, room.camera) };
    const w = window as unknown as { __plutoRoom?: { stats(): Record<string, unknown> } }; w.__plutoRoom = { stats: () => ({ draws: renderer.info.render.calls, tris: renderer.info.render.triangles, scene: room.draws() }) };
    return () => { ro.disconnect(); roomRef.current = null; room.dispose(); renderer.dispose(); if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement); delete w.__plutoRoom; };
  }, [books]);
  useEffect(() => { const r = roomRef.current; if (!r) return; r.room.place(col, row); r.render(); const f = r.room.focusBook(); setRoomStat(books && books[f] ? `${books[f].title}  ·  ${genreOf(books[f].genre)?.word ?? ''}` : null); });
  const cells: never[] = []; void windowCells; void cells;
  const CW = 64, RH = 96;
  const onDown = (e: React.PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY, c: col, r: row, moved: false }; };
  const onMove = (e: React.PointerEvent) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.hypot(dx, dy) > 8) d.moved = true; if (d.moved) { setCol(d.c - dx / 90); setRow(rowClamp(d.r - dy / 120)); } };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current; drag.current = null; if (!d) return;
    if (d.moved) { setCol((c) => Math.round(c)); setRow((r) => Math.round(r)); return; }
    const r = roomRef.current, el = host.current; if (!r || !el || !books) return; const b = el.getBoundingClientRect(); const n = r.room.pick(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    if (n !== null && books[n]) { const bk = books[n]; const pg = bk.text ? paginate(bk.text).length : bk.imagePages; setOpen({ n, page: loadPage(kv, bk.id, pg) }); }
  };
  const turn = (d: -1 | 1) => { setOpen((o) => { if (!o) return o; const page = Math.max(0, Math.min(pages.length - 1, o.page + d)); if (book) savePage(kv, book.id, page); return { ...o, page }; }); };
  const btn: React.CSSProperties = { border: '2px solid #d9c8ee', background: 'rgba(252,248,255,0.95)', color: '#6c5a86', borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '10px 24px' };
  return (
    <div data-testid="pluto-interior" style={{ position: 'fixed', inset: 0, background: 'linear-gradient(#f6e9d8 0%, #f1dfcb 55%, #e2c9b4 100%)', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif', touchAction: 'none', overflow: 'hidden', userSelect: 'none' }}>
      <div ref={host} data-testid="room3d" style={{ position: 'absolute', inset: 0 }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
      {roomStat && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(92px, calc(env(safe-area-inset-bottom) + 80px))', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ background: 'rgba(252,248,255,0.92)', color: '#6c5a86', borderRadius: 999, padding: '6px 16px', fontWeight: 700, fontSize: 14 }}>{roomStat}</div></div>}
      {books && books.length === 0 && <div style={{ position: 'absolute', left: 0, right: 0, top: '44%', textAlign: 'center', color: '#6c5a86', fontWeight: 700 }}>まだ本がないよ</div>}
      <button data-testid="exit" style={{ ...btn, position: 'absolute', left: '50%', bottom: 'max(24px, env(safe-area-inset-bottom))', transform: 'translateX(-50%)' }} onClick={onExit}>でる</button>
      {book && open && (
        <div data-testid="reader" style={{ position: 'absolute', inset: 0, background: 'rgba(60,45,90,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onPointerDown={(e) => { touch.current = { x: e.clientX, y: e.clientY }; }} onPointerUp={(e) => { const t = touch.current; touch.current = null; if (!t) return; const d = swipeTurn(e.clientX - t.x, e.clientY - t.y); if (d) turn(d); }}>
          <div style={{ width: 'min(86vw, 360px)', height: 'min(62vh, 520px)', background: '#fbf4e6', borderRadius: 14, boxShadow: '0 10px 30px rgba(60,45,90,0.3)', padding: '22px 22px 16px', color: '#4e4060', display: 'flex', flexDirection: 'column', position: 'relative' }}>
            <div style={{ position: 'absolute', right: 26, top: -4, width: 16, height: 46, background: '#b9a6dd', clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)' }} /><div style={{ fontWeight: 800, fontSize: 15 }}>{book.title}</div>
            <div style={{ flex: 1, marginTop: 12, fontSize: 17, lineHeight: 1.9, whiteSpace: 'pre-wrap', overflow: 'hidden' }}>{book.text ? pages[open.page] : <div style={{ height: '100%', borderRadius: 10, background: genreOf(book.genre)?.hex ?? '#ddd', opacity: 0.5 }} />}</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}><span>{open.page + 1} / {pages.length}</span><button data-testid="reader-close" style={{ ...btn, padding: '4px 16px', fontSize: 14 }} onClick={() => setOpen(null)}>とじる</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
void SHELF;
