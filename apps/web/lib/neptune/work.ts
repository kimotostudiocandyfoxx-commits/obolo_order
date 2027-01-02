import { coverCell } from './around';
import { genreOf } from './config';
import type { NeptuneGame } from './types';
import type { PlazaWork } from '@/lib/planet/plaza/rules';

/**
 * What ONE Neptune work looks like as an object, independent of where it is shown (floating outside, on a shelf inside, in the list): a closed lavender game shell. Pure data, so a room engine can take it as its "work" without knowing anything about shells:
 * the soft tint (the member's own work: warm pearl; otherwise the genre's colour mixed 74 % toward white), the painted charm (which of the 8 painted game objects hints at the cover: by the game's id, so neighbours differ), the title and the maker. The pictures are
 * built from this by components/neptune/closedShell.ts (the 3D shell, instanced in the world) and closedShellThumb.ts (a small 2D picture for DOM shelves); the big card that opens the shell and plays the game is components/neptune/ShellConsole.tsx.
 */
export type ShellWork = { id: string; title: string; maker: string; mine: boolean; genre: string; tint: string; charm: number; memberMade: boolean };
const mix = (hex: string, k: number): string => { const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * k)); return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`; };
export const MINE_TINT = '#fff1d2';
/** clear pastel tints, cycled by genre: lavender, yellow, pink, mint (so a first-time visitor sees different clams) */
export const SHELL_PALETTE = ['#c4aaf2', '#ffe08a', '#ffb0cd', '#9fe6cb'] as const;
const GENRE_ORDER = ['action', 'puzzle', 'race', 'rhythm', 'shooting', 'quiz', 'story', 'sim'];
export const shellPaletteOf = (genre: string): string => SHELL_PALETTE[Math.max(0, GENRE_ORDER.indexOf(genre)) % SHELL_PALETTE.length];
export function tintOfWork(g: { mine?: boolean; genre: string }): string { return g.mine ? MINE_TINT : shellPaletteOf(g.genre); }
export function shellWorkOf(g: NeptuneGame): ShellWork { return { id: g.id, title: g.title, maker: g.author.displayName, mine: !!g.mine, genre: g.genre, tint: tintOfWork(g), charm: coverCell(g), memberMade: !!g.template }; }

/** how the shared plaza rules read a Neptune game (id, title, when, who) */
export const readGame = (g: NeptuneGame): PlazaWork => ({ id: g.id, title: g.title, cover: '', postedAt: g.postedAt, authorId: g.author.userId, authorName: g.author.displayName, price: null });
