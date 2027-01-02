'use client';
// Showtime on Pluto: one sits on the snowy bench and the fresh books come down one after another: first the cover, then the book opens in the air and turns its first pages by itself. The rules (order, tap = keep, swipe = next, down = stand up) are the shared ones.
import { useEffect, useState } from 'react';
import { PlazaShow, useShow } from '@/components/planet/plaza/PlazaShow';
import type { ShowPool } from '@/lib/planet/plaza/show';
import { paginate } from '@/lib/pluto/reader';
import { genreOf } from '@/lib/pluto/config';
import { readBook, type PlutoBook } from '@/lib/pluto/types';
import { BookArt, EDGE, FONT, INK, PAPER, PicturePage, coverCell } from './book';

/** cover, then three spreads; a text needs a little longer than pictures */
export const showLength = (b: PlutoBook): number => (b.text ? 13_000 : 10_000);
const SPREADS = 3, COVER = 0.22;
export function BookShow({ works, onKeep, onMaker, onSeated, onOut }: { works: ShowPool<PlutoBook>; onKeep: (b: PlutoBook) => void; onMaker?: (b: PlutoBook) => void; /** has the animal sat down? */ onSeated: boolean; onOut: () => void }) {
  const s = useShow<PlutoBook>({ works, read: readBook, lengthOf: showLength, onKeep }), st = s.state(), phase = st.phase; const [p, setP] = useState(0);
  useEffect(() => { if (onSeated && phase === 'entering') s.seated(); }, [onSeated, phase, s]);
  useEffect(() => { if (phase === 'exiting') { s.stood(); onOut(); } }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const id = window.setInterval(() => setP(s.progress()), 120); return () => window.clearInterval(id); }, [s]);
  return <PlazaShow show={s} onMaker={onMaker} paper={PAPER} ink={INK} edge={EDGE}>{(b, wrapped) => <Floating key={readBook(b).id} book={b} at={wrapped ? 0 : p} />}</PlazaShow>;
}
function Floating({ book, at }: { book: PlutoBook; at: number }) {
  const open = at > COVER, spread = Math.min(SPREADS - 1, Math.floor(((at - COVER) / (1 - COVER)) * SPREADS)), hex = genreOf(book.genre)?.hex ?? '#b9a6dd', text = book.text ? paginate(book.text, 74) : [];
  const page = (n: number) => (book.text ? <div style={{ whiteSpace: 'pre-wrap', fontSize: 12.5, lineHeight: 1.75, height: '100%', overflow: 'hidden' }}>{text[n] ?? ''}</div> : <PicturePage book={book} page={n} />);
  const half = (left: boolean): React.CSSProperties => ({ position: 'absolute', top: 0, bottom: 0, width: '50%', [left ? 'left' : 'right']: 0, boxSizing: 'border-box', padding: left ? '18px 12px 16px 16px' : '18px 16px 16px 12px', background: left ? 'linear-gradient(90deg,#fffaf0 0%,#fdf3e2 78%,#e9d8c6 100%)' : 'linear-gradient(270deg,#fffaf0 0%,#fdf3e2 78%,#e9d8c6 100%)', borderRadius: left ? '12px 3px 3px 14px' : '3px 12px 14px 3px', textAlign: 'left' });
  return (
    <div style={{ transform: 'translateY(-24vh)' }}><div style={{ width: 'min(88vw, 400px)', fontFamily: FONT, color: INK, display: 'flex', flexDirection: 'column', alignItems: 'center', animation: 'pl-in .7s ease-out both' }}>
      <style>{'@keyframes pl-in{from{transform:translateY(-46px) rotate(-5deg);opacity:0}to{transform:none;opacity:1}}@keyframes pl-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}@keyframes pl-open{from{transform:scaleX(.2) rotate(-4deg);opacity:0}to{transform:none;opacity:1}}@keyframes pl-leaf{from{transform:rotateY(0)}to{transform:rotateY(-180deg)}}@media (prefers-reduced-motion: reduce){[data-pl]{animation:none!important}}'}</style>
      <div data-pl style={{ height: 250, display: 'grid', placeItems: 'center', animation: 'pl-bob 5s ease-in-out infinite', width: '100%' }}>
        {!open ? <BookArt cell={coverCell(book)} w={186} style={{ filter: 'drop-shadow(0 12px 12px rgba(80,60,120,0.35))' }} /> : (
          <div data-testid="show-book" data-pl style={{ position: 'relative', width: '100%', height: 224, perspective: 900, animation: 'pl-open .55s cubic-bezier(.2,.9,.3,1.1) both', filter: 'drop-shadow(0 12px 12px rgba(80,60,120,0.3))' }}>
            <div style={{ position: 'absolute', inset: '-7px -8px -9px', background: hex, borderRadius: 16, boxShadow: 'inset 0 -3px 0 rgba(70,50,100,0.18)' }} />
            <div style={half(true)}>{page(spread * 2)}</div><div style={half(false)}>{page(spread * 2 + 1)}</div>
            {spread > 0 ? <div key={spread} data-pl style={{ ...half(false), transformOrigin: '0 50%', backfaceVisibility: 'hidden', animation: 'pl-leaf .8s ease-in both' }}>{page(spread * 2 - 1)}</div> : null}
            {[['-4%', 74, -18], ['62%', 92, -20], ['88%', 52, -14]].map(([l, w, t], i) => <div key={i} style={{ position: 'absolute', left: l as string, top: t as number, width: w as number, height: 22, borderRadius: '60% 50% 45% 55%', background: '#fffdff', boxShadow: 'inset 0 -5px 6px rgba(190,178,226,0.45)' }} />)}
          </div>)}
      </div>
      <div data-testid="show-title" style={{ marginTop: 10, background: PAPER, border: `2px solid ${EDGE}`, borderRadius: 18, padding: '6px 20px', textAlign: 'center', maxWidth: '100%', boxSizing: 'border-box' }}><div style={{ fontWeight: 800, fontSize: 17 }}>{book.title}</div><div style={{ fontSize: 12, opacity: 0.8 }}>{book.author.displayName}</div></div>
    </div></div>
  );
}
