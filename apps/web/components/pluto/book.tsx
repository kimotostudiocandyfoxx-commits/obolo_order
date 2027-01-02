'use client';
// How a book LOOKS outside its room: its painted cover (public/pluto/books.webp), and a page of it (text, or the picture of a picture book).
import { PLUTO_GENRES, genreOf } from '@/lib/pluto/config';
import type { PlutoBook } from '@/lib/pluto/types';

export const INK = '#5f4f7a', PAPER = 'rgba(252,248,255,0.97)', EDGE = '#d9c8ee';
export const FONT = '"Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",system-ui,sans-serif';
const sheet = (url: string, cell: number): React.CSSProperties => ({ background: `url(${url}) no-repeat`, backgroundSize: '400% 200%', backgroundPosition: `${((cell % 4) / 3) * 100}% ${Math.floor(cell / 4) * 100}%` });
/** the painted thing of its genre, as it floats outside */
export const floatCell = (b: PlutoBook): number => Math.max(0, PLUTO_GENRES.findIndex((g) => g.id === b.genre)) % 8;
/** always a CLOSED book with its cover */
export const coverCell = (b: PlutoBook): number => [0, 2, 4, 6][floatCell(b) % 4];
export const BookArt = ({ cell, w, style }: { cell: number; w: number | string; style?: React.CSSProperties }) => <div style={{ width: w, aspectRatio: '0.75', flex: 'none', ...sheet('/pluto/books.webp', cell), ...style }} />;
/** a picture page: until members' own pictures arrive, a small painted winter scene that changes from page to page */
export function PicturePage({ book, page }: { book: PlutoBook; page: number }) {
  const n = book.id.length + page * 3, tree = (i: number) => (n * 5 + i * 3) % 8;
  return <div style={{ position: 'relative', height: '100%', borderRadius: 8, overflow: 'hidden', background: 'url(/pluto/sky.webp)', backgroundSize: 'auto 190%', backgroundPosition: `${(n * 17) % 100}% 30%` }}>
    <div style={{ position: 'absolute', left: '-10%', right: '-10%', bottom: '-16%', height: '44%', borderRadius: '50%', background: '#fbf5fb' }} />
    {[[8, 46], [58, 38], [34, 26]].map(([l, w], i) => <div key={i} style={{ position: 'absolute', left: `${(l + n * 7) % 62}%`, bottom: `${6 + i * 5}%`, width: `${w}%`, aspectRatio: '0.75', ...sheet('/pluto/trees.webp', tree(i)) }} />)}
    <div style={{ position: 'absolute', right: '8%', bottom: '2%', width: '34%', aspectRatio: '0.75', ...sheet('/pluto/props.webp', [4, 2, 7, 0][page % 4]) }} />
    <div style={{ position: 'absolute', inset: 0, background: genreOf(book.genre)?.hex, opacity: 0.1 }} />
  </div>;
}
