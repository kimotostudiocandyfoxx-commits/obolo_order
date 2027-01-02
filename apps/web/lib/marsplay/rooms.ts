import type { MarsGenreId } from './config';

/**
 * The insides of the theatres (Mars's own way, PLANET-RECIPE-V2 "What is the same as Jupiter, and what should differ"): one wide painting per room, measured in its own pixels. My Theatre = marsC9; the 8 oshi theatres share marsC12, its cloth re-coloured per genre (scripts/marsplay/assets.py), with one prop group of marsC13 painted in.
 * Films hang in the painted frames, the first ones nearest the door; the rest, up to 88, hang on the curtain wall that goes on to the left of the painting. Pure data.
 */
export type Quad = readonly (readonly [number, number])[];
export type Box = { x: number; y: number; w: number; h: number };
export type Room = { img: string; /** the closed curtain and the curtain wall in this room's colour */ curtain: string; wall: string; w: number; h: number; /** picture areas of the painted frames (corners clockwise from the top left), nearest to the door first */ frames: readonly Quad[]; screen: Box; /** the painted door (tap = out) */ door?: Box; /** the middle of the picture when you come in */ enter: number };
export const MY_ROOM: Room = {
  img: '/mars/inside.webp', curtain: '/mars/curtain-my.webp', wall: '/mars/wall-my.webp', w: 1536, h: 1024, screen: { x: 558, y: 313, w: 373, h: 216 }, door: { x: 1415, y: 320, w: 110, h: 390 }, enter: 1070,
  frames: [[[1210, 318], [1289, 297], [1290, 391], [1210, 407]], [[1039, 340], [1121, 332], [1120, 413], [1040, 416]], [[1043, 460], [1118, 457], [1118, 516], [1043, 518]], [[361, 332], [450, 341], [448, 418], [361, 412]], [[366, 454], [446, 455], [445, 517], [367, 515]], [[129, 267], [229, 291], [228, 390], [130, 377]]],
};
export const oshiRoom = (g: MarsGenreId): Room => ({ ...OSHI_ROOM, img: `/mars/room-${g}.webp`, curtain: `/mars/curtain-${g}.webp`, wall: `/mars/wall-${g}.webp` });
const OSHI_ROOM: Omit<Room, 'img' | 'curtain' | 'wall'> = { w: 1536, h: 1024, screen: { x: 532, y: 309, w: 473, h: 242 }, enter: 1130, frames: [[[1143, 303], [1309, 266], [1309, 378], [1143, 400]], [[1143, 440], [1309, 423], [1309, 528], [1143, 528]], [[227, 268], [393, 304], [393, 400], [227, 378]], [[227, 423], [393, 440], [393, 528], [227, 528]]] };

/** the curtain wall: columns of `rows` posters, going left from the painting */
export const WING = { rows: 3, top: 128, dy: 196, w: 222, h: 148, dx: 262, pad: 60 } as const;
export const wingWidth = (films: number, frames: number): number => { const n = Math.max(0, films - frames); return n ? Math.ceil(n / WING.rows) * WING.dx + WING.pad : 0; };
/** where the i-th film on the wall hangs, from the wall's RIGHT edge (the painting) */
export const wingAt = (i: number): { right: number; y: number } => ({ right: WING.pad * 0.6 + Math.floor(i / WING.rows) * WING.dx, y: WING.top + (i % WING.rows) * WING.dy });

/** the act of opening a film: the lights go down, the curtain opens, the camera moves in. Never longer than 1 s; a tap skips it; calm mode = a short fade */
export const ACT_MS = 1000, ACT_CALM_MS = 250;
