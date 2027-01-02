// The record player of the PAINTED rooms (pattern B of My Record, and every favourite record's cottage): pure clock. A tapped sleeve gives its record: it flies to the gramophone (out), turns there while the voice plays (play), and goes back into
// its sleeve (back): when the voice ends, when you tap outside, or when you pick another one (that one then follows). The room's sideways position pans along with the record and returns to the shelf with it; a finger on the room stops the pan.
export const ROOM_T = { out: 0.8, back: 0.7 } as const;
export type RoomPhase = 'shelf' | 'out' | 'play' | 'back';
export type RoomPlayer = { phase: RoomPhase; /** index of the work whose record is out */ i: number; /** the next one, waiting for the record to be back */ next: number; t: number; elapsed: number; spin: number; dur: number; /** the voice began / stopped: the page plays or stops the sound */ sound: 'start' | 'stop' | null };
export const createRoomPlayer = (): RoomPlayer => ({ phase: 'shelf', i: -1, next: -1, t: 0, elapsed: 0, spin: 0, dur: 0, sound: null });
export function pickRecord(p: RoomPlayer, i: number, dur: number): void {
  if (p.phase === 'shelf') { p.phase = 'out'; p.i = i; p.t = 0; p.elapsed = 0; p.dur = dur; p.next = -1; return; }
  if (i === p.i && p.phase !== 'back') { putBack(p); return; } // the same sleeve again = put it back
  if (p.phase !== 'back') putBack(p); p.next = i;
}
export function putBack(p: RoomPlayer): void { if (p.phase === 'shelf' || p.phase === 'back') return; const k = p.phase === 'out' ? 1 - Math.min(1, p.t / ROOM_T.out) : 0; if (p.phase === 'play') p.sound = 'stop'; p.phase = 'back'; p.t = k * ROOM_T.back; p.next = -1; }
export function stepRoom(p: RoomPlayer, dt: number, durOf: (i: number) => number, reduced = false, /** the real audio decides the end */ live = false): void {
  p.t += reduced ? dt * 3 : dt;
  if (p.phase === 'out' && p.t >= ROOM_T.out) { p.phase = 'play'; p.t = 0; p.sound = 'start'; }
  else if (p.phase === 'play') { p.elapsed += dt; if (!reduced) p.spin += dt * 3.5; if (!live && p.elapsed >= p.dur + 0.3) putBack(p); }
  else if (p.phase === 'back' && p.t >= ROOM_T.back) { const n = p.next; p.phase = 'shelf'; p.i = -1; p.next = -1; p.t = 0; if (n >= 0) pickRecord(p, n, durOf(n)); }
}
const ease = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/** 0 = in its sleeve, 1 = on the gramophone */
export const travelOf = (p: RoomPlayer): number => (p.phase === 'shelf' ? 0 : p.phase === 'play' ? 1 : p.phase === 'out' ? ease(p.t / ROOM_T.out) : 1 - ease(p.t / ROOM_T.back));
/** a record between its sleeve (a, seen from the front) and the turntable (b, lying flat in the painting's perspective): percent of the painting */
export type Disc = { x: number; y: number; /** width, percent of the painting's width */ w: number; /** height / width */ flat: number; /** the painting's tilt, degrees */ tilt: number };
export const discAt = (a: Disc, b: Disc, k: number): Disc => { const m = (u: number, v: number) => u + (v - u) * k, f = ease((k - 0.45) / 0.55); return { x: m(a.x, b.x), y: m(a.y, b.y) - Math.sin(Math.PI * k) * 9, w: m(a.w, b.w), flat: a.flat + (b.flat - a.flat) * f, tilt: b.tilt * f }; };
/** where the turntables lie in the two paintings (measured on the 1536 x 1024 pictures: the painted record's own ellipse) */
export const TURNTABLE = { room: { x: 90.0, y: 56.66, w: 8.28, flat: 0.203, tilt: 1.5 }, oshi: { x: 91.9, y: 56.35, w: 8.8, flat: 0.203, tilt: 2.4 } } as const satisfies Record<string, Disc>;
/** the shelf, column by column: row and column of work i */
export const shelfCell = (i: number, rows: number) => ({ row: i % rows, col: Math.floor(i / rows) });
