import type { NeptuneGenreId } from '../config';
import type { Art } from './art';

/**
 * The small GAMES behind the seashell console's screen (one per genre). Every game works in one LOGICAL screen of LW x LH units (the console's screen is a small wide rounded rectangle, about 2:1; the runner scales and centres it, so any canvas size
 * works). A game is a pure state machine with the same four calls: init(seed) / update(dt, ctl) / draw(ctx) / (input arrives in ctl). The RUNNER (runner.ts) owns the ready / play / over screens, the time limit, the best score and the queue of sounds;
 * a game only knows its own rules, so the rules can be unit tested without a canvas. No network, no storage (the runner keeps one local best score per genre).
 */
export const LW = 240;
export const LH = 120;
/** the sounds a game may ask for: the app's own effects (lib/planetTemplate/sound.ts `Sfx`), nothing new */
export type GameSound = 'pop' | 'bubble' | 'jump' | 'chime' | 'thump' | 'tick' | 'chip' | 'snap' | 'poyo' | 'heart' | 'whoosh';
/** direct touch on the screen, in logical units; `pressed` / `released` are one-frame edges */
export type Pointer = { x: number; y: number; down: boolean; pressed: boolean; released: boolean };
type Keys = { left: boolean; right: boolean; up: boolean; down: boolean; a: boolean; b: boolean };
/** what a game sees each frame: the held keys (D-pad, the small buttons and the two pearls all arrive as left / right / up / down / a / b), the keys that went down THIS frame, and the pointer */
export type Ctl = Keys & { hit: Keys; pointer: Pointer };
export const noKeys = (): Keys => ({ left: false, right: false, up: false, down: false, a: false, b: false });
export const emptyCtl = (): Ctl => ({ ...noKeys(), hit: noKeys(), pointer: { x: 0, y: 0, down: false, pressed: false, released: false } });
export interface MiniGame {
  readonly genre: NeptuneGenreId;
  /** the title of the game, shown on the start card (kana) */
  readonly name: string;
  /** one short line of how to play (kana, no reading needed beyond it) */
  readonly hint: string;
  /** a round lasts at most this many seconds (60 - 120) */
  readonly duration: number;
  init(seed: number): void;
  update(dt: number, c: Ctl): void;
  /** draws the playfield only (no start / end overlays, no time) in logical units */
  draw(g: CanvasRenderingContext2D): void;
  score(): number;
  /** the round is over by its own rules (out of lives, the race is won, the chart has ended); the runner also ends it at `duration` */
  done(): boolean;
  /** a short line for the end card (for example the place in a race) */
  extra(): string;
  /** the painted sprites and the member's own animal (optional: every game draws its own simple shapes without them) */
  setArt?(art: Art): void;
  /** the sounds asked for since the last call (drained) */
  sounds(): GameSound[];
}
/** a small deterministic random generator (mulberry32) so a round is repeatable from its seed */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
/** the pastel palette every game draws with (aqua, seafoam, lilac, coral pink, pearl, warm lamp yellow) */
export const PAL = { aqua: '#9fdcd6', deep: '#7f95d6', foam: '#bfe8d8', lilac: '#c9b6ea', pink: '#f4a3bd', coral: '#f2a08f', pearl: '#fdf6ee', lamp: '#f6dc9a', ink: '#5c6b86', sand: '#f3e9d6' } as const;
/** the painted backdrop (neptQ3, its calm middle cropped to the screen's 2:1), set once by the console when it has loaded; without it `sea` paints its own gradient */
let BACKDROP: CanvasImageSource | null = null;
export function setBackdrop(img: CanvasImageSource | null): void { BACKDROP = img; }
/** a soft sea backdrop: the painted one, or a water gradient and a few pale bubbles drifting with `t` */
export function sea(g: CanvasRenderingContext2D, t: number, top: string = PAL.aqua, bottom: string = PAL.deep): void {
  if (BACKDROP) { g.drawImage(BACKDROP, 0, 0, LW, LH); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, 0, LW, LH); const sh = Math.sin(t * 0.5) * 3; g.fillStyle = 'rgba(255,255,255,0.05)'; for (let i = 0; i < 3; i++) g.fillRect(40 + i * 70 + sh, 0, 16, LH); return; }
  const gr = g.createLinearGradient(0, 0, 0, LH); gr.addColorStop(0, top); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, LW, LH);
  g.fillStyle = 'rgba(255,255,255,0.22)'; for (let i = 0; i < 9; i++) { const x = (i * 53 + 17) % LW, y = LH - ((t * (6 + (i % 4) * 3) + i * 31) % (LH + 10)); g.beginPath(); g.arc(x, y, 1.5 + (i % 3), 0, Math.PI * 2); g.fill(); }
}
export function pearl(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string = PAL.pearl): void {
  g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.32, r * 0.32, 0, Math.PI * 2); g.fill();
}
export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
export function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string = PAL.ink, align: CanvasTextAlign = 'center'): void {
  g.font = `bold ${size}px "Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, x, y);
}
